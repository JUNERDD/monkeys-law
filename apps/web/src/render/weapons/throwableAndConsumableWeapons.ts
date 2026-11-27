import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_VERMILION_BRIGHT } from '../arenaTheme.js';
import { CEL_INK, drawCelSpecularDot } from '../mascot/celArtStyle.js';
import type { WeaponVectorDrawer } from './types.js';

/**
 * Canonical hand-inked cel-vector art for throwables, traps & consumables:
 * `bomb`, `boomerang`, `spring_mine`, `peach_heal`, `star_orb`, `ult_core`.
 */

function resolveCenteredScale(mode: 'icon' | 'held', scale: number, isBoomerang = false): number {
  if (mode === 'icon') {
    return scale;
  }
  return isBoomerang ? clamp(scale * 0.68, 12, 20) : clamp(scale * 0.6, 11, 19);
}

export const drawBombVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle, time } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') ctx.rotate(angle);
  const scaleR = resolveCenteredScale(mode, scale);

  ctx.fillStyle = '#27272A';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, scaleR * 0.14, scaleR * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawCelSpecularDot(ctx, -scaleR * 0.2, -scaleR * 0.04, scaleR * 0.16);

  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -scaleR * 0.42);
  ctx.quadraticCurveTo(scaleR * 0.32, -scaleR * 0.78, scaleR * 0.52, -scaleR * 0.56);
  ctx.stroke();

  ctx.fillStyle = Math.sin(time * 24) > 0 ? '#FFE14D' : CANVAS_VERMILION_BRIGHT;
  ctx.beginPath();
  ctx.arc(scaleR * 0.54, -scaleR * 0.56, scaleR * 0.22, 0, Math.PI * 2);
  ctx.fill();
};

export const drawPeachHealVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') ctx.rotate(angle);
  const scaleR = resolveCenteredScale(mode, scale);

  ctx.fillStyle = '#FB7185';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(-scaleR * 0.14, scaleR * 0.1, scaleR * 0.44, 0, Math.PI * 2);
  ctx.arc(scaleR * 0.18, scaleR * 0.1, scaleR * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.ellipse(scaleR * 0.15, -scaleR * 0.45, scaleR * 0.32, scaleR * 0.16, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

export const drawStarOrbVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') ctx.rotate(angle);
  const scaleR = resolveCenteredScale(mode, scale);

  ctx.fillStyle = '#FFE14D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? scaleR * 0.78 : scaleR * 0.35;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
};

export const drawSpringMineVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') ctx.rotate(angle);
  const scaleR = resolveCenteredScale(mode, scale);

  ctx.fillStyle = '#06B6D4';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.ellipse(0, scaleR * 0.2, scaleR * 0.66, scaleR * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(0, scaleR * 0.1, scaleR * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

export const drawBoomerangVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle, swinging, time } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') {
    ctx.rotate(swinging ? angle + time * 12 : angle);
  }
  const scaleR = resolveCenteredScale(mode, scale, true);

  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-scaleR * 0.72, -scaleR * 0.34);
  ctx.quadraticCurveTo(0, -scaleR * 0.68, scaleR * 0.76, -scaleR * 0.32);
  ctx.quadraticCurveTo(scaleR * 0.2, 0, 0, scaleR * 0.74);
  ctx.quadraticCurveTo(-scaleR * 0.2, 0, -scaleR * 0.72, -scaleR * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-scaleR * 0.48, -scaleR * 0.28);
  ctx.quadraticCurveTo(0, -scaleR * 0.48, scaleR * 0.48, -scaleR * 0.28);
  ctx.stroke();
};

export const drawUltCoreVector: WeaponVectorDrawer = (ctx, opts) => {
  const { mode, scale, angle, time } = opts;
  const inkW = mode === 'icon' ? 2.0 : 2.6;
  if (mode === 'held') ctx.rotate(angle);
  const scaleR = resolveCenteredScale(mode, scale);

  const pulse = 0.88 + Math.sin(time * 12) * 0.12;
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, scaleR * 0.82, scaleR * 0.44, 0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#A855F7';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(0, -scaleR * 0.64);
  ctx.lineTo(scaleR * 0.58, 0);
  ctx.lineTo(0, scaleR * 0.64);
  ctx.lineTo(-scaleR * 0.58, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(0, 0, scaleR * 0.24, 0, Math.PI * 2);
  ctx.fill();
};
