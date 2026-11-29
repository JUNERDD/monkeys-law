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
  fillStrokeClosed,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';
import { paintCourtyardWall } from './beltCourtyardWall.js';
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
import { paintSixBridgesMidWall } from './beltMidWallsSixBridges.js';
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

const BELT_MIDWALL_VRAM_ID = 'belt:mid-walls';
const midWallCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedMidWallPair>();

export function clearBeltMidWallCache(ctx: CanvasRenderingContext2D): void {
  const entry = midWallCacheByCtx.get(ctx);
  if (!entry) return;
  unregisterVramSurface(ctx, BELT_MIDWALL_VRAM_ID);
  releaseOffscreenSurface(entry.chunkA);
  releaseOffscreenSurface(entry.chunkB);
  midWallCacheByCtx.delete(ctx);
}

export function paintBeltBiomeMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1 = 0,
): void {
  // Dispatch bespoke biome variants before falling back to shared base biome IDs
  if (b.variant === 'six_bridges') {
    paintSixBridgesMidWall(ctx, b, variant);
    return;
  }

  if (b.variant === 'ramparts') {
    paintCourtyardWall(ctx, b, variant);
    return;
  }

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
  const mobile = isMobileVramEnvironment();
  const key = `${b.variant}@${bakeScale}:${mobile ? 'm' : 'd'}`;
  const existing = midWallCacheByCtx.get(ctx);
  if (existing && existing.key === key) {
    touchVramSurface(ctx, BELT_MIDWALL_VRAM_ID);
    return existing;
  }

  const rawW = Math.round(BELT_PANORAMA_STRIP_W * bakeScale);
  const rawH = Math.round(BELT_PANORAMA_MID_H * bakeScale);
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

  const sx = dims.clamped ? dims.width / BELT_PANORAMA_STRIP_W : bakeScale;
  const sy = dims.clamped ? dims.height / BELT_PANORAMA_MID_H : bakeScale;

  offA.ctx.save();
  if (sx !== 1 || sy !== 1) offA.ctx.scale(sx, sy);
  paintBeltBiomeMidWall(offA.ctx, b, 0);
  offA.ctx.restore();

  offB.ctx.save();
  if (sx !== 1 || sy !== 1) offB.ctx.scale(sx, sy);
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
  registerVramSurface(ctx, {
    id: BELT_MIDWALL_VRAM_ID,
    surface: [offA.surface, offB.surface],
    bytes: computeSurfaceBytes(dims.width, dims.height) * 2,
    onEvict: () => {
      if (midWallCacheByCtx.get(ctx) === pair) {
        midWallCacheByCtx.delete(ctx);
      }
    },
  });
  return pair;
}
