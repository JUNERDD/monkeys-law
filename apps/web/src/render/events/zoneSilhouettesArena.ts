import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { EMPTY_LINE_DASH } from './eventCommon.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';
import { fillLinearZone, fillRadialZone } from './zoneFill.js';

const GENERIC_ZONE_DASH: number[] = [10, 7];
const BEACON_LIFT_MULTS = [0, 0.55] as const;

export const drawOverdriveBeaconZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, r * 0.72);
  ctx.lineTo(-r * 0.36, -r * 1.3);
  ctx.lineTo(r * 0.36, -r * 1.3);
  ctx.lineTo(r * 0.78, r * 0.72);
  ctx.closePath();
  fillLinearZone(ctx, 'beacon', 0, -r * 1.35, 0, r * 0.8, r);

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3;
  traceRegularPolygon(ctx, 6, r * 0.94, time * 0.9);
  ctx.stroke();

  ctx.strokeStyle = '#E9D5FF';
  ctx.lineWidth = 2;
  traceRegularPolygon(ctx, 6, r * 0.58, -time * 1.4);
  ctx.stroke();

  const lift = (time * 54) % (r * 1.1);
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < BEACON_LIFT_MULTS.length; i++) {
    const cy = r * 0.5 - ((lift + r * BEACON_LIFT_MULTS[i]!) % (r * 1.1));
    ctx.beginPath();
    ctx.moveTo(-16, cy + 7);
    ctx.lineTo(0, cy - 7);
    ctx.lineTo(16, cy + 7);
    ctx.stroke();
  }
};

export const drawBlossomVortexZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  traceRegularPolygon(ctx, 10, r, time * 1.2);
  fillRadialZone(ctx, 'blossom', r);

  // Swept curved gust ribbons & notched blossom petals (replaces bare circular arc strokes)
  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = time * 4 + (i * Math.PI * 2) / 3;
    const rad = r * (0.46 + i * 0.2);
    const sx = Math.cos(a) * rad;
    const sy = Math.sin(a) * rad;
    const mx = Math.cos(a + 0.55) * (rad * 1.16);
    const my = Math.sin(a + 0.55) * (rad * 1.16);
    const ex = Math.cos(a + 1.05) * (rad * 0.9);
    const ey = Math.sin(a + 1.05) * (rad * 0.9);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  ctx.fillStyle = '#FFE4E6';
  for (let i = 0; i < 5; i++) {
    const a = time * 3.2 + (i * Math.PI * 2) / 5;
    const dist = r * (0.38 + (i % 3) * 0.22);
    ctx.save();
    ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    ctx.rotate(a + 0.8);
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-1, -5, 6, -1.6);
    ctx.lineTo(4, 0);
    ctx.lineTo(6, 1.6);
    ctx.quadraticCurveTo(-1, 5, -6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
};

export const drawMagmaVentZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, w, h, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const ventW = isRectShape ? w : r * 1.9;
  const ventH = isRectShape ? h : Math.max(36, r * 0.72);
  const vhw = ventW * 0.5;
  const vhh = ventH * 0.5;

  ctx.globalAlpha = maxFillAlpha;
  ctx.beginPath();
  ctx.moveTo(-vhw, vhh);
  ctx.lineTo(-vhw * 0.72, -vhh * 0.45);
  ctx.lineTo(-vhw * 0.25, vhh * 0.15);
  ctx.lineTo(0, -vhh * 0.7);
  ctx.lineTo(vhw * 0.3, vhh * 0.12);
  ctx.lineTo(vhw * 0.76, -vhh * 0.42);
  ctx.lineTo(vhw, vhh);
  ctx.closePath();
  fillLinearZone(ctx, 'magma', 0, vhh, 0, -vhh, vhw);

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  for (let i = -1; i <= 1; i++) {
    const sx = i * vhw * 0.45;
    const shift = (time * 30 + (i + 2) * 9) % 24;
    ctx.beginPath();
    ctx.moveTo(sx, -vhh * 0.3 - shift);
    ctx.quadraticCurveTo(sx + 6, -vhh * 0.7 - shift, sx - 4, -vhh * 1.15 - shift);
    ctx.stroke();
  }
};

const HONEY_LOBE_RADII = [1.02, 0.84, 1.06, 0.88, 0.98, 0.82, 1.04, 0.86] as const;

/**
 * Smooth organic bezier-lobe honey puddle with pooled amber depth and curved cel specular drips
 * (replaces the old 10-vertex jagged polygon).
 */
export const drawStickyHoneyZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { isRectShape, hw, hh, r, maxFillAlpha, maxStrokeAlpha } = zctx;
  const rx = isRectShape ? hw : r;
  const ry = isRectShape ? hh : r * 0.65;
  const n = HONEY_LOBE_RADII.length;

  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i * Math.PI * 2) / n;
    const a1 = ((i + 1) * Math.PI * 2) / n;
    const aMid = (a0 + a1) * 0.5;
    const r0 = HONEY_LOBE_RADII[i]!;
    const r1 = HONEY_LOBE_RADII[(i + 1) % n]!;
    const rMid = (r0 + r1) * 0.5 + (i % 2 === 0 ? 0.14 : -0.05);
    const sx = Math.cos(a0) * rx * r0;
    const sy = Math.sin(a0) * ry * r0;
    const cx = Math.cos(aMid) * rx * rMid;
    const cy = Math.sin(aMid) * ry * rMid;
    const ex = Math.cos(a1) * rx * r1;
    const ey = Math.sin(a1) * ry * r1;
    if (i === 0) ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Curved glossy cel honey drip highlights
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.moveTo(-rx * 0.48, -ry * 0.24);
  ctx.quadraticCurveTo(-rx * 0.22, -ry * 0.42, -rx * 0.04, -ry * 0.16);
  ctx.quadraticCurveTo(-rx * 0.28, -ry * 0.24, -rx * 0.48, -ry * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(rx * 0.14, ry * 0.18);
  ctx.quadraticCurveTo(rx * 0.36, ry * 0.06, rx * 0.48, ry * 0.24);
  ctx.quadraticCurveTo(rx * 0.32, ry * 0.28, rx * 0.14, ry * 0.18);
  ctx.closePath();
  ctx.fill();
};

export const drawGenericZoneSilhouette: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { zone, isRectShape, w, h, hw, hh, r, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = zone.color || CANVAS_GOLD;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 12);
    ctx.fill();
  } else {
    traceRegularPolygon(ctx, 8, r, Math.PI / 8);
    ctx.fill();
  }

  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = zone.color || CANVAS_GOLD;
  ctx.lineWidth = 3;
  ctx.setLineDash(GENERIC_ZONE_DASH);
  ctx.lineDashOffset = -time * 28;
  if (isRectShape) {
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 12);
    ctx.stroke();
  } else {
    traceRegularPolygon(ctx, 8, r, Math.PI / 8);
    ctx.stroke();
  }
  ctx.setLineDash(EMPTY_LINE_DASH);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4;
  traceRegularPolygon(ctx, 4, Math.min(22, (isRectShape ? Math.min(hw, hh) : r) * 0.42), 0);
  ctx.stroke();
};
