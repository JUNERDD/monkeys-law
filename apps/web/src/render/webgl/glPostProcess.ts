import type { SensoryEvent } from '@monkeys-law/shared';
import {
  createProgram,
  createRenderTarget,
  destroyRenderTarget,
  resizeRenderTarget,
} from './glContext.js';
import type { GlRenderTarget } from './glContext.js';
import type { GlInstancedBatch } from './glInstancedBatch.js';
import { parseCssColorInto } from './glSceneExtract.js';
import type { WorldToUvTransform } from './glSceneExtract.js';
import { dispatchPostProcessSensoryEvents } from './glSensoryEvents.js';
import type { PostProcessEventTarget } from './glSensoryEvents.js';
import {
  COMPOSITE_FRAG_SRC,
  FULLSCREEN_VERT_SRC,
  KAWASE_DOWN_FRAG_SRC,
  KAWASE_UP_FRAG_SRC,
  MAX_SHOCKWAVES,
  PASSTHROUGH_BLIT_FRAG_SRC,
} from './glShaders.js';

export interface CompositePassOptions {
  readonly sceneTexture: WebGLTexture;
  readonly instancedBatch: GlInstancedBatch;
  readonly transform: WorldToUvTransform;
  readonly backingWidth: number;
  readonly backingHeight: number;
  readonly enableVignette: boolean;
  readonly vignetteColor: string;
  readonly themeTint: string | null;
}

type ProgramQuad = [WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram];
type TargetTriple = [GlRenderTarget, GlRenderTarget, GlRenderTarget];

const SW_STRIDE = 8; // [worldX, worldY, age, duration, startRad, endRad, strength, thickness]
const CHROMA_DECAY_SEC = 0.18;
const COMP_UNIFORMS =
  'uScene,uBloom,uAspect,uBloomIntensity,uChromaStrength,uLightTint,uVignette,uShockwaveCount,uShockwaves,uShockwaveParams'.split(
    ',',
  );
const KAWASE_UNIFORMS = [
  ['Tex', 'uTex'],
  ['HalfPx', 'uHalfPixel'],
  ['Offset', 'uOffset'],
] as const;

/**
 * Half-res Emissive FBO + 2-pass Dual-Kawase bloom + up to 4 concurrent radial shockwaves
 * + KO/heavy-hit chromatic aberration punch + fast single-pass blit fallback below `'high'`.
 */
export class GlPostProcessPipeline implements PostProcessEventTarget {
  private programs: ProgramQuad | null = null;
  private fullscreenVao: WebGLVertexArrayObject | null = null;
  private targets: TargetTriple | null = null;
  private locs: Record<string, WebGLUniformLocation | null> = {};

  private readonly swActive = new Uint8Array(MAX_SHOCKWAVES);
  private readonly swSlots = new Float32Array(MAX_SHOCKWAVES * SW_STRIDE);
  private readonly swRimGlow = new Float32Array(MAX_SHOCKWAVES);
  private readonly shockwaveData = new Float32Array(MAX_SHOCKWAVES * 4);
  private readonly shockwaveParams = new Float32Array(MAX_SHOCKWAVES * 4);
  private readonly colorScratch = new Float32Array(3);
  private shockwaveCursor = 0;
  private chromaPeak = 0;
  private chromaRemainingSec = 0;
  private chromaDurationSec = CHROMA_DECAY_SEC;

  constructor(gl: WebGL2RenderingContext, backingWidth: number, backingHeight: number) {
    this.initGpuResources(gl, backingWidth, backingHeight);
  }

  private initGpuResources(gl: WebGL2RenderingContext, bw: number, bh: number): void {
    const progs: WebGLProgram[] = [];
    const rts: GlRenderTarget[] = [];
    try {
      for (const frag of [
        PASSTHROUGH_BLIT_FRAG_SRC,
        KAWASE_DOWN_FRAG_SRC,
        KAWASE_UP_FRAG_SRC,
        COMPOSITE_FRAG_SRC,
      ]) {
        progs.push(createProgram(gl, FULLSCREEN_VERT_SRC, frag));
      }
      this.fullscreenVao = gl.createVertexArray();
      if (!this.fullscreenVao) throw new Error('Failed to allocate WebGL2 fullscreen VAO');

      const hw = Math.max(1, bw >> 1);
      const hh = Math.max(1, bh >> 1);
      rts.push(
        createRenderTarget(gl, hw, hh),
        createRenderTarget(gl, Math.max(1, bw >> 2), Math.max(1, bh >> 2)),
        createRenderTarget(gl, hw, hh),
      );
      const quad = progs as ProgramQuad;
      this.programs = quad;
      this.targets = rts as TargetTriple;
      const map: Record<string, WebGLUniformLocation | null> = {
        blitScene: gl.getUniformLocation(quad[0], 'uScene'),
      };
      for (const [k, glName] of KAWASE_UNIFORMS) {
        map[`down${k}`] = gl.getUniformLocation(quad[1], glName);
        map[`up${k}`] = gl.getUniformLocation(quad[2], glName);
      }
      for (const name of COMP_UNIFORMS) map[name] = gl.getUniformLocation(quad[3], name);
      this.locs = map;
    } catch (err) {
      for (const rt of rts) destroyRenderTarget(gl, rt);
      if (this.fullscreenVao) gl.deleteVertexArray(this.fullscreenVao);
      for (const p of progs) gl.deleteProgram(p);
      this.fullscreenVao = this.programs = this.targets = null;
      throw err;
    }
  }

  resize(gl: WebGL2RenderingContext, bw: number, bh: number): void {
    if (!this.targets) return;
    const hw = Math.max(1, bw >> 1);
    const hh = Math.max(1, bh >> 1);
    resizeRenderTarget(gl, this.targets[0], hw, hh);
    resizeRenderTarget(gl, this.targets[1], Math.max(1, bw >> 2), Math.max(1, bh >> 2));
    resizeRenderTarget(gl, this.targets[2], hw, hh);
  }

  rebuild(gl: WebGL2RenderingContext, bw: number, bh: number): void {
    this.programs = null;
    this.targets = null;
    this.fullscreenVao = null;
    this.initGpuResources(gl, bw, bh);
  }

  dispose(gl: WebGL2RenderingContext): void {
    if (this.targets) for (const t of this.targets) destroyRenderTarget(gl, t);
    if (this.fullscreenVao) gl.deleteVertexArray(this.fullscreenVao);
    if (this.programs) for (const p of this.programs) gl.deleteProgram(p);
    this.targets = null;
    this.fullscreenVao = null;
    this.programs = null;
  }

  clearEffects(): void {
    this.swActive.fill(0);
    this.shockwaveCursor = this.chromaPeak = this.chromaRemainingSec = 0;
  }

  spawnShockwave(
    wx: number,
    wy: number,
    durationSec = 0.36,
    endRad = 0.34,
    strength = 0.028,
    thickness = 0.045,
    rimGlow = 0.55,
  ): void {
    const freeIdx = this.swActive.indexOf(0);
    const idx = freeIdx >= 0 ? freeIdx : this.shockwaveCursor;
    this.shockwaveCursor = (idx + 1) % MAX_SHOCKWAVES;
    const off = idx * SW_STRIDE;
    this.swActive[idx] = 1;
    this.swSlots[off] = wx;
    this.swSlots[off + 1] = wy;
    this.swSlots[off + 2] = 0;
    this.swSlots[off + 3] = Math.max(0.08, durationSec);
    this.swSlots[off + 4] = 0.018;
    this.swSlots[off + 5] = endRad;
    this.swSlots[off + 6] = strength;
    this.swSlots[off + 7] = thickness;
    this.swRimGlow[idx] = rimGlow;
  }

  triggerChromaticPunch(strength: number, durationSec = CHROMA_DECAY_SEC): void {
    const clamped = Math.max(0, Math.min(0.02, strength));
    if (clamped >= this.getChromaStrength()) {
      this.chromaPeak = clamped;
      this.chromaDurationSec = Math.max(0.06, durationSec);
      this.chromaRemainingSec = this.chromaDurationSec;
    }
  }

  getChromaStrength(): number {
    if (this.chromaRemainingSec <= 0 || this.chromaDurationSec <= 0) return 0;
    const r = this.chromaRemainingSec / this.chromaDurationSec;
    return this.chromaPeak * r * r;
  }

  getActiveShockwaveCount(): number {
    let n = 0;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) if (this.swActive[i] === 1) n += 1;
    return n;
  }

  ingestSensoryEvents(events: readonly SensoryEvent[]): void {
    dispatchPostProcessSensoryEvents(events, this);
  }

  step(safeDt: number): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      if (this.swActive[i] === 0) continue;
      const off = i * SW_STRIDE;
      const age = (this.swSlots[off + 2] ?? 0) + safeDt;
      if (age >= (this.swSlots[off + 3] ?? 0.35)) this.swActive[i] = 0;
      else this.swSlots[off + 2] = age;
    }
    if (this.chromaRemainingSec > 0) {
      this.chromaRemainingSec = Math.max(0, this.chromaRemainingSec - safeDt);
    }
  }

  private runKawasePass(
    gl: WebGL2RenderingContext,
    prog: WebGLProgram,
    prefix: 'down' | 'up',
    src: GlRenderTarget,
    dst: GlRenderTarget,
    offset: number,
  ): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, dst.width, dst.height);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.texture);
    gl.uniform1i(this.locs[`${prefix}Tex`] ?? null, 0);
    gl.uniform2f(this.locs[`${prefix}HalfPx`] ?? null, 0.5 / src.width, 0.5 / src.height);
    gl.uniform1f(this.locs[`${prefix}Offset`] ?? null, offset);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  renderFastBlit(gl: WebGL2RenderingContext, sceneTex: WebGLTexture, bw: number, bh: number): void {
    if (!this.programs || !this.fullscreenVao) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, Math.max(1, bw), Math.max(1, bh));
    gl.disable(gl.BLEND);
    gl.useProgram(this.programs[0]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(this.locs.blitScene ?? null, 0);
    gl.bindVertexArray(this.fullscreenVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  renderHighTier(gl: WebGL2RenderingContext, opts: CompositePassOptions): void {
    if (!this.programs || !this.targets || !this.fullscreenVao) {
      this.renderFastBlit(gl, opts.sceneTexture, opts.backingWidth, opts.backingHeight);
      return;
    }
    const [emissive, quarter, half] = this.targets;
    const [, downProg, upProg, compProg] = this.programs;

    gl.bindFramebuffer(gl.FRAMEBUFFER, emissive.fbo);
    gl.viewport(0, 0, emissive.width, emissive.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    opts.instancedBatch.draw(gl, opts.transform.cssWidth, opts.transform.cssHeight);

    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.fullscreenVao);
    this.runKawasePass(gl, downProg, 'down', emissive, quarter, 1.15);
    this.runKawasePass(gl, upProg, 'up', quarter, half, 1.25);

    const activeSw = this.packShockwaves(opts.transform);
    const l = this.locs;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, Math.max(1, opts.backingWidth), Math.max(1, opts.backingHeight));
    gl.useProgram(compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, opts.sceneTexture);
    gl.uniform1i(l.uScene ?? null, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, half.texture);
    gl.uniform1i(l.uBloom ?? null, 1);
    gl.uniform1f(l.uAspect ?? null, opts.backingWidth / Math.max(1, opts.backingHeight));
    gl.uniform1f(l.uBloomIntensity ?? null, 0.46);
    gl.uniform1f(l.uChromaStrength ?? null, this.getChromaStrength());
    this.uploadTintAndVignette(gl, opts);
    gl.uniform1i(l.uShockwaveCount ?? null, activeSw);
    if (activeSw > 0) {
      gl.uniform4fv(l.uShockwaves ?? null, this.shockwaveData);
      gl.uniform4fv(l.uShockwaveParams ?? null, this.shockwaveParams);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private packShockwaves(t: WorldToUvTransform): number {
    let n = 0;
    const sw = this.swSlots;
    const d = this.shockwaveData;
    const pr = this.shockwaveParams;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      if (this.swActive[i] === 0) continue;
      const o = i * SW_STRIDE;
      const p = Math.min(1, (sw[o + 2] ?? 0) / Math.max(0.01, sw[o + 3] ?? 0.35));
      const fade = (1 - p) * (1 - p);
      const b = n * 4;
      const r0 = sw[o + 4] ?? 0.018;
      d[b] = (t.originX + (sw[o] ?? 0) * t.scale) / t.cssWidth;
      d[b + 1] = 1 - (t.originY + (sw[o + 1] ?? 0) * t.scale) / t.cssHeight;
      d[b + 2] = r0 + ((sw[o + 5] ?? 0.34) - r0) * (1 - fade);
      d[b + 3] = (sw[o + 6] ?? 0.028) * fade;
      pr[b] = (sw[o + 7] ?? 0.045) * (0.85 + 0.5 * p);
      pr[b + 1] = (this.swRimGlow[i] ?? 0.55) * fade;
      pr[b + 2] = pr[b + 3] = 0;
      n += 1;
    }
    return n;
  }

  private uploadTintAndVignette(gl: WebGL2RenderingContext, opts: CompositePassOptions): void {
    const amb = opts.instancedBatch.ambientTint;
    let [r = 1, g = 1, b = 1, a = 0] = amb;
    if (opts.themeTint && a < 0.08) {
      parseCssColorInto(opts.themeTint, this.colorScratch, 1, 1, 1);
      [r = 1, g = 1, b = 1] = this.colorScratch;
      a = 0.07;
    }
    gl.uniform4f(this.locs.uLightTint ?? null, r, g, b, a);
    if (opts.enableVignette) {
      parseCssColorInto(opts.vignetteColor, this.colorScratch, 0.09, 0.08, 0.07);
      const [vr = 0.09, vg = 0.08, vb = 0.07] = this.colorScratch;
      gl.uniform4f(this.locs.uVignette ?? null, vr, vg, vb, 0.24);
    } else {
      gl.uniform4f(this.locs.uVignette ?? null, 0, 0, 0, 0);
    }
  }
}
