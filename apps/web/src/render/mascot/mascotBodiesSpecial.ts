import { clamp, isChallengerFighterId } from '@monkeys-law/shared';
import type { FighterId, PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_MINT } from '../arenaTheme.js';
import type { RigRenderContext } from './bossRigCache.js';
import {
  CEL_INK,
  CEL_INNER_LINE,
  computePuppetStrideBob,
  drawCartoonXEyes,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import { drawEnemyOrBossPuppetBody } from './celEnemyAndBossBodies.js';
import { drawChallengerSilhouette } from './mascotBodiesChallengers.js';
import {
  drawAubergoliathSilhouette,
  drawBrambleSilhouette,
  drawMascotFeet,
  drawPeachySilhouette,
  drawVoltBeanSilhouette,
} from './mascotBodiesCore.js';
import { isAttackAction } from './mascotTypes.js';

function drawZestlockSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.74;

  // Alchemist tunic with potion bandolier
  drawChunkyTunic(ctx, r, '#4D7C0F', '#365314', '#78350F', '#BEF264', 0.98);

  // Flat 2-tone cel lime head
  ctx.fillStyle = p.color || '#8AC926';
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 1.02, hr * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#65A30D';
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.96, hr * 0.88, 0, Math.PI * 0.56, Math.PI * 1.52);
  ctx.fill();

  drawCelSpecularDot(ctx, hr * 0.34, hy - hr * 0.52, hr * 0.18, hr * 0.1);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 1.02, hr * 0.94, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Brass alchemist goggles
  ctx.fillStyle = '#D97706';
  ctx.lineWidth = inkW * 0.8;
  ctx.beginPath();
  ctx.arc(hr * 0.04, hy - hr * 0.44, hr * 0.28, 0, Math.PI * 2);
  ctx.arc(hr * 0.56, hy - hr * 0.44, hr * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#D9F99D';
  ctx.beginPath();
  ctx.arc(hr * 0.04, hy - hr * 0.44, hr * 0.16, 0, Math.PI * 2);
  ctx.arc(hr * 0.56, hy - hr * 0.44, hr * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawGildedSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.12 + bob;
  const hr = r * 0.76;
  const flutter = Math.sin(time * 8) * r * 0.2;

  // Obsidian-and-gold fluttering cloak
  ctx.fillStyle = '#1E1B2E';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, hy - hr * 0.36);
  ctx.quadraticCurveTo(-r * 1.42, hy + flutter, -r * 1.32, r * 0.88);
  ctx.lineTo(-r * 0.32, r * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Obsidian royal tunic with gold trim
  drawChunkyTunic(ctx, r, '#2E2347', '#19142B', '#1F2430', '#FFE14D', 0.96);

  // Radiant golden sun-dial crest spikes behind crown helm
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.82;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.72, hy - hr * 0.42);
  ctx.lineTo(-hr * 0.54, hy - hr * 1.12);
  ctx.lineTo(-hr * 0.22, hy - hr * 0.72);
  ctx.lineTo(0, hy - hr * 1.28);
  ctx.lineTo(hr * 0.24, hy - hr * 0.72);
  ctx.lineTo(hr * 0.58, hy - hr * 1.08);
  ctx.lineTo(hr * 0.72, hy - hr * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sculpted 2-tone cel golden crown helm
  ctx.fillStyle = p.color || '#FFCA3A';
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.96, hr * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#D9910F';
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.9, hr * 0.78, 0, Math.PI * 0.58, Math.PI * 1.5);
  ctx.fill();

  drawCelSpecularDot(ctx, hr * 0.4, hy - hr * 0.44, hr * 0.2, hr * 0.1);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.96, hr * 0.84, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sleek obsidian crown visor mask
  ctx.fillStyle = '#181412';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.34, hy - hr * 0.28, hr * 1.18, hr * 0.54, hr * 0.22);
  ctx.fill();

  // Glowing amber visor eyes & vault diamond sigil
  const eyeColor = p.lifecycle === 'FALLING' ? '#EF4444' : '#FEF08A';
  ctx.fillStyle = eyeColor;
  ctx.beginPath();
  ctx.ellipse(hr * 0.04, hy - hr * 0.02, hr * 0.15, hr * 0.11, -0.15, 0, Math.PI * 2);
  ctx.ellipse(hr * 0.52, hy - hr * 0.02, hr * 0.15, hr * 0.11, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(hr * 0.28, hy - hr * 0.58);
  ctx.lineTo(hr * 0.42, hy - hr * 0.42);
  ctx.lineTo(hr * 0.28, hy - hr * 0.26);
  ctx.lineTo(hr * 0.14, hy - hr * 0.42);
  ctx.closePath();
  ctx.fill();
}

function drawBotAntenna(ctx: CanvasRenderingContext2D, r: number, bob: number): void {
  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r * 0.78 + bob);
  ctx.lineTo(-r * 0.54, -r * 1.24 + bob);
  ctx.stroke();
  ctx.fillStyle = CANVAS_MINT;
  ctx.beginPath();
  ctx.arc(-r * 0.55, -r * 1.3 + bob, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSideViewMascotFace(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  edgePanic: boolean,
  time: number,
  forceDeadEyes = false,
): void {
  const bob = forceDeadEyes ? 0 : computePuppetStrideBob(p, r, time);
  const eyeY = -r * 0.2 + bob;
  const eyeR = clamp(r * 0.19, 3.8, 7.8);
  const leftEyeX = r * 0.06;
  const rightEyeX = r * 0.46;

  if (
    forceDeadEyes ||
    p.lifecycle === 'FALLING' ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  ) {
    drawCartoonXEyes(ctx, leftEyeX, rightEyeX, eyeY, eyeR * 0.84);
    return;
  }

  for (const ex of [leftEyeX, rightEyeX]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE + 0.3;
    ctx.beginPath();
    ctx.arc(ex, eyeY, edgePanic ? eyeR * 1.14 : eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.28, eyeY, eyeR * (edgePanic ? 0.36 : 0.5), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.14, eyeY - eyeR * 0.2, Math.max(1, eyeR * 0.18), 0, Math.PI * 2);
    ctx.fill();
  }

  if (
    p.fighterId === 'aubergoliath' ||
    isAttackAction(p.actionState) ||
    p.actionState === 'smash_charge' ||
    p.actionState === 'special' ||
    p.actionState === 'down_special' ||
    p.actionState === 'ultimate'
  ) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leftEyeX - eyeR * 0.82, eyeY - eyeR * 1.15);
    ctx.lineTo(leftEyeX + eyeR * 0.6, eyeY - eyeR * 0.52);
    ctx.moveTo(rightEyeX + eyeR * 0.82, eyeY - eyeR * 1.15);
    ctx.lineTo(rightEyeX - eyeR * 0.6, eyeY - eyeR * 0.52);
    ctx.stroke();
  } else if (edgePanic) {
    const dropBob = Math.sin(time * 16) * 2;
    ctx.fillStyle = '#6EE0CE';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.72 + dropBob);
    ctx.quadraticCurveTo(-r * 0.34, -r * 0.42 + dropBob, -r * 0.52, -r * 0.3 + dropBob);
    ctx.quadraticCurveTo(-r * 0.7, -r * 0.42 + dropBob, -r * 0.52, -r * 0.72 + dropBob);
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Draws any combatant (all 10 Playable Heroes, all 17 Tier-1/2 Enemies, and all 14 Tier-3 Bosses)
 * as a razor-sharp hand-inked 2D vector-cel puppet rig.
 */
export function drawFighterMascotBody(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  edgePanic: boolean,
  time: number,
  forceDeadEyes = false,
  renderCtx?: RigRenderContext,
): void {
  if (p.enemyKind) {
    drawEnemyOrBossPuppetBody(ctx, p, p.enemyKind, r, time, forceDeadEyes, renderCtx);
    return;
  }

  const fighterId: FighterId = p.fighterId;
  drawMascotFeet(ctx, p, r, time);

  if (isChallengerFighterId(fighterId)) {
    drawChallengerSilhouette(ctx, fighterId, r, p, time);
  } else {
    switch (fighterId) {
      case 'bramble':
        drawBrambleSilhouette(ctx, r, p, time);
        break;
      case 'voltbean':
        drawVoltBeanSilhouette(ctx, r, p, time);
        break;
      case 'aubergoliath':
        drawAubergoliathSilhouette(ctx, r, p, time);
        break;
      case 'peachy':
        drawPeachySilhouette(ctx, r, p, time);
        break;
      case 'zestlock':
        drawZestlockSilhouette(ctx, r, p, time);
        break;
      case 'gilded':
        drawGildedSilhouette(ctx, r, p, time);
        break;
    }
  }

  if (p.isBot && p.team !== 'heroes') {
    drawBotAntenna(ctx, r, computePuppetStrideBob(p, r, time));
  }

  if (fighterId !== 'gilded' && fighterId !== 'glitch_playable') {
    drawSideViewMascotFace(ctx, p, r, edgePanic, time, forceDeadEyes);
  }
}
