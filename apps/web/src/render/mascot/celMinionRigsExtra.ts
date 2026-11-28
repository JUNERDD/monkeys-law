import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, drawCartoonXEyes, isActorMoving } from './celArtStyle.js';
import { computeWeaponWindupAngle, computeWeaponWindupBoost } from './bossRigCache.js';

export function drawMinionShortFeet(
  ctx: CanvasRenderingContext2D,
  r: number,
  stride: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(-r * 0.24 - stride, r * 0.78, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.26 + stride, r * 0.78, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function drawCryptThrall(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  // 20fps stepped jerky undead gait
  const steppedT = Math.floor(time * 8) / 8;
  const stride = isActorMoving(p) ? Math.sin(steppedT * 14) * r * 0.2 : 0;
  drawMinionShortFeet(ctx, r, stride, '#6B665D');

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#483D54';
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.1);
  ctx.lineTo(r * 0.36, -r * 0.1);
  ctx.lineTo(r * 0.24, r * 0.62);
  ctx.lineTo(-r * 0.58, r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#C8C2B4';
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, -r * 0.04);
  ctx.lineTo(r * 0.34, -r * 0.04);
  ctx.lineTo(r * 0.18, r * 0.54);
  ctx.lineTo(-r * 0.16, r * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.arc(r * 0.1, r * 0.2, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(r * 0.06, -r * 0.34);
  if (deadEyes) ctx.rotate(0.4);
  ctx.fillStyle = '#C8C2B4';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57534E';
  ctx.beginPath();
  ctx.arc(0, -r * 0.06, r * 0.4, Math.PI * 0.95, Math.PI * 2.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.fillRect(r * 0.04, 0, r * 0.22, r * 0.1);
  ctx.restore();

  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.26, r * 0.2);
  ctx.rotate(swing + 0.32);
  ctx.fillStyle = '#57534E';
  ctx.fillRect(-r * 0.12, -r * 0.06, r * 1.45, r * 0.12);
  ctx.strokeRect(-r * 0.12, -r * 0.06, r * 1.45, r * 0.12);
  ctx.fillStyle = '#9CA3AF';
  ctx.beginPath();
  ctx.moveTo(r * 1.0, -r * 0.34);
  ctx.lineTo(r * 1.48, 0);
  ctx.lineTo(r * 0.95, r * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawFoundryRiveter(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const bounce = Math.abs(Math.sin(time * 16)) * r * 0.12;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.7;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.arc(0, r * 0.72, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -bounce);
  if (deadEyes) ctx.rotate(-0.26);
  ctx.fillStyle = '#3F3A36';
  ctx.beginPath();
  ctx.roundRect(-r * 0.56, -r * 0.44, r * 1.12, r * 0.98, 5);
  ctx.fill();
  ctx.fillStyle = '#4E6E63';
  ctx.fillRect(-r * 0.52, -r * 0.4, r * 1.04, r * 0.18);
  ctx.beginPath();
  ctx.roundRect(-r * 0.56, -r * 0.44, r * 1.12, r * 0.98, 5);
  ctx.stroke();
  ctx.fillStyle = '#57534E';
  ctx.fillRect(-r * 0.34, -r * 0.84, r * 0.24, r * 0.42);
  ctx.strokeRect(-r * 0.34, -r * 0.84, r * 0.24, r * 0.42);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(-r * 0.12, -r * 0.14, r * 0.58, r * 0.32);
  ctx.strokeRect(-r * 0.12, -r * 0.14, r * 0.58, r * 0.32);
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(r * 0.08, -r * 0.14);
  ctx.lineTo(r * 0.08, r * 0.18);
  ctx.moveTo(r * 0.28, -r * 0.14);
  ctx.lineTo(r * 0.28, r * 0.18);
  ctx.stroke();

  const swing = computeWeaponWindupAngle(p);
  ctx.translate(r * 0.52, r * 0.14);
  ctx.rotate(swing);
  ctx.lineWidth = 2.6;
  ctx.fillStyle = '#EA580C';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.12);
  ctx.lineTo(r * 0.88, -r * 0.28);
  ctx.lineTo(r * 0.56, 0);
  ctx.lineTo(r * 0.88, r * 0.28);
  ctx.lineTo(0, r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawPixelDrone(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const sqBob = Math.sign(Math.sin(time * 9)) * r * 0.08;
  ctx.save();
  ctx.translate(0, sqBob);
  if (deadEyes) ctx.rotate(0.45);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.1);
  ctx.lineTo(-r * 1.15, -r * 0.24);
  ctx.moveTo(-r * 0.45, r * 0.18);
  ctx.lineTo(-r * 1.05, r * 0.34);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#2E294E';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.62);
  ctx.lineTo(r * 0.62, 0);
  ctx.lineTo(0, r * 0.62);
  ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(-r * 0.22, -r * 0.08, r * 0.2, r * 0.16);
  ctx.fillRect(r * 0.08, -r * 0.08, r * 0.26, r * 0.16);

  const thrust = computeWeaponWindupBoost(p) > 1.05 ? r * 0.32 : 0;
  ctx.beginPath();
  ctx.moveTo(r * 0.68 + thrust, -r * 0.22);
  ctx.lineTo(r * 1.42 + thrust, 0);
  ctx.lineTo(r * 0.68 + thrust, r * 0.22);
  ctx.lineTo(r * 0.84 + thrust, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawPeachCourier(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 24) * r * 0.24 : 0;
  drawMinionShortFeet(ctx, r, stride, '#9F1239');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.7;
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.roundRect(-r * 0.82, -r * 0.02, r * 0.56, r * 0.56, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFB5C2';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.24, r * 0.5, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(0, -r * 0.24, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(0, -r * 0.48, r * 0.46, Math.PI, 0);
  ctx.lineTo(r * 0.68, -r * 0.44);
  ctx.lineTo(-r * 0.48, -r * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (deadEyes) {
    drawCartoonXEyes(ctx, r * 0.05, r * 0.34, -r * 0.2, r * 0.14);
  } else {
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.arc(r * 0.08, -r * 0.2, r * 0.09, 0, Math.PI * 2);
    ctx.arc(r * 0.34, -r * 0.2, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}
