import type { PackedArena } from '@monkeys-law/shared';
import { drawRangeOnSurfaces } from '../props/surfaceRange.js';
import type { SurfaceSpanPainter } from '../props/surfaceRange.js';
import type { ZoneSilhouetteContext, ZoneSilhouetteDrawer } from './eventCommon.js';

const paintFrost: SurfaceSpanPainter = (ctx, left, right, dy, slope) => {
  const length = right - left;
  const pieces = Math.min(9, Math.ceil(length / 56));
  const step = length / pieces;
  ctx.fillStyle = '#B1D8D3';
  ctx.strokeStyle = '#E8F0DB';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < pieces; i++) {
    const x = left + step * i;
    const y = dy + slope * x;
    const w = step * (i % 3 === 0 ? 0.84 : 0.92);
    const h = Math.min(9, w * (i % 2 === 0 ? 0.18 : 0.1));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.27, y + slope * w * 0.27 - h * 0.58);
    ctx.lineTo(x + w * 0.56, y + slope * w * 0.56 - h * 0.4);
    ctx.lineTo(x + w * 0.72, y + slope * w * 0.72 - h);
    ctx.lineTo(x + w, y + slope * w - 1);
    ctx.lineTo(x + w * 0.75, y + slope * w * 0.75 + 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, y + slope * w * 0.18);
    ctx.lineTo(x + w * 0.42, y + slope * w * 0.42 - h * 0.52);
    ctx.lineTo(x + w * 0.53, y + slope * w * 0.53 - h * 0.4);
    ctx.stroke();
  }
};

const paintHoney: SurfaceSpanPainter = (ctx, left, right, dy, slope) => {
  const length = right - left;
  const pools = Math.min(8, Math.ceil(length / 85));
  const step = length / pools;
  for (let i = 0; i < pools; i++) {
    const x = left + step * i;
    const y = dy + slope * x;
    const w = step * (i % 2 === 0 ? 0.93 : 0.85);
    const h = Math.min(9.5, w * 0.18);
    ctx.fillStyle = '#C78D37';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + w * 0.14,
      y + slope * w * 0.14 - h * 0.92,
      x + w * 0.26,
      y + slope * w * 0.26,
      x + w * 0.41,
      y + slope * w * 0.41 - h * 0.54,
    );
    ctx.quadraticCurveTo(x + w * 0.7, y + slope * w * 0.7 - h * 1.3, x + w, y + slope * w);
    ctx.bezierCurveTo(
      x + w * 0.72,
      y + slope * w * 0.72 - 1,
      x + w * 0.53,
      y + slope * w * 0.53 + h,
      x + w * 0.45,
      y + slope * w * 0.45 + 1,
    );
    ctx.quadraticCurveTo(x + w * 0.32, y + slope * w * 0.32, x, y);
    ctx.fill();
    ctx.fillStyle = '#FFE9AD';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + slope * w * 0.5 - h * 0.42);
    ctx.quadraticCurveTo(
      x + w * 0.64,
      y + slope * w * 0.64 - h * 0.96,
      x + w * 0.77,
      y + slope * w * 0.77 - h * 0.53,
    );
    ctx.quadraticCurveTo(
      x + w * 0.65,
      y + slope * w * 0.65 - h * 0.63,
      x + w * 0.5,
      y + slope * w * 0.5 - h * 0.42,
    );
    ctx.fill();
  }
};

function drawCoating(
  ctx: CanvasRenderingContext2D,
  z: ZoneSilhouetteContext,
  arena: PackedArena | undefined,
  icy: boolean,
): void {
  const { hw, hh, zone } = z;
  ctx.globalAlpha = z.maxStrokeAlpha;
  const road = z.groundOffsetY === undefined ? undefined : z.groundOffsetY + zone.y;
  drawRangeOnSurfaces(
    ctx,
    zone.x,
    zone.y,
    hw,
    arena?.platforms,
    road,
    undefined,
    icy ? paintFrost : paintHoney,
    z.isRectShape ? hh : undefined,
  );
  // A field may span a gap or be suspended in mid-air. A few crystals or drops trace that volume.
  ctx.save();
  if (zone.rotation) ctx.rotate(zone.rotation);
  ctx.fillStyle = icy ? '#BCE1DC' : '#D9A452';
  const count = Math.min(9, 2 + Math.ceil(hw / 65));
  for (let i = 0; i < count; i++) {
    const t = (z.time * (icy ? 0.49 : 0.72) + i * 0.381 + 0.16) % 1;
    const y = (t - 0.5) * hh * 1.38;
    const drift = icy ? Math.sin(t * 6 + i) * 4 : 0;
    const x = ((i + 0.5) / count - 0.5) * hw * 1.64 + drift;
    const h = Math.min(7, hh * 0.13) * Math.sin(Math.PI * t);
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    if (icy) {
      ctx.lineTo(x + h * 0.65, y - h * 0.5);
      ctx.lineTo(x - h * 0.62, y + h);
    } else {
      ctx.quadraticCurveTo(x + h * 0.83, y + h, x, y + h * 0.78);
      ctx.quadraticCurveTo(x - h * 0.64, y + h * 0.75, x, y - h);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export const drawIceSheetZone: ZoneSilhouetteDrawer = (ctx, z, arena) =>
  drawCoating(ctx, z, arena, true);
export const drawStickyHoneyZone: ZoneSilhouetteDrawer = (ctx, z, arena) =>
  drawCoating(ctx, z, arena, false);
