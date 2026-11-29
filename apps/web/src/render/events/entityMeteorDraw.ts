import { METEOR_IMPACT_GEOMETRY, clamp, type PackedEntity } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

export function isMeteorGroundWarning(ent: PackedEntity): boolean {
  return (
    ent.ownerModId === '__engine__' &&
    ent.kind === 'meteor_reticle' &&
    ent.tag === 'meteor_telegraph'
  );
}

export function meteorDrawExtent(ent: PackedEntity, r: number): number {
  return isMeteorGroundWarning(ent) ? METEOR_IMPACT_GEOMETRY.blastRadius + 4 : r * 4.25;
}

function drawGroundWarning(ctx: CanvasRenderingContext2D, progress: number, time: number): void {
  const radius = METEOR_IMPACT_GEOMETRY.blastRadius;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6 + progress * 4);
  const alpha = ctx.globalAlpha;
  ctx.translate(0, -METEOR_IMPACT_GEOMETRY.markerOffsetY);
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha * (0.44 + progress * 0.22);
  ctx.fillStyle = '#8E4431';
  ctx.beginPath();
  ctx.moveTo(-radius, 1);
  ctx.quadraticCurveTo(-67, -3, -46, -1);
  ctx.lineTo(-21, -4);
  ctx.quadraticCurveTo(9, -6, 45, -1);
  ctx.lineTo(34, 1);
  ctx.quadraticCurveTo(63, 0, radius, 2);
  ctx.quadraticCurveTo(41, 6, 4, 4);
  ctx.lineTo(-27, 6);
  ctx.quadraticCurveTo(-72, 6, -radius, 1);
  ctx.fill();
  ctx.globalAlpha = alpha * (0.65 + pulse * 0.24);
  ctx.strokeStyle = '#FFB365';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-radius, 1);
  ctx.lineTo(-radius + 16, 0);
  ctx.moveTo(radius - 19, 1);
  ctx.lineTo(radius, 2);
  ctx.moveTo(-35, 1);
  ctx.lineTo(-12, 0);
  ctx.lineTo(-5, -3);
  ctx.lineTo(12, 0);
  ctx.lineTo(28, -1);
  ctx.stroke();
  ctx.strokeStyle = '#FBE4A4';
  ctx.lineWidth = 1.5;
  const reach = 22 + (1 - progress) * 36;
  ctx.beginPath();
  ctx.moveTo(-reach - 11, -2);
  ctx.quadraticCurveTo(-reach - 5, -4, -reach, -2);
  ctx.moveTo(reach, 2);
  ctx.lineTo(reach + 7, 1);
  ctx.stroke();
  ctx.globalAlpha = alpha;
}

const ROCK_RIM = [
  22, -6, 23, 2, 17, 14, 6, 21, -4, 20, -16, 13, -22, 1, -19, -10, -11, -18, 1, -21, 13, -17,
];
const UPPER_FACET = [-18, -9, -10, -17, 1, -20, 12, -16, 8, -9, -1, -7, -10, -2, -15, -4];
const LOWER_FACET = [-15, 4, -7, 0, -2, 3, -1, 12, 8, 14, 4, 19, -4, 18, -15, 12];
const NOSE_FACET = [11, -11, 16, -12, 21, -5, 20, 2, 15, 8, 11, 7, 8, 0];
const FISSURE = [-17, 4, -7, -3, 0, -3, 5, -9, 12, -11, 7, -6, 4, -3, 1, 0, -7, 0];
const BELLY_FISSURE = [0, -1, 4, 0, 6, 7, 13, 9, 19, 4, 16, 11, 10, 12, 4, 9];
const INNER_SEAM = [-8, -1, 0, -3, 4, -7, 2, -2, -1, -1];
const ROCK_CHIPS = [-7, -14, -3, -15, -1, -13, -5, -11];

function facet(
  ctx: CanvasRenderingContext2D,
  points: readonly number[],
  color: string,
  outline = false,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
  if (outline) ctx.stroke();
}

function drawRock(ctx: CanvasRenderingContext2D, roll: number, small: boolean): void {
  ctx.save();
  ctx.rotate(roll);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = CEL_INK;
  facet(ctx, ROCK_RIM, '#393039', true);
  facet(ctx, UPPER_FACET, '#76616A');
  facet(ctx, LOWER_FACET, '#53484F');
  facet(ctx, NOSE_FACET, '#A15C4B');
  facet(ctx, FISSURE, '#FF924A');
  facet(ctx, BELLY_FISSURE, '#F56E36');
  facet(ctx, INNER_SEAM, '#FFDEA0');
  if (!small) {
    facet(ctx, ROCK_CHIPS, '#A79491');
    ctx.strokeStyle = '#2D2931';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-9, 9);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-2, 6);
    ctx.moveTo(2, -15);
    ctx.lineTo(5, -14);
    ctx.lineTo(7, -15);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSlipstream(
  ctx: CanvasRenderingContext2D,
  length: number,
  ripple: number,
  alpha: number,
): void {
  ctx.globalAlpha = alpha * 0.47;
  ctx.fillStyle = '#605965';
  ctx.beginPath();
  ctx.moveTo(-9, -15);
  ctx.bezierCurveTo(-31, -26, -length * 0.49, -12 + ripple, -length * 0.63, -19);
  ctx.quadraticCurveTo(-length * 0.85, -27 + ripple, -length, -19 + ripple);
  ctx.quadraticCurveTo(-length * 0.86, -19, -length * 0.78, -13);
  ctx.bezierCurveTo(-length * 0.62, -3 + ripple, -33, -17, -13, -4);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = '#AE5443';
  ctx.beginPath();
  ctx.moveTo(10, -16);
  ctx.quadraticCurveTo(-20, -23, -37, -16 + ripple);
  ctx.quadraticCurveTo(-50, -10, -length * 0.89, -14);
  ctx.quadraticCurveTo(-length * 0.64, -3 + ripple, -49, -7);
  ctx.quadraticCurveTo(-37, -9, -28, -2);
  ctx.quadraticCurveTo(-49, 2, -length * 0.78, -2 + ripple);
  ctx.quadraticCurveTo(-53, 13, -37, 8);
  ctx.quadraticCurveTo(-41, 15, -49, 16 + ripple);
  ctx.quadraticCurveTo(-26, 17, -8, 19);
  ctx.quadraticCurveTo(12, 16, 17, 3);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#F58D46';
  ctx.beginPath();
  ctx.moveTo(6, -16);
  ctx.quadraticCurveTo(-13, -21, -29, -12 + ripple);
  ctx.quadraticCurveTo(-37, -7, -52, -10 + ripple);
  ctx.quadraticCurveTo(-44, -2, -30, -4);
  ctx.quadraticCurveTo(-17, -7, -7, -2);
  ctx.quadraticCurveTo(-20, 4, -38, 5 + ripple);
  ctx.quadraticCurveTo(-31, 12, -16, 11);
  ctx.quadraticCurveTo(2, 22, 15, 9);
  ctx.fill();
}

function drawFireShear(
  ctx: CanvasRenderingContext2D,
  length: number,
  t: number,
  small: boolean,
): void {
  ctx.fillStyle = '#FFCC7A';
  ctx.beginPath();
  ctx.moveTo(17, -13);
  ctx.quadraticCurveTo(31, 0, 15, 13);
  ctx.quadraticCurveTo(4, 20, -4, 19);
  ctx.quadraticCurveTo(13, 15, 19, 6);
  ctx.quadraticCurveTo(24, -1, 17, -13);
  ctx.fill();
  const count = small ? 2 : 5;
  for (let i = 0; i < count; i++) {
    const u = (t * (0.69 + i * 0.047) + i * 0.37) % 1;
    const x = -18 - u * (length - 19);
    const side = i % 2 === 0 ? 1 : -1;
    const y = side * (10 + u * (7 + i * 1.8)) + Math.sin(u * 7 + i) * 2.6;
    const s = (1 - u) * 2.5 + 0.4;
    ctx.fillStyle = i % 2 === 0 ? '#FFB660' : '#D36B4C';
    ctx.beginPath();
    ctx.moveTo(x + s, y - s * 0.5);
    ctx.quadraticCurveTo(x + s * 0.4, y + s, x - s * (2.3 + u), y + s * 0.2);
    ctx.lineTo(x - s * 0.5, y - s * 0.6);
    ctx.fill();
  }
}

export const drawMeteorSilhouette: EntitySilhouetteDrawer = (
  ctx,
  ent,
  r,
  time,
  alpha,
  maxScale,
) => {
  ctx.save();
  try {
    if (isMeteorGroundWarning(ent)) {
      if (ent.phase === 'telegraph')
        drawGroundWarning(ctx, clamp(ent.telegraphProgress ?? 0, 0, 1), time);
      return;
    }
    const speed = Math.hypot(ent.vx, ent.vy);
    const heading = speed
      ? Math.atan2(ent.vy, ent.vx)
      : ent.dirX || ent.dirY
        ? Math.atan2(ent.dirY ?? 0, ent.dirX ?? 0)
        : (ent.rotation ?? Math.PI / 2);
    const seed = (ent.id.charCodeAt(ent.id.length - 1) || 0) * 0.53;
    const small = maxScale === 1 || r < 13;
    const length = 62 + Math.min(32, speed * 0.052);
    const phase = time * 7.2 + seed;
    ctx.rotate(heading);
    ctx.scale(r / 24, r / 24);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (speed > 5) drawSlipstream(ctx, length, Math.sin(phase) * 3.2, alpha);
    drawRock(ctx, Math.sin(phase * 0.62) * 0.36, small);
    if (speed > 5) drawFireShear(ctx, length, time + seed, small);
  } finally {
    ctx.restore();
  }
};
