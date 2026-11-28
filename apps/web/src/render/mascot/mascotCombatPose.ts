import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK } from './celArtStyle.js';
import { drawCelFourPointStar, strokeCelContour } from './celDetailPrimitives.js';
import { actorAttackDrive, type MascotSpringState } from './mascotTypes.js';

/** Shift the body around a planted foot through anticipation, contact and recovery. */
export function applyAttackPose(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  radius: number,
): void {
  const drive = actorAttackDrive(p);
  if (drive === 0) return;
  const state = p.actionState;
  const upward =
    state === 'up_smash' || state === 'up_tilt' || state === 'up_air' || state === 'up_special';
  const heavy =
    state === 'side_smash' || state === 'up_smash' || state === 'jab_3' || state === 'ultimate';
  const plantY = p.grounded ? radius * 0.83 : radius * 0.15;
  const bend = (upward ? -0.17 : heavy ? 0.28 : 0.19) * drive;
  const crouch = Math.max(0, -drive) * (upward || heavy ? 0.13 : 0.07);
  ctx.translate(0, plantY);
  ctx.rotate(bend * p.facing);
  ctx.scale(1 + crouch * 0.45, 1 - crouch);
  ctx.translate(0, -plantY);
}

/** Inked contact stays on the struck lane as the victim recoils away from it. */
export function drawActorContact(
  ctx: CanvasRenderingContext2D,
  spring: MascotSpringState,
  radius: number,
  reducedMotion: boolean,
): void {
  if (spring.contactMs <= 0) return;
  const strength = spring.contactStrength;
  const remaining = clamp(spring.contactMs / (100 + 55 * strength), 0, 1);
  const extent = Math.min(34, radius * (0.4 + 0.28 * strength));
  ctx.save();
  ctx.translate(spring.contactX, spring.contactY);
  if (spring.contactDirectional) {
    ctx.rotate(spring.impactAngle);
    ctx.translate(-radius * 0.86, 0);
  } else {
    ctx.translate(0, -radius * 0.86);
  }
  ctx.globalAlpha *= Math.min(1, remaining * 2.5);
  if (reducedMotion || !spring.contactDirectional) {
    drawCelFourPointStar(ctx, 0, 0, extent * 0.56, '#FFE7A3', 2);
    ctx.restore();
    return;
  }

  const linger = 1 - remaining;
  ctx.scale(1 + 0.22 * linger, 1 - 0.24 * linger);
  ctx.fillStyle = strength > 0.65 ? '#FFB254' : '#FFE7A3';
  ctx.beginPath();
  ctx.moveTo(extent * 0.82, 0);
  ctx.lineTo(extent * 0.12, extent * 0.19);
  ctx.lineTo(-extent * 0.38, extent * 0.93);
  ctx.lineTo(-extent * 0.32, extent * 0.16);
  ctx.lineTo(-extent * 1.52, -extent * 0.13);
  ctx.lineTo(-extent * 0.35, -extent * 0.25);
  ctx.lineTo(-extent * 0.72, -extent * 0.94);
  ctx.lineTo(extent * 0.12, -extent * 0.25);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.4);
  drawCelFourPointStar(ctx, 0, 0, extent * 0.42, '#FFF8DF', 0);
  if (strength > 0.65) {
    const distance = extent * (1.18 + linger * 0.42);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-distance, -extent * 0.53);
    ctx.lineTo(-distance - extent * 0.42, -extent * 0.69);
    ctx.moveTo(-distance * 0.74, extent * 0.48);
    ctx.lineTo(-distance * 0.98, extent * 0.76);
    ctx.stroke();
  }
  ctx.restore();
}
