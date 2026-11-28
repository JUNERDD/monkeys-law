import {
  clampOffscreenDimensions,
  computeSurfaceBytes,
  isMobileVramEnvironment,
  registerVramSurface,
  touchVramSurface,
  unregisterVramSurface,
} from '../vramBudget.js';
import {
  createOffscreen2d,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';
import { paintStationarySkyVista } from './beltBiomeSkyPainters.js';

interface CachedSkyVista {
  readonly key: string;
  readonly surface: CanvasImageSource;
  readonly logicalW: number;
  readonly logicalH: number;
}

const BELT_SKY_VRAM_ID = 'belt:sky-vista';
const skyVistaCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedSkyVista>();

export function clearBeltSkyVistaCache(ctx: CanvasRenderingContext2D): void {
  const entry = skyVistaCacheByCtx.get(ctx);
  if (!entry) return;
  unregisterVramSurface(ctx, BELT_SKY_VRAM_ID);
  releaseOffscreenSurface(entry.surface);
  skyVistaCacheByCtx.delete(ctx);
}

/**
 * Returns a HiDPI pre-baked stationary (`0.0x` scroll) sky + distant horizon vista surface.
 * Zero horizontal scrolling and zero vertical stretching during player movement.
 */
export function getOrBakeBeltSkyVista(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  width: number,
  skyH: number,
  bakeScale: number,
): CachedSkyVista | null {
  const wKey = Math.max(320, Math.ceil(width / 32) * 32);
  const hKey = Math.max(128, Math.ceil(skyH / 16) * 16);
  const mobile = isMobileVramEnvironment();
  const key = `${b.variant}:${wKey}x${hKey}@${bakeScale}:${mobile ? 'm' : 'd'}`;
  const existing = skyVistaCacheByCtx.get(ctx);
  if (existing && existing.key === key) {
    touchVramSurface(ctx, BELT_SKY_VRAM_ID);
    return existing;
  }

  const rawW = Math.max(1, Math.round(wKey * bakeScale));
  const rawH = Math.max(1, Math.round(hKey * bakeScale));
  const dims = mobile
    ? clampOffscreenDimensions(rawW, rawH)
    : { width: rawW, height: rawH, clamped: false };
  const off = createOffscreen2d(dims.width, dims.height);
  if (!off) return null;

  off.ctx.save();
  if (dims.clamped) {
    off.ctx.scale(dims.width / wKey, dims.height / hKey);
  } else if (bakeScale !== 1) {
    off.ctx.scale(bakeScale, bakeScale);
  }
  paintStationarySkyVista(off.ctx, wKey, hKey, b);
  off.ctx.restore();

  if (existing) {
    unregisterVramSurface(ctx, BELT_SKY_VRAM_ID);
    releaseOffscreenSurface(existing.surface);
  }
  const baked: CachedSkyVista = {
    key,
    surface: off.surface,
    logicalW: wKey,
    logicalH: hKey,
  };
  skyVistaCacheByCtx.set(ctx, baked);
  registerVramSurface(ctx, {
    id: BELT_SKY_VRAM_ID,
    surface: off.surface,
    bytes: computeSurfaceBytes(dims.width, dims.height),
    onEvict: () => {
      if (skyVistaCacheByCtx.get(ctx) === baked) {
        skyVistaCacheByCtx.delete(ctx);
      }
    },
  });
  return baked;
}
