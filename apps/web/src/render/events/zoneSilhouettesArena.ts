import { CANVAS_GOLD } from '../arenaTheme.js';
import { magmaVentSurfaceY } from './eventFootprint.js';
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

export { drawStickyHoneyZone } from './zoneSurfaceCoatings.js';

export const drawGenericZoneSilhouette: ZoneSilhouetteDrawer = (ctx, z) => {
  // An untyped mod field has no known force or material. Intermittent glints mark its extent.
  const grains = Math.min(12, 3 + Math.ceil(z.hw / 75));
  const seed = z.zone.x * 0.019 + z.zone.y * 0.011;
  ctx.fillStyle = z.zone.color || CANVAS_GOLD;
  for (let i = 0; i < grains; i++) {
    const clock = z.time * 0.46 + i * 0.389 + seed;
    const t = clock - Math.floor(clock);
    const opacity = Math.sin(t * Math.PI);
    const u = ((i + 0.4 + (i % 3) * 0.13) / grains) * 1.9 - 0.95;
    const v = Math.sin((i + 1) * 22.73 + seed) * 0.79;
    const x = u * z.hw;
    const y = v * z.hh * (z.isRectShape ? 1 : Math.sqrt(1 - u * u));
    const length = Math.min(5.2, z.hh * 0.16, z.hw * 0.09) * (0.47 + opacity * 0.53);
    ctx.globalAlpha = z.maxStrokeAlpha * (0.34 + opacity * 0.62);
    ctx.beginPath();
    ctx.moveTo(x - length, y + length * 0.34);
    ctx.quadraticCurveTo(x, y - length * 0.42, x + length * 0.73, y - length * 0.17);
    ctx.quadraticCurveTo(x + length * 0.21, y + length * 0.49, x - length, y + length * 0.34);
    ctx.fill();
  }
};
