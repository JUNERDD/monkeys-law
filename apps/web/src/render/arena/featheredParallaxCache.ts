import type { MapId } from '@monkeys-law/shared';
import { getImageDimensions } from '../arenaTheme.js';
import type { RenderImageSource } from '../arenaTheme.js';
import { STAGE_PARALLAX_BY_ID } from '../assetCatalogPaths.js';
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
  registerPanoramaCacheCleaner,
  releaseOffscreenSurface,
} from './beltScrollRoadCache.js';

export const MAX_FEATHERED_PARALLAX_CACHE = 2;

interface CachedFeatheredParallax {
  readonly surface: CanvasImageSource;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly bakedWidth: number;
  readonly bakedHeight: number;
  readonly vramId: string;
  readonly ownerCtxRef: WeakRef<CanvasRenderingContext2D> | null;
}

const featheredParallaxCache = new Map<string, CachedFeatheredParallax>();

function releaseParallaxEntry(entry: CachedFeatheredParallax): void {
  unregisterVramSurface(entry.ownerCtxRef?.deref(), entry.vramId);
  releaseOffscreenSurface(entry.surface);
}

export function clearFeatheredParallaxCache(): void {
  for (const entry of featheredParallaxCache.values()) {
    releaseParallaxEntry(entry);
  }
  featheredParallaxCache.clear();
}

export function getFeatheredParallaxCacheSize(): number {
  return featheredParallaxCache.size;
}

registerPanoramaCacheCleaner(clearFeatheredParallaxCache);

export function resolveParallaxCacheKey(mapId: MapId): string {
  return STAGE_PARALLAX_BY_ID[mapId] ?? mapId;
}

/**
 * Bakes a bottom-feathered OffscreenCanvas copy of a PvP `parallax-*.webp` strip once per asset
 * path (string-keyed LRU-2) so its bottom edge dissolves smoothly into the distant sky without
 * duplicate baking or retained `HTMLImageElement`/`ImageBitmap` key references.
 */
export function getFeatheredParallaxMid(
  ctx: CanvasRenderingContext2D,
  mapId: MapId,
  midImg: RenderImageSource,
): CanvasImageSource {
  const dims = getImageDimensions(midImg);
  if (dims.width <= 0 || dims.height <= 0) return midImg;

  const cacheKey = resolveParallaxCacheKey(mapId);
  const targetDims = isMobileVramEnvironment()
    ? clampOffscreenDimensions(dims.width, dims.height)
    : { width: dims.width, height: dims.height, clamped: false };

  const existing = featheredParallaxCache.get(cacheKey);
  if (
    existing &&
    existing.sourceWidth === dims.width &&
    existing.sourceHeight === dims.height &&
    existing.bakedWidth === targetDims.width &&
    existing.bakedHeight === targetDims.height
  ) {
    featheredParallaxCache.delete(cacheKey);
    featheredParallaxCache.set(cacheKey, existing);
    touchVramSurface(existing.ownerCtxRef?.deref() ?? ctx, existing.vramId);
    return existing.surface;
  }
  if (existing) {
    featheredParallaxCache.delete(cacheKey);
    releaseParallaxEntry(existing);
  }

  const off = createOffscreen2d(targetDims.width, targetDims.height);
  if (
    !off ||
    typeof off.ctx.drawImage !== 'function' ||
    typeof off.ctx.createLinearGradient !== 'function'
  ) {
    releaseOffscreenSurface(off?.surface);
    return midImg;
  }

  off.ctx.drawImage(midImg, 0, 0, targetDims.width, targetDims.height);
  off.ctx.save();
  off.ctx.globalCompositeOperation = 'destination-in';
  const fade = off.ctx.createLinearGradient(0, targetDims.height * 0.66, 0, targetDims.height);
  fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
  fade.addColorStop(0.75, 'rgba(0, 0, 0, 0.45)');
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  off.ctx.fillStyle = fade;
  off.ctx.fillRect(0, 0, targetDims.width, targetDims.height);
  off.ctx.restore();

  while (featheredParallaxCache.size >= MAX_FEATHERED_PARALLAX_CACHE) {
    const oldest = featheredParallaxCache.entries().next().value as
      | [string, CachedFeatheredParallax]
      | undefined;
    if (!oldest) break;
    featheredParallaxCache.delete(oldest[0]);
    releaseParallaxEntry(oldest[1]);
  }

  const vramId = `parallax:feathered:${cacheKey}`;
  const entry: CachedFeatheredParallax = {
    surface: off.surface,
    sourceWidth: dims.width,
    sourceHeight: dims.height,
    bakedWidth: targetDims.width,
    bakedHeight: targetDims.height,
    vramId,
    ownerCtxRef: typeof ctx === 'object' && ctx !== null ? new WeakRef(ctx) : null,
  };
  featheredParallaxCache.set(cacheKey, entry);
  registerVramSurface(ctx, {
    id: vramId,
    surface: off.surface,
    bytes: computeSurfaceBytes(targetDims.width, targetDims.height),
    onEvict: () => {
      if (featheredParallaxCache.get(cacheKey) === entry) {
        featheredParallaxCache.delete(cacheKey);
      }
    },
  });
  return off.surface;
}
