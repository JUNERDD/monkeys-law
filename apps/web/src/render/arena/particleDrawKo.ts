import { clamp } from '@monkeys-law/shared';
import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_TAN,
  CEL_INK,
  CEL_INNER_LINE,
} from '../mascot/celArtStyle.js';
import type { Particle } from './types.js';

const BLAST_LOBE_OFFSETS: readonly (readonly [number, number, number])[] = [
  [-0.44, 0.18, 0.62],
  [0.46, 0.12, 0.58],
  [0, -0.24, 0.76],
];
const WING_SIDES = [-1, 1] as const;

/**
 * Multi-layered arcade KO Blast Cannon:
 * outer colored plasma cone + hot gold sheath + bright white core +
 * 3 perpendicular expanding shockwave ellipses + crisp white 8-point radial origin flare.
 */
export function drawKoBlastCannon(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  const beamLen = (p.preset === 'ko_blast_cannon' ? 680 : 620) + progress * 280;
  const beamW = p.size * (1.12 - progress * 0.62);

  ctx.fillStyle = p.color;
  ctx.globalAlpha = clamp(alpha * 0.88, 0, 1);
  ctx.beginPath();
  ctx.moveTo(-18, -beamW * 0.24);
  ctx.lineTo(beamLen, -beamW * 1.15);
  ctx.lineTo(beamLen, beamW * 1.15);
  ctx.lineTo(-18, beamW * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFE14D';
  ctx.globalAlpha = clamp(alpha * 0.72, 0, 1);
  ctx.beginPath();
  ctx.moveTo(-10, -beamW * 0.16);
  ctx.lineTo(beamLen * 0.94, -beamW * 0.68);
  ctx.lineTo(beamLen * 0.94, beamW * 0.68);
  ctx.lineTo(-10, beamW * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = clamp(alpha * 0.96, 0, 1);
  ctx.beginPath();
  ctx.moveTo(-4, -beamW * 0.09);
  ctx.lineTo(beamLen * 0.88, -beamW * 0.36);
  ctx.lineTo(beamLen * 0.88, beamW * 0.36);
  ctx.lineTo(-4, beamW * 0.09);
  ctx.closePath();
  ctx.fill();

  const ringW = Math.max(2, 5.5 * (1 - progress * 0.72));
  for (let k = 0; k < 3; k++) {
    const dist = (0.14 + k * 0.22 + progress * 0.24) * beamLen;
    const rx = Math.max(6, (10 + k * 5) * (1 - progress * 0.35));
    const ry = beamW * (0.48 + k * 0.28 + progress * 0.35);
    ctx.globalAlpha = clamp(alpha * (0.85 - k * 0.16), 0, 1);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = ringW + 3.2;
    ctx.beginPath();
    ctx.ellipse(dist, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = k === 0 ? '#FFFFFF' : p.color;
    ctx.lineWidth = ringW;
    ctx.stroke();
  }

  // Crisp vector 8-point white origin impact starburst (zero vfx-atlas)
  const flareR = beamW * (0.95 + progress * 0.35) * (1 - progress * 0.35);
  ctx.globalAlpha = clamp(alpha * 0.96, 0, 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const rad = k % 2 === 0 ? flareR : flareR * 0.34;
    const px = 8 + Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Puffy cel-shaded matte tan & golden cartoon dust/blast cloud
 * (replaces raster `vfx-atlas` fireballs).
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

  const puffFill = isBossChain ? (p.variant % 2 === 0 ? '#FB923C' : '#FFE14D') : CEL_DUST_TAN;
  const hiFill = isBossChain ? '#FFFDF5' : CEL_DUST_LIGHT;

  // Pass 1: outer dark contour wrapping all billows seamlessly
  ctx.strokeStyle = isBossChain ? CEL_INK : CEL_DUST_INK;
  ctx.lineWidth = 4.6;
  for (let i = 0; i < BLAST_LOBE_OFFSETS.length; i++) {
    const lobe = BLAST_LOBE_OFFSETS[i]!;
    ctx.beginPath();
    ctx.arc(r * lobe[0], r * lobe[1], r * lobe[2], 0, Math.PI * 2);
    ctx.stroke();
  }

  // Pass 2: matte cloud fill
  ctx.fillStyle = puffFill;
  ctx.beginPath();
  for (let i = 0; i < BLAST_LOBE_OFFSETS.length; i++) {
    const lobe = BLAST_LOBE_OFFSETS[i]!;
    const lx = r * lobe[0];
    const ly = r * lobe[1];
    const lr = r * lobe[2];
    ctx.moveTo(lx + lr, ly);
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
  }
  ctx.fill();

  // Inner bright puff highlight
  ctx.fillStyle = hiFill;
  ctx.beginPath();
  ctx.arc(-r * 0.08, -r * 0.26, r * 0.38 * (1 - progress * 0.35), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Cute `2.5px #181412`-inked winged white cartoon angel-soul floating upward.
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

  // Cute flapping feathered cartoon angel wings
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

  // Plump white cartoon spirit body + pale sky-blue lower cel shade
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.88, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.9, r * 0.65, 0, r * 1.15);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.65, -r * 0.88, -r * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#DBEAFE';
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, r * 0.16);
  ctx.quadraticCurveTo(0, r * 0.42, r * 0.72, r * 0.16);
  ctx.quadraticCurveTo(r * 0.45, r * 0.82, 0, r * 1.06);
  ctx.quadraticCurveTo(-r * 0.45, r * 0.82, -r * 0.72, r * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.88, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.9, r * 0.65, 0, r * 1.15);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.65, -r * 0.88, -r * 0.24);
  ctx.closePath();
  ctx.stroke();

  // Serene closed-eye cartoon spirit face
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE + 0.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.22, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.28, -r * 0.22, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Golden inked angel halo
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.38, r * 0.64, r * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = 2.0;
  ctx.stroke();
}
