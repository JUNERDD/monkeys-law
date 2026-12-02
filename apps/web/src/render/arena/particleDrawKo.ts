import { clamp } from '@monkeys-law/shared';
import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_TAN,
  CEL_INK,
  CEL_INNER_LINE,
} from '../mascot/celArtStyle.js';
export { drawKoBlastCannon } from './koWakeDraw.js';
import type { Particle } from './types.js';

const WING_SIDES = [-1, 1] as const;

/**
 * Puffy cel-shaded comic blast/dust cloud.
 */
export function drawComicExplosionBurst(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  const isBossChain = p.preset === 'boss_explosion_chain';
  const r = p.size * (0.68 + progress * 0.82);
  ctx.globalAlpha = clamp(alpha * (1 - progress * 0.2), 0, 1);

  const drift = Math.sin(p.variant * 1.8) * progress * r * 0.55;
  const head = -r * (0.72 + progress * 0.39);
  const tail = r * (0.74 - progress * 0.27);
  ctx.strokeStyle = isBossChain ? CEL_INK : CEL_DUST_INK;
  ctx.fillStyle = isBossChain ? (p.variant % 2 === 0 ? '#E97E45' : '#F0B355') : CEL_DUST_TAN;
  ctx.lineWidth = isBossChain ? 2.6 : 1.7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, tail * 0.16);
  ctx.bezierCurveTo(-r * 1.33, -r * 0.41, -r * 0.77, head * 0.75, -r * 0.55, head * 0.66);
  ctx.bezierCurveTo(
    drift - r * 0.45,
    head * 1.44,
    drift + r * 0.4,
    head * 1.27,
    r * 0.51,
    head * 0.53,
  );
  ctx.quadraticCurveTo(r * 1.03, head * 0.63, r * 0.93, -r * 0.1);
  ctx.quadraticCurveTo(r * 1.26, tail * 0.66, r * 0.56, tail * 0.82);
  ctx.quadraticCurveTo(r * 0.17, tail, -r * 0.13, tail * 0.59);
  ctx.quadraticCurveTo(-r * 0.76, tail * 0.85, -r * 0.98, tail * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isBossChain ? '#FFF1C2' : CEL_DUST_LIGHT;
  ctx.beginPath();
  ctx.moveTo(drift - r * 0.51, head * 0.58);
  ctx.quadraticCurveTo(drift - r * 0.17, head * 1.28, drift + r * 0.4, head * 0.72);
  ctx.quadraticCurveTo(drift - r * 0.1, head * 0.98, drift - r * 0.51, head * 0.58);
  ctx.fill();
}

/**
 * Hand-inked winged cartoon angel-soul floating upward.
 */
export function drawRisingSoulWisp(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  _progress: number,
  alpha: number,
): void {
  const pulse = 1 + Math.sin(p.age * 9) * 0.06;
  const r = Math.max(9, p.size * 0.42) * pulse;
  const flap = Math.sin(p.age * 16) * 0.42;

  ctx.globalAlpha = clamp(alpha * 0.92, 0, 1);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  for (let i = 0; i < WING_SIDES.length; i++) {
    const side = WING_SIDES[i]!;
    ctx.save();
    ctx.translate(side * r * 0.62, -r * 0.08);
    ctx.rotate(side * (-0.28 + flap));
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.26);
    ctx.quadraticCurveTo(side * r * 0.95, -r * 0.72, side * r * 1.15, -r * 0.05);
    ctx.quadraticCurveTo(side * r * 0.78, r * 0.38, 0, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.88, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.9, r * 0.65, 0, r * 1.15);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.65, -r * 0.88, -r * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE + 0.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.22, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.28, -r * 0.22, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.38, r * 0.64, r * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = 2.0;
  ctx.stroke();
}

/**
 * Buckled, cel-inked forged metallic breastplate & pauldron shards burst outward on `armor_shatter`.
 */
export function drawArmorShatterPiece(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  _progress: number,
  alpha: number,
): void {
  const r = p.size * 0.72;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;

  if (p.variant % 2 === 0) {
    // Curved buckled shoulder pauldron shell
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.25);
    ctx.quadraticCurveTo(-r * 0.45, -r * 0.92, r * 0.55, -r * 0.55);
    ctx.lineTo(r * 0.92, r * 0.18);
    ctx.lineTo(r * 0.32, r * 0.42);
    ctx.lineTo(r * 0.05, r * 0.08);
    ctx.quadraticCurveTo(-r * 0.48, r * 0.52, -r, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner specular highlight & gold rivet
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.35);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.52, r * 0.46, -r * 0.22);
    ctx.stroke();

    ctx.fillStyle = '#F4C430';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(-r * 0.42, r * 0.08, Math.max(1.5, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Jagged fractured metallic breastplate shard with 2-tone bevel
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.moveTo(-r * 0.96, -r * 0.38);
  ctx.lineTo(-r * 0.12, -r * 0.94);
  ctx.lineTo(r * 0.88, -r * 0.42);
  ctx.lineTo(r * 0.62, r * 0.74);
  ctx.lineTo(-r * 0.14, r * 0.44);
  ctx.lineTo(-r * 0.72, r * 0.68);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-r * 0.86, r * 0.08);
  ctx.lineTo(r * 0.74, r * 0.12);
  ctx.lineTo(r * 0.62, r * 0.74);
  ctx.lineTo(-r * 0.14, r * 0.44);
  ctx.lineTo(-r * 0.72, r * 0.68);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.96, -r * 0.38);
  ctx.lineTo(-r * 0.12, -r * 0.94);
  ctx.lineTo(r * 0.88, -r * 0.42);
  ctx.lineTo(r * 0.62, r * 0.74);
  ctx.lineTo(-r * 0.14, r * 0.44);
  ctx.lineTo(-r * 0.72, r * 0.68);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.38);
  ctx.lineTo(r * 0.36, -r * 0.24);
  ctx.stroke();
}
