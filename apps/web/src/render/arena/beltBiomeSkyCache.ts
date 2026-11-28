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
  readonly vramId: string;
  readonly surface: CanvasImageSource;
  readonly surfaceW: number;
  readonly surfaceH: number;
  readonly logicalW: number;
  readonly logicalH: number;
}

const BELT_SKY_VRAM_PREFIX = 'belt:sky-vista:';
const MAX_SKY_VISTA_LRU_DESKTOP = 4;
const MAX_SKY_VISTA_LRU_MOBILE = 2;
const skyVistaCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<string, CachedSkyVista>>();

function evictSkyVistaEntry(
  ctx: CanvasRenderingContext2D,
  cache: Map<string, CachedSkyVista>,
  entry: CachedSkyVista,
): void {
  cache.delete(entry.key);
  unregisterVramSurface(ctx, entry.vramId);
  releaseOffscreenSurface(entry.surface);
}

export function clearBeltSkyVistaCache(ctx: CanvasRenderingContext2D): void {
  const cache = skyVistaCacheByCtx.get(ctx);
  if (!cache) return;
  for (const entry of Array.from(cache.values())) {
    evictSkyVistaEntry(ctx, cache, entry);
  }
  skyVistaCacheByCtx.delete(ctx);
}

/**
 * Returns a HiDPI pre-baked stationary (`0.0x` scroll) sky + distant horizon vista surface.
 * Uses coarse `128px` height buckets plus a multi-entry LRU so smooth cutscene camera zoom/pan
 * never thrashes or reallocates full-viewport `OffscreenCanvas` surfaces.
 */
export function getOrBakeBeltSkyVista(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  width: number,
  skyH: number,
  bakeScale: number,
): CachedSkyVista | null {
  const wKey = Math.max(320, Math.ceil(width / 64) * 64);
  const hKey = Math.max(192, Math.ceil(skyH / 128) * 128);
  const mobile = isMobileVramEnvironment();
  const key = `${b.variant}:${wKey}x${hKey}@${bakeScale}:${mobile ? 'm' : 'd'}`;
  let cache = skyVistaCacheByCtx.get(ctx);
  if (cache) {
    const existing = cache.get(key);
    if (existing) {
      // Promote to MRU tail
      cache.delete(key);
      cache.set(key, existing);
      touchVramSurface(ctx, existing.vramId);
      return existing;
    }
  } else {
    cache = new Map<string, CachedSkyVista>();
    skyVistaCacheByCtx.set(ctx, cache);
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

  const maxEntries = mobile ? MAX_SKY_VISTA_LRU_MOBILE : MAX_SKY_VISTA_LRU_DESKTOP;
  while (cache.size >= maxEntries) {
    const oldest = cache.values().next().value;
    if (!oldest) break;
    evictSkyVistaEntry(ctx, cache, oldest);
  }

  const vramId = `${BELT_SKY_VRAM_PREFIX}${key}`;
  const baked: CachedSkyVista = {
    key,
    vramId,
    surface: off.surface,
    surfaceW: dims.width,
    surfaceH: dims.height,
    logicalW: wKey,
    logicalH: hKey,
  };
  cache.set(key, baked);
  registerVramSurface(ctx, {
    id: vramId,
    surface: off.surface,
    bytes: computeSurfaceBytes(dims.width, dims.height),
    onEvict: () => {
      const current = skyVistaCacheByCtx.get(ctx);
      if (current?.get(key) === baked) {
        current.delete(key);
        if (current.size === 0) skyVistaCacheByCtx.delete(ctx);
      }
    },
  });
  return baked;
}
