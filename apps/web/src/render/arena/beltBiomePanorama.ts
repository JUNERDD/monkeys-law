import { clamp } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import { CEL_FG_INK, CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
import {
  createOffscreen2d,
  hashUnit,
  registerPanoramaCacheCleaner,
  releaseOffscreenSurface,
  resolveBeltBiome,
  type BeltBiomeSpec,
} from './beltScrollRoadCache.js';
import {
  BELT_PANORAMA_MID_H,
  BELT_PANORAMA_STRIP_W,
  fillStrokeClosed,
  paintBeltBiomeMidWall,
} from './beltBiomeMidWalls.js';
import type { BeltPlaneSpec } from './types.js';

const FAR_H = 220;
const FG_H = 64;

interface CachedBiomeLayers {
  readonly key: string;
  readonly farSurface: CanvasImageSource;
  readonly midSurface: CanvasImageSource;
  readonly fgSurface: CanvasImageSource;
}

const panoramaCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedBiomeLayers>();

export function clearBeltPanoramaCache(ctx: CanvasRenderingContext2D): void {
  const entry = panoramaCacheByCtx.get(ctx);
  if (!entry) return;
  releaseOffscreenSurface(entry.farSurface);
  releaseOffscreenSurface(entry.midSurface);
  releaseOffscreenSurface(entry.fgSurface);
  panoramaCacheByCtx.delete(ctx);
}

registerPanoramaCacheCleaner(clearBeltPanoramaCache);

function periodicIndex(i: number, period: number): number {
  return ((i % period) + period) % period;
}

function farBackHillHeight(b: BeltBiomeSpec, i: number, segs: number): number {
  const k = periodicIndex(i, segs);
  return b.id === 'foundry' || b.isSnowy
    ? 95 + (k % 2 === 0 ? 70 : 22) + hashUnit(k * 9.3) * 24
    : 68 + Math.sin((k / segs) * Math.PI * 4) * 28 + hashUnit(k * 5.7) * 26;
}

function farLowHillHeight(i: number, segs: number): number {
  const k = periodicIndex(i, segs);
  return 46 + (k % 2) * 22 + hashUnit(k * 15.1) * 18;
}

function fgRimPeakHeight(i: number, count: number): number {
  const k = periodicIndex(i, count);
  return 18 + (k % 4 === 0 ? 28 : k % 2 === 0 ? 18 : 10) + hashUnit(k * 11.7) * 8;
}

function paintFarLayer(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const segs = 8;
  const step = BELT_PANORAMA_STRIP_W / segs;

  ctx.beginPath();
  ctx.moveTo(-step, FAR_H + 8);
  ctx.lineTo(-step, FAR_H - farBackHillHeight(b, -1, segs));
  for (let i = 0; i <= segs; i++) {
    ctx.lineTo(i * step, FAR_H - farBackHillHeight(b, i, segs));
  }
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, FAR_H - farBackHillHeight(b, 1, segs));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, FAR_H + 8);
  fillStrokeClosed(ctx, b.farHill[1], CEL_INK, 2.2);

  if (b.isSnowy) {
    for (let i = 0; i <= segs; i += 2) {
      const px = i * step;
      const py = FAR_H - farBackHillHeight(b, i, segs);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 28, py + 34);
      ctx.lineTo(px + 6, py + 26);
      ctx.lineTo(px - 24, py + 32);
      fillStrokeClosed(ctx, '#B8CAD6');
    }
  } else if (b.id === 'ramparts' || b.id === 'citadel') {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    for (const tx of [170, 520, 845]) {
      const tw = b.id === 'citadel' ? 32 : 44;
      const th = b.id === 'citadel' ? 112 : 84;
      const ty = FAR_H - th - 58;
      ctx.fillStyle = b.farHill[0];
      ctx.fillRect(tx - tw * 0.5, ty, tw, th);
      ctx.strokeRect(tx - tw * 0.5, ty, tw, th);
      ctx.beginPath();
      if (b.id === 'citadel') {
        ctx.moveTo(tx - tw * 0.65, ty);
        ctx.lineTo(tx, ty - 48);
        ctx.lineTo(tx + tw * 0.65, ty);
      } else {
        ctx.rect(tx - tw * 0.6, ty - 14, tw * 1.2, 16);
      }
      fillStrokeClosed(ctx, b.farHill[0], CEL_INK, 2.2);
    }
  }

  const lowSegs = 10;
  const lowStep = BELT_PANORAMA_STRIP_W / lowSegs;
  ctx.beginPath();
  ctx.moveTo(-lowStep, FAR_H + 8);
  ctx.lineTo(-lowStep, FAR_H - farLowHillHeight(-1, lowSegs));
  for (let i = 0; i <= lowSegs; i++) {
    ctx.lineTo(i * lowStep, FAR_H - farLowHillHeight(i, lowSegs));
  }
  ctx.lineTo(BELT_PANORAMA_STRIP_W + lowStep, FAR_H - farLowHillHeight(1, lowSegs));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + lowStep, FAR_H + 8);
  fillStrokeClosed(ctx, b.farHill[0], CEL_INK, 2.2);
}

function paintForegroundRimLayer(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const step = 64;
  const count = BELT_PANORAMA_STRIP_W / step;
  ctx.beginPath();
  ctx.moveTo(-step, FG_H + 6);
  ctx.lineTo(-step, FG_H - fgRimPeakHeight(-1, count));
  for (let i = 0; i <= count; i++) {
    ctx.lineTo(i * step, FG_H - fgRimPeakHeight(i, count));
  }
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, FG_H - fgRimPeakHeight(1, count));
  ctx.lineTo(BELT_PANORAMA_STRIP_W + step, FG_H + 6);
  fillStrokeClosed(ctx, b.fg[0], CEL_FG_INK, 3);

  ctx.strokeStyle = b.fg[1];
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < count; i += 2) {
    const x = i * step;
    const peak = fgRimPeakHeight(i, count);
    ctx.moveTo(x + 4, FG_H - peak + 6);
    ctx.lineTo(x + step * 0.6, FG_H - peak + 16);
  }
  ctx.stroke();

  if (b.id === 'ramparts' || b.id === 'citadel') {
    for (const sx of [140, 420, 740, 940]) {
      ctx.beginPath();
      ctx.moveTo(sx - 6, FG_H);
      ctx.lineTo(sx - 12, FG_H - 48);
      ctx.lineTo(sx - 3, FG_H - 58);
      ctx.lineTo(sx + 5, FG_H - 46);
      ctx.lineTo(sx + 6, FG_H);
      fillStrokeClosed(ctx, b.fg[0], CEL_FG_INK, 2.8);
    }
  }
}

function getOrBakeBiomeLayers(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
): CachedBiomeLayers | null {
  const existing = panoramaCacheByCtx.get(ctx);
  if (existing && existing.key === b.variant) return existing;
  const far = createOffscreen2d(BELT_PANORAMA_STRIP_W, FAR_H);
  const mid = createOffscreen2d(BELT_PANORAMA_STRIP_W, BELT_PANORAMA_MID_H);
  const fg = createOffscreen2d(BELT_PANORAMA_STRIP_W, FG_H);
  if (!far || !mid || !fg) return null;

  paintFarLayer(far.ctx, b);
  paintBeltBiomeMidWall(mid.ctx, b);
  paintForegroundRimLayer(fg.ctx, b);

  clearBeltPanoramaCache(ctx);
  const baked: CachedBiomeLayers = {
    key: b.variant,
    farSurface: far.surface,
    midSurface: mid.surface,
    fgSurface: fg.surface,
  };
  panoramaCacheByCtx.set(ctx, baked);
  return baked;
}

function blitTiledStrip(
  ctx: CanvasRenderingContext2D,
  surface: CanvasImageSource,
  scrollX: number,
  drawW: number,
  drawY: number,
  drawH: number,
  viewW: number,
): void {
  const startX = Math.floor(-(((scrollX % drawW) + drawW) % drawW));
  for (let x = startX; x < viewW + 2; x += drawW) ctx.drawImage(surface, x, drawY, drawW, drawH);
}

/**
 * Renders 2.5D belt-scroll Layers 1 & 2 (0.18x sky+hills, 0.45x horizon wall)
 * plus base matte ground fill using OffscreenCanvas-cached strips (2-3 fast blits/frame).
 */
export function drawBeltPanoramaBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  _arena: PackedArena,
  theme: MapVisualTheme,
  beltPlane: BeltPlaneSpec & { readonly biomeTheme?: string },
): void {
  const { width, height, camWorldX, camWorldY, activeCenterY, activeScale } = camera;
  const biome = resolveBeltBiome(theme.themeStyle, beltPlane.biomeTheme);
  const horizonY = beltPlane.groundY + beltPlane.minZ - 12;
  const wallBaseY = clamp(
    activeCenterY + (horizonY - camWorldY) * activeScale,
    -height,
    height * 2,
  );
  const skyH = Math.max(0, Math.min(height, wallBaseY + 12));

  if (skyH > 0) {
    ctx.fillStyle = biome.sky[0];
    ctx.fillRect(0, 0, width, skyH * 0.45);
    ctx.fillStyle = biome.sky[1];
    ctx.fillRect(0, skyH * 0.45, width, skyH * 0.32);
    ctx.fillStyle = biome.sky[2];
    ctx.fillRect(0, skyH * 0.77, width, skyH * 0.23 + 4);
  }
  if (wallBaseY < height) {
    const gy = Math.max(0, Math.floor(wallBaseY));
    ctx.fillStyle = biome.ground[0];
    ctx.fillRect(0, gy, width, height - gy);
  }

  const layers = getOrBakeBiomeLayers(ctx, biome);
  const scale = clamp(activeScale, 0.75, 1.35);
  if (layers && typeof ctx.drawImage === 'function') {
    const stripW = Math.round(BELT_PANORAMA_STRIP_W * scale);
    const farH = Math.round(FAR_H * scale);
    const midH = Math.round(BELT_PANORAMA_MID_H * scale);
    blitTiledStrip(
      ctx,
      layers.farSurface,
      camWorldX * 0.18 * scale,
      stripW,
      wallBaseY - farH * 0.92,
      farH,
      width,
    );
    blitTiledStrip(
      ctx,
      layers.midSurface,
      camWorldX * 0.45 * scale,
      stripW,
      wallBaseY - midH + Math.round(10 * scale),
      midH,
      width,
    );
    return;
  }
  ctx.fillStyle = biome.wall[0];
  ctx.fillRect(0, wallBaseY - 120, width, 124);
}

/**
 * Renders Layer 4 (Dark Foreground Silhouette Rim, 1.22x pan along bottom 46px of viewport).
 */
export function drawBeltForegroundRim(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camWorldX: number,
  theme: MapVisualTheme,
  biomeTheme?: string,
): void {
  const biome = resolveBeltBiome(theme.themeStyle, biomeTheme);
  const layers = getOrBakeBiomeLayers(ctx, biome);
  if (layers && typeof ctx.drawImage === 'function') {
    blitTiledStrip(
      ctx,
      layers.fgSurface,
      camWorldX * 1.22,
      BELT_PANORAMA_STRIP_W,
      height - 60,
      FG_H,
      width,
    );
    return;
  }
  ctx.save();
  ctx.fillStyle = biome.fg[0];
  ctx.strokeStyle = CEL_FG_INK;
  ctx.lineWidth = 3;
  ctx.fillRect(0, height - 30, width, 32);
  ctx.restore();
}
