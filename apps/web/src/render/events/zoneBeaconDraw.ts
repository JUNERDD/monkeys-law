import { ZONE_MAX_ALPHA } from '@monkeys-law/shared';
import type { PackedArena } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { overdriveLampScale, fillEventMargins, traceEventFootprint } from './eventFootprint.js';
import { overdriveLampOffset } from './holdoutBeaconSurface.js';
import { drawRangeOnSurfaces } from '../props/surfaceRange.js';
import type { ZoneSilhouetteContext } from './eventCommon.js';

const BRASS = '#E7B75F';
const JADE = '#52CBB2';

function drawBeaconLamp(ctx: CanvasRenderingContext2D, charge: number, time: number): void {
  // The curved vanes stay visible on either side when a fighter or prop passes in front of the lamp.
  for (let side = -1; side <= 1; side += 2) {
    ctx.save();
    ctx.scale(side, 1);
    const swing = Math.sin(time * 2.1) * 1.5 - charge * 2;
    ctx.fillStyle = '#765032';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(5, 13);
    ctx.quadraticCurveTo(29, 13, 42, -4 + swing);
    ctx.quadraticCurveTo(53, -5 + swing, 54, -15 + swing);
    ctx.lineTo(44, -13 + swing);
    ctx.lineTo(49, -25 + swing);
    ctx.quadraticCurveTo(35, -20 + swing, 29, -8 + swing);
    ctx.quadraticCurveTo(19, 3, 6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EDBC6E';
    ctx.beginPath();
    ctx.moveTo(11, 8);
    ctx.quadraticCurveTo(26, 7, 37, -10 + swing);
    ctx.lineTo(44, -17 + swing);
    ctx.quadraticCurveTo(33, 6, 11, 8);
    ctx.fill();
    const rise = (((time * 0.75 + (side === 1 ? 0.38 : 0)) % 1) + 1) % 1;
    const x = 41 - 7 * rise;
    const y = -23 + swing - rise * 18;
    ctx.fillStyle = '#88E4C9';
    ctx.strokeStyle = '#334941';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 4);
    ctx.quadraticCurveTo(x + 3, y + 3, x - 4, y + 5);
    ctx.quadraticCurveTo(x - 3, y - 1, x + 4, y - 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // A pair of chased brass horns holds an open cup around the floating seed of light.
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.7;
  ctx.fillStyle = '#AA7644';
  ctx.beginPath();
  ctx.moveTo(-18, -10);
  ctx.bezierCurveTo(-25, 2, -17, 13, -7, 16);
  ctx.lineTo(-4, 21);
  ctx.quadraticCurveTo(0, 23, 4, 21);
  ctx.lineTo(7, 16);
  ctx.bezierCurveTo(20, 12, 23, 0, 17, -12);
  ctx.bezierCurveTo(18, -1, 11, 8, 5, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-5, 8);
  ctx.quadraticCurveTo(-15, 5, -18, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = BRASS;
  ctx.beginPath();
  ctx.moveTo(-18, -6);
  ctx.quadraticCurveTo(-18, 9, -6, 12);
  ctx.lineTo(0, 10);
  ctx.lineTo(-3, 15);
  ctx.quadraticCurveTo(-16, 14, -18, -6);
  ctx.fill();

  ctx.translate(0, Math.sin(time * 2.6) * 1.6 - charge * 2);
  ctx.fillStyle = '#258E81';
  ctx.beginPath();
  ctx.moveTo(1, -21);
  ctx.bezierCurveTo(0, -13, 12, -10, 9, -3);
  ctx.quadraticCurveTo(7, 2, 0, 5);
  ctx.quadraticCurveTo(-13, 0, -8, -8);
  ctx.quadraticCurveTo(-3, -13, 1, -21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B2F5CC';
  ctx.beginPath();
  ctx.moveTo(-1, -12);
  ctx.quadraticCurveTo(0, -8, -2, -4);
  ctx.lineTo(2, -6);
  ctx.quadraticCurveTo(3, -1, -1, 1);
  ctx.quadraticCurveTo(-7, -2, -4, -7);
  ctx.closePath();
  ctx.fill();
}

export function drawOverdriveBeaconZone(
  ctx: CanvasRenderingContext2D,
  z: ZoneSilhouetteContext,
  arena?: PackedArena,
): void {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  const warning = z.zone.phase === 'telegraph';
  const charge = warning ? (z.zone.telegraphProgress ?? 0.5) : 1;
  const alpha = z.maxStrokeAlpha;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha * (0.74 + 0.26 * charge);
  ctx.fillStyle = JADE;
  fillEventMargins(ctx, hw, hh, z.isRectShape, charge);

  // The belt has a physical floor. Mark the chord where it actually intersects this field.
  const floor = z.groundOffsetY;
  const roadY = floor === undefined ? undefined : floor + z.zone.y;
  if (!z.isRectShape) {
    ctx.fillStyle = BRASS;
    drawRangeOnSurfaces(ctx, z.zone.x, z.zone.y, z.r, arena?.platforms, roadY);
  } else if (floor !== undefined && Math.abs(floor) < hh) {
    const reach = hw;
    const length = Math.min(25, reach * 0.32);
    ctx.fillStyle = BRASS;
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(side * reach, floor);
      ctx.quadraticCurveTo(
        side * (reach - length * 0.3),
        floor - 4,
        side * (reach - length),
        floor,
      );
      ctx.quadraticCurveTo(side * (reach - length * 0.3), floor + 1, side * reach, floor);
    }
    ctx.fill();
    ctx.strokeStyle = '#6D513E';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  const scale = overdriveLampScale(hw, hh, charge);
  const rotation = z.zone.rotation ?? 0;
  if (Math.abs(rotation) > 0.0005) {
    traceEventFootprint(ctx, hw, hh, z.isRectShape);
    ctx.clip();
  }
  ctx.translate(0, overdriveLampOffset(z.zone, hh, scale, arena, roadY));
  if (Math.abs(rotation) > 0.0005) ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(ZONE_MAX_ALPHA, alpha * 1.29) * (0.72 + 0.28 * charge);
  drawBeaconLamp(ctx, charge, z.time);
  ctx.restore();
}
