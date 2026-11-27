import { clamp } from '@monkeys-law/shared';
import {
  CEL_DUST_INK,
  CEL_DUST_LIGHT,
  CEL_DUST_TAN,
  CEL_INK,
  CEL_INNER_LINE,
} from '../mascot/celArtStyle.js';
import { blitParticleAtlasSprite } from './particleSpriteAtlas.js';
import type { ParticleAtlasSurface } from './particleSpriteAtlas.js';
import type { Particle } from './types.js';

const BLAST_LOBE_OFFSETS: readonly (readonly [number, number, number])[] = [
  [-0.44, 0.18, 0.62],
  [0.46, 0.12, 0.58],
  [0, -0.24, 0.76],
];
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

/**
 * Multi-layered hand-inked cel KO Blast Cannon:
 * jagged warm-ink-rimmed outer energy sheath + blazing gold mid-mantle + interior plasma striations
 * + swept chevron shock-fins (NO concentric ovals!) + billowing origin impact dust collar +
 * asymmetric 8-point starburst flash.
 */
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

  // 5) Swept angular chevron shock-fins expanding down the blast (replaces concentric ellipses!)
  const finW = Math.max(2.2, 4.8 * (1 - progress * 0.65));
  for (let k = 0; k < 3; k++) {
    const dist = (0.14 + k * 0.23 + progress * 0.24) * beamLen;
    const reach = 22 + k * 14;
    const spanY = beamW * (0.56 + k * 0.3 + progress * 0.32);
    ctx.globalAlpha = clamp(alpha * (0.88 - k * 0.16), 0, 1);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = finW + 3.2;
    ctx.beginPath();
    ctx.moveTo(dist - reach, -spanY);
    ctx.lineTo(dist + reach * 0.45, 0);
    ctx.lineTo(dist - reach, spanY);
    ctx.stroke();

    ctx.strokeStyle = k === 0 ? '#FFFFFF' : p.color;
    ctx.lineWidth = finW;
    ctx.stroke();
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

  // 7) Asymmetric 8-point white origin impact starburst
  const flareR = beamW * (0.98 + progress * 0.32) * (1 - progress * 0.34);
  ctx.globalAlpha = clamp(alpha * 0.96, 0, 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const major = k % 4 === 0 ? 1.18 : 0.88;
    const rad = k % 2 === 0 ? flareR * major : flareR * 0.28;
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
 * Puffy cel-shaded comic blast/dust cloud (blits from 1024x1024 atlas when available).
 */
export function drawComicExplosionBurst(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
  atlas?: ParticleAtlasSurface | null,
): void {
  const isBossChain = p.preset === 'boss_explosion_chain';
  const r = p.size * (0.68 + progress * 0.82);
  ctx.globalAlpha = clamp(alpha * (1 - progress * 0.2), 0, 1);

  if (atlas) {
    const spriteId = isBossChain
      ? p.variant % 2 === 0
        ? 'comic_blast_fire'
        : 'comic_blast_gold'
      : 'comic_blast_tan';
    blitParticleAtlasSprite(ctx, atlas, spriteId, 0, 0, r);
    return;
  }

  const puffFill = isBossChain ? (p.variant % 2 === 0 ? '#FB923C' : '#FFE14D') : CEL_DUST_TAN;
  const hiFill = isBossChain ? '#FFFDF5' : CEL_DUST_LIGHT;

  ctx.strokeStyle = isBossChain ? CEL_INK : CEL_DUST_INK;
  ctx.lineWidth = 4.6;
  for (let i = 0; i < BLAST_LOBE_OFFSETS.length; i++) {
    const lobe = BLAST_LOBE_OFFSETS[i]!;
    ctx.beginPath();
    ctx.arc(r * lobe[0], r * lobe[1], r * lobe[2], 0, Math.PI * 2);
    ctx.stroke();
  }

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

  ctx.fillStyle = hiFill;
  ctx.beginPath();
  ctx.arc(-r * 0.08, -r * 0.26, r * 0.38 * (1 - progress * 0.35), 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Hand-inked winged cartoon angel-soul floating upward (atlas-backed wings + body when available).
 */
export function drawRisingSoulWisp(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  _progress: number,
  alpha: number,
  atlas?: ParticleAtlasSurface | null,
): void {
  const pulse = 1 + Math.sin(p.age * 9) * 0.06;
  const r = Math.max(9, p.size * 0.42) * pulse;
  const flap = Math.sin(p.age * 16) * 0.42;

  ctx.globalAlpha = clamp(alpha * 0.92, 0, 1);

  if (atlas) {
    for (let i = 0; i < WING_SIDES.length; i++) {
      const side = WING_SIDES[i]!;
      ctx.save();
      ctx.translate(side * r * 0.72, -r * 0.06);
      ctx.rotate(side * (-0.28 + flap));
      blitParticleAtlasSprite(
        ctx,
        atlas,
        side < 0 ? 'soul_wing_left' : 'soul_wing_right',
        side * r * 0.32,
        0,
        r * 0.68,
      );
      ctx.restore();
    }
    blitParticleAtlasSprite(ctx, atlas, 'soul_body', 0, 0, r * 0.98);
    return;
  }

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
