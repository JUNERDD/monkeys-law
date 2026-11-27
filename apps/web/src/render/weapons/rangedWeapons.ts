import { CEL_INK } from '../mascot/celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import type { WeaponDrawMode, WeaponVectorDrawer } from './types.js';

export {
  drawFrostStaffBase,
  drawFrostStaffVector,
  drawLightningRodBase,
  drawLightningRodOverlay,
  drawLightningRodVector,
} from './staffWeapons.js';

/**
 * Canonical hand-inked cel-vector ranged firearms (`slime_blaster`, `railgun`).
 * Preserves strictly horizontal `+X` orientation in `'held'` mode for recoil/aim invariants.
 */

export function drawSlimeBlasterBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  if (isIcon) ctx.translate(-r * 0.56, -r * 0.04);
  const u = isIcon ? r * 0.96 : r;
  const barrelH = isIcon ? u * 0.44 : 12.5;
  const barrelY = isIcon ? -u * 0.24 : -6.5;
  const inkW = isIcon ? 2.0 : 2.6;

  ctx.fillStyle = '#365314';
  ctx.beginPath();
  ctx.moveTo(u * 0.04, barrelY + barrelH - 2);
  ctx.lineTo(u * 0.34, barrelY + barrelH - 2);
  ctx.lineTo(u * 0.24, barrelY + barrelH + (isIcon ? u * 0.48 : 11));
  ctx.lineTo(-u * 0.04, barrelY + barrelH + (isIcon ? u * 0.44 : 10));
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, inkW);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(1.5, inkW * 0.72);
  ctx.beginPath();
  ctx.moveTo(u * 0.32, barrelY + barrelH + 1);
  ctx.quadraticCurveTo(u * 0.46, barrelY + barrelH + 6.5, u * 0.24, barrelY + barrelH + 6.5);
  ctx.stroke();

  const tankW = u * 0.58;
  const tankH = isIcon ? u * 0.32 : 8.5;
  const tankX = u * 0.18;
  const tankY = barrelY - tankH * 0.72;
  ctx.fillStyle = '#ECFCCB';
  ctx.beginPath();
  ctx.roundRect(tankX, tankY, tankW, tankH, 4);
  ctx.fill();
  ctx.fillStyle = '#A3E635';
  ctx.beginPath();
  ctx.roundRect(tankX + 1.5, tankY + tankH * 0.28, tankW - 3, tankH * 0.68, 3);
  ctx.fill();
  ctx.fillStyle = '#D9F99D';
  ctx.beginPath();
  ctx.arc(tankX + tankW * 0.3, tankY + tankH * 0.58, 1.9, 0, Math.PI * 2);
  ctx.arc(tankX + tankW * 0.65, tankY + tankH * 0.48, 1.5, 0, Math.PI * 2);
  ctx.fill();
  drawCelHighlightRim(ctx, tankX + 3, tankY + 1.5, tankW * 0.55, 2, 1, 'rgba(255,255,255,0.8)');
  ctx.beginPath();
  ctx.roundRect(tankX, tankY, tankW, tankH, 4);
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));

  ctx.fillStyle = isIcon ? '#65A30D' : '#4D7C0F';
  ctx.beginPath();
  ctx.roundRect(-4, barrelY, u * 1.16, barrelH, 4);
  ctx.fill();
  ctx.fillStyle = '#3F6212';
  ctx.fillRect(-2, barrelY + barrelH * 0.56, u * 1.12, barrelH * 0.4);
  drawCelMetalBevel(ctx, -3, barrelY, u * 1.14, barrelH, '#BEF264', '#1A2E05', 2.2);
  ctx.beginPath();
  ctx.roundRect(-4, barrelY, u * 1.16, barrelH, 4);
  strokeCelContour(ctx, inkW);
  drawCelRivetRow(
    ctx,
    4,
    barrelY + barrelH * 0.72,
    u * 0.78,
    barrelY + barrelH * 0.72,
    3,
    1.4,
    '#BEF264',
  );

  ctx.fillStyle = '#BEF264';
  ctx.beginPath();
  if (isIcon) ctx.roundRect(u * 1.04, barrelY - 2, u * 0.24, barrelH + 4, 3);
  else ctx.roundRect(u * 1.04, -8.5, 7.5, 16, 3);
  ctx.fill();
  strokeCelContour(ctx, inkW);
}

export function drawSlimeBlasterOverlay(
  ctx: CanvasRenderingContext2D,
  r: number,
  swingFade: number,
): void {
  const sr = Math.max(4, 7 * swingFade);
  drawCelFourPointStar(ctx, r * 1.32, 0, sr * 1.2, '#D9F99D', 1.4, sr);
}

export function drawRailgunBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  if (isIcon) ctx.translate(-r * 0.52, -r * 0.05);
  const u = isIcon ? r * 0.92 : r;
  const railH = isIcon ? u * 0.22 : 6.2;
  const topY = isIcon ? -u * 0.36 : -8.5;
  const botY = isIcon ? u * 0.14 : 2.3;
  const len = u * 1.56;
  const inkW = isIcon ? 2.0 : 2.6;

  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.roundRect(-u * 0.24, -u * 0.08, u * 0.36, isIcon ? u * 0.64 : 15, 3);
  ctx.fill();
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(-2, topY + railH - 1, u * 1.48, Math.max(4, botY - (topY + railH) + 2));
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(2, topY + railH + 1, u * 1.38, Math.max(1.8, (botY - topY - railH) * 0.35));

  ctx.fillStyle = '#4F46E5';
  ctx.beginPath();
  ctx.roundRect(-6, topY, len, railH, 2.5);
  ctx.roundRect(-6, botY, len, railH, 2.5);
  ctx.fill();
  ctx.fillStyle = '#3730A3';
  ctx.fillRect(-4, topY + railH * 0.55, len - 4, railH * 0.4);
  ctx.fillRect(-4, botY + railH * 0.55, len - 4, railH * 0.4);
  drawCelHighlightRim(ctx, -3, topY + 1.2, len - 8, 1.8, 1, '#A5B4FC');
  ctx.beginPath();
  ctx.roundRect(-6, topY, len, railH, 2.5);
  ctx.roundRect(-6, botY, len, railH, 2.5);
  strokeCelContour(ctx, inkW);

  for (let i = 0; i < 3; i++) {
    const cx = u * (0.28 + i * 0.36);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(cx, topY - 1.8, 5.2, botY - topY + railH + 3.6, 1.8);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(cx + 1, topY - 0.8, 1.8, botY - topY + railH + 1.6);
    strokeCelContour(ctx, Math.max(1.4, inkW * 0.65));
  }
}

export function drawRailgunOverlay(
  ctx: CanvasRenderingContext2D,
  r: number,
  swinging: boolean,
  time: number,
): void {
  const s = (swinging ? 6.5 : 4.2) + Math.sin(time * 24) * 1.0;
  drawCelFourPointStar(ctx, r * 1.48, 0, s * 1.3, '#FFFFFF', 1.4, s);
}

export const drawSlimeBlasterVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawSlimeBlasterBase(ctx, opts.mode, opts.scale);
  if (opts.mode === 'held' && opts.swinging) {
    drawSlimeBlasterOverlay(ctx, opts.scale, opts.swingFade);
  }
};

export const drawRailgunVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawRailgunBase(ctx, opts.mode, opts.scale);
  if (opts.mode === 'held') drawRailgunOverlay(ctx, opts.scale, opts.swinging, opts.time);
};
