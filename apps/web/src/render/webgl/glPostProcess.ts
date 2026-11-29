import type { SensoryEvent } from '@monkeys-law/shared';
import type { GlRenderTarget } from './glContext.js';
import type { GlInstancedBatch } from './glInstancedBatch.js';
import {
  SHOCKWAVE_STRIDE,
  allocateBloomTargets,
  allocateBloomTargetsSafely,
  createPostProcessCoreResources,
  destroyBloomTargets,
  findSameFrameShockwave,
  packShockwavesIntoUniforms,
  resizeBloomTargets,
  uploadCompositeTintAndVignette,
} from './glPostProcessTargets.js';
import type { ProgramQuad, TargetTriple } from './glPostProcessTargets.js';
import type { WorldToUvTransform } from './glSceneExtract.js';
import { dispatchPostProcessSensoryEvents } from './glSensoryEvents.js';
import type { PostProcessEventTarget } from './glSensoryEvents.js';
import { MAX_SHOCKWAVES } from './glShaders.js';

export interface CompositePassOptions {
  readonly sceneTexture: WebGLTexture;
  readonly instancedBatch: GlInstancedBatch;
  readonly transform: WorldToUvTransform;
  readonly backingWidth: number;
  readonly backingHeight: number;
  readonly enableVignette: boolean;
  readonly enableDistortion?: boolean;
  readonly vignetteColor: string;
  readonly themeTint: string | null;
}

const SW_STRIDE = SHOCKWAVE_STRIDE;
const CHROMA_DECAY_SEC = 0.18;

/**
 * Half-res Emissive FBO + 2-pass Dual-Kawase bloom + up to 4 concurrent directional shockwaves
 * + KO/heavy-hit chromatic aberration punch + fast single-pass blit fallback below `'high'`.
 */
export class GlPostProcessPipeline implements PostProcessEventTarget {
  private programs: ProgramQuad | null = null;
  private fullscreenVao: WebGLVertexArrayObject | null = null;
  private targets: TargetTriple | null = null;
  private targetsAllocationFailed = false;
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

  constructor(
    gl: WebGL2RenderingContext,
    backingWidth: number,
    backingHeight: number,
    allocateTargets = true,
  ) {
    this.initGpuResources(gl, backingWidth, backingHeight, allocateTargets, true);
  }

  private initGpuResources(
    gl: WebGL2RenderingContext,
    bw: number,
    bh: number,
    allocateTargets: boolean,
    throwOnTargetFailure: boolean,
  ): void {
    const core = createPostProcessCoreResources(gl);
    this.programs = core.programs;
    this.fullscreenVao = core.fullscreenVao;
    this.locs = core.locs;
    this.targetsAllocationFailed = false;

    if (!allocateTargets) {
      this.targets = null;
      return;
    }

    if (throwOnTargetFailure) {
      try {
        this.targets = allocateBloomTargets(gl, bw, bh);
      } catch (err) {
        gl.deleteVertexArray(core.fullscreenVao);
        for (const p of core.programs) gl.deleteProgram(p);
        this.fullscreenVao = this.programs = this.targets = null;
        throw err;
      }
      return;
    }

    const allocated = allocateBloomTargetsSafely(gl, bw, bh);
    this.targets = allocated;
    this.targetsAllocationFailed = allocated === null;
  }

  hasTargets(): boolean {
    return this.targets !== null;
  }

  /** Releases all 3 Bloom FBOs and textures while retaining shader programs for fast-blit mode. */
  releaseTargets(gl: WebGL2RenderingContext): void {
    if (this.targets) {
      destroyBloomTargets(gl, this.targets);
      this.targets = null;
    }
    this.targetsAllocationFailed = false;
  }

  /** Lazily allocates (or resizes) the 3 Bloom FBOs; returns false on failure for clean fast-blit fallback. */
  ensureTargets(gl: WebGL2RenderingContext, bw: number, bh: number): boolean {
    if (!this.programs || !this.fullscreenVao) return false;
    if (this.targets) {
      resizeBloomTargets(gl, this.targets, bw, bh);
      return true;
    }
    const allocated = allocateBloomTargetsSafely(gl, bw, bh);
    if (!allocated) {
      this.targetsAllocationFailed = true;
      return false;
    }
    this.targets = allocated;
    this.targetsAllocationFailed = false;
    return true;
  }

  resize(gl: WebGL2RenderingContext, bw: number, bh: number): void {
    this.targetsAllocationFailed = false;
    if (!this.targets) return;
    resizeBloomTargets(gl, this.targets, bw, bh);
  }

  rebuild(gl: WebGL2RenderingContext, bw: number, bh: number, allocateTargets = true): void {
    this.programs = null;
    this.targets = null;
    this.fullscreenVao = null;
    this.targetsAllocationFailed = false;
    this.initGpuResources(gl, bw, bh, allocateTargets, false);
  }

  dispose(gl: WebGL2RenderingContext): void {
    this.releaseTargets(gl);
    if (this.fullscreenVao) gl.deleteVertexArray(this.fullscreenVao);
    if (this.programs) for (const p of this.programs) gl.deleteProgram(p);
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
    dirX = 0,
    dirY = 0,
  ): void {
    const speed = Math.hypot(dirX, dirY);
    const axisX = speed > 0.001 ? dirX / speed : 0;
    const axisY = speed > 0.001 ? dirY / speed : 0;
    let idx = findSameFrameShockwave(this.swActive, this.swSlots, wx, wy, axisX, axisY);
    const fresh = idx < 0;
    if (fresh) {
      idx = this.swActive.indexOf(0);
      if (idx < 0) idx = this.shockwaveCursor;
      this.shockwaveCursor = (idx + 1) % MAX_SHOCKWAVES;
    }
    const off = idx * SW_STRIDE;
    this.swActive[idx] = 1;
    this.swSlots[off] = wx;
    this.swSlots[off + 1] = wy;
    this.swSlots[off + 2] = 0;
    this.swSlots[off + 3] = Math.max(fresh ? 0.08 : this.swSlots[off + 3]!, durationSec);
    this.swSlots[off + 4] = 0.018;
    this.swSlots[off + 5] = fresh ? endRad : Math.max(this.swSlots[off + 5]!, endRad);
    this.swSlots[off + 6] = fresh ? strength : Math.max(this.swSlots[off + 6]!, strength);
    this.swSlots[off + 7] = fresh ? thickness : Math.max(this.swSlots[off + 7]!, thickness);
    this.swRimGlow[idx] = fresh ? rimGlow : Math.max(this.swRimGlow[idx]!, rimGlow);
    if (fresh || axisX !== 0 || axisY !== 0) {
      this.swSlots[off + 8] = axisX;
      this.swSlots[off + 9] = axisY;
    }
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
    if (!this.programs || !this.fullscreenVao) return;
    if (!this.targets && !this.targetsAllocationFailed) {
      this.ensureTargets(gl, opts.backingWidth, opts.backingHeight);
    }
    if (!this.targets) {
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

    const activeSw =
      opts.enableDistortion === false
        ? 0
        : packShockwavesIntoUniforms(
            opts.transform,
            this.swActive,
            this.swSlots,
            this.swRimGlow,
            this.shockwaveData,
            this.shockwaveParams,
          );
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
    gl.uniform1f(
      l.uChromaStrength ?? null,
      opts.enableDistortion === false ? 0 : this.getChromaStrength(),
    );
    uploadCompositeTintAndVignette(
      gl,
      this.locs,
      opts.instancedBatch.ambientTint,
      opts.themeTint,
      opts.enableVignette,
      opts.vignetteColor,
      this.colorScratch,
    );
    gl.uniform1i(l.uShockwaveCount ?? null, activeSw);
    if (activeSw > 0) {
      gl.uniform4fv(l.uShockwaves ?? null, this.shockwaveData);
      gl.uniform4fv(l.uShockwaveParams ?? null, this.shockwaveParams);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
