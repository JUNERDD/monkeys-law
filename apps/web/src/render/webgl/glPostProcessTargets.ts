import {
  createProgram,
  createRenderTarget,
  destroyRenderTarget,
  resizeRenderTarget,
} from './glContext.js';
import type { GlRenderTarget } from './glContext.js';
import { parseCssColorInto } from './glSceneExtract.js';
import type { WorldToUvTransform } from './glSceneExtract.js';
import {
  COMPOSITE_FRAG_SRC,
  FULLSCREEN_VERT_SRC,
  KAWASE_DOWN_FRAG_SRC,
  KAWASE_UP_FRAG_SRC,
  MAX_SHOCKWAVES,
  PASSTHROUGH_BLIT_FRAG_SRC,
} from './glShaders.js';

export type ProgramQuad = [WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram];
export type TargetTriple = [GlRenderTarget, GlRenderTarget, GlRenderTarget];

export const SHOCKWAVE_STRIDE = 10; // [worldX, worldY, age, duration, startRad, endRad, strength, thickness, dirX, dirY]

export interface PostProcessCoreResources {
  readonly programs: ProgramQuad;
  readonly fullscreenVao: WebGLVertexArrayObject;
  readonly locs: Record<string, WebGLUniformLocation | null>;
}

const COMP_UNIFORMS =
  'uScene,uBloom,uAspect,uBloomIntensity,uChromaStrength,uLightTint,uVignette,uShockwaveCount,uShockwaves,uShockwaveParams'.split(
    ',',
  );
const KAWASE_UNIFORMS = [
  ['Tex', 'uTex'],
  ['HalfPx', 'uHalfPixel'],
  ['Offset', 'uOffset'],
] as const;

export function createPostProcessCoreResources(
  gl: WebGL2RenderingContext,
): PostProcessCoreResources {
  const progs: WebGLProgram[] = [];
  let fullscreenVao: WebGLVertexArrayObject | null = null;
  try {
    for (const frag of [
      PASSTHROUGH_BLIT_FRAG_SRC,
      KAWASE_DOWN_FRAG_SRC,
      KAWASE_UP_FRAG_SRC,
      COMPOSITE_FRAG_SRC,
    ]) {
      progs.push(createProgram(gl, FULLSCREEN_VERT_SRC, frag));
    }
    fullscreenVao = gl.createVertexArray();
    if (!fullscreenVao) throw new Error('Failed to allocate WebGL2 fullscreen VAO');

    const quad = progs as ProgramQuad;
    const locs: Record<string, WebGLUniformLocation | null> = {
      blitScene: gl.getUniformLocation(quad[0], 'uScene'),
    };
    for (const [k, glName] of KAWASE_UNIFORMS) {
      locs[`down${k}`] = gl.getUniformLocation(quad[1], glName);
      locs[`up${k}`] = gl.getUniformLocation(quad[2], glName);
    }
    for (const name of COMP_UNIFORMS) locs[name] = gl.getUniformLocation(quad[3], name);
    return { programs: quad, fullscreenVao, locs };
  } catch (err) {
    if (fullscreenVao) gl.deleteVertexArray(fullscreenVao);
    for (const p of progs) gl.deleteProgram(p);
    throw err;
  }
}

export function allocateBloomTargets(
  gl: WebGL2RenderingContext,
  bw: number,
  bh: number,
): TargetTriple {
  const rts: GlRenderTarget[] = [];
  try {
    const hw = Math.max(1, bw >> 1);
    const hh = Math.max(1, bh >> 1);
    rts.push(
      createRenderTarget(gl, hw, hh),
      createRenderTarget(gl, Math.max(1, bw >> 2), Math.max(1, bh >> 2)),
      createRenderTarget(gl, hw, hh),
    );
    return rts as TargetTriple;
  } catch (err) {
    for (const rt of rts) destroyRenderTarget(gl, rt);
    throw err;
  }
}

export function allocateBloomTargetsSafely(
  gl: WebGL2RenderingContext,
  bw: number,
  bh: number,
): TargetTriple | null {
  try {
    return allocateBloomTargets(gl, bw, bh);
  } catch {
    return null;
  }
}

export function resizeBloomTargets(
  gl: WebGL2RenderingContext,
  targets: TargetTriple,
  bw: number,
  bh: number,
): void {
  const hw = Math.max(1, bw >> 1);
  const hh = Math.max(1, bh >> 1);
  resizeRenderTarget(gl, targets[0], hw, hh);
  resizeRenderTarget(gl, targets[1], Math.max(1, bw >> 2), Math.max(1, bh >> 2));
  resizeRenderTarget(gl, targets[2], hw, hh);
}

export function destroyBloomTargets(gl: WebGL2RenderingContext, targets: TargetTriple): void {
  for (const t of targets) destroyRenderTarget(gl, t);
}

/** One impact can arrive as KO, FX and sound cues. Opposing measured throws keep independent fronts. */
export function findSameFrameShockwave(
  active: Uint8Array,
  slots: Float32Array,
  wx: number,
  wy: number,
  axisX: number,
  axisY: number,
): number {
  const x = Math.fround(wx);
  const y = Math.fround(wy);
  for (let i = 0; i < MAX_SHOCKWAVES; i++) {
    const o = i * SHOCKWAVE_STRIDE;
    if (!active[i] || slots[o + 2] !== 0 || slots[o] !== x || slots[o + 1] !== y) continue;
    const dx = slots[o + 8]!;
    const dy = slots[o + 9]!;
    if ((axisX === 0 && axisY === 0) || (dx === 0 && dy === 0) || dx * axisX + dy * axisY > 0.995) {
      return i;
    }
  }
  return -1;
}

export function packShockwavesIntoUniforms(
  t: WorldToUvTransform,
  swActive: Uint8Array,
  swSlots: Float32Array,
  swRimGlow: Float32Array,
  shockwaveData: Float32Array,
  shockwaveParams: Float32Array,
): number {
  let n = 0;
  for (let i = 0; i < MAX_SHOCKWAVES; i++) {
    if (swActive[i] === 0) continue;
    const o = i * SHOCKWAVE_STRIDE;
    const p = Math.min(1, (swSlots[o + 2] ?? 0) / Math.max(0.01, swSlots[o + 3] ?? 0.35));
    const fade = (1 - p) * (1 - p);
    const b = n * 4;
    const r0 = swSlots[o + 4] ?? 0.018;
    shockwaveData[b] = (t.originX + (swSlots[o] ?? 0) * t.scale) / t.cssWidth;
    shockwaveData[b + 1] = 1 - (t.originY + (swSlots[o + 1] ?? 0) * t.scale) / t.cssHeight;
    shockwaveData[b + 2] = r0 + ((swSlots[o + 5] ?? 0.34) - r0) * (1 - fade);
    shockwaveData[b + 3] = (swSlots[o + 6] ?? 0.028) * fade;
    shockwaveParams[b] = (swSlots[o + 7] ?? 0.045) * (0.85 + 0.5 * p);
    shockwaveParams[b + 1] = (swRimGlow[i] ?? 0.55) * fade;
    const dx = swSlots[o + 8]!;
    const dy = swSlots[o + 9]!;
    shockwaveParams[b + 2] = dx;
    // World y grows downward. A point-only burst lifts the material upward in UV space.
    shockwaveParams[b + 3] = dx === 0 && dy === 0 ? 1 : -dy;
    n += 1;
  }
  return n;
}

export function uploadCompositeTintAndVignette(
  gl: WebGL2RenderingContext,
  locs: Record<string, WebGLUniformLocation | null>,
  ambientTint: Float32Array,
  themeTint: string | null,
  enableVignette: boolean,
  vignetteColor: string,
  colorScratch: Float32Array,
): void {
  let [r = 1, g = 1, b = 1, a = 0] = ambientTint;
  if (themeTint && a < 0.08) {
    parseCssColorInto(themeTint, colorScratch, 1, 1, 1);
    [r = 1, g = 1, b = 1] = colorScratch;
    a = 0.07;
  }
  gl.uniform4f(locs.uLightTint ?? null, r, g, b, a);
  if (enableVignette) {
    parseCssColorInto(vignetteColor, colorScratch, 0.09, 0.08, 0.07);
    const [vr = 0.09, vg = 0.08, vb = 0.07] = colorScratch;
    gl.uniform4f(locs.uVignette ?? null, vr, vg, vb, 0.24);
  } else {
    gl.uniform4f(locs.uVignette ?? null, 0, 0, 0, 0);
  }
}
