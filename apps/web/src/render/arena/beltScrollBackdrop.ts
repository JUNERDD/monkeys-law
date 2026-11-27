import { CAMERA_ZOOM_MIN, clamp, getMapCatalogEntry } from '@monkeys-law/shared';
import type { MapId, PackedArena } from '@monkeys-law/shared';
import { CEL_INK, CEL_SHADOW_COLOR, arenaAssets, getImageDimensions } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
import { getCachedSkyGradient } from './backdropGradientCache.js';
import {
  clearBeltScrollRoadCache,
  getOrBakeRoadTileSurface,
  resolveBeltBiome,
  type BeltBiomeSpec,
} from './beltScrollRoadCache.js';
import type { BeltPlaneSpec, ResolvedGraphicsProfile, WorldBounds } from './types.js';

export { clearBeltScrollRoadCache };

export function drawPvpStageBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  arena: PackedArena,
  theme: MapVisualTheme,
  profile?: ResolvedGraphicsProfile,
): void {
  const { width, height, camZoom, camWorldX, camWorldY } = camera;
  const bz = arena.blastZone;
  const normCamX = clamp(
    (camWorldX - (bz.left + bz.right) * 0.5) / Math.max(600, (bz.right - bz.left) * 0.5),
    -1,
    1,
  );
  const normCamY = clamp(
    (camWorldY - (bz.top + bz.bottom) * 0.5) / Math.max(400, (bz.bottom - bz.top) * 0.5),
    -1,
    1,
  );

  const stageImg = arenaAssets.getStageImage(theme.id);
  if (stageImg && typeof ctx.drawImage === 'function') {
    const dims = getImageDimensions(stageImg);
    const imgAspect = dims.width / Math.max(1, dims.height);
    const mapMinZoom = getMapCatalogEntry(arena.mapId)?.cameraMinZoom ?? CAMERA_ZOOM_MIN;
    const overscan = 1.14 + Math.max(0, camZoom - mapMinZoom) * 0.05;
    let drawW = width * overscan;
    let drawH = drawW / imgAspect;
    if (drawH < height * overscan) {
      drawH = height * overscan;
      drawW = drawH * imgAspect;
    }
    const maxShiftX = Math.max(0, (drawW - width) * 0.5);
    const maxShiftY = Math.max(0, (drawH - height) * 0.5);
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
    drawStageMidgroundParallax(ctx, theme.id, width, height, camWorldX, normCamX, normCamY);
  }
  ctx.fillStyle = theme.backdropScrim;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draws the subtle biome midground parallax silhouette layer in PvP stages on high/medium tiers.
 * Belt-scroll stages suppress raster parallax completely in favor of `beltBiomePanorama.ts`.
 */
export function drawStageMidgroundParallax(
  ctx: CanvasRenderingContext2D,
  mapId: MapId,
  width: number,
  height: number,
  camWorldX: number,
  normCamX: number,
  normCamY: number,
): void {
  if (typeof ctx.drawImage !== 'function') return;
  const midImg = arenaAssets.getStageParallaxMid(mapId);
  if (!midImg) return;
  const dims = getImageDimensions(midImg);
  if (dims.width <= 0 || dims.height <= 0) return;

  const aspect = dims.width / dims.height;
  const drawH = Math.max(height * 0.5, 230);
  const drawW = Math.max(width * 1.32, drawH * aspect);
  const maxShiftX = Math.max(0, (drawW - width) * 0.5);
  const midPanX = clamp(-normCamX * maxShiftX * 0.52 - camWorldX * 0.06, -maxShiftX, maxShiftX);
  const midPanY = clamp(-normCamY * 24 * 0.52, -24, 24);

  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.drawImage(
    midImg,
    (width - drawW) * 0.5 + midPanX,
    height * 0.72 - drawH + midPanY,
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

/**
 * Pure 2D orthographic side-view hand-inked vector-cel iron brazier with 2-tone cel fire.
 */
function drawVectorCelBrazier(
  ctx: CanvasRenderingContext2D,
  bx: number,
  baseY: number,
  biome: BeltBiomeSpec,
  flicker: number,
  time: number,
): void {
  const sway = Math.sin(time * 10 + bx * 0.03) * 2.4;
  ctx.save();
  ctx.translate(bx, baseY);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft ground oval shadow
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, 3, 18, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle warm cel flame halo
  ctx.save();
  ctx.globalAlpha = 0.14 * flicker;
  ctx.fillStyle = biome.flame[0];
  ctx.beginPath();
  ctx.ellipse(0, -34, 38 * flicker, 26 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Carved stone base plinth (2-tone cel)
  ctx.fillStyle = biome.pebble[0];
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-14, -7, 28, 9, 3);
  ctx.fill();
  ctx.fillStyle = biome.pebble[1];
  ctx.fillRect(0, -6, 12, 7);
  ctx.beginPath();
  ctx.roundRect(-14, -7, 28, 9, 3);
  ctx.stroke();

  // Wrought-iron tripod legs
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-9, -7);
  ctx.lineTo(-5, -22);
  ctx.moveTo(9, -7);
  ctx.lineTo(5, -22);
  ctx.moveTo(0, -7);
  ctx.lineTo(0, -20);
  ctx.stroke();
  ctx.strokeStyle = '#52545E';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Cast-iron fire bowl (2-tone flat cel)
  ctx.fillStyle = '#4A4C56';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-16, -28);
  ctx.quadraticCurveTo(0, -14, 16, -28);
  ctx.lineTo(13, -32);
  ctx.lineTo(-13, -32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#31333B';
  ctx.beginPath();
  ctx.moveTo(0, -31);
  ctx.lineTo(13, -31);
  ctx.lineTo(15, -28);
  ctx.quadraticCurveTo(8, -20, 0, -20);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-16, -28);
  ctx.quadraticCurveTo(0, -14, 16, -28);
  ctx.lineTo(13, -32);
  ctx.lineTo(-13, -32);
  ctx.closePath();
  ctx.stroke();

  // 2-tone cel cartoon flame tongues
  ctx.fillStyle = biome.flame[0];
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10, -31);
  ctx.quadraticCurveTo(-11, -46 * flicker, sway, -54 * flicker);
  ctx.quadraticCurveTo(11, -45 * flicker, 10, -31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = biome.flame[1];
  ctx.beginPath();
  ctx.moveTo(-5, -31);
  ctx.quadraticCurveTo(-4, -40 * flicker, sway * 0.55, -45 * flicker);
  ctx.quadraticCurveTo(5, -39 * flicker, 5, -31);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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
 * Renders Layer 3 (Quiet Matte 2.5D Ground Field, `1.0x` world scroll) across
 * `[groundY + minZ - 12 .. viewport bottom]` using cached OffscreenCanvas matte vector-cel
 * ground chunks (NO raster road PNGs, NO brick grids!) plus hand-inked vector braziers.
 */
export function drawBeltScrollRoad(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  theme: MapVisualTheme,
  nowMs: number,
  viewport?: WorldBounds,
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
  const bakedTile = getOrBakeRoadTileSurface(ctx, theme, tileH, belt.biomeTheme);

  ctx.save();

  // 1) Seamless tiled matte 2.5D ground field (OffscreenCanvas cached, zero per-frame gradients)
  if (bakedTile && typeof ctx.drawImage === 'function') {
    const startX = Math.floor(left / bakedTile.width) * bakedTile.width;
    for (let x = startX; x < right; x += bakedTile.width) {
      ctx.drawImage(bakedTile.surface, x, roadTop, bakedTile.width, bakedTile.height);
    }
    if (totalH > bakedTile.height) {
      ctx.fillStyle = biome.ground[1];
      ctx.fillRect(left, roadTop + bakedTile.height, right - left, totalH - bakedTile.height);
    }
  } else {
    drawDirectMatteGroundFallback(ctx, left, right, roadTop, totalH, biome);
  }

  // 2) Pure 2D vector-cel wrought-iron fire braziers spaced along the horizon edge
  const brazierSpacing = 520;
  const firstBrazier = Math.floor(left / brazierSpacing) * brazierSpacing;
  for (let bx = firstBrazier; bx <= right; bx += brazierSpacing) {
    const flicker = 0.88 + Math.sin(time * 12 + bx * 0.04) * 0.12;
    drawVectorCelBrazier(ctx, bx, roadTop + 8, biome, flicker, time);
  }

  ctx.restore();
}
