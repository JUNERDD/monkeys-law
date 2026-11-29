import { PVE_MOUNT_BY_ID } from '@monkeys-law/shared';
import type { PackedEntity, PackedPlayer, PveMountKind } from '@monkeys-law/shared';
import { CEL_GROUND_SHADOW, CEL_INK, isActorMoving } from './celArtStyle.js';
import { MOUNT_BODIES } from './pveMountBodies.js';

/** The packed map entity carries the species in tag. The rider carries it in mountKind. */
export function isGroundMount(ent: PackedEntity): ent is PackedEntity & { tag: PveMountKind } {
  return (
    ent.kind === 'pve_mount' &&
    ent.ownerModId === '__map__' &&
    typeof ent.tag === 'string' &&
    Object.hasOwn(PVE_MOUNT_BY_ID, ent.tag)
  );
}

function hoof(ctx: CanvasRenderingContext2D, hip: number, swing: number): void {
  const toe = hip + swing;
  ctx.moveTo(hip - 3, -13);
  ctx.lineTo(hip + 3.4, -13);
  ctx.quadraticCurveTo(hip + 3.8, -8, toe + 1.7, -5);
  ctx.lineTo(toe + 3.3, -1.2);
  ctx.lineTo(toe + 2, 0);
  ctx.lineTo(toe - 2.5, 0);
  ctx.lineTo(toe - 3.2, -5);
  ctx.quadraticCurveTo(hip - 3.7, -8, hip - 3, -13);
  ctx.closePath();
}

function hooves(ctx: CanvasRenderingContext2D, stride: number, yak: boolean): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.fillStyle = '#554A43';
  ctx.beginPath();
  hoof(ctx, -9, -4 * stride + 1.6);
  hoof(ctx, 12, 4 * stride + 1.8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = yak ? '#677D80' : '#825239';
  ctx.beginPath();
  hoof(ctx, -14, 4 * stride - 1.6);
  hoof(ctx, 7, -4 * stride);
  ctx.fill();
  ctx.stroke();
}

function insectLegs(ctx: CanvasRenderingContext2D, stride: number): void {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const x = -14 + i * 11;
    const swing = (i === 1 ? -3 : 3) * stride;
    ctx.moveTo(x, -10);
    ctx.lineTo(x + 5 - i * 2, -6);
    ctx.lineTo(x + 3 + i + swing, -2);
    ctx.moveTo(x, -10);
    ctx.lineTo(x - 6 + i, -5);
    ctx.lineTo(x - 8 + swing, -0.8);
    ctx.lineTo(x - 10.5 + swing, -0.4);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = '#836948';
  ctx.lineWidth = 0.95;
  ctx.stroke();
}

function birdLeg(ctx: CanvasRenderingContext2D, x: number, stride: number, near: boolean): void {
  const knee = x + 3 - stride * 3;
  const toe = x - 1 + stride * 6;
  const lift = Math.max(0, -stride) * 3;
  ctx.beginPath();
  ctx.moveTo(x, -14);
  ctx.quadraticCurveTo(x + 0.5, -9, knee, -7.4);
  ctx.lineTo(toe, -2 - lift);
  ctx.quadraticCurveTo(toe + 1.6, -lift, toe + 6, -lift);
  ctx.moveTo(toe, -2 - lift);
  ctx.lineTo(toe - 2.5, -0.6 - lift);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = near ? '#D8A46D' : '#88694E';
  ctx.lineWidth = 1.65;
  ctx.stroke();
}

function drawMount(
  ctx: CanvasRenderingContext2D,
  kind: PveMountKind,
  footX: number,
  footY: number,
  radius: number,
  facing: number,
  time: number,
  moving: boolean,
): void {
  const scale = radius / 24;
  const stride = moving ? Math.sin(time * 16 + footX * 0.008) : 0;
  const lift = moving ? -Math.abs(stride) * 1.6 : Math.sin(time * 2.5 + footX * 0.013) * 0.4;
  ctx.save();
  ctx.translate(footX, footY);
  ctx.scale(facing * scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'ram_beetle') insectLegs(ctx, stride);
  else if (kind === 'flame_ostrich') {
    birdLeg(ctx, 1.5, -stride, false);
    birdLeg(ctx, -5, stride, true);
  } else hooves(ctx, stride, kind === 'frost_yak');
  ctx.translate(0, lift);
  MOUNT_BODIES[kind](ctx);
  ctx.restore();
}

export function drawGroundMount(
  ctx: CanvasRenderingContext2D,
  ent: PackedEntity & { tag: PveMountKind },
  renderY: number,
  radius: number,
  time: number,
): void {
  const footY = renderY + radius;
  if (ent.vy === 0) {
    ctx.save();
    ctx.fillStyle = CEL_GROUND_SHADOW;
    ctx.beginPath();
    ctx.ellipse(ent.x, footY, radius * 0.8, Math.min(3.8, radius * 0.14), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawMount(ctx, ent.tag, ent.x, footY, radius, ent.vx < 0 ? -1 : 1, time, Math.abs(ent.vx) > 20);
}

export function drawHeroMount(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  if (p.mountKind) {
    drawMount(ctx, p.mountKind, p.x, p.y + visualR, visualR, p.facing, time, isActorMoving(p));
  }
}
