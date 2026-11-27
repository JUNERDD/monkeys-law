import { CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import {
  drawExpansionLandmarkGlow,
  paintExpansionLandmarkBody,
} from './beltBiomeLandmarksExpansion.js';
import {
  createOffscreen2d,
  fillStrokeClosed,
  quantizeBeltBakeScale,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';
import { registerPanoramaCacheCleaner } from './beltScrollRoadCache.js';
import type { ResolvedGraphicsProfile } from './types.js';

const STAMP_W = 84;
const STAMP_H = 92;
const ANCHOR_X = 42;
const ANCHOR_Y = 78;

interface CachedLandmarkStamp {
  readonly key: string;
  readonly surface: CanvasImageSource;
}

const landmarkStampCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedLandmarkStamp>();

export function clearBeltLandmarkCache(ctx: CanvasRenderingContext2D): void {
  const existing = landmarkStampCacheByCtx.get(ctx);
  if (!existing) return;
  releaseOffscreenSurface(existing.surface);
  landmarkStampCacheByCtx.delete(ctx);
}

registerPanoramaCacheCleaner(clearBeltLandmarkCache);

function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
}

function paintLandmarkStaticBody(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  ctx.save();
  ctx.translate(ANCHOR_X, ANCHOR_Y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;

  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, 3, 18, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (paintExpansionLandmarkBody(ctx, b)) {
    ctx.restore();
    return;
  }

  switch (b.landmarkKind) {
    case 'lantern_post':
      box(ctx, -5, -56, 10, 56, b.wood[0]);
      ctx.fillStyle = b.wood[1];
      ctx.fillRect(0, -55, 4, 54);
      box(ctx, -5, -56, 26, 7, b.wood[0]);
      ctx.beginPath();
      ctx.moveTo(10, -42);
      ctx.lineTo(17, -49);
      ctx.lineTo(24, -42);
      ctx.lineTo(22, -26);
      ctx.lineTo(12, -26);
      fillStrokeClosed(ctx, '#4B4C54', CEL_INK, 2.2);
      break;
    case 'spore_shroom':
      ctx.fillStyle = b.pebble[0];
      ctx.beginPath();
      ctx.roundRect(-16, -8, 32, 10, 4);
      ctx.fill();
      ctx.stroke();
      box(ctx, -10, -34, 11, 28, '#C9C4AD');
      box(ctx, 3, -24, 9, 18, '#C9C4AD');
      ctx.beginPath();
      ctx.arc(-4, -32, 18, Math.PI, 0);
      fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.6);
      ctx.beginPath();
      ctx.arc(8, -23, 12, Math.PI, 0);
      fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.4);
      break;
    case 'frost_obelisk':
      ctx.fillStyle = b.curb[0];
      ctx.beginPath();
      ctx.roundRect(-16, -10, 32, 12, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(-9, -46);
      ctx.lineTo(0, -64);
      ctx.lineTo(9, -46);
      ctx.lineTo(12, -10);
      fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.6);
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.lineTo(8, -46);
      ctx.lineTo(10, -11);
      ctx.lineTo(0, -11);
      fillStrokeClosed(ctx, b.wall[0]);
      break;
    case 'forge_cauldron':
      ctx.beginPath();
      ctx.moveTo(-18, -32);
      ctx.quadraticCurveTo(-20, -4, 0, -4);
      ctx.quadraticCurveTo(20, -4, 18, -32);
      fillStrokeClosed(ctx, '#383A44', CEL_INK, 2.8);
      box(ctx, -20, -36, 40, 7, '#535664');
      break;
    case 'holo_pylon':
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-10, -42);
      ctx.lineTo(10, -42);
      ctx.lineTo(14, 0);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
      ctx.fillStyle = b.wall[1];
      ctx.fillRect(2, -40, 7, 38);
      box(ctx, -7, -34, 14, 6, b.accent[0]);
      break;
    case 'abyss_lantern':
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-10, -36);
      ctx.lineTo(10, -36);
      ctx.lineTo(13, 0);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
      ctx.strokeRect(-11, -54, 22, 18);
      break;
    case 'astral_brazier':
      box(ctx, -10, -32, 20, 32, b.wall[2]);
      box(ctx, -15, -36, 30, 7, b.accent[0]);
      ctx.beginPath();
      ctx.moveTo(-16, -42);
      ctx.quadraticCurveTo(0, -30, 16, -42);
      ctx.lineTo(12, -46);
      ctx.lineTo(-12, -46);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.4);
      break;
    default:
      ctx.fillStyle = b.pebble[0];
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 9, 3);
      ctx.fill();
      ctx.fillStyle = b.pebble[1];
      ctx.fillRect(0, -6, 12, 7);
      ctx.stroke();
      ctx.lineWidth = 4.8;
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
      ctx.beginPath();
      ctx.moveTo(-16, -28);
      ctx.quadraticCurveTo(0, -14, 16, -28);
      ctx.lineTo(13, -32);
      ctx.lineTo(-13, -32);
      fillStrokeClosed(ctx, '#4A4C56', CEL_INK, 2.6);
      break;
  }
  ctx.restore();
}

function getOrBakeLandmarkStamp(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  bakeScale: number,
): CachedLandmarkStamp | null {
  const key = `${b.variant}@${bakeScale}`;
  const existing = landmarkStampCacheByCtx.get(ctx);
  if (existing && existing.key === key) return existing;

  const off = createOffscreen2d(STAMP_W * bakeScale, STAMP_H * bakeScale);
  if (!off) return null;

  off.ctx.save();
  if (bakeScale !== 1) off.ctx.scale(bakeScale, bakeScale);
  paintLandmarkStaticBody(off.ctx, b);
  off.ctx.restore();

  releaseOffscreenSurface(existing?.surface);
  const stamp: CachedLandmarkStamp = { key, surface: off.surface };
  landmarkStampCacheByCtx.set(ctx, stamp);
  return stamp;
}

function drawLiveLandmarkFlameOrPulse(
  ctx: CanvasRenderingContext2D,
  bx: number,
  baseY: number,
  b: BeltBiomeSpec,
  time: number,
): void {
  const flicker = 0.9 + Math.sin(time * 11 + bx * 0.04) * 0.1;
  const sway = Math.sin(time * 9 + bx * 0.03) * 2.2;
  ctx.save();
  ctx.translate(bx, baseY);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (drawExpansionLandmarkGlow(ctx, b, flicker, sway)) {
    ctx.restore();
    return;
  }

  if (b.landmarkKind === 'holo_pylon' || b.landmarkKind === 'frost_obelisk') {
    const cy = b.landmarkKind === 'frost_obelisk' ? -70 : -54;
    const h = 11 * flicker;
    const w = 7 * flicker;
    ctx.beginPath();
    ctx.moveTo(0, cy - h);
    ctx.lineTo(w, cy);
    ctx.lineTo(0, cy + h);
    ctx.lineTo(-w, cy);
    fillStrokeClosed(ctx, b.flame[0], CEL_INK, 2.0);
    ctx.fillStyle = b.flame[1];
    ctx.beginPath();
    ctx.moveTo(0, cy - h * 0.55);
    ctx.lineTo(w * 0.5, cy);
    ctx.lineTo(0, cy + h * 0.55);
    ctx.lineTo(-w * 0.5, cy);
    ctx.closePath();
    ctx.fill();
  } else if (b.landmarkKind === 'lantern_post' || b.landmarkKind === 'abyss_lantern') {
    const cx = b.landmarkKind === 'lantern_post' ? 17 : 0;
    const cy = b.landmarkKind === 'lantern_post' ? -35 : -45;
    ctx.fillStyle = b.flame[0];
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8 * flicker);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 7);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = b.flame[1];
    ctx.fillRect(cx - 2.5, cy - 3, 5, 6);
  } else if (b.landmarkKind === 'spore_shroom') {
    ctx.fillStyle = b.flame[1];
    for (let i = 0; i < 3; i++) {
      const phase = (((time * 0.55 + i * 0.33 + bx * 0.01) % 1) + 1) % 1;
      const sx = (i - 1) * 10 + Math.sin(time * 3 + i) * 3;
      const sy = -36 - phase * 26;
      ctx.globalAlpha = 1 - phase;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 3.5);
      ctx.lineTo(sx + 2.5, sy);
      ctx.lineTo(sx, sy + 3.5);
      ctx.lineTo(sx - 2.5, sy);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    const fy =
      b.landmarkKind === 'astral_brazier' ? -45 : b.landmarkKind === 'forge_cauldron' ? -35 : -31;
    ctx.beginPath();
    ctx.moveTo(-10, fy);
    ctx.quadraticCurveTo(-11, fy - 15 * flicker, sway, fy - 24 * flicker);
    ctx.quadraticCurveTo(11, fy - 14 * flicker, 10, fy);
    fillStrokeClosed(ctx, b.flame[0], CEL_INK, 2.2);
    ctx.fillStyle = b.flame[1];
    ctx.beginPath();
    ctx.moveTo(-5, fy);
    ctx.quadraticCurveTo(-4, fy - 9 * flicker, sway * 0.55, fy - 14 * flicker);
    ctx.quadraticCurveTo(5, fy - 8 * flicker, 5, fy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawBeltHorizonLandmarks(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  baseY: number,
  b: BeltBiomeSpec,
  time: number,
  dpr = 1,
  profile?: ResolvedGraphicsProfile,
): void {
  const bakeScale = quantizeBeltBakeScale(dpr, profile);
  const stamp = getOrBakeLandmarkStamp(ctx, b, bakeScale);
  const spacing = 512;
  const firstX = Math.floor(left / spacing) * spacing;

  for (let bx = firstX; bx <= right; bx += spacing) {
    if (stamp && typeof ctx.drawImage === 'function') {
      ctx.drawImage(stamp.surface, bx - ANCHOR_X, baseY - ANCHOR_Y, STAMP_W, STAMP_H);
    } else {
      ctx.save();
      ctx.translate(bx - ANCHOR_X, baseY - ANCHOR_Y);
      paintLandmarkStaticBody(ctx, b);
      ctx.restore();
    }
    drawLiveLandmarkFlameOrPulse(ctx, bx, baseY, b, time);
  }
}
