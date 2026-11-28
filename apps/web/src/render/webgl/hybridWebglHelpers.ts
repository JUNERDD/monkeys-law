import { prefersReducedMotion } from '../attractMode.js';
import type { ServerSnapshot } from '@monkeys-law/shared';
import type { ResolvedGraphicsProfile } from '../arena/types.js';
import type { CanvasArenaRenderer } from '../arenaRenderer.js';
import { resolveMapTheme } from '../arenaTheme.js';
import { SceneTextureUploader } from './glContext.js';
import { GlInstancedBatch } from './glInstancedBatch.js';
import { GlPostProcessPipeline } from './glPostProcess.js';
import type { CompositePassOptions } from './glPostProcess.js';
import type { WorldToUvTransform } from './glSceneExtract.js';

export interface HybridGpuSubsystems {
  readonly sceneUploader: SceneTextureUploader;
  readonly instancedBatch: GlInstancedBatch;
  readonly postProcess: GlPostProcessPipeline;
}

export function createHybridGpuSubsystems(
  gl: WebGL2RenderingContext,
  backingWidth: number,
  backingHeight: number,
): HybridGpuSubsystems {
  let sceneUploader: SceneTextureUploader | null = null;
  let instancedBatch: GlInstancedBatch | null = null;
  try {
    sceneUploader = new SceneTextureUploader(gl);
    instancedBatch = new GlInstancedBatch(gl);
    const postProcess = new GlPostProcessPipeline(gl, backingWidth, backingHeight);
    return { sceneUploader, instancedBatch, postProcess };
  } catch (err) {
    instancedBatch?.dispose(gl);
    sceneUploader?.dispose(gl);
    throw err;
  }
}

export interface HybridSceneCanvasChoice {
  readonly sceneCanvas: HTMLCanvasElement;
  readonly ownsSceneCanvas: boolean;
}

export interface MutableCompositePassOptions {
  sceneTexture: WebGLTexture;
  readonly instancedBatch: CompositePassOptions['instancedBatch'];
  readonly transform: WorldToUvTransform;
  backingWidth: number;
  backingHeight: number;
  enableVignette: boolean;
  enableDistortion?: boolean;
  vignetteColor: string;
  themeTint: string | null;
}

export function resolveHybridSceneCanvas(options?: {
  readonly sceneCanvas?: HTMLCanvasElement;
  readonly createScratchCanvas?: () => HTMLCanvasElement;
  readonly ownsSceneCanvas?: boolean;
}): HybridSceneCanvasChoice {
  const ownsSceneCanvas = options?.ownsSceneCanvas ?? options?.sceneCanvas === undefined;
  const offscreen =
    options?.sceneCanvas ??
    options?.createScratchCanvas?.() ??
    (typeof document !== 'undefined' ? document.createElement?.('canvas') : null);
  if (!offscreen) throw new Error('Cannot create offscreen 2D scene canvas');
  return { sceneCanvas: offscreen, ownsSceneCanvas };
}

export function syncHybridBackingDimensions(
  displayCanvas: HTMLCanvasElement,
  sceneCanvas: HTMLCanvasElement,
): void {
  const w = Math.max(1, sceneCanvas.width);
  const h = Math.max(1, sceneCanvas.height);
  if (displayCanvas.width !== w) displayCanvas.width = w;
  if (displayCanvas.height !== h) displayCanvas.height = h;
}

export function readCanvasRectOffset(
  sceneCanvas: HTMLCanvasElement,
  outOffset: { left: number; top: number },
): { readonly left: number; readonly top: number } {
  const r = sceneCanvas.getBoundingClientRect?.();
  outOffset.left = r ? r.left : 0;
  outOffset.top = r ? r.top : 0;
  return outOffset;
}

export function updateHybridWorldToUvTransform(
  sceneRenderer: CanvasArenaRenderer,
  sceneCanvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  scratchOffset: { left: number; top: number },
  outTransform: WorldToUvTransform,
): void {
  const sr = readCanvasRectOffset(sceneCanvas, scratchOffset);
  const p0 = sceneRenderer.worldToScreen(0, 0);
  const p1 = sceneRenderer.worldToScreen(1, 0);
  outTransform.originX = p0.x - sr.left;
  outTransform.originY = p0.y - sr.top;
  outTransform.scale = Math.max(0.05, p1.x - p0.x);
  outTransform.cssWidth = cssWidth;
  outTransform.cssHeight = cssHeight;
}

export function populateHybridCompositeOptions(
  opts: MutableCompositePassOptions,
  sceneTexture: WebGLTexture,
  backingWidth: number,
  backingHeight: number,
  profile: ResolvedGraphicsProfile,
  frame: ServerSnapshot | null,
): void {
  opts.sceneTexture = sceneTexture;
  opts.backingWidth = backingWidth;
  opts.backingHeight = backingHeight;
  opts.enableVignette = profile.enableBackdropVignette;
  opts.enableDistortion = profile.enableScreenShake && !prefersReducedMotion();
  opts.vignetteColor = resolveMapTheme(frame?.arena.mapId).vignetteEdge;
  opts.themeTint = frame?.arena.themeTint ?? null;
}
