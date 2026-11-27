import type { ArenaRenderer } from './arena/types.js';
import { CanvasArenaRenderer } from './arenaRenderer.js';
import { detectHardwareQualityTier } from './graphicsSettings.js';
import type { GraphicsQualityTier } from './graphicsSettings.js';
import { probeWebGL2Support } from './webgl/glContext.js';
import { HybridWebGL2ArenaRenderer } from './webgl/hybridWebglRenderer.js';

export interface CreateArenaRendererOptions {
  readonly initialTier?: GraphicsQualityTier;
  readonly forceBackend?: 'auto' | 'webgl2' | '2d';
  readonly createScratchCanvas?: () => HTMLCanvasElement;
}

function createScratchOffscreenCanvas(
  createScratchCanvas?: () => HTMLCanvasElement,
): HTMLCanvasElement | null {
  try {
    if (createScratchCanvas) {
      return createScratchCanvas();
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      return document.createElement('canvas');
    }
  } catch {
    return null;
  }
  return null;
}

function canAcquire2dSceneContext(canvas: HTMLCanvasElement): boolean {
  if (typeof canvas.getContext !== 'function') {
    return false;
  }
  try {
    const ctx = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d');
    if (!ctx || typeof ctx !== 'object') {
      return false;
    }
    return (
      typeof ctx.save === 'function' &&
      typeof ctx.scale === 'function' &&
      typeof ctx.fillRect === 'function'
    );
  } catch {
    return false;
  }
}

/**
 * Hardware-tier-gated ArenaRenderer factory.
 *
 * CRITICAL HTML CANVAS INVARIANT:
 * Calling `canvas.getContext('webgl2')` permanently prevents `canvas.getContext('2d')` on that
 * element. Therefore this factory:
 * 1. Returns `new CanvasArenaRenderer(canvas)` immediately on `'medium'`/`'low'` tiers (or `'2d'`
 *    override) without ever calling `canvas.getContext('webgl2')`.
 * 2. Probes BOTH an offscreen 2D scene canvas and a disposable WebGL2 scratch canvas (releasing
 *    the probe via `WEBGL_lose_context`) before ever touching `canvas.getContext('webgl2')`.
 * 3. Falls back cleanly to `new CanvasArenaRenderer(canvas)` if any probe or WebGL2 init fails.
 */
export function createArenaRenderer(
  canvas: HTMLCanvasElement,
  options?: CreateArenaRendererOptions,
): ArenaRenderer {
  const forceBackend = options?.forceBackend ?? 'auto';
  const tier = options?.initialTier ?? detectHardwareQualityTier();

  if (forceBackend !== 'webgl2' && (forceBackend === '2d' || tier !== 'high')) {
    return new CanvasArenaRenderer(canvas);
  }

  const sceneCanvas = createScratchOffscreenCanvas(options?.createScratchCanvas);
  if (!sceneCanvas || !canAcquire2dSceneContext(sceneCanvas)) {
    if (sceneCanvas) {
      sceneCanvas.width = 0;
      sceneCanvas.height = 0;
    }
    return new CanvasArenaRenderer(canvas);
  }

  if (!probeWebGL2Support(options?.createScratchCanvas)) {
    sceneCanvas.width = 0;
    sceneCanvas.height = 0;
    return new CanvasArenaRenderer(canvas);
  }

  try {
    return new HybridWebGL2ArenaRenderer(canvas, { sceneCanvas, ownsSceneCanvas: true });
  } catch {
    sceneCanvas.width = 0;
    sceneCanvas.height = 0;
    return new CanvasArenaRenderer(canvas);
  }
}
