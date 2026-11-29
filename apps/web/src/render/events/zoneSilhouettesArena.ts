import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { traceEventFootprint, eventSurfaceY } from './eventFootprint.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';

export { drawOverdriveBeaconZone } from './zoneBeaconDraw.js';

export const drawBlossomVortexZone: ZoneSilhouetteDrawer = (ctx, zctx) => {
  const { maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const r = zctx.isRectShape ? Math.min(zctx.hw, zctx.hh) : zctx.r;
  ctx.globalAlpha = maxFillAlpha * 0.66;
  ctx.fillStyle = '#C78294';
  traceEventFootprint(ctx, r, r, false);
  ctx.fill();

  // Swept curved gust ribbons & notched blossom petals (replaces bare circular arc strokes)
  ctx.globalAlpha = maxStrokeAlpha;
  ctx.strokeStyle = '#DC9A92';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = time * 1.75 + (i * Math.PI * 2) / 3;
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
    const a = time * 1.9 + (i * Math.PI * 2) / 5;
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

export const drawMagmaVentZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  const floor = z.groundOffsetY;
  const y = eventSurfaceY(hh, floor, hh * 0.32);
  const depth = Math.min(12, hh * 0.58);
  ctx.save();
  ctx.translate(0, y);
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.fillStyle = '#65463C';
  ctx.strokeStyle = '#463C36';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  ctx.lineTo(-hw * 0.66, -depth * 0.65);
  ctx.lineTo(-hw * 0.28, -depth * 0.38);
  ctx.lineTo(-hw * 0.16, -depth * 0.9);
  ctx.lineTo(hw * 0.04, -depth * 0.42);
  ctx.lineTo(hw * 0.43, -depth * 0.72);
  ctx.lineTo(hw * 0.62, -depth * 0.36);
  ctx.lineTo(hw, -depth * 0.22);
  ctx.lineTo(hw * 0.59, depth * 0.2);
  ctx.lineTo(hw * 0.25, depth * 0.08);
  ctx.lineTo(-hw * 0.29, depth * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#F2B464';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.76, -depth * 0.11);
  ctx.lineTo(-hw * 0.27, -depth * 0.12);
  ctx.lineTo(-hw * 0.12, -depth * 0.44);
  ctx.lineTo(hw * 0.04, -depth * 0.12);
  ctx.lineTo(hw * 0.43, -depth * 0.43);
  ctx.stroke();
  ctx.fillStyle = '#E8A360';
  for (let i = 0; i < 3; i++) {
    const t = (((z.time * 0.7 + i / 3) % 1) + 1) % 1;
    const x = (i - 1) * hw * 0.44 + Math.sin(t * 4 + i) * 3;
    const ey = -depth * 0.35 - t * Math.min(30, hh * 1.1);
    const grain = Math.sin(t * Math.PI) * Math.min(3, hw * 0.09);
    ctx.beginPath();
    ctx.moveTo(x, ey - grain * 1.6);
    ctx.quadraticCurveTo(x + grain * 1.4, ey, x, ey + grain);
    ctx.quadraticCurveTo(x - grain, ey, x, ey - grain * 1.6);
    ctx.fill();
  }
  ctx.restore();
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
  const { zone, maxFillAlpha, maxStrokeAlpha, time } = zctx;
  const size = Math.min(22, (zctx.isRectShape ? Math.min(zctx.hw, zctx.hh) : zctx.r) * 0.42);
  const lift = Math.sin(time * 2.4) * size * 0.1;
  ctx.globalAlpha = maxFillAlpha;
  ctx.fillStyle = zone.color || CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size, lift);
  ctx.quadraticCurveTo(-size * 0.32, lift - size * 0.07, 0, lift - size * 0.82);
  ctx.quadraticCurveTo(size * 0.23, lift - size * 0.2, size, lift);
  ctx.lineTo(size * 0.28, lift + size * 0.24);
  ctx.lineTo(0, lift + size * 0.79);
  ctx.quadraticCurveTo(-size * 0.24, lift + size * 0.17, -size, lift);
  ctx.fill();
  ctx.globalAlpha = maxStrokeAlpha;
  ctx.stroke();
  ctx.fillStyle = '#F8E9CA';
  ctx.beginPath();
  ctx.moveTo(-size * 0.5, lift);
  ctx.lineTo(0, lift - size * 0.49);
  ctx.lineTo(-size * 0.12, lift);
  ctx.closePath();
  ctx.fill();
};
