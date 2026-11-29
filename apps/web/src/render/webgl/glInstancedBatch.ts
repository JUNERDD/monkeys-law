import { clamp } from '@monkeys-law/shared';
import type { SensoryEvent, ServerSnapshot } from '@monkeys-law/shared';
import { ACTIVE_PARTICLE_CAP } from '../arena/particleSpawner.js';
import type { ResolvedGraphicsProfile } from '../graphicsSettings.js';
import { createProgram } from './glContext.js';
import { extractSnapshotLights, parseCssColorInto } from './glSceneExtract.js';
import type { DynamicLightCollector, WorldToUvTransform } from './glSceneExtract.js';
import { dispatchSparkSensoryEvents } from './glSensoryEvents.js';
import type { SparkEventTarget } from './glSensoryEvents.js';
import { INSTANCED_EMISSIVE_FRAG_SRC, INSTANCED_EMISSIVE_VERT_SRC } from './glShaders.js';

export type { WorldToUvTransform };

export const MAX_DYNAMIC_LIGHTS = 24;
export const MAX_EMISSIVE_SPARKS = ACTIVE_PARTICLE_CAP;
export const MAX_TOTAL_INSTANCES = MAX_DYNAMIC_LIGHTS + MAX_EMISSIVE_SPARKS;
export const INSTANCE_FLOATS = 10;
const INSTANCE_STRIDE_BYTES = INSTANCE_FLOATS * 4;
const SPARK_STRIDE = 10; // [x, y, vx, vy, life, maxLife, size, r, g, b]
const BURST_STRIDE = 8; // [x, y, life, maxLife, radius, r, g, b]
const MAX_LOCAL_BURSTS = 6;
const TWO_PI = Math.PI * 2;

/**
 * GPU batch for dynamic 2D lights and the sparks left in the scene's normal particle budget.
 * Packs into a persistent `Float32Array` and renders via one `drawArraysInstanced` call.
 */
export class GlInstancedBatch implements DynamicLightCollector, SparkEventTarget {
  private program!: WebGLProgram;
  private vao!: WebGLVertexArrayObject;
  private instanceBuffer!: WebGLBuffer;
  private uViewportInvLoc: WebGLUniformLocation | null = null;

  private readonly instanceData = new Float32Array(MAX_TOTAL_INSTANCES * INSTANCE_FLOATS);
  private readonly sparks = new Float32Array(MAX_EMISSIVE_SPARKS * SPARK_STRIDE);
  private readonly sparkKind = new Uint8Array(MAX_EMISSIVE_SPARKS);
  private readonly bursts = new Float32Array(MAX_LOCAL_BURSTS * BURST_STRIDE);
  private readonly colorScratch = new Float32Array(3);
  readonly ambientTint = new Float32Array(4);

  private sparkCursor = 0;
  private sparkLimit = 0;
  private sparkDensity = 0;
  private burstCursor = 0;
  private rngState = 0x9e3779b9;
  private lightCount = 0;
  private sparkCount = 0;
  private totalCount = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.initGpuResources(gl);
  }

  private initGpuResources(gl: WebGL2RenderingContext): void {
    this.program = createProgram(gl, INSTANCED_EMISSIVE_VERT_SRC, INSTANCED_EMISSIVE_FRAG_SRC);
    this.uViewportInvLoc = gl.getUniformLocation(this.program, 'uViewportInv');
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    if (!vao || !buf) {
      if (vao) gl.deleteVertexArray(vao);
      if (buf) gl.deleteBuffer(buf);
      gl.deleteProgram(this.program);
      throw new Error('Failed to allocate WebGL2 instanced batch resources');
    }
    this.vao = vao;
    this.instanceBuffer = buf;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
    for (const [loc, size, offset] of [
      [0, 4, 0],
      [1, 4, 16],
      [2, 2, 32],
    ] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, INSTANCE_STRIDE_BYTES, offset);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  rebuild(gl: WebGL2RenderingContext): void {
    this.initGpuResources(gl);
  }

  dispose(gl: WebGL2RenderingContext): void {
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.instanceBuffer);
    gl.deleteProgram(this.program);
  }

  clear(): void {
    this.sparks.fill(0);
    this.bursts.fill(0);
    this.ambientTint.fill(0);
    this.sparkCursor = this.burstCursor = 0;
    this.lightCount = this.sparkCount = this.totalCount = 0;
  }

  getActiveLightCount(): number {
    return this.lightCount;
  }
  getActiveSparkCount(): number {
    return this.sparkCount;
  }
  hasLightCapacity(): boolean {
    return this.lightCount < MAX_DYNAMIC_LIGHTS;
  }

  setSparkBudget(profile: ResolvedGraphicsProfile, sceneParticleCount: number): void {
    const cap = Number.isFinite(profile.particleCap)
      ? Math.min(MAX_EMISSIVE_SPARKS, Math.floor(profile.particleCap))
      : MAX_EMISSIVE_SPARKS;
    this.sparkDensity = Number.isFinite(profile.particleDensity)
      ? clamp(profile.particleDensity, 0, 1)
      : 1;
    const limit =
      profile.tier === 'high' && this.sparkDensity > 0 ? Math.max(0, cap - sceneParticleCount) : 0;
    if (limit === this.sparkLimit) return;
    if (limit < this.sparkLimit) {
      for (let i = limit; i < this.sparkLimit; i++) this.sparks[i * SPARK_STRIDE + 4] = 0;
      this.sparkCount = Math.min(this.sparkCount, limit);
      this.totalCount = this.lightCount + this.sparkCount;
      if (this.sparkCursor >= limit) this.sparkCursor = 0;
    } else {
      this.sparkCursor = this.sparkLimit;
    }
    this.sparkLimit = limit;
  }

  private nextRand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  spawnSparks(
    wx: number,
    wy: number,
    count: number,
    color: string | undefined,
    speedMin: number,
    speedMax: number,
    lifeSec: number,
    size: number,
    starRatio = 0.25,
  ): void {
    const n = Math.min(this.sparkLimit, Math.round(Math.min(48, count) * this.sparkDensity));
    if (n <= 0) return;
    parseCssColorInto(color, this.colorScratch, 1, 0.85, 0.35);
    const [r = 1, g = 0.85, b = 0.35] = this.colorScratch;
    const sp = this.sparks;
    for (let i = 0; i < n; i++) {
      const slot = this.sparkCursor;
      this.sparkCursor = (slot + 1) % this.sparkLimit;
      const off = slot * SPARK_STRIDE;
      const ang = (TWO_PI * i) / n + (this.nextRand() - 0.5) * 0.55;
      const spd = speedMin + this.nextRand() * (speedMax - speedMin);
      const life = lifeSec * (0.65 + this.nextRand() * 0.55);
      sp[off] = wx + (this.nextRand() - 0.5) * 10;
      sp[off + 1] = wy + (this.nextRand() - 0.5) * 10;
      sp[off + 2] = Math.cos(ang) * spd;
      sp[off + 3] = Math.sin(ang) * spd - 45;
      sp[off + 4] = life;
      sp[off + 5] = life;
      sp[off + 6] = size * (0.7 + this.nextRand() * 0.65);
      sp[off + 7] = r;
      sp[off + 8] = g;
      sp[off + 9] = b;
      this.sparkKind[slot] = this.nextRand() < starRatio ? 2 : 1;
    }
  }

  triggerLocalBurst(wx: number, wy: number, color: string, isUlt: boolean): void {
    const off = this.burstCursor * BURST_STRIDE;
    this.burstCursor = (this.burstCursor + 1) % MAX_LOCAL_BURSTS;
    parseCssColorInto(color, this.colorScratch, 1, 0.8, 0.25);
    const dur = isUlt ? 0.45 : 0.26;
    const bu = this.bursts;
    bu[off] = wx;
    bu[off + 1] = wy;
    bu[off + 2] = bu[off + 3] = dur;
    bu[off + 4] = isUlt ? 230 : 145;
    bu[off + 5] = this.colorScratch[0] ?? 1;
    bu[off + 6] = this.colorScratch[1] ?? 0.8;
    bu[off + 7] = this.colorScratch[2] ?? 0.25;
    if (isUlt) this.spawnSparks(wx, wy, 26, color, 220, 620, 0.48, 13, 0.45);
    else this.spawnSparks(wx, wy, 12, color, 140, 380, 0.3, 9, 0.25);
  }

  ingestSensoryEvents(events: readonly SensoryEvent[]): void {
    if (this.sparkLimit > 0) dispatchSparkSensoryEvents(events, this);
  }

  step(safeDt: number): void {
    const drag = Math.exp(-3.4 * safeDt);
    const sp = this.sparks;
    for (let i = 0; i < this.sparkLimit; i++) {
      const o = i * SPARK_STRIDE;
      const next = (sp[o + 4] ?? 0) - safeDt;
      if (next <= 0) {
        sp[o + 4] = 0;
        continue;
      }
      const vx = (sp[o + 2] ?? 0) * drag;
      const vy = (sp[o + 3] ?? 0) * drag + 360 * safeDt;
      sp[o] = (sp[o] ?? 0) + vx * safeDt;
      sp[o + 1] = (sp[o + 1] ?? 0) + vy * safeDt;
      sp[o + 2] = vx;
      sp[o + 3] = vy;
      sp[o + 4] = next;
    }
    for (let i = 0; i < MAX_LOCAL_BURSTS; i++) {
      const o = i * BURST_STRIDE + 2;
      if ((this.bursts[o] ?? 0) > 0) this.bursts[o] = Math.max(0, (this.bursts[o] ?? 0) - safeDt);
    }
  }

  addLight(
    wx: number,
    wy: number,
    worldRad: number,
    r: number,
    g: number,
    b: number,
    intensity: number,
    t: WorldToUvTransform,
  ): void {
    if (this.lightCount >= MAX_DYNAMIC_LIGHTS || this.totalCount >= MAX_TOTAL_INSTANCES) return;
    const u = (t.originX + wx * t.scale) / t.cssWidth;
    const v = 1 - (t.originY + wy * t.scale) / t.cssHeight;
    if (u < -0.35 || u > 1.35 || v < -0.35 || v > 1.35) return;
    const px = Math.max(20, worldRad * t.scale);
    const inst = this.instanceData;
    const base = this.totalCount * INSTANCE_FLOATS;
    inst[base] = u;
    inst[base + 1] = v;
    inst[base + 2] = inst[base + 3] = px;
    inst[base + 4] = r;
    inst[base + 5] = g;
    inst[base + 6] = b;
    inst[base + 7] = intensity;
    inst[base + 8] = inst[base + 9] = 0;
    this.totalCount += 1;
    this.lightCount += 1;
    const amb = this.ambientTint;
    amb[0] = (amb[0] ?? 0) + r * intensity;
    amb[1] = (amb[1] ?? 0) + g * intensity;
    amb[2] = (amb[2] ?? 0) + b * intensity;
    amb[3] = (amb[3] ?? 0) + intensity;
  }

  buildInstanceBuffer(frame: ServerSnapshot | null, t: WorldToUvTransform, nowMs: number): number {
    this.lightCount = this.sparkCount = this.totalCount = 0;
    const amb = this.ambientTint;
    amb.fill(0);
    const bu = this.bursts;
    for (let i = 0; i < MAX_LOCAL_BURSTS; i++) {
      const o = i * BURST_STRIDE;
      const life = bu[o + 2] ?? 0;
      if (life <= 0) continue;
      const ratio = life / Math.max(0.01, bu[o + 3] ?? 0.26);
      const rad = (bu[o + 4] ?? 150) * (1.2 - ratio * 0.35);
      this.addLight(
        bu[o] ?? 0,
        bu[o + 1] ?? 0,
        rad,
        bu[o + 5] ?? 1,
        bu[o + 6] ?? 0.8,
        bu[o + 7] ?? 0.3,
        ratio * 0.85,
        t,
      );
    }

    if (frame !== null) extractSnapshotLights(frame, t, nowMs, this.colorScratch, this);

    const w = amb[3] ?? 0;
    if (w > 0.001) {
      amb[0] = (amb[0] ?? 0) / w;
      amb[1] = (amb[1] ?? 0) / w;
      amb[2] = (amb[2] ?? 0) / w;
      amb[3] = Math.min(0.16, w * 0.032);
    }

    const sp = this.sparks;
    const inst = this.instanceData;
    for (let i = 0; i < this.sparkLimit; i++) {
      const o = i * SPARK_STRIDE;
      const life = sp[o + 4] ?? 0;
      if (life <= 0) continue;
      const u = (t.originX + (sp[o] ?? 0) * t.scale) / t.cssWidth;
      const v = 1 - (t.originY + (sp[o + 1] ?? 0) * t.scale) / t.cssHeight;
      if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) continue;
      const ratio = life / Math.max(0.01, sp[o + 5] ?? 0.3);
      const kind = this.sparkKind[i] ?? 1;
      const vx = sp[o + 2] ?? 0;
      const vy = sp[o + 3] ?? 0;
      const px = Math.max(3, (sp[o + 6] ?? 8) * t.scale * (0.45 + ratio * 0.65));
      const base = this.totalCount * INSTANCE_FLOATS;
      inst[base] = u;
      inst[base + 1] = v;
      inst[base + 2] =
        kind === 1 ? px * (1.2 + Math.min(2.2, Math.hypot(vx, vy) * 0.0045)) : px * 1.3;
      inst[base + 3] = kind === 1 ? Math.max(2.2, px * 0.45) : px * 1.3;
      inst[base + 4] = sp[o + 7] ?? 1;
      inst[base + 5] = sp[o + 8] ?? 0.85;
      inst[base + 6] = sp[o + 9] ?? 0.35;
      inst[base + 7] = ratio * 0.95;
      inst[base + 8] = Math.atan2(-vy, vx);
      inst[base + 9] = kind;
      this.totalCount += 1;
      this.sparkCount += 1;
    }
    return this.totalCount;
  }

  draw(gl: WebGL2RenderingContext, cssWidth: number, cssHeight: number): void {
    if (this.totalCount <= 0) return;
    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportInvLoc, 1 / Math.max(1, cssWidth), 1 / Math.max(1, cssHeight));
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData, 0, this.totalCount * INSTANCE_FLOATS);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.totalCount);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
