import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, drawCartoonXEyes, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  sampleSecondaryLag,
} from './bossRigCache.js';

export function drawHeavyGreaves(
  ctx: CanvasRenderingContext2D,
  r: number,
  stride: number,
  col: string,
): void {
  ctx.fillStyle = col;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.fillRect(-r * 0.42 - stride, r * 0.58, r * 0.32, r * 0.36);
  ctx.strokeRect(-r * 0.42 - stride, r * 0.58, r * 0.32, r * 0.36);
  ctx.fillRect(r * 0.1 + stride, r * 0.58, r * 0.32, r * 0.36);
  ctx.strokeRect(r * 0.1 + stride, r * 0.58, r * 0.32, r * 0.36);
}

export function drawSiegeBrute(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 12) * r * 0.2 : 0;
  drawEliteTelegraphArc(ctx, r, '#FB923C', computeWeaponWindupBoost(p) > 1.1);
  drawHeavyGreaves(ctx, r, stride, '#3F3F46');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#7C2D12';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.78, r * 0.74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const sway = Math.sin(time * 12) * r * 0.12;
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.roundRect(-r * 0.74 + sway, r * 0.28, r * 0.42, r * 0.44, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8E7D5E';
  ctx.beginPath();
  ctx.arc(r * 0.24, -r * 0.36, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (deadEyes) drawCartoonXEyes(ctx, r * 0.14, r * 0.44, -r * 0.38, r * 0.14);
  else {
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(r * 0.16, -r * 0.44, r * 0.36, r * 0.14);
  }
  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.save();
  ctx.translate(0, -r * 0.54);
  ctx.rotate(swing);
  ctx.fillStyle = '#78350F';
  ctx.fillRect(-r * 1.1, -r * 0.26, r * 2.2, r * 0.48);
  ctx.strokeRect(-r * 1.1, -r * 0.26, r * 2.2, r * 0.48);
  ctx.fillStyle = '#3F3F46';
  ctx.fillRect(r * 0.72, -r * 0.3, r * 0.44, r * 0.56);
  ctx.strokeRect(r * 0.72, -r * 0.3, r * 0.44, r * 0.56);
  ctx.restore();
}

export function drawTreasureMimic(
  ctx: CanvasRenderingContext2D,
  _p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const chomp = Math.abs(Math.sin(time * 9)) * r * 0.3;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.fillStyle = '#EAB308';
  for (let i = 0; i < 4; i++) {
    const lx = -r * 0.68 + i * r * 0.45;
    const lift = Math.sin(time * 28 + i * 1.6) * r * 0.14;
    ctx.beginPath();
    ctx.moveTo(lx, r * 0.5);
    ctx.lineTo(lx + (i < 2 ? -r * 0.18 : r * 0.18), r * 0.9 + lift);
    ctx.lineTo(lx + r * 0.1, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.roundRect(-r * 0.95, -r * 0.24, r * 1.9, r * 0.86, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.roundRect(-r * 0.96, -r * 0.76 - chomp, r * 1.92, r * 0.5, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, -r * 0.24);
  ctx.lineTo(-r * 0.4, 0);
  ctx.lineTo(-r * 0.1, -r * 0.24);
  ctx.lineTo(r * 0.2, 0);
  ctx.lineTo(r * 0.5, -r * 0.24);
  ctx.lineTo(r * 0.75, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(r * 0.1, -r * 0.16);
  ctx.quadraticCurveTo(r * 0.75, -r * 0.4, r * 1.18, r * 0.15 + Math.sin(time * 16) * r * 0.2);
  ctx.stroke();
  if (deadEyes) drawCartoonXEyes(ctx, -r * 0.15, r * 0.38, -r * 0.52 - chomp, r * 0.15);
  else {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -r * 0.52 - chomp, r * 0.15, 0, Math.PI * 2);
    ctx.arc(r * 0.42, -r * 0.52 - chomp, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawDarkClone(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  drawEliteTelegraphArc(ctx, r, '#E879F9', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.strokeStyle = '#E879F9';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 6; i++) {
    const a = time * 1.4 + (i * Math.PI) / 3;
    const mx = Math.cos(a) * r * 1.2;
    const my = Math.sin(a) * r * 1.1;
    ctx.fillStyle = '#1E1B4B';
    ctx.beginPath();
    ctx.moveTo(mx, my - r * 0.22);
    ctx.lineTo(mx + r * 0.18, my);
    ctx.lineTo(mx, my + r * 0.22);
    ctx.lineTo(mx - r * 0.18, my);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#1E1B4B';
  ctx.strokeStyle = '#E879F9';
  ctx.lineWidth = 3.1;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.15, r * 0.58, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -r * 0.44, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!deadEyes) {
    ctx.fillStyle = '#E879F9';
    ctx.fillRect(r * 0.05, -r * 0.5, r * 0.14, r * 0.1);
    ctx.fillRect(r * 0.25, -r * 0.5, r * 0.14, r * 0.1);
  }
  ctx.fillStyle = '#7C3AED';
  ctx.strokeStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(r * 0.45, -r * 0.08);
  ctx.lineTo(r * 1.38, -r * 0.28);
  ctx.lineTo(r * 0.96, r * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

export function drawCinderBoilerGuard(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 14) * r * 0.16 : 0;
  const puff = (time * 1.25) % 1;
  drawEliteTelegraphArc(ctx, r, '#F97316', computeWeaponWindupBoost(p) > 1.1);
  drawHeavyGreaves(ctx, r, stride, '#1C1917');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.roundRect(-r * 0.98, -r * 0.85, r * 0.44, r * 1.15, 8);
  ctx.roundRect(-r * 0.62, -r * 1.12, r * 0.42, r * 1.3, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 253, 245, 0.72)';
  ctx.beginPath();
  ctx.arc(-r * 0.45, -r * 1.28 - puff * r * 0.42, r * (0.16 + puff * 0.14), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.roundRect(-r * 0.36, -r * 0.66, r * 0.96, r * 1.28, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#991B1B' : '#F97316';
  ctx.fillRect(r * 0.08, -r * 0.42, r * 0.42, r * 0.18);
  ctx.fillStyle = '#78716C';
  ctx.fillRect(r * 0.44, -r * 0.04, r * 0.96, r * 0.24);
  ctx.strokeRect(r * 0.44, -r * 0.04, r * 0.96, r * 0.24);
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(r * 1.44, r * 0.08, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function drawSkyRelayInterceptor(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const hover = Math.sin(time * 8) * r * 0.12;
  drawEliteTelegraphArc(ctx, r, '#FDE047', computeWeaponWindupBoost(p) > 1.1);
  ctx.save();
  ctx.translate(0, hover);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -r * 0.3);
  ctx.lineTo(-r * 1.55, -r * 0.92);
  ctx.lineTo(-r * 1.25, -r * 0.12);
  ctx.lineTo(r * 0.45, -r * 0.18);
  ctx.lineTo(r * 0.88, -r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, r * 0.2);
  ctx.lineTo(-r * 0.9, r * 0.46 + Math.sin(time * 20) * r * 0.12);
  ctx.lineTo(-r * 1.32, r * 0.24);
  ctx.stroke();
  ctx.fillStyle = '#0284C7';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.56);
  ctx.lineTo(r * 0.58, -r * 0.22);
  ctx.lineTo(r * 0.32, r * 0.62);
  ctx.lineTo(-r * 0.44, r * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#EF4444' : '#FDE047';
  ctx.fillRect(r * 0.12, -r * 0.34, r * 0.34, r * 0.14);
  drawCelSpecularDot(ctx, r * 0.2, -r * 0.28, 2.2);
  ctx.restore();
}

export function drawChancelleryBailiff(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 12) * r * 0.14 : 0;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 4) * 0.2, 20, 0.76);
  drawEliteTelegraphArc(ctx, r, '#DC2626', computeWeaponWindupBoost(p) > 1.1);
  drawHeavyGreaves(ctx, r, stride, '#18181B');
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, -r * 0.62);
  ctx.lineTo(-r * 0.54, -r * 0.62);
  ctx.quadraticCurveTo(-r * 0.64 + lag * r * 0.25, r * 0.1, -r * 0.98, r * 0.72);
  ctx.lineTo(-r * 1.22, r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.roundRect(-r * 0.48, -r * 0.72, r * 0.96, r * 1.34, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.arc(-r * 0.48, -r * 0.34, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deadEyes ? '#991B1B' : '#F59E0B';
  ctx.fillRect(r * 0.04, -r * 0.54, r * 0.36, r * 0.12);
  const swing = computeWeaponWindupAngle(p) * 0.6;
  ctx.save();
  ctx.translate(r * 0.54, 0);
  ctx.rotate(swing);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(-r * 0.07, -r * 1.45, r * 0.14, r * 2.15);
  ctx.strokeRect(-r * 0.07, -r * 1.45, r * 0.14, r * 2.15);
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 1.24);
  ctx.lineTo(r * 0.48, -r * 1.42);
  ctx.stroke();
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.arc(-r * 0.44, -r * 1.04, r * 0.16, 0, Math.PI);
  ctx.arc(r * 0.44, -r * 1.22, r * 0.16, 0, Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
