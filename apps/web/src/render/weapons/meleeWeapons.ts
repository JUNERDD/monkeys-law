import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  drawCelWoodGrain,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import type { WeaponDrawMode, WeaponVectorDrawer } from './types.js';

/**
 * Self-contained tapered cel-inked melee swing smear ribbon with tinted wake,
 * directional speed-lines, and a 4-point impact star tip (zero plain circles).
 */
export function drawMeleeSwingSmear(
  ctx: CanvasRenderingContext2D,
  r: number,
  swingFade: number,
  edgeTint: string,
  reachMult = 1.85,
): void {
  const rad = r * reachMult;
  const inner = rad * 0.64;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.globalAlpha = 0.86 * swingFade;
  ctx.fillStyle = edgeTint;
  ctx.beginPath();
  ctx.arc(0, 0, rad + 2.5, -1.28, 0.96);
  ctx.quadraticCurveTo(rad * 0.52, rad * 0.72, Math.cos(-1.28) * inner, Math.sin(-1.28) * inner);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.2);

  ctx.globalAlpha = 0.94 * swingFade;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.94, -1.08, 0.9);
  ctx.arc(0, 0, inner + 3, 0.86, -1.08, true);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.72 * swingFade;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, inner - 3, -1.32, 0.35);
  ctx.stroke();

  const tipA = 0.92;
  ctx.globalAlpha = 0.95 * swingFade;
  const sr = Math.max(4.5, r * 0.28) * swingFade;
  drawCelFourPointStar(
    ctx,
    Math.cos(tipA) * rad * 0.9,
    Math.sin(tipA) * rad * 0.9,
    sr,
    '#FFFFFF',
    1.4,
  );
  ctx.restore();
}

export function drawHammerBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  const u = isIcon ? r * 0.62 : r;
  const inkW = isIcon ? 2.0 : 2.6;
  if (isIcon) {
    ctx.translate(-u * 0.36, u * 0.36);
    ctx.rotate(-0.78);
  }
  const haftH = Math.max(4.5, u * 0.23);
  const haftX = -u * 0.42;
  const haftLen = u * 1.66;
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.roundRect(haftX, -haftH * 0.5, haftLen, haftH, 2.2);
  ctx.fill();
  ctx.fillStyle = '#78350F';
  ctx.fillRect(haftX + 1, 0, haftLen - 2, haftH * 0.44);
  drawCelWoodGrain(ctx, haftX + u * 0.5, -haftH * 0.42, haftLen * 0.42, haftH * 0.84, 2, false);
  drawCelGripWrap(ctx, haftX + 2, 0, u * 0.56, haftH * 0.92, 4, '#451A03', '#78350F', false);
  ctx.beginPath();
  ctx.roundRect(haftX, -haftH * 0.5, haftLen, haftH, 2.2);
  strokeCelContour(ctx, inkW);
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.roundRect(haftX - 4, -haftH * 0.64, 5.5, haftH * 1.28, 2);
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));
  const headX = u * 0.9;
  const headW = isIcon ? u * 0.78 : 20;
  const headH = isIcon ? u * 1.28 : 30;
  const bevel = Math.min(4.5, headW * 0.22);
  const traceHead = (): void => {
    ctx.beginPath();
    ctx.moveTo(headX + bevel, -headH * 0.5);
    ctx.lineTo(headX + headW - bevel, -headH * 0.5);
    ctx.lineTo(headX + headW, -headH * 0.5 + bevel);
    ctx.lineTo(headX + headW, headH * 0.5 - bevel);
    ctx.lineTo(headX + headW - bevel, headH * 0.5);
    ctx.lineTo(headX + bevel, headH * 0.5);
    ctx.lineTo(headX, headH * 0.5 - bevel);
    ctx.lineTo(headX, -headH * 0.5 + bevel);
    ctx.closePath();
  };
  ctx.fillStyle = '#D97706';
  traceHead();
  ctx.fill();
  ctx.fillStyle = '#B45309';
  ctx.fillRect(headX + 1.5, 1, headW - 3, headH * 0.44);
  const bandW = Math.max(4, headW * 0.26);
  const bandX = headX + (headW - bandW) * 0.5;
  ctx.fillStyle = '#475569';
  ctx.fillRect(bandX, -headH * 0.5 + 1, bandW, headH - 2);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bandX, 1, bandW, headH * 0.45);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.strokeRect(bandX, -headH * 0.5 + 1, bandW, headH - 2);
  drawCelMetalBevel(ctx, headX + 1, -headH * 0.5, headW - 2, headH, '#FEF08A', '#78350F', 3);
  drawCelHighlightRim(ctx, headX + 2.5, -headH * 0.36, headW * 0.24, headH * 0.3, 1.8, '#FFFBEB');
  traceHead();
  strokeCelContour(ctx, inkW);
  const rMid = bandX + bandW * 0.5;
  drawCelRivetRow(ctx, rMid, -headH * 0.3, rMid, headH * 0.3, 3, isIcon ? 1.4 : 1.7, '#CBD5E1');
}

export function drawKatanaBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  const u = isIcon ? r * 0.64 : r;
  const inkW = isIcon ? 2.0 : 2.6;
  if (isIcon) {
    ctx.translate(-u * 0.45, u * 0.45);
    ctx.rotate(-0.78);
  }

  const hiltW = u * 0.56;
  const hiltH = Math.max(4.6, u * 0.24);
  drawCelGripWrap(ctx, -hiltW, 0, hiltW, hiltH, 4, '#1F2937', '#B91C1C', true);
  ctx.beginPath();
  ctx.roundRect(-hiltW, -hiltH * 0.5, hiltW, hiltH, 1.5);
  strokeCelContour(ctx, Math.max(1.8, inkW * 0.9));

  ctx.fillStyle = CANVAS_GOLD;
  ctx.beginPath();
  ctx.roundRect(-hiltW - 3.5, -hiltH * 0.58, 4.5, hiltH * 1.16, 1.6);
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.5, inkW * 0.78));

  const topB = Math.max(2.6, u * 0.16);
  const botB = Math.max(3.2, u * 0.2);
  const traceBlade = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, -topB);
    ctx.quadraticCurveTo(u * 0.92, -Math.max(4.8, u * 0.3), u * 1.82, -1.6);
    ctx.lineTo(u * 1.6, botB);
    ctx.quadraticCurveTo(u * 0.84, 1.4, 0, topB);
    ctx.closePath();
  };

  ctx.fillStyle = '#E0F2FE';
  traceBlade();
  ctx.fill();
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(u * 0.86, -0.8, u * 1.72, -0.4);
  ctx.lineTo(u * 1.6, botB);
  ctx.quadraticCurveTo(u * 0.84, 1.4, 0, topB);
  ctx.closePath();
  ctx.fill();

  // Wavy tempered hamon line + cutting edge sheen
  ctx.strokeStyle = '#BAE6FD';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(u * 0.14, -0.6);
  for (let i = 1; i <= 5; i++) {
    ctx.lineTo(u * (0.14 + (i / 5) * 1.38), -1.2 + (i % 2 === 0 ? -1.1 : 0.7));
  }
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(u * 0.14, -topB * 0.72);
  ctx.quadraticCurveTo(u * 0.9, -Math.max(3.6, u * 0.22), u * 1.66, -1.5);
  ctx.stroke();

  traceBlade();
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0.5, -topB * 0.92, Math.max(4, u * 0.16), topB * 1.84);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.strokeRect(0.5, -topB * 0.92, Math.max(4, u * 0.16), topB * 1.84);

  const guardW = Math.max(4.6, u * 0.24);
  const guardH = Math.max(11, u * 0.72);
  ctx.fillStyle = CANVAS_GOLD;
  ctx.beginPath();
  ctx.ellipse(-guardW * 0.2, 0, guardW * 0.62, guardH * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#CA8A04';
  ctx.beginPath();
  ctx.ellipse(-guardW * 0.2, guardH * 0.12, guardW * 0.5, guardH * 0.34, 0, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-guardW * 0.2, 0, guardW * 0.62, guardH * 0.5, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, Math.max(1.8, inkW * 0.9));
}

export function drawGreatswordBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  r: number,
): void {
  const isIcon = mode === 'icon';
  const u = isIcon ? r * 0.54 : r;
  const inkW = isIcon ? 2.0 : 2.6;
  if (isIcon) {
    ctx.translate(-u * 0.45, u * 0.45);
    ctx.rotate(-0.78);
  }

  const gripW = u * 0.54;
  const gripH = Math.max(5.2, u * 0.26);
  drawCelGripWrap(ctx, -gripW, 0, gripW, gripH, 4, '#5C2D12', '#92400E', false);
  ctx.beginPath();
  ctx.roundRect(-gripW, -gripH * 0.5, gripW, gripH, 2);
  strokeCelContour(ctx, Math.max(1.8, inkW * 0.9));

  ctx.fillStyle = CANVAS_GOLD;
  ctx.beginPath();
  ctx.moveTo(-gripW - 7, 0);
  ctx.lineTo(-gripW - 2.5, -gripH * 0.72);
  ctx.lineTo(-gripW + 1.5, 0);
  ctx.lineTo(-gripW - 2.5, gripH * 0.72);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));

  const bw = isIcon ? u * 0.36 : 8.2;
  const tipW = isIcon ? u * 0.48 : 10.4;
  const traceBlade = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, -bw);
    ctx.lineTo(u * 1.76, -tipW);
    ctx.lineTo(u * 2.18, 0);
    ctx.lineTo(u * 1.76, tipW);
    ctx.lineTo(0, bw);
    ctx.closePath();
  };

  ctx.fillStyle = '#E53935';
  traceBlade();
  ctx.fill();
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(u * 2.18, 0);
  ctx.lineTo(u * 1.76, tipW);
  ctx.lineTo(0, bw);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FCA5A5';
  ctx.beginPath();
  ctx.moveTo(u * 0.08, -bw + 1);
  ctx.lineTo(u * 1.72, -tipW + 1.2);
  ctx.lineTo(u * 2.04, -1.2);
  ctx.lineTo(u * 1.66, -tipW * 0.56);
  ctx.lineTo(u * 0.08, -bw * 0.56);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFE14D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(Math.max(3, u * 0.18), -2.2, u * 1.46, 4.4, 2);
  ctx.fill();
  ctx.stroke();

  traceBlade();
  strokeCelContour(ctx, inkW);

  const guardW = isIcon ? Math.max(5, u * 0.32) : 7.5;
  const guardH = isIcon ? u * 1.24 : 27;
  ctx.fillStyle = CANVAS_GOLD;
  ctx.beginPath();
  ctx.moveTo(-guardW * 0.65, -guardH * 0.42);
  ctx.lineTo(guardW * 0.45, -guardH * 0.54);
  ctx.lineTo(guardW * 0.65, -guardH * 0.24);
  ctx.lineTo(guardW * 0.65, guardH * 0.24);
  ctx.lineTo(guardW * 0.45, guardH * 0.54);
  ctx.lineTo(-guardW * 0.65, guardH * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#CA8A04';
  ctx.fillRect(-guardW * 0.55, 1, guardW * 1.05, guardH * 0.38);
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(3.6, 0);
  ctx.lineTo(0, 4);
  ctx.lineTo(-3.6, 0);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 1.3);
  drawCelSpecularDot(ctx, -1, -1.2, 1.1, 0.9);
}

export const drawHammerVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held' && opts.swinging)
    drawMeleeSwingSmear(ctx, opts.scale, opts.swingFade, '#FEF08A', 1.78);
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawHammerBase(ctx, opts.mode, opts.scale);
};

export const drawKatanaVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held' && opts.swinging)
    drawMeleeSwingSmear(ctx, opts.scale, opts.swingFade, '#BAE6FD', 1.88);
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawKatanaBase(ctx, opts.mode, opts.scale);
};

export const drawGreatswordVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held' && opts.swinging)
    drawMeleeSwingSmear(ctx, opts.scale, opts.swingFade, '#FDE047', 2.12);
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawGreatswordBase(ctx, opts.mode, opts.scale);
};
