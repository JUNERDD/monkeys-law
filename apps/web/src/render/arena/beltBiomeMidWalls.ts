import {
  createOffscreen2d,
  fillStrokeClosed,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';
import { paintAbyssMidWall, paintCitadelMidWall } from './beltMidWallsArcane.js';
import { paintBambooMidWall, paintSunspireMidWall } from './beltMidWallsExpansion.js';
import { paintHarborMidWall, paintObsidianMidWall } from './beltMidWallsExpansionDark.js';
import { paintArcadeMidWall, paintFoundryMidWall } from './beltMidWallsIndustrial.js';
import {
  BELT_WALL_H,
  BELT_WALL_STRIP_W,
  paintRampartsMidWall,
  paintRiverMidWall,
} from './beltMidWallsOutdoor.js';
import { paintCanopyMidWall, paintGlacierMidWall } from './beltMidWallsWilds.js';

export const BELT_PANORAMA_STRIP_W = BELT_WALL_STRIP_W;
export const BELT_PANORAMA_MID_H = BELT_WALL_H;
export { fillStrokeClosed };

export interface CachedMidWallPair {
  readonly key: string;
  readonly chunkA: CanvasImageSource;
  readonly chunkB: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

const midWallCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedMidWallPair>();

export function clearBeltMidWallCache(ctx: CanvasRenderingContext2D): void {
  const entry = midWallCacheByCtx.get(ctx);
  if (!entry) return;
  releaseOffscreenSurface(entry.chunkA);
  releaseOffscreenSurface(entry.chunkB);
  midWallCacheByCtx.delete(ctx);
}

export function paintBeltBiomeMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1 = 0,
): void {
  switch (b.id) {
    case 'river':
      paintRiverMidWall(ctx, b, variant);
      return;
    case 'canopy':
      paintCanopyMidWall(ctx, b, variant);
      return;
    case 'glacier':
      paintGlacierMidWall(ctx, b, variant);
      return;
    case 'foundry':
      paintFoundryMidWall(ctx, b, variant);
      return;
    case 'arcade':
      paintArcadeMidWall(ctx, b, variant);
      return;
    case 'abyss':
      paintAbyssMidWall(ctx, b, variant);
      return;
    case 'citadel':
      paintCitadelMidWall(ctx, b, variant);
      return;
    case 'sunspire':
      paintSunspireMidWall(ctx, b, variant);
      return;
    case 'bamboo':
      paintBambooMidWall(ctx, b, variant);
      return;
    case 'harbor':
      paintHarborMidWall(ctx, b, variant);
      return;
    case 'obsidian':
      paintObsidianMidWall(ctx, b, variant);
      return;
    default:
      paintRampartsMidWall(ctx, b, variant);
      return;
  }
}

/**
 * Returns alternating A/B HiDPI pre-baked `1024px` world-locked mid-wall surfaces for the biome.
 */
export function getOrBakeBeltMidWallPair(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  bakeScale: number,
): CachedMidWallPair | null {
  const key = `${b.variant}@${bakeScale}`;
  const existing = midWallCacheByCtx.get(ctx);
  if (existing && existing.key === key) return existing;

  const pxW = Math.round(BELT_PANORAMA_STRIP_W * bakeScale);
  const pxH = Math.round(BELT_PANORAMA_MID_H * bakeScale);
  const offA = createOffscreen2d(pxW, pxH);
  const offB = createOffscreen2d(pxW, pxH);
  if (!offA || !offB) {
    releaseOffscreenSurface(offA?.surface);
    releaseOffscreenSurface(offB?.surface);
    return null;
  }

  offA.ctx.save();
  if (bakeScale !== 1) offA.ctx.scale(bakeScale, bakeScale);
  paintBeltBiomeMidWall(offA.ctx, b, 0);
  offA.ctx.restore();

  offB.ctx.save();
  if (bakeScale !== 1) offB.ctx.scale(bakeScale, bakeScale);
  paintBeltBiomeMidWall(offB.ctx, b, 1);
  offB.ctx.restore();

  clearBeltMidWallCache(ctx);
  const pair: CachedMidWallPair = {
    key,
    chunkA: offA.surface,
    chunkB: offB.surface,
    width: BELT_PANORAMA_STRIP_W,
    height: BELT_PANORAMA_MID_H,
  };
  midWallCacheByCtx.set(ctx, pair);
  return pair;
}
