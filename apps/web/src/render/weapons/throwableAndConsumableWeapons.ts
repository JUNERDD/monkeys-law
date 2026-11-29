import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from '../mascot/celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelRivetRow,
  strokeCelContour,
} from '../mascot/celDetailPrimitives.js';
import { drawFuseEmber } from '../props/materialReflection.js';
import type { WeaponDrawMode, WeaponVectorDrawer } from './types.js';

/** Pre-computed 32-step rainbow LUT for `star_orb` (zero per-frame `hsl(...)` allocation). */
export const STAR_ORB_PALETTE_LUT: readonly string[] = Object.freeze(
  '#F56565,#F57B52,#F59642,#F5B438,#F5CF36,#EAE63B,#C9E642,#9EE24B,#6EDB5B,#4CD476,#3CCB96,#38C2B8,#38B6D6,#42A5EA,#5290F5,#6B7CF5,#866CF5,#A163F5,#BA5EF2,#D25CE8,#E55ED8,#F062C1,#F568A6,#F56C8A,#F57170,#F5865A,#F5A446,#F5C43C,#DCE640,#8CE052,#46CE98,#4A9EF2'.split(
    ',',
  ),
);

export function sampleStarOrbPalette(time: number): string {
  const idx = Math.floor((((time * 18) % 32) + 32) % 32);
  return STAR_ORB_PALETTE_LUT[idx] ?? '#FFE14D';
}

function resolveCenteredScale(mode: WeaponDrawMode, scale: number, isBoomerang = false): number {
  if (mode === 'icon') return scale;
  return isBoomerang ? clamp(scale * 0.68, 12, 20) : clamp(scale * 0.6, 11, 19);
}

export function drawBombBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  const s = resolveCenteredScale(mode, scale);
  const bodyR = s * 0.58;
  const cy = s * 0.14;

  ctx.fillStyle = '#333640';
  ctx.beginPath();
  ctx.arc(0, cy, bodyR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1E2028';
  ctx.beginPath();
  ctx.arc(0, cy, bodyR * 0.94, 0.25, Math.PI - 0.1);
  ctx.quadraticCurveTo(s * 0.14, cy + bodyR * 0.3, bodyR * 0.88, cy + bodyR * 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(24, 20, 18, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-bodyR * 0.94, cy + s * 0.04);
  ctx.quadraticCurveTo(0, cy + s * 0.14, bodyR * 0.94, cy + s * 0.04);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, cy, bodyR, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);
  drawCelSpecularDot(ctx, -s * 0.22, -s * 0.04, s * 0.16, s * 0.1);

  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.roundRect(-s * 0.2, -s * 0.52, s * 0.4, s * 0.18, 2);
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.52);
  ctx.quadraticCurveTo(s * 0.28, -s * 0.82, s * 0.52, -s * 0.58);
  ctx.stroke();
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 1.9;
  ctx.stroke();
}

export function drawBombOverlay(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
  time: number,
): void {
  const s = resolveCenteredScale(mode, scale);
  const flicker = Math.sin(time * 18.5);
  drawFuseEmber(ctx, s * 0.52, -s * 0.58, s * (0.29 + 0.025 * flicker), flicker, false);
}

export function drawPeachHealBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  const s = resolveCenteredScale(mode, scale);
  const tracePeach = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.34);
    ctx.bezierCurveTo(s * 0.42, -s * 0.58, s * 0.72, -s * 0.08, s * 0.58, s * 0.36);
    ctx.quadraticCurveTo(s * 0.34, s * 0.68, 0, s * 0.72);
    ctx.quadraticCurveTo(-s * 0.34, s * 0.68, -s * 0.58, s * 0.36);
    ctx.bezierCurveTo(-s * 0.72, -s * 0.08, -s * 0.42, -s * 0.58, 0, -s * 0.34);
    ctx.closePath();
  };

  ctx.fillStyle = '#FB7185';
  tracePeach();
  ctx.fill();
  ctx.fillStyle = '#FDA4AF';
  ctx.beginPath();
  ctx.ellipse(-s * 0.2, -s * 0.06, s * 0.3, s * 0.34, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.moveTo(s * 0.54, s * 0.06);
  ctx.quadraticCurveTo(s * 0.54, s * 0.58, 0, s * 0.7);
  ctx.quadraticCurveTo(s * 0.14, s * 0.38, s * 0.54, s * 0.06);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(159, 18, 57, 0.55)';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.08, s * 0.06, 0, s * 0.42);
  ctx.stroke();

  tracePeach();
  strokeCelContour(ctx, inkW);
  drawCelSpecularDot(ctx, -s * 0.26, -s * 0.14, s * 0.14, s * 0.09);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.quadraticCurveTo(-s * 0.06, -s * 0.56, -s * 0.14, -s * 0.64);
  ctx.stroke();

  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.38);
  ctx.quadraticCurveTo(s * 0.24, -s * 0.72, s * 0.56, -s * 0.52);
  ctx.quadraticCurveTo(s * 0.3, -s * 0.24, 0, -s * 0.38);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));
}

export function drawStarOrbBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  const s = resolveCenteredScale(mode, scale);
  const traceStar = (outerMult: number, innerMult: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? s * outerMult : s * innerMult;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  };

  ctx.fillStyle = '#FFE14D';
  traceStar(0.8, 0.36);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  for (let i = 0; i < 5; i++) {
    const aTip = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const aNext = ((i * 2 + 1) * Math.PI) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(aTip) * s * 0.78, Math.sin(aTip) * s * 0.78);
    ctx.lineTo(Math.cos(aNext) * s * 0.36, Math.sin(aNext) * s * 0.36);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#FEF9C3';
  traceStar(0.42, 0.22);
  ctx.fill();

  traceStar(0.8, 0.36);
  strokeCelContour(ctx, inkW);
  drawCelSpecularDot(ctx, -s * 0.14, -s * 0.24, s * 0.12, s * 0.08);
}

export function drawSpringMineBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  const s = resolveCenteredScale(mode, scale);

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(-s * 0.42, s * 0.34, s * 0.84, s * 0.22, 3);
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.8));

  ctx.fillStyle = '#06B6D4';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.18, s * 0.7, s * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0E7490';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.22, s * 0.66, s * 0.32, 0, 0.1, Math.PI - 0.1);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, s * 0.18, s * 0.7, s * 0.38, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);
  drawCelRivetRow(ctx, -s * 0.46, s * 0.22, s * 0.46, s * 0.22, 3, 1.5, '#E2E8F0');

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.04, s * 0.3, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, Math.max(1.6, inkW * 0.85));
  drawCelSpecularDot(ctx, -s * 0.09, -s * 0.02, s * 0.09, s * 0.06);
}

export function drawBoomerangBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const s = resolveCenteredScale(mode, scale, true);
  if (mode === 'held') ctx.translate(s * 0.38, s * 0.37);

  // The two unequal cutting edges wrap around the open throat of the brass blade.
  ctx.fillStyle = '#CB791F';
  ctx.beginPath();
  ctx.moveTo(-s * 0.84, s * 0.97);
  ctx.quadraticCurveTo(-s * 1.02, s * 0.63, -s * 0.94, s * 0.24);
  ctx.quadraticCurveTo(-s * 0.8, s * 0.29, -s * 0.79, s * 0.08);
  ctx.bezierCurveTo(-s * 0.76, -s * 0.56, -s * 0.42, -s * 0.8, s * 0.11, -s * 0.8);
  ctx.quadraticCurveTo(s * 0.36, -s * 0.75, s * 0.31, -s * 0.91);
  ctx.quadraticCurveTo(s * 0.68, -s * 0.78, s * 0.99, -s * 0.39);
  ctx.quadraticCurveTo(s * 0.68, -s * 0.43, s * 0.47, -s * 0.25);
  ctx.quadraticCurveTo(s * 0.47, -s * 0.39, s * 0.28, -s * 0.33);
  ctx.bezierCurveTo(-s * 0.13, -s * 0.31, -s * 0.4, -s * 0.13, -s * 0.45, s * 0.24);
  ctx.lineTo(-s * 0.38, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.63, s * 0.43, -s * 0.55, s * 0.53);
  ctx.quadraticCurveTo(-s * 0.74, s * 0.67, -s * 0.84, s * 0.97);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, mode === 'icon' ? 2 : 2.6);

  ctx.strokeStyle = '#804322';
  ctx.lineWidth = s * 0.14;
  ctx.beginPath();
  ctx.moveTo(-s * 0.79, s * 0.58);
  ctx.bezierCurveTo(-s * 0.65, s * 0.1, -s * 0.68, -s * 0.47, -s * 0.16, -s * 0.56);
  ctx.quadraticCurveTo(s * 0.15, -s * 0.62, s * 0.49, -s * 0.59);
  ctx.stroke();

  ctx.strokeStyle = '#FFDF78';
  ctx.lineWidth = Math.max(1, s * 0.082);
  ctx.beginPath();
  ctx.moveTo(-s * 0.87, s * 0.34);
  ctx.quadraticCurveTo(-s * 0.92, s * 0.59, -s * 0.84, s * 0.78);
  ctx.moveTo(-s * 0.57, -s * 0.47);
  ctx.quadraticCurveTo(-s * 0.34, -s * 0.73, -s * 0.04, -s * 0.73);
  ctx.moveTo(s * 0.43, -s * 0.74);
  ctx.quadraticCurveTo(s * 0.64, -s * 0.65, s * 0.81, -s * 0.48);
  ctx.stroke();
}

export function drawUltCoreBase(
  ctx: CanvasRenderingContext2D,
  mode: WeaponDrawMode,
  scale: number,
): void {
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  const s = resolveCenteredScale(mode, scale);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.82, -s * 0.24);
  ctx.lineTo(-s * 0.62, -s * 0.58);
  ctx.lineTo(-s * 0.26, -s * 0.72);
  ctx.moveTo(s * 0.82, s * 0.24);
  ctx.lineTo(s * 0.62, s * 0.58);
  ctx.lineTo(s * 0.26, s * 0.72);
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  drawCelGemFacets(ctx, 0, 0, s * 0.6, s * 0.68, '#A855F7', '#6B21A8', '#F3E8FF', inkW);
  drawCelFourPointStar(ctx, 0, 0, s * 0.3, '#FFE14D', 1.4);
}

export const drawBombVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawBombBase(ctx, opts.mode, opts.scale);
  drawBombOverlay(ctx, opts.mode, opts.scale, opts.time);
};

export const drawPeachHealVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawPeachHealBase(ctx, opts.mode, opts.scale);
};

export const drawStarOrbVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawStarOrbBase(ctx, opts.mode, opts.scale);
};

export const drawSpringMineVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  drawSpringMineBase(ctx, opts.mode, opts.scale);
};

export const drawBoomerangVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.swinging ? opts.angle + opts.time * 12 : opts.angle);
  drawBoomerangBase(ctx, opts.mode, opts.scale);
};

export const drawUltCoreVector: WeaponVectorDrawer = (ctx, opts) => {
  if (opts.mode === 'held') ctx.rotate(opts.angle);
  const pulse = 0.9 + Math.sin(opts.time * 12) * 0.1;
  ctx.scale(pulse, pulse);
  drawUltCoreBase(ctx, opts.mode, opts.scale);
};
