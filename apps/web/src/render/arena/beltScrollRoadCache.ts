import type { MapVisualTheme } from '../arenaTheme.js';
import {
  createOffscreen2d,
  hashUnit,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  resolveBeltBiome,
  type BeltBiomeId,
  type BeltBiomeSpec,
  type Offscreen2dSurface,
} from './beltBiomePalettes.js';
import { paintMatteGroundFieldTile } from './beltRoadPainters.js';
import type { ResolvedGraphicsProfile } from './types.js';

export {
  createOffscreen2d,
  hashUnit,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  resolveBeltBiome,
  type BeltBiomeId,
  type BeltBiomeSpec,
  type Offscreen2dSurface,
};

export const BELT_ROAD_TILE_W = 1024;

export interface CachedRoadTilePair {
  readonly key: string;
  readonly chunkA: CanvasImageSource;
  readonly chunkB: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

const groundTileCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedRoadTilePair>();
const extraCacheCleaners = new Set<(ctx: CanvasRenderingContext2D) => void>();

export function registerPanoramaCacheCleaner(fn: (ctx: CanvasRenderingContext2D) => void): void {
  extraCacheCleaners.add(fn);
}

export function clearBeltScrollRoadCache(ctx: CanvasRenderingContext2D): void {
  const existing = groundTileCacheByCtx.get(ctx);
  if (existing) {
    releaseOffscreenSurface(existing.chunkA);
    releaseOffscreenSurface(existing.chunkB);
    groundTileCacheByCtx.delete(ctx);
  }
  for (const cleaner of extraCacheCleaners) {
    cleaner(ctx);
  }
}

export function getOrBakeRoadTileSurface(
  ctx: CanvasRenderingContext2D,
  theme: MapVisualTheme,
  totalH: number,
  biomeTheme?: string,
  laneSpan = 280,
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): CachedRoadTilePair | null {
  const biome = resolveBeltBiome(theme.themeStyle, biomeTheme);
  const hKey = Math.max(160, Math.min(480, Math.round(totalH / 16) * 16));
  const laneKey = Math.max(96, Math.min(384, Math.round(laneSpan / 16) * 16));
  const bakeScale = quantizeBeltBakeScale(dpr, profile);
  const key = `${biome.variant}:${hKey}:${laneKey}@${bakeScale}`;
  const existing = groundTileCacheByCtx.get(ctx);
  if (existing && existing.key === key) return existing;

  const pxW = Math.round(BELT_ROAD_TILE_W * bakeScale);
  const pxH = Math.round(hKey * bakeScale);
  const offA = createOffscreen2d(pxW, pxH);
  const offB = createOffscreen2d(pxW, pxH);
  if (!offA || !offB) {
    releaseOffscreenSurface(offA?.surface);
    releaseOffscreenSurface(offB?.surface);
    return null;
  }

  offA.ctx.save();
  if (bakeScale !== 1) offA.ctx.scale(bakeScale, bakeScale);
  paintMatteGroundFieldTile(offA.ctx, BELT_ROAD_TILE_W, hKey, laneKey, biome, 0);
  offA.ctx.restore();

  offB.ctx.save();
  if (bakeScale !== 1) offB.ctx.scale(bakeScale, bakeScale);
  paintMatteGroundFieldTile(offB.ctx, BELT_ROAD_TILE_W, hKey, laneKey, biome, 1);
  offB.ctx.restore();

  if (existing) {
    releaseOffscreenSurface(existing.chunkA);
    releaseOffscreenSurface(existing.chunkB);
  }
  const baked: CachedRoadTilePair = {
    key,
    chunkA: offA.surface,
    chunkB: offB.surface,
    width: BELT_ROAD_TILE_W,
    height: hKey,
  };
  groundTileCacheByCtx.set(ctx, baked);
  return baked;
}
