import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { drawImpactFlare } from '../arena/impactFlareDraw.js';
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
  ctx.globalAlpha *= Math.min(1, remaining * 2.5);
  if (spring.contactDirectional) {
    ctx.rotate(spring.impactAngle);
    ctx.translate(-radius * 0.86, 0);
    const linger = 1 - remaining;
    if (!reducedMotion) ctx.scale(1 + 0.22 * linger, 1 - 0.24 * linger);
    const hot = !reducedMotion && strength > 0.65;
    drawImpactFlare(
      ctx,
      extent * (reducedMotion ? 0.57 : 0.95),
      hot ? '#FFB254' : '#FFE7A3',
      reducedMotion ? 0 : strength * remaining,
    );
  } else {
    // With no launch direction, the short crease stays at the original shoulder contact.
    ctx.translate(0, -radius * 0.86);
    ctx.fillStyle = '#FFE7A3';
    ctx.beginPath();
    ctx.moveTo(-extent * 0.64, extent * 0.16);
    ctx.bezierCurveTo(
      -extent * 0.4,
      -extent * 0.33,
      extent * 0.31,
      -extent * 0.34,
      extent * 0.54,
      0,
    );
    ctx.quadraticCurveTo(extent * 0.04, -extent * 0.19, -extent * 0.64, extent * 0.16);
    ctx.fill();
  }
  ctx.restore();
}
