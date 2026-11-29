import { ENEMY_ARCHETYPES, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from './celArtStyle.js';
import { actorAttackDrive } from './mascotTypes.js';

/** Enrage vents from the rear flank, curling under the boss's own weight. */
export function drawBossEnrageAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  const rig = p.enemyKind && ENEMY_ARCHETYPES[p.enemyKind];
  const breadth = clamp((rig?.visualRig.groundShadowScaleX ?? 1.75) * 0.57, 0.86, 1.42);
  const strain = Math.max(0, actorAttackDrive(p));
  const curl = -0.38 + Math.sin(time * 8) * 0.14 - strain * 0.28;
  const tail = -1.58 - clamp((p.vx * p.facing) / 600, -0.2, 0.38);
  ctx.save();
  ctx.scale(visualR * breadth, visualR);
  ctx.globalAlpha *= 0.87;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.065;
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = '#C45337';
  ctx.beginPath();
  ctx.moveTo(0.12, 0.79);
  ctx.bezierCurveTo(-0.36, 0.99, -1.38, 0.88, -1.4, 0.28);
  ctx.bezierCurveTo(-1.44, -0.02, tail + 0.17, curl + 0.12, tail, curl);
  ctx.bezierCurveTo(tail + 0.54, curl + 0.03, -1.18, 0.26, -0.87, 0.28);
  ctx.quadraticCurveTo(-0.66, 0.16, -0.65, -0.03);
  ctx.bezierCurveTo(-0.39, 0.12, -0.69, 0.54, 0.12, 0.79);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFC477';
  ctx.beginPath();
  ctx.moveTo(-0.06, 0.77);
  ctx.bezierCurveTo(-0.66, 0.91, -1.27, 0.59, -1.28, 0.1);
  ctx.quadraticCurveTo(-1.01, 0.55, -0.43, 0.54);
  ctx.quadraticCurveTo(-0.35, 0.67, -0.06, 0.77);
  ctx.fill();
  ctx.restore();
}

/** A pressure seam in the lower torso opens further in the final phase. */
export function drawBossPhaseAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  const rig = p.enemyKind && ENEMY_ARCHETYPES[p.enemyKind];
  const finalPhase = (p.bossPhase ?? 1) >= 3;
  const pulse = (1 + Math.sin(time * 5.2)) * 0.5;
  const breadth = clamp((rig?.visualRig.groundShadowScaleX ?? 1.75) * 0.41, 0.6, 1.04);
  ctx.save();
  ctx.scale(visualR * breadth, visualR);
  ctx.globalAlpha *= 0.77 + pulse * 0.2;
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = finalPhase ? '#F4AF54' : '#C59AEC';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.59, 0.05);
  ctx.quadraticCurveTo(-0.38, 0.33, -0.18, 0.31);
  ctx.lineTo(-0.18, 0.39);
  ctx.quadraticCurveTo(0.01, 0.4, 0.2, 0.67);
  ctx.lineTo(-0.08, 0.49);
  ctx.lineTo(-0.27, 0.46);
  ctx.lineTo(-0.26, 0.39);
  ctx.quadraticCurveTo(-0.46, 0.35, -0.59, 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = rig?.accentColor ?? '#E6D2AC';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-0.48, 0.22);
  ctx.quadraticCurveTo(-0.37, 0.34, -0.26, 0.34);
  ctx.stroke();
  if (finalPhase) {
    ctx.strokeStyle = '#FFF0B4';
    ctx.beginPath();
    ctx.moveTo(-0.17, 0.39);
    ctx.lineTo(-0.04, 0.31);
    ctx.quadraticCurveTo(0.02, 0.31, 0.12, 0.21);
    ctx.stroke();
  }
  ctx.restore();
}
