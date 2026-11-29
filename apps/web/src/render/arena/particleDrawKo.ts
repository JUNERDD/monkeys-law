import { clamp } from '@monkeys-law/shared';
import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_TAN,
  CEL_INK,
  CEL_INNER_LINE,
} from '../mascot/celArtStyle.js';
import { drawImpactFlare } from './impactFlareDraw.js';
import type { Particle } from './types.js';

const WING_SIDES = [-1, 1] as const;

function traceJaggedBlastCone(
  ctx: CanvasRenderingContext2D,
  startX: number,
  endX: number,
  startHalfW: number,
  endHalfW: number,
  jagAmp: number,
  seed: number,
): void {
  const segs = 6;
  ctx.beginPath();
  ctx.moveTo(startX, -startHalfW);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const x = startX + (endX - startX) * t;
    const w = startHalfW + (endHalfW - startHalfW) * t;
    const notch = i < segs ? (i % 2 === 0 ? 1 : -0.75) * jagAmp * Math.sin(seed + i * 2.1) : 0;
    ctx.lineTo(x, -(w + notch));
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = startX + (endX - startX) * t;
    const w = startHalfW + (endHalfW - startHalfW) * t;
    const notch =
      i > 0 && i < segs ? (i % 2 === 0 ? -0.75 : 1) * jagAmp * Math.cos(seed + i * 1.9) : 0;
    ctx.lineTo(x, w + notch);
  }
  ctx.closePath();
}

/** A directional knockout plume with hot striations and dust pulled away from the point of impact. */
export function drawKoBlastCannon(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  const beamLen = (p.preset === 'ko_blast_cannon' ? 680 : 620) + progress * 280;
  const beamW = p.size * (1.14 - progress * 0.62);
  const jagSeed = p.age * 38 + p.variant;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) Jagged ink-rimmed outer plasma sheath
  ctx.globalAlpha = clamp(alpha * 0.9, 0, 1);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  traceJaggedBlastCone(ctx, -18, beamLen, beamW * 0.24, beamW * 1.18, beamW * 0.16, jagSeed);
  ctx.fill();
  ctx.stroke();

  // 2) Hot golden inner sheath
  ctx.globalAlpha = clamp(alpha * 0.84, 0, 1);
  ctx.fillStyle = '#FFE14D';
  traceJaggedBlastCone(
    ctx,
    -10,
    beamLen * 0.94,
    beamW * 0.15,
    beamW * 0.7,
    beamW * 0.08,
    jagSeed + 1.3,
  );
  ctx.fill();

  // 3) Blazing white central lance core
  ctx.globalAlpha = clamp(alpha * 0.96, 0, 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-4, -beamW * 0.08);
  ctx.lineTo(beamLen * 0.88, -beamW * 0.34);
  ctx.lineTo(beamLen * 0.92, 0);
  ctx.lineTo(beamLen * 0.88, beamW * 0.34);
  ctx.lineTo(-4, beamW * 0.08);
  ctx.closePath();
  ctx.fill();

  // 4) Interior high-speed plasma striations streaking down the cone
  ctx.globalAlpha = clamp(alpha * 0.78, 0, 1);
  for (let s = -2; s <= 2; s++) {
    const frac = s * 0.24;
    const x0 = 28 + ((p.age * 920 + (s + 3) * 74) % 140);
    const x1 = Math.min(beamLen * 0.9, x0 + 180 + Math.abs(s) * 28);
    const y0 = beamW * frac * (0.35 + (x0 / beamLen) * 0.8);
    const y1 = beamW * frac * (0.35 + (x1 / beamLen) * 0.8);
    ctx.strokeStyle = s === 0 ? '#FFFFFF' : '#FEF08A';
    ctx.lineWidth = s === 0 ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Escaping knots of plasma shear off the two sides of the jet.
  for (let k = 0; k < 3; k++) {
    const side = k % 2 === 0 ? 1 : -1;
    const dist = (0.12 + k * 0.19 + progress * 0.27) * beamLen;
    const span = side * beamW * (0.42 + k * 0.19);
    const run = beamLen * (0.09 + progress * 0.055);
    ctx.globalAlpha = alpha * (0.78 - k * 0.11);
    ctx.fillStyle = k === 0 ? '#FFF0C3' : p.color;
    ctx.beginPath();
    ctx.moveTo(dist - run * 0.2, span);
    ctx.quadraticCurveTo(dist + run * 0.44, span * 0.8, dist + run, span * 1.33);
    ctx.quadraticCurveTo(dist + run * 0.21, span * 1.07, dist - run * 0.2, span);
    ctx.fill();
  }

  // 6) Origin impact dust collar bracing the blast mouth
  const collarR = beamW * (0.52 + progress * 0.34);
  ctx.globalAlpha = clamp(alpha * (0.86 - progress * 0.3), 0, 1);
  for (let side = -1; side <= 1; side += 2) {
    ctx.fillStyle = CEL_DUST_TAN;
    ctx.strokeStyle = CEL_DUST_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, side * beamW * 0.18);
    ctx.quadraticCurveTo(
      collarR * 0.72,
      side * collarR * 1.15,
      -collarR * 0.35,
      side * collarR * 1.38,
    );
    ctx.quadraticCurveTo(-collarR * 0.45, side * collarR * 0.62, -10, side * beamW * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const flareR = beamW * (0.88 - progress * 0.18);
  ctx.globalAlpha = clamp(alpha * (1 - progress * 0.34), 0, 1);
  drawImpactFlare(ctx, flareR, '#F5B763', Math.sin(jagSeed) * 0.35);
}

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
