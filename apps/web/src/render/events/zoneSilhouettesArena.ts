import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { magmaVentSurfaceY } from './eventFootprint.js';
import { drawWaxSeal } from './entitySilhouettesTraps.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';

export { drawOverdriveBeaconZone } from './zoneBeaconDraw.js';

export const drawBlossomVortexZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const r = z.isRectShape ? Math.min(z.hw, z.hh) : z.r;
  const petal = Math.min(10.5, r * 0.137);
  const seed = z.zone.x * 0.017 - z.zone.y * 0.011;
  const power = Math.min(2, Math.abs(z.zone.strength));
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const cycle = z.time * (0.23 + power * 0.045 + (i % 3) * 0.027) + seed + i * 0.393;
    const t = cycle - Math.floor(cycle);
    const fade = Math.min(1, t * 9, (1 - t) * 9);
    const a = seed + i * 1.83 + i * i * 0.28 + t * (3.2 + 1.45 * t);
    // Two loose petals skim the outer draft while the rest curl towards the roots.
    const outer = i === 0 || i === 5;
    const dist = (r - petal) * (outer ? 0.99 - 0.09 * t : 0.94 - t * 0.69);
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    const length = petal * (0.61 + (i % 3) * 0.16);
    if (i === 0 || i === 3 || i === 7) {
      const reach = Math.min(r - petal * 0.2, dist + r * 0.045);
      ctx.globalAlpha = z.maxStrokeAlpha * fade * 0.76;
      ctx.strokeStyle = i === 3 ? '#CF8CA0' : '#F1C4BA';
      ctx.lineWidth = Math.min(1.9, r * 0.038);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.48) * reach, Math.sin(a - 0.48) * reach);
      ctx.quadraticCurveTo(Math.cos(a - 0.23) * reach, Math.sin(a - 0.23) * reach, x, y);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + 1.65 + 0.39 * Math.sin(11 * t + i));
    const fold = length * (0.27 + 0.3 * Math.abs(Math.cos(10.1 * t + i)));
    ctx.globalAlpha = z.maxFillAlpha * fade;
    ctx.fillStyle = i % 3 === 1 ? '#D45579' : '#F8A9B0';
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.bezierCurveTo(-length * 0.42, -fold, length * 0.34, -fold * 1.6, length, -fold * 0.46);
    ctx.quadraticCurveTo(length * 0.94, -fold * 0.07, length * 0.57, fold * 0.05);
    ctx.quadraticCurveTo(length * 1.18, fold * 0.76, length * 0.4, fold);
    ctx.quadraticCurveTo(-length * 0.22, fold * 1.09, -length, 0);
    ctx.fill();
    ctx.globalAlpha = z.maxStrokeAlpha * fade;
    ctx.strokeStyle = '#FFE1CA';
    ctx.lineWidth = Math.min(1.45, length * 0.2);
    ctx.beginPath();
    ctx.moveTo(-length * 0.76, 0);
    ctx.quadraticCurveTo(0, -fold * 0.57, length * 0.52, -fold * 0.37);
    ctx.stroke();
    ctx.restore();
  }
};

export const drawMagmaVentZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  const y = magmaVentSurfaceY(z.zone, hh, z.groundOffsetY);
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

export const drawGenericZoneSilhouette: ZoneSilhouetteDrawer = (ctx, z) => {
  const size = Math.min(22, (z.isRectShape ? Math.min(z.hw, z.hh) : z.r) * 0.42);
  ctx.save();
  ctx.translate(0, Math.sin(z.time * 2.4) * size * 0.08);
  ctx.globalAlpha = z.maxStrokeAlpha;
  drawWaxSeal(ctx, size, z.zone.color || CANVAS_GOLD);
  ctx.restore();
};
