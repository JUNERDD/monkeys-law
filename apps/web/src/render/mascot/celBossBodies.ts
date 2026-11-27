import type { PackedPlayer } from '@monkeys-law/shared';
import {
  BOSS_PALETTES,
  CEL_INK,
  CEL_INNER_LINE,
  drawCartoonXEyes,
  drawCelSpecularDot,
  getContourWidth,
} from './celArtStyle.js';
import type { BossPalette, ChapterBossId } from './celArtStyle.js';

export { isChapterBossId } from './celArtStyle.js';
export type { ChapterBossId } from './celArtStyle.js';

const BOSS_SIDES = [-1, 1] as const;
const BOSS_PAULDRON_SPECS: readonly (readonly [number, number])[] = [
  [-0.78, 0.36],
  [0.68, 0.32],
];
const BOSS_EYE_SPECS: readonly (readonly [number, number])[] = [
  [0.02, 1.12],
  [0.6, 0.92],
];

function traceBossTorso(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, -r * 0.22);
  ctx.quadraticCurveTo(-r * 1.08, -r * 0.62, -r * 0.35, -r * 0.6);
  ctx.lineTo(r * 0.56, -r * 0.56);
  ctx.quadraticCurveTo(r * 1.08, -r * 0.45, r * 0.94, r * 0.12);
  ctx.lineTo(r * 0.68, r * 0.84);
  ctx.quadraticCurveTo(0, r * 0.94, -r * 0.7, r * 0.82);
  ctx.closePath();
}

function drawBossShouldersAndTorso(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: BossPalette,
  time: number,
): void {
  const inkW = getContourWidth(r, 1.05);
  const flutter = Math.sin(time * 7) * r * 0.14;

  // Sweeping tattered war-cape
  ctx.fillStyle = pal.cape;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, -r * 0.36);
  ctx.quadraticCurveTo(-r * 1.38, r * 0.08 + flutter, -r * 1.24, r * 0.88);
  ctx.lineTo(-r * 0.82, r * 0.72);
  ctx.lineTo(-r * 0.56, r * 0.92);
  ctx.lineTo(-r * 0.2, r * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hulking muscular broad-shouldered torso (giant boss proportions)
  ctx.fillStyle = pal.body;
  traceBossTorso(ctx, r);
  ctx.fill();

  ctx.fillStyle = pal.shadow;
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, -r * 0.22);
  ctx.quadraticCurveTo(-r * 1.06, -r * 0.54, -r * 0.45, -r * 0.58);
  ctx.lineTo(-r * 0.16, r * 0.86);
  ctx.lineTo(-r * 0.7, r * 0.82);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  traceBossTorso(ctx, r);
  ctx.stroke();

  // Chest harness & belt
  ctx.fillStyle = pal.armor;
  ctx.lineWidth = CEL_INNER_LINE + 0.5;
  ctx.beginPath();
  ctx.moveTo(-r * 0.76, -r * 0.44);
  ctx.lineTo(-r * 0.48, -r * 0.52);
  ctx.lineTo(r * 0.68, r * 0.48);
  ctx.lineTo(r * 0.44, r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-r * 0.74, r * 0.44, r * 1.46, r * 0.22);
  ctx.strokeRect(-r * 0.74, r * 0.44, r * 1.46, r * 0.22);

  ctx.fillStyle = pal.trim;
  ctx.beginPath();
  ctx.roundRect(-r * 0.08, r * 0.41, r * 0.36, r * 0.28, 3);
  ctx.fill();
  ctx.stroke();

  // Giant armored shoulder pauldrons
  for (let i = 0; i < BOSS_PAULDRON_SPECS.length; i++) {
    const spec = BOSS_PAULDRON_SPECS[i]!;
    const px = r * spec[0];
    const prx = r * spec[1];
    ctx.fillStyle = pal.armor;
    ctx.lineWidth = inkW * 0.86;
    ctx.beginPath();
    ctx.ellipse(px, -r * 0.26, prx, r * 0.28, px < 0 ? -0.28 : 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, px + prx * 0.2, -r * 0.34, prx * 0.28, r * 0.08);
  }
}

function drawBossCrownAndHorns(
  ctx: CanvasRenderingContext2D,
  kind: ChapterBossId,
  r: number,
  pal: BossPalette,
  headY: number,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.92);
  ctx.lineJoin = 'round';

  if (kind === 'warden_crag' || kind === 'cinder_ignis' || kind === 'maelstrom') {
    ctx.fillStyle = kind === 'maelstrom' ? pal.trim : '#DDD6C3';
    for (let i = 0; i < BOSS_SIDES.length; i++) {
      const side = BOSS_SIDES[i]!;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.42, headY - r * 0.22);
      ctx.quadraticCurveTo(side * r * 0.98, headY - r * 0.36, side * r * 0.82, headY - r * 0.92);
      ctx.quadraticCurveTo(side * r * 0.6, headY - r * 0.56, side * r * 0.24, headY - r * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  if (kind === 'zephyr_aeris' || kind === 'thornveil') {
    ctx.fillStyle = pal.trim;
    for (let i = 0; i < BOSS_SIDES.length; i++) {
      const side = BOSS_SIDES[i]!;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.36, headY - r * 0.3);
      ctx.lineTo(side * r * 0.92, headY - r * 0.88);
      ctx.lineTo(side * r * 0.62, headY - r * 0.48);
      ctx.lineTo(side * r * 0.86, headY - r * 0.34);
      ctx.lineTo(side * r * 0.36, headY - r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  // Jagged ice-crown (cryovex) or shattered sovereign crown (archon_null / glitch_nine)
  ctx.fillStyle = kind === 'cryovex' ? '#E0F2FE' : pal.trim;
  ctx.beginPath();
  ctx.moveTo(-r * 0.54, headY - r * 0.36);
  ctx.lineTo(-r * 0.62, headY - r * 0.96);
  ctx.lineTo(-r * 0.2, headY - r * 0.6);
  ctx.lineTo(0, headY - r * 1.1);
  ctx.lineTo(r * 0.2, headY - r * 0.6);
  ctx.lineTo(r * 0.62, headY - r * 0.96);
  ctx.lineTo(r * 0.54, headY - r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Renders all 8 Chapter Bosses in chunky hand-inked vector-cel style:
 * broad muscular shoulders, expressive angry eyes/teeth, horns/crowns, and thick ink contours.
 */
export function drawChapterBossBody(
  ctx: CanvasRenderingContext2D,
  kind: ChapterBossId,
  r: number,
  p: PackedPlayer,
  time: number,
  forceDeadEyes = false,
): void {
  const pal = BOSS_PALETTES[kind];
  const inkW = getContourWidth(r, 1.0);
  const headY = -r * 0.54 + Math.sin(time * 5.2 + p.x * 0.01) * r * 0.035;
  const hr = r * 0.56;

  drawBossShouldersAndTorso(ctx, r, pal, time);

  // Heavy helmeted boss head
  ctx.fillStyle = kind === 'warden_crag' ? '#8C8063' : pal.armor;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.96, headY - hr * 0.84, hr * 1.98, hr * 1.66, hr * 0.42);
  ctx.fill();
  ctx.fillStyle = pal.shadow;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.96, headY - hr * 0.84, hr * 0.72, hr * 1.66, hr * 0.35);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.96, headY - hr * 0.84, hr * 1.98, hr * 1.66, hr * 0.42);
  ctx.stroke();

  // Forehead war-mark
  ctx.fillStyle = pal.trim;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(hr * 0.16, headY - hr * 0.78);
  ctx.lineTo(hr * 0.54, headY - hr * 0.44);
  ctx.lineTo(hr * 0.16, headY - hr * 0.18);
  ctx.lineTo(-hr * 0.14, headY - hr * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawBossCrownAndHorns(ctx, kind, r, pal, headY);

  const leftEyeX = hr * 0.02;
  const rightEyeX = hr * 0.6;
  const eyeY = headY + hr * 0.04;
  const eyeR = Math.max(4.5, hr * 0.24);

  if (
    forceDeadEyes ||
    p.lifecycle === 'FALLING' ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  ) {
    drawCartoonXEyes(ctx, leftEyeX, rightEyeX, eyeY, eyeR * 0.82);
  } else {
    for (let i = 0; i < BOSS_EYE_SPECS.length; i++) {
      const spec = BOSS_EYE_SPECS[i]!;
      const ex = hr * spec[0];
      const er = eyeR * spec[1];
      ctx.fillStyle = p.bossEnraged ? '#FEF08A' : pal.eye;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(ex, eyeY, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.bossEnraged ? '#DC2626' : CEL_INK;
      ctx.beginPath();
      ctx.arc(ex + er * 0.22, eyeY + er * 0.06, er * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = Math.max(3, r * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftEyeX - eyeR, eyeY - eyeR * 1.15);
    ctx.lineTo(leftEyeX + eyeR * 0.72, eyeY - eyeR * 0.42);
    ctx.moveTo(rightEyeX + eyeR * 0.9, eyeY - eyeR * 1.1);
    ctx.lineTo(rightEyeX - eyeR * 0.65, eyeY - eyeR * 0.42);
    ctx.stroke();
  }

  // Clenched cartoon teeth grimace
  const mouthY = headY + hr * 0.44;
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.roundRect(-hr * 0.12, mouthY, hr * 0.96, hr * 0.34, 3);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = CEL_INNER_LINE;
  for (let t = 1; t <= 3; t++) {
    const tx = -hr * 0.12 + (hr * 0.96 * t) / 4;
    ctx.beginPath();
    ctx.moveTo(tx, mouthY);
    ctx.lineTo(tx, mouthY + hr * 0.34);
    ctx.stroke();
  }
}
