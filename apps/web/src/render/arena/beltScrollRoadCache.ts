import type { MapVisualTheme } from '../arenaTheme.js';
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

const BELT_ROAD_VRAM_ID = 'belt:road-tiles';
const groundTileCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedRoadTilePair>();
const extraCacheCleaners = new Set<(ctx: CanvasRenderingContext2D) => void>();

export function registerPanoramaCacheCleaner(fn: (ctx: CanvasRenderingContext2D) => void): void {
  extraCacheCleaners.add(fn);
}

export function clearBeltScrollRoadCache(ctx: CanvasRenderingContext2D): void {
  const existing = groundTileCacheByCtx.get(ctx);
  if (existing) {
    unregisterVramSurface(ctx, BELT_ROAD_VRAM_ID);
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
  const mobile = isMobileVramEnvironment();
  const key = `${biome.variant}:${hKey}:${laneKey}@${bakeScale}:${mobile ? 'm' : 'd'}`;
  const existing = groundTileCacheByCtx.get(ctx);
  if (existing && existing.key === key) {
    touchVramSurface(ctx, BELT_ROAD_VRAM_ID);
    return existing;
  }

  const rawW = Math.round(BELT_ROAD_TILE_W * bakeScale);
  const rawH = Math.round(hKey * bakeScale);
  const dims = mobile
    ? clampOffscreenDimensions(rawW, rawH)
    : { width: rawW, height: rawH, clamped: false };
  const offA = createOffscreen2d(dims.width, dims.height);
  const offB = createOffscreen2d(dims.width, dims.height);
  if (!offA || !offB) {
    releaseOffscreenSurface(offA?.surface);
    releaseOffscreenSurface(offB?.surface);
    return null;
  }

  const sx = dims.clamped ? dims.width / BELT_ROAD_TILE_W : bakeScale;
  const sy = dims.clamped ? dims.height / hKey : bakeScale;

  offA.ctx.save();
  if (sx !== 1 || sy !== 1) offA.ctx.scale(sx, sy);
  paintMatteGroundFieldTile(offA.ctx, BELT_ROAD_TILE_W, hKey, laneKey, biome, 0);
  offA.ctx.restore();

  offB.ctx.save();
  if (sx !== 1 || sy !== 1) offB.ctx.scale(sx, sy);
  paintMatteGroundFieldTile(offB.ctx, BELT_ROAD_TILE_W, hKey, laneKey, biome, 1);
  offB.ctx.restore();

  if (existing) {
    unregisterVramSurface(ctx, BELT_ROAD_VRAM_ID);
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
  registerVramSurface(ctx, {
    id: BELT_ROAD_VRAM_ID,
    surface: [offA.surface, offB.surface],
    bytes: computeSurfaceBytes(dims.width, dims.height) * 2,
    onEvict: () => {
      if (groundTileCacheByCtx.get(ctx) === baked) {
        groundTileCacheByCtx.delete(ctx);
      }
    },
  });
  return baked;
}
