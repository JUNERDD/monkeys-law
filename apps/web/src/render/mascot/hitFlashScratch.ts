import { clamp } from '@monkeys-law/shared';

export const HIT_FLASH_SCRATCH_SIZE = 160;
export const DEFAULT_HIT_FLASH_COLOR = '#FFFDF5';

export type HitFlashScratchSurface = OffscreenCanvas | HTMLCanvasElement;

interface ScratchEntry {
  readonly surface: HitFlashScratchSurface;
  readonly ctx: CanvasRenderingContext2D;
}

const SCRATCH_METHODS =
  'save,restore,translate,scale,clearRect,fillRect,beginPath,arc,fill,stroke'.split(',');

let cachedScratch: ScratchEntry | null = null;
let cachedEnvToken: unknown = undefined;
let silhouetteSource: CanvasRenderingContext2D | null = null;

function resolveScratchEnvToken(): unknown {
  if (typeof OffscreenCanvas !== 'undefined') return OffscreenCanvas;
  return typeof document !== 'undefined' && typeof document.createElement === 'function'
    ? document
    : null;
}

function isCapableScratchCtx(ctx: unknown): ctx is CanvasRenderingContext2D {
  if (!ctx || typeof ctx !== 'object') return false;
  const c = ctx as Record<string, unknown>;
  return (
    'globalCompositeOperation' in c && SCRATCH_METHODS.every((m) => typeof c[m] === 'function')
  );
}

function acquireHitFlashScratch(): ScratchEntry | null {
  const envToken = resolveScratchEnvToken();
  if (envToken === null) {
    if (cachedScratch) clearHitFlashScratch();
    return null;
  }
  if (cachedEnvToken === envToken) return cachedScratch;
  if (cachedScratch) clearHitFlashScratch();
  cachedEnvToken = envToken;

  try {
    const surface: HitFlashScratchSurface | null =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(HIT_FLASH_SCRATCH_SIZE, HIT_FLASH_SCRATCH_SIZE)
        : typeof document !== 'undefined' && typeof document.createElement === 'function'
          ? Object.assign(document.createElement('canvas'), {
              width: HIT_FLASH_SCRATCH_SIZE,
              height: HIT_FLASH_SCRATCH_SIZE,
            })
          : null;
    const ctx = surface?.getContext('2d');
    if (surface && isCapableScratchCtx(ctx)) {
      cachedScratch = { surface, ctx };
      return cachedScratch;
    }
  } catch {
    // Fall through cleanly to null
  }
  return (cachedScratch = null);
}

export function getHitFlashSource(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D | null {
  return cachedScratch?.ctx === ctx ? silhouetteSource : null;
}

export function clearHitFlashScratch(): void {
  if (cachedScratch) {
    cachedScratch.surface.width = 0;
    cachedScratch.surface.height = 0;
    cachedScratch = null;
  }
  cachedEnvToken = undefined;
}

/**
 * Renders an actor/echo callback into a reusable `160x160` scratch surface, masks it to a solid
 * `#FFFDF5` silhouette with `source-in`, and blits onto `ctx` at `alpha`. Returns `false` when no
 * capable offscreen 2D surface is available so callers can fall back to vector overlays.
 */
export function drawExactSilhouetteHitFlash(
  ctx: CanvasRenderingContext2D,
  radius: number,
  alpha: number,
  renderActor: (scratchCtx: CanvasRenderingContext2D) => void,
  flashColor = DEFAULT_HIT_FLASH_COLOR,
): boolean {
  const scratch = acquireHitFlashScratch();
  if (!scratch) return false;

  const { surface, ctx: sctx } = scratch;
  const safeRadius = Math.max(8, Number.isFinite(radius) ? radius : 22);
  const extentMult = safeRadius > 34 ? 2.95 : 2.15;
  const fitScale = Math.min(
    1,
    (HIT_FLASH_SCRATCH_SIZE * 0.5 - 2) / Math.max(36, safeRadius * extentMult),
  );
  const halfCanvas = HIT_FLASH_SCRATCH_SIZE * 0.5;
  const prevAlpha = ctx.globalAlpha;

  try {
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, HIT_FLASH_SCRATCH_SIZE, HIT_FLASH_SCRATCH_SIZE);

    sctx.save();
    try {
      sctx.translate(halfCanvas, halfCanvas);
      if (fitScale !== 1) sctx.scale(fitScale, fitScale);
      silhouetteSource = ctx;
      renderActor(sctx);
    } finally {
      silhouetteSource = null;
      sctx.restore();
    }

    sctx.save();
    try {
      sctx.globalCompositeOperation = 'source-in';
      sctx.globalAlpha = 1;
      sctx.fillStyle = flashColor;
      sctx.fillRect(0, 0, HIT_FLASH_SCRATCH_SIZE, HIT_FLASH_SCRATCH_SIZE);
    } finally {
      sctx.restore();
    }
    sctx.globalCompositeOperation = 'source-over';

    const destSize = HIT_FLASH_SCRATCH_SIZE / fitScale;
    const halfDest = destSize * 0.5;
    ctx.globalAlpha = prevAlpha * clamp(alpha, 0, 1);
    ctx.drawImage(surface, -halfDest, -halfDest, destSize, destSize);
    ctx.globalAlpha = prevAlpha;
    return true;
  } catch {
    ctx.globalAlpha = prevAlpha;
    try {
      sctx.globalCompositeOperation = 'source-over';
      sctx.globalAlpha = 1;
    } catch {
      // Ignore cleanup errors on mock contexts
    }
    clearHitFlashScratch();
    return false;
  }
}
