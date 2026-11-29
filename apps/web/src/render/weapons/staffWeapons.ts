import { drawCelSpecularDot } from '../mascot/celArtStyle.js';
import { drawCelGemFacets, strokeCelContour } from '../mascot/celDetailPrimitives.js';
import type { WeaponDrawMode, WeaponVectorDrawer } from './types.js';

/**
 * Canonical hand-inked cel-vector elemental staves (`frost_staff`, `lightning_rod`).
 * Draws angled shafts without extra `ctx.rotate()` calls in `'held'` mode to preserve
 * horizontal aim/recoil invariants.
 */

function drawStaffShaftPolygon(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfW: number,
  baseColor: string,
  shadeColor: string,
  inkW: number,
): { ux: number; uy: number; nx: number; ny: number; len: number } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(x0 - nx * halfW, y0 - ny * halfW);
    ctx.lineTo(x1 - nx * halfW, y1 - ny * halfW);
    ctx.lineTo(x1 + nx * halfW, y1 + ny * halfW);
    ctx.lineTo(x0 + nx * halfW, y0 + ny * halfW);
    ctx.closePath();
  };
  ctx.fillStyle = baseColor;
  trace();
  ctx.fill();
  ctx.fillStyle = shadeColor;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 + nx * halfW, y1 + ny * halfW);
  ctx.lineTo(x0 + nx * halfW, y0 + ny * halfW);
  ctx.closePath();
  ctx.fill();
  trace();
  strokeCelContour(ctx, inkW);
  return { ux, uy, nx, ny, len };
}

export function drawFrostStaffBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  if (isIcon) {
    ctx.translate(-r * 0.42, r * 0.42);
    ctx.rotate(-0.78);
  }
  const u = isIcon ? r * 0.8 : r;
  const inkW = isIcon ? 2.0 : 2.6;
  const x0 = -u * 0.32;
  const y0 = isIcon ? 0 : 6;
  const x1 = u * 1.15;
  const y1 = isIcon ? 0 : -8;
  const halfW = isIcon ? Math.max(2.2, u * 0.12) : 3.2;
  const { ux, uy, nx, ny, len } = drawStaffShaftPolygon(
    ctx,
    x0,
    y0,
    x1,
    y1,
    halfW,
    '#0369A1',
    '#0C4A6E',
    inkW,
  );

  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const t = len * (0.2 + i * 0.12);
    const px = x0 + ux * t;
    const py = y0 + uy * t;
    ctx.moveTo(px - nx * halfW, py - ny * halfW);
    ctx.lineTo(px + ux * 3 + nx * halfW, py + uy * 3 + ny * halfW);
  }
  ctx.stroke();

  // Sculpted silver claw prongs cradling the faceted frost gem
  const baseX = x1 - ux * 4;
  const baseY = y1 - uy * 4;
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(baseX - nx * halfW * 1.5, baseY - ny * halfW * 1.5);
  ctx.lineTo(x1 + ux * 9 - nx * halfW * 2.5, y1 + uy * 9 - ny * halfW * 2.5);
  ctx.lineTo(x1 + ux * 4 - nx * halfW * 0.7, y1 + uy * 4 - ny * halfW * 0.7);
  ctx.lineTo(x1 + ux * 4 + nx * halfW * 0.7, y1 + uy * 4 + ny * halfW * 0.7);
  ctx.lineTo(x1 + ux * 9 + nx * halfW * 2.5, y1 + uy * 9 + ny * halfW * 2.5);
  ctx.lineTo(baseX + nx * halfW * 1.5, baseY + ny * halfW * 1.5);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.78));

  drawCelGemFacets(
    ctx,
    u * 1.28,
    isIcon ? 0 : -9,
    isIcon ? u * 0.44 : u * 0.36,
    isIcon ? u * 0.44 : 10,
    '#38BDF8',
    '#0284C7',
    '#E0F2FE',
    inkW,
  );
}

export function drawLightningRodBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  if (isIcon) {
    ctx.translate(-r * 0.4, r * 0.42);
    ctx.rotate(-0.78);
  }
  const u = isIcon ? r * 0.82 : r;
  const inkW = isIcon ? 2.0 : 2.6;
  const x0 = -u * 0.32;
  const y0 = isIcon ? 0 : 6;
  const x1 = u * 1.15;
  const y1 = isIcon ? 0 : -8;
  const halfW = isIcon ? Math.max(2.2, u * 0.12) : 3.1;
  const { ux, uy, nx, ny, len } = drawStaffShaftPolygon(
    ctx,
    x0,
    y0,
    x1,
    y1,
    halfW,
    '#B45309',
    '#78350F',
    inkW,
  );

  // Brass & storm-ceramic insulator rings along upper shaft
  for (let i = 0; i < 3; i++) {
    const t = len * (0.48 + i * 0.16);
    const rx = x0 + ux * t;
    const ry = y0 + uy * t;
    const rh = halfW * (1.45 + i * 0.18);
    ctx.fillStyle = i % 2 === 0 ? '#F59E0B' : '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(rx - ux * 2 - nx * rh, ry - uy * 2 - ny * rh);
    ctx.lineTo(rx + ux * 2.2 - nx * rh, ry + uy * 2.2 - ny * rh);
    ctx.lineTo(rx + ux * 2.2 + nx * rh, ry + uy * 2.2 + ny * rh);
    ctx.lineTo(rx - ux * 2 + nx * rh, ry - uy * 2 + ny * rh);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, Math.max(1.5, inkW * 0.72));
  }

  const ox = u * 1.2;
  const oy = isIcon ? 0 : -10;
  const orbR = isIcon ? u * 0.27 : 6.8;
  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.arc(ox, oy, orbR * 0.9, 0.25, Math.PI - 0.15);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);
  drawCelSpecularDot(ctx, ox - orbR * 0.3, oy - orbR * 0.3, orbR * 0.28);
}

export function drawLightningRodOverlay(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
  time: number,
): void {
  const isIcon = mode === 'icon';
  const u = isIcon ? r * 0.82 : r;
  ctx.save();
  if (isIcon) {
    ctx.translate(-r * 0.4, r * 0.42);
    ctx.rotate(-0.78);
  }
  const ox = u * 1.2;
  const oy = isIcon ? 0 : -10;
  const orbR = isIcon ? u * 0.27 : 6.8;
  const ripple = Math.sin(time * 16.4) * orbR * 0.13;
  ctx.fillStyle = '#78B7BE';
  ctx.strokeStyle = '#475453';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(ox - orbR * 0.41, oy + orbR * 0.63);
  ctx.quadraticCurveTo(
    ox - orbR * 0.82,
    oy + orbR * 0.62,
    ox - orbR * 0.97,
    oy + orbR * 0.83 + ripple,
  );
  ctx.quadraticCurveTo(ox - orbR * 1.18, oy + orbR * 0.89, ox - orbR * 1.45, oy + orbR * 0.48);
  ctx.quadraticCurveTo(ox - orbR * 1.17, oy + orbR * 0.63, ox - orbR, oy + orbR * 0.55 + ripple);
  ctx.quadraticCurveTo(ox - orbR * 0.72, oy + orbR * 0.35, ox - orbR * 0.41, oy + orbR * 0.63);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#ECF2CE';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox - orbR * 1.34, oy + orbR * 0.6);
  ctx.quadraticCurveTo(
    ox - orbR * 1.12,
    oy + orbR * 0.78,
    ox - orbR * 0.84,
    oy + orbR * 0.6 + ripple,
  );
  ctx.stroke();
  ctx.restore();
}

export const drawFrostStaffVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawFrostStaffBase(ctx, opts.mode, opts.scale);
};

export const drawLightningRodVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  ctx.save();
  drawLightningRodBase(ctx, opts.mode, opts.scale);
  ctx.restore();
  drawLightningRodOverlay(ctx, opts.mode, opts.scale, opts.time);
};
