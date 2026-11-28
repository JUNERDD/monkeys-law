import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawCachedRigPart,
  quantizeRigRadius,
} from './bossRigCache.js';
import {
  drawCryptThrall,
  drawFoundryRiveter,
  drawMinionShortFeet,
  drawPeachCourier,
  drawPixelDrone,
} from './celMinionRigsExtra.js';

export type Tier1MinionId =
  | 'ironpaw_raider'
  | 'vine_stalker'
  | 'bomb_goblin'
  | 'crypt_thrall'
  | 'foundry_riveter'
  | 'pixel_drone'
  | 'peach_courier';

const TIER1_SET = new Set<string>([
  'ironpaw_raider',
  'vine_stalker',
  'bomb_goblin',
  'crypt_thrall',
  'foundry_riveter',
  'pixel_drone',
  'peach_courier',
]);

export function isTier1Minion(kind: EnemyArchetypeId): kind is Tier1MinionId {
  return TIER1_SET.has(kind);
}

function drawIronpawRaider(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale: number,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 16) * r * 0.22 : 0;
  const qr = quantizeRigRadius(r);
  drawMinionShortFeet(ctx, r, stride, '#3E3229');

  drawCachedRigPart(
    ctx,
    'minion',
    `m:ironpaw:${qr}`,
    qr * 2.2,
    qr * 2.2,
    qr * 1.1,
    qr * 1.1,
    (c) => {
      c.lineJoin = 'round';
      c.strokeStyle = CEL_INK;
      c.lineWidth = 2.6;
      c.fillStyle = '#5B6472';
      c.beginPath();
      c.roundRect(-r * 0.56, -r * 0.08, r * 1.12, r * 0.84, r * 0.24);
      c.fill();
      c.fillStyle = '#47505C';
      c.fillRect(-r * 0.54, -r * 0.06, r * 0.42, r * 0.8);
      c.beginPath();
      c.roundRect(-r * 0.56, -r * 0.08, r * 1.12, r * 0.84, r * 0.24);
      c.stroke();
      c.fillStyle = '#5C4636';
      c.fillRect(-r * 0.54, r * 0.34, r * 1.08, r * 0.16);
      c.strokeRect(-r * 0.54, r * 0.34, r * 1.08, r * 0.16);
    },
    maxScale,
  );

  ctx.save();
  ctx.translate(r * 0.08, -r * 0.28);
  if (deadEyes) ctx.rotate(-0.38);
  ctx.fillStyle = '#6B7280';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.48, Math.PI, 0);
  ctx.lineTo(r * 0.58, r * 0.12);
  ctx.lineTo(-r * 0.54, r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.fillRect(-r * 0.04, -r * 0.06, r * 0.48, r * 0.12);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(r * 0.14, -r * 0.03, r * 0.18, r * 0.06);
  ctx.restore();

  const boost = computeWeaponWindupBoost(p);
  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.42, r * 0.16);
  ctx.rotate(swing - 0.35);
  ctx.scale(boost, boost);
  ctx.fillStyle = '#78716C';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.08);
  ctx.lineTo(r * 1.18, -r * 0.36);
  ctx.lineTo(r * 1.24, r * 0.26);
  ctx.lineTo(r * 0.92, r * 0.18);
  ctx.lineTo(r * 0.72, r * 0.28);
  ctx.lineTo(r * 0.48, r * 0.16);
  ctx.lineTo(0, r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F97316';
  ctx.fillRect(r * 0.22, -r * 0.32, r * 0.94, r * 0.1);
  ctx.stroke();
  if (boost > 1.1) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.25, -r * 0.3);
    ctx.lineTo(r * 1.18, -r * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVineStalker(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const hop = isActorMoving(p) ? Math.abs(Math.sin(time * 18)) * r * 0.18 : 0;
  const flutter = Math.sin(time * 9 + p.x * 0.02) * r * 0.14;
  ctx.save();
  ctx.translate(0, -hop);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#2E5939';
  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.42);
  ctx.quadraticCurveTo(-r * 0.56, -r * 0.22, -r * 0.92, r * 0.78 + flutter * 0.4);
  ctx.lineTo(-r * 0.38, r * 0.64);
  ctx.lineTo(-r * 0.04, r * 0.82);
  ctx.lineTo(r * 0.48, r * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1E3D27';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.34);
  ctx.lineTo(-r * 0.92, r * 0.78 + flutter * 0.4);
  ctx.lineTo(-r * 0.25, r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.42);
  ctx.quadraticCurveTo(-r * 0.56, -r * 0.22, -r * 0.92, r * 0.78 + flutter * 0.4);
  ctx.lineTo(-r * 0.38, r * 0.64);
  ctx.lineTo(-r * 0.04, r * 0.82);
  ctx.lineTo(r * 0.48, r * 0.58);
  ctx.closePath();
  ctx.stroke();

  ctx.save();
  ctx.translate(r * 0.2, -r * 0.16);
  if (deadEyes) ctx.rotate(0.35);
  ctx.fillStyle = '#4A3728';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.36, r * 0.46, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#A3E635';
  ctx.beginPath();
  ctx.arc(r * 0.08, -r * 0.08, r * 0.07, 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.04, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const swing = computeWeaponWindupAngle(p);
  const whipReach = swing < -0.5 ? -r * 0.95 : r * 1.38;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.32, r * 0.2);
  ctx.quadraticCurveTo(r * 0.85, -r * 0.35 + flutter, whipReach, r * 0.05 + swing * r * 0.25);
  ctx.stroke();
  ctx.strokeStyle = '#65A30D';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.restore();
}

function drawBombGoblin(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const wobble = Math.sin(time * 22) * (isActorMoving(p) ? 0.22 : 0.05);
  drawMinionShortFeet(ctx, r, Math.sin(time * 24) * r * 0.2, '#3D352E');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';

  ctx.fillStyle = '#3D352E';
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, -r * 0.02, r * 0.42, r * 0.62, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#556B2F';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.28, r * 0.48, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(r * 0.06, -r * 0.14);
  if (deadEyes) ctx.rotate(-0.4);
  ctx.fillStyle = '#4B5563';
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, r * 0.06);
  ctx.lineTo(-r * 0.56, -r * 0.42);
  ctx.lineTo(r * 0.38, -r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.arc(r * 0.06, r * 0.06, r * 0.16, 0, Math.PI * 2);
  ctx.arc(r * 0.34, r * 0.06, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const boost = computeWeaponWindupBoost(p);
  ctx.save();
  ctx.translate(r * 0.06, -r * 0.74);
  ctx.rotate(wobble);
  ctx.scale(boost, boost);
  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawCelSpecularDot(ctx, -r * 0.18, -r * 0.18, r * 0.12);
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.52);
  ctx.quadraticCurveTo(r * 0.3, -r * 0.82, r * 0.52, -r * 0.62);
  ctx.stroke();
  ctx.fillStyle = Math.sin(time * 28) > 0 ? '#FDE047' : '#EF4444';
  ctx.beginPath();
  ctx.arc(r * 0.52, -r * 0.62, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawMinionRig(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  kind: Tier1MinionId,
  r: number,
  time: number,
  deadEyes: boolean,
  maxSpriteScale = 2,
): void {
  switch (kind) {
    case 'ironpaw_raider':
      drawIronpawRaider(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'vine_stalker':
      drawVineStalker(ctx, p, r, time, deadEyes);
      return;
    case 'bomb_goblin':
      drawBombGoblin(ctx, p, r, time, deadEyes);
      return;
    case 'crypt_thrall':
      drawCryptThrall(ctx, p, r, time, deadEyes);
      return;
    case 'foundry_riveter':
      drawFoundryRiveter(ctx, p, r, time, deadEyes);
      return;
    case 'pixel_drone':
      drawPixelDrone(ctx, p, r, time, deadEyes);
      return;
    case 'peach_courier':
      drawPeachCourier(ctx, p, r, time, deadEyes);
      return;
  }
}
