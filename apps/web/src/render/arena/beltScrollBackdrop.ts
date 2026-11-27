import { CAMERA_ZOOM_MIN, clamp, getMapCatalogEntry } from '@monkeys-law/shared';
import type { MapId, PackedArena } from '@monkeys-law/shared';
import { arenaAssets, getImageDimensions } from '../arenaTheme.js';
import type { MapVisualTheme, RenderImageSource } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
import { getCachedSkyGradient } from './backdropGradientCache.js';
import { drawBeltHorizonLandmarks } from './beltBiomeLandmarks.js';
import {
  clearBeltScrollRoadCache,
  createOffscreen2d,
  getOrBakeRoadTileSurface,
  registerPanoramaCacheCleaner,
  releaseOffscreenSurface,
  resolveBeltBiome,
  type BeltBiomeSpec,
} from './beltScrollRoadCache.js';
import type { BeltPlaneSpec, ResolvedGraphicsProfile, WorldBounds } from './types.js';

export { clearBeltScrollRoadCache };

const featheredParallaxCache = new Map<RenderImageSource, CanvasImageSource>();

function clearFeatheredParallaxCache(): void {
  for (const surface of featheredParallaxCache.values()) {
    releaseOffscreenSurface(surface);
  }
  featheredParallaxCache.clear();
}

registerPanoramaCacheCleaner(clearFeatheredParallaxCache);

/**
 * Bakes a bottom-feathered OffscreenCanvas copy of a PvP `parallax-*.png` strip once per asset so
 * its bottom edge dissolves smoothly into the distant sky/cloud deck without a hard horizontal cut.
 */
function getFeatheredParallaxMid(midImg: RenderImageSource): CanvasImageSource {
  const cached = featheredParallaxCache.get(midImg);
  if (cached) return cached;
  const dims = getImageDimensions(midImg);
  if (dims.width <= 0 || dims.height <= 0) return midImg;

  const off = createOffscreen2d(dims.width, dims.height);
  if (
    !off ||
    typeof off.ctx.drawImage !== 'function' ||
    typeof off.ctx.createLinearGradient !== 'function'
  ) {
    releaseOffscreenSurface(off?.surface);
    return midImg;
  }

  off.ctx.drawImage(midImg, 0, 0, dims.width, dims.height);
  off.ctx.save();
  off.ctx.globalCompositeOperation = 'destination-in';
  const fade = off.ctx.createLinearGradient(0, dims.height * 0.66, 0, dims.height);
  fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
  fade.addColorStop(0.75, 'rgba(0, 0, 0, 0.45)');
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  off.ctx.fillStyle = fade;
  off.ctx.fillRect(0, 0, dims.width, dims.height);
  off.ctx.restore();

  if (featheredParallaxCache.size >= 8) {
    clearFeatheredParallaxCache();
  }
  featheredParallaxCache.set(midImg, off.surface);
  return off.surface;
}

export function drawPvpStageBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  arena: PackedArena,
  theme: MapVisualTheme,
  profile?: ResolvedGraphicsProfile,
  disableParallax = false,
): void {
  const { width, height, camZoom, camWorldX, camWorldY } = camera;
  const bz = arena.blastZone;
  const normCamX = disableParallax
    ? 0
    : clamp(
        (camWorldX - (bz.left + bz.right) * 0.5) / Math.max(600, (bz.right - bz.left) * 0.5),
        -1,
        1,
      );
  const normCamY = disableParallax
    ? 0
    : clamp(
        (camWorldY - (bz.top + bz.bottom) * 0.5) / Math.max(400, (bz.bottom - bz.top) * 0.5),
        -1,
        1,
      );

  const stageImg = arenaAssets.getStageImage(theme.id);
  if (stageImg && typeof ctx.drawImage === 'function') {
    const dims = getImageDimensions(stageImg);
    const imgAspect = dims.width / Math.max(1, dims.height);
    const mapMinZoom = getMapCatalogEntry(arena.mapId)?.cameraMinZoom ?? CAMERA_ZOOM_MIN;
    const overscan = disableParallax ? 1.0 : 1.14 + Math.max(0, camZoom - mapMinZoom) * 0.05;
    let drawW = width * overscan;
    let drawH = drawW / imgAspect;
    if (drawH < height * overscan) {
      drawH = height * overscan;
      drawW = drawH * imgAspect;
    }
    const maxShiftX = disableParallax ? 0 : Math.max(0, (drawW - width) * 0.5);
    const maxShiftY = disableParallax ? 0 : Math.max(0, (drawH - height) * 0.5);
    ctx.drawImage(
      stageImg,
      (width - drawW) * 0.5 + clamp(-normCamX * maxShiftX * 0.9, -maxShiftX, maxShiftX),
      (height - drawH) * 0.5 + clamp(-normCamY * maxShiftY * 0.72, -maxShiftY, maxShiftY),
      drawW,
      drawH,
    );
  } else {
    ctx.fillStyle =
      profile?.tier === 'low'
        ? theme.skyStops[0]
        : getCachedSkyGradient(ctx, height, theme.id, theme);
    ctx.fillRect(0, 0, width, height);
  }
  if (profile?.tier !== 'low') {
    drawStageMidgroundParallax(
      ctx,
      theme.id,
      width,
      height,
      camWorldX,
      normCamX,
      normCamY,
      disableParallax,
    );
  }
  ctx.fillStyle = theme.backdropScrim;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draws the biome midground silhouette layer in PvP / arena stages on high/medium tiers.
 * Feathers the bottom edge smoothly to eliminate hard horizontal compositing cuts, and stays
 * strictly anchored (zero scroll) when `disableParallax` is true (non-belt PvE side quests).
 */
export function drawStageMidgroundParallax(
  ctx: CanvasRenderingContext2D,
  mapId: MapId,
  width: number,
  height: number,
  camWorldX: number,
  normCamX: number,
  normCamY: number,
  disableParallax = false,
): void {
  if (typeof ctx.drawImage !== 'function') return;
  const midImg = arenaAssets.getStageParallaxMid(mapId);
  if (!midImg) return;
  const dims = getImageDimensions(midImg);
  if (dims.width <= 0 || dims.height <= 0) return;

  const aspect = dims.width / dims.height;
  const drawH = Math.max(height * 0.54, 248);
  const drawW = Math.max(width * (disableParallax ? 1.04 : 1.32), drawH * aspect);
  const maxShiftX = disableParallax ? 0 : Math.max(0, (drawW - width) * 0.5);
  const midPanX = disableParallax
    ? 0
    : clamp(-normCamX * maxShiftX * 0.52 - camWorldX * 0.06, -maxShiftX, maxShiftX);
  const midPanY = disableParallax ? 0 : clamp(-normCamY * 22 * 0.5, -22, 22);
  const source = getFeatheredParallaxMid(midImg);

  ctx.save();
  ctx.globalAlpha = 0.56;
  ctx.drawImage(
    source,
    (width - drawW) * 0.5 + midPanX,
    height * 0.8 - drawH + midPanY,
    drawW,
    drawH,
  );
  ctx.restore();
}

export interface BeltPlaneWithBiome extends BeltPlaneSpec {
  readonly biomeTheme?: string;
}

export function readArenaBeltPlane(arena: PackedArena): BeltPlaneWithBiome | null {
  const maybe = (
    arena as unknown as {
      readonly beltPlane?: BeltPlaneWithBiome;
    }
  ).beltPlane;
  if (
    maybe &&
    Number.isFinite(maybe.minZ) &&
    Number.isFinite(maybe.maxZ) &&
    Number.isFinite(maybe.groundY) &&
    maybe.maxZ >= maybe.minZ
  ) {
    return maybe;
  }
  return null;
}

function drawDirectMatteGroundFallback(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  roadTop: number,
  totalH: number,
  biome: BeltBiomeSpec,
): void {
  ctx.fillStyle = biome.ground[0];
  ctx.fillRect(left, roadTop, right - left, totalH);
  ctx.fillStyle = biome.ground[1];
  ctx.fillRect(left, roadTop + totalH * 0.65, right - left, totalH * 0.35);
  ctx.fillStyle = 'rgba(20, 16, 14, 0.2)';
  ctx.fillRect(left, roadTop, right - left, 14);
}

/**
 * Renders the world-locked (`1.0x`) 2.5D matte ground field across `[groundY + minZ - 12 .. bottom]`
 * using alternating A/B HiDPI OffscreenCanvas road chunks plus biome-matched horizon landmarks.
 */
export function drawBeltScrollRoad(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  theme: MapVisualTheme,
  nowMs: number,
  viewport?: WorldBounds,
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): void {
  const belt = readArenaBeltPlane(arena);
  if (!belt) return;

  const roadTop = belt.groundY + belt.minZ - 12;
  const minBottom = belt.groundY + belt.maxZ + 220;
  const roadBottom = viewport ? Math.max(minBottom, viewport.bottom + 80) : minBottom;
  const totalH = Math.max(240, roadBottom - roadTop);

  if (viewport && (roadBottom < viewport.top || roadTop - 96 > viewport.bottom)) {
    return;
  }

  const bz = arena.blastZone;
  const left = viewport
    ? Math.max(bz.left - 240, Math.floor(viewport.left / 256) * 256 - 256)
    : bz.left;
  const right = viewport
    ? Math.min(bz.right + 240, Math.ceil(viewport.right / 256) * 256 + 256)
    : bz.right;
  if (left >= right) return;

  const biome = resolveBeltBiome(theme.themeStyle, belt.biomeTheme);
  const time = nowMs * 0.001;
  const tileH = Math.min(totalH, 420);
  const laneSpan = belt.maxZ - belt.minZ;
  const bakedPair = getOrBakeRoadTileSurface(
    ctx,
    theme,
    tileH,
    belt.biomeTheme,
    laneSpan,
    dpr,
    profile,
  );

  ctx.save();

  if (bakedPair && typeof ctx.drawImage === 'function') {
    const startIdx = Math.floor(left / bakedPair.width);
    const endIdx = Math.ceil(right / bakedPair.width);
    for (let idx = startIdx; idx < endIdx; idx++) {
      const surface = (idx & 1) === 0 ? bakedPair.chunkA : bakedPair.chunkB;
      // 1px draw-width overlap seals bilinear subpixel seams under fractional world scale
      ctx.drawImage(surface, idx * bakedPair.width, roadTop, bakedPair.width + 1, bakedPair.height);
    }
    if (totalH > bakedPair.height) {
      ctx.fillStyle = biome.fg[0];
      ctx.fillRect(
        left,
        roadTop + bakedPair.height - 1,
        right - left,
        totalH - bakedPair.height + 1,
      );
    }
  } else {
    drawDirectMatteGroundFallback(ctx, left, right, roadTop, totalH, biome);
  }

  drawBeltHorizonLandmarks(ctx, left, right, roadTop + 8, biome, time, dpr, profile);
  ctx.restore();
}
