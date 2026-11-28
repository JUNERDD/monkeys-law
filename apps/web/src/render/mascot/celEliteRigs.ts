import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, isActorMoving } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  sampleSecondaryLag,
} from './bossRigCache.js';
import {
  drawChancelleryBailiff,
  drawCinderBoilerGuard,
  drawDarkClone,
  drawHeavyGreaves,
  drawSiegeBrute,
  drawSkyRelayInterceptor,
  drawTreasureMimic,
} from './celEliteRigsExtra.js';

export type Tier2EliteId =
  | 'bastion_knight'
  | 'frost_sentinel'
  | 'abyss_shade'
  | 'necromancer_adept'
  | 'siege_brute'
  | 'treasure_mimic'
  | 'dark_clone'
  | 'cinder_boiler_guard'
  | 'sky_relay_interceptor'
  | 'chancellery_bailiff';

const TIER2_SET = new Set<string>([
  'bastion_knight',
  'frost_sentinel',
  'abyss_shade',
  'necromancer_adept',
  'siege_brute',
  'treasure_mimic',
  'dark_clone',
  'cinder_boiler_guard',
  'sky_relay_interceptor',
  'chancellery_bailiff',
]);

export function isTier2Elite(kind: EnemyArchetypeId): kind is Tier2EliteId {
  return TIER2_SET.has(kind);
}

function drawBastionKnight(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 14) * r * 0.16 : 0;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 5) * 0.2, 18, 0.72);
  drawEliteTelegraphArc(ctx, r, '#EAB308', computeWeaponWindupBoost(p) > 1.1);
  drawHeavyGreaves(ctx, r, stride, '#2D3748');

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#52525B';
  ctx.fillRect(-r * 0.52, -r * 1.45, r * 0.1, r * 1.65);
  ctx.strokeRect(-r * 0.52, -r * 1.45, r * 0.1, r * 1.65);
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(-r * 0.46, -r * 1.42);
  ctx.quadraticCurveTo(-r * 0.95, -r * 1.28 + lag * r * 0.25, -r * 1.18, -r * 0.92 + lag * r * 0.3);
  ctx.lineTo(-r * 0.84, -r * 0.88);
  ctx.lineTo(-r * 0.46, -r * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4A5568';
  ctx.beginPath();
  ctx.roundRect(-r * 0.52, -r * 0.74, r * 1.04, r * 1.38, r * 0.16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#EF4444' : '#EAB308';
  ctx.fillRect(-r * 0.08, -r * 0.46, r * 0.52, r * 0.12);

  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.92);
  ctx.lineTo(r * 0.98, -r * 0.92);
  ctx.lineTo(r * 1.04, r * 0.76);
  ctx.lineTo(r * 0.68, r * 0.98);
  ctx.lineTo(r * 0.34, r * 0.76);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(r * 0.62, -r * 0.78, r * 0.14, r * 1.48);
  ctx.fillRect(r * 0.42, -r * 0.12, r * 0.54, r * 0.14);
}

function drawFrostSentinel(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const hover = Math.sin(time * 4) * r * 0.08;
  drawEliteTelegraphArc(ctx, r, '#BAE6FD', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.1;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.55);
  ctx.lineTo(r * 0.42, -r * 0.55);
  ctx.lineTo(r * 0.58, r * 0.88);
  ctx.lineTo(0, r * 0.72);
  ctx.lineTo(-r * 0.6, r * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#BAE6FD';
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, -r * 0.2);
  ctx.lineTo(-r * 0.92, -r * 0.55);
  ctx.lineTo(-r * 0.68, -r * 1.18);
  ctx.lineTo(-r * 0.18, -r * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0EA5E9';
  ctx.beginPath();
  ctx.roundRect(-r * 0.34, -r * 0.96, r * 0.68, r * 0.56, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#EF4444' : '#E0F2FE';
  ctx.fillRect(-r * 0.04, -r * 0.76, r * 0.36, r * 0.14);
  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(r * 0.58, -r * 1.1, r * 0.14, r * 1.9);
  ctx.strokeRect(r * 0.58, -r * 1.1, r * 0.14, r * 1.9);
  const spin = Math.sin(time * 4) * r * 0.1;
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(r * 0.65, -r * 1.54 + spin);
  ctx.lineTo(r * 0.95, -r * 1.24 + spin);
  ctx.lineTo(r * 0.65, -r * 0.96 + spin);
  ctx.lineTo(r * 0.35, -r * 1.24 + spin);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAbyssShade(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.0025, 22, 0.74);
  drawEliteTelegraphArc(ctx, r, '#22D3EE', computeWeaponWindupBoost(p) > 1.1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.moveTo(r * 0.38, -r * 0.45);
  ctx.quadraticCurveTo(-r * 0.25, -r * 0.5, -r * 1.22, r * 0.18 + lag * r * 0.35);
  ctx.lineTo(-r * 0.62, r * 0.34);
  ctx.lineTo(-r * 1.08, r * 0.72 + lag * r * 0.3);
  ctx.lineTo(-r * 0.28, r * 0.54);
  ctx.lineTo(-r * 0.58, r * 0.92);
  ctx.lineTo(r * 0.46, r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1E1B4B';
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.2);
  ctx.lineTo(-r * 0.25, -r * 0.88);
  ctx.lineTo(r * 0.64, -r * 0.38);
  ctx.lineTo(r * 0.2, -r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#EF4444' : '#22D3EE';
  ctx.beginPath();
  ctx.arc(r * 0.26, -r * 0.42, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.36, r * 0.05);
  ctx.rotate(swing);
  ctx.fillStyle = '#22D3EE';
  ctx.beginPath();
  ctx.arc(r * 0.42, 0, r * 0.68, -Math.PI * 0.52, Math.PI * 0.52);
  ctx.quadraticCurveTo(r * 0.68, 0, r * 0.42, -r * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawNecromancerAdept(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const hover = Math.sin(time * 5) * r * 0.07;
  drawEliteTelegraphArc(ctx, r, '#A3E635', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#4C1D95';
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, -r * 0.36);
  ctx.lineTo(r * 0.44, -r * 0.36);
  ctx.lineTo(r * 0.62, r * 0.9);
  ctx.lineTo(-r * 0.62, r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#581C87';
  ctx.beginPath();
  ctx.moveTo(-r * 0.46, -r * 0.34);
  ctx.quadraticCurveTo(-r * 0.6, -r * 1.25, r * 0.14, -r * 1.55);
  ctx.quadraticCurveTo(r * 0.45, -r * 1.0, r * 0.44, -r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#EF4444' : '#A3E635';
  ctx.fillRect(-r * 0.04, -r * 0.58, r * 0.16, r * 0.1);
  ctx.fillRect(r * 0.18, -r * 0.58, r * 0.16, r * 0.1);
  for (let i = 0; i < 2; i++) {
    const ang = time * 5 + i * Math.PI;
    const cx = Math.cos(ang) * r * 0.92;
    const cy = -r * 0.18 + Math.sin(ang) * r * 0.32;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.22);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = '#D6D3C4';
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.16, cy - r * 0.2, r * 0.32, r * 0.38, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawEliteRig(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  kind: Tier2EliteId,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  switch (kind) {
    case 'bastion_knight':
      drawBastionKnight(ctx, p, r, time, deadEyes);
      return;
    case 'frost_sentinel':
      drawFrostSentinel(ctx, p, r, time, deadEyes);
      return;
    case 'abyss_shade':
      drawAbyssShade(ctx, p, r, time, deadEyes);
      return;
    case 'necromancer_adept':
      drawNecromancerAdept(ctx, p, r, time, deadEyes);
      return;
    case 'siege_brute':
      drawSiegeBrute(ctx, p, r, time, deadEyes);
      return;
    case 'treasure_mimic':
      drawTreasureMimic(ctx, p, r, time, deadEyes);
      return;
    case 'dark_clone':
      drawDarkClone(ctx, p, r, time, deadEyes);
      return;
    case 'cinder_boiler_guard':
      drawCinderBoilerGuard(ctx, p, r, time, deadEyes);
      return;
    case 'sky_relay_interceptor':
      drawSkyRelayInterceptor(ctx, p, r, time, deadEyes);
      return;
    case 'chancellery_bailiff':
      drawChancelleryBailiff(ctx, p, r, time, deadEyes);
      return;
  }
}
