import { SHIELD_MAX_HP, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_VERMILION } from '../arenaTheme.js';
import { traceRegularPolygon } from '../canvasShapes.js';
import { CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';
import { drawPlayerNameplate } from './mascotActorOverlays.js';

export { drawPlayerNameplate };

/** A strained guard bends around its bearer, with a brighter leading lip under load. */
export function drawShieldBubble(ctx: CanvasRenderingContext2D, p: PackedPlayer, r: number): void {
  const hp = clamp(p.shieldHp / SHIELD_MAX_HP, 0.15, 1);
  const w = r * (0.84 + hp * 0.58);
  const h = r * (1 + hp * 0.55);
  const lip = hp < 0.35 ? '#F19478' : '#BFE8E2';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = hp < 0.35 ? '#DB765A' : p.color;
  ctx.globalAlpha = 0.11 + hp * 0.035;
  ctx.beginPath();
  ctx.moveTo(-w * 0.23, -h);
  ctx.bezierCurveTo(w * 0.74, -h * 1.08, w * 1.16, -h * 0.41, w * 1.12, h * 0.05);
  ctx.bezierCurveTo(w * 1.08, h * 0.64, w * 0.67, h * 0.94, w * 0.06, h);
  ctx.bezierCurveTo(-w * 0.91, h * 0.88, -w * 1.18, h * 0.18, -w * 0.94, -h * 0.35);
  ctx.quadraticCurveTo(-w * 0.76, -h * 0.86, -w * 0.23, -h);
  ctx.fill();

  ctx.globalAlpha = 0.88;
  ctx.fillStyle = lip;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.moveTo(w * 0.11, -h * 0.99);
  ctx.bezierCurveTo(w * 0.82, -h * 1.02, w * 1.24, -h * 0.33, w * 1.07, h * 0.29);
  ctx.quadraticCurveTo(w * 0.91, h * 0.81, w * 0.4, h * 0.94);
  ctx.bezierCurveTo(w * 0.97, h * 0.56, w * 1.01, h * 0.04, w * 0.9, -h * 0.29);
  ctx.quadraticCurveTo(w * 0.73, -h * 0.79, w * 0.11, -h * 0.99);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = lip;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-w * 0.82, -h * 0.54);
  ctx.quadraticCurveTo(-w * 1.07, -h * 0.15, -w * 0.93, h * 0.24);
  ctx.stroke();
  if (hp < 0.45) {
    ctx.strokeStyle = '#864F4C';
    ctx.beginPath();
    ctx.moveTo(w, -h * 0.37);
    ctx.lineTo(w * 0.72, -h * 0.23);
    ctx.lineTo(w * 0.77, -h * 0.12);
    ctx.lineTo(w * 0.6, -h * 0.07);
    ctx.moveTo(w * 0.72, -h * 0.23);
    ctx.lineTo(w * 0.67, -h * 0.32);
    ctx.stroke();
  }
  ctx.restore();
}

/** The parry flash runs out from the fighter's leading guard, then sheds a deflected spark. */
export function drawParryGoldRing(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const t = clamp(p.actionTick / 9, 0, 1);
  const reach = r * (1.05 + t * 0.42);
  const flutter = Math.sin(time * 21) * r * 0.04;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#E9AB4B';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(r * 0.32, -r * 1.11);
  ctx.quadraticCurveTo(reach * 1.27, -r * 0.72, reach, r * 0.19);
  ctx.quadraticCurveTo(reach * 0.86, r * 0.71, r * 0.57, r * 0.88);
  ctx.quadraticCurveTo(reach * 1.06, -r * 0.1, r * 0.32, -r * 1.11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#FFF4C9';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(reach * 0.85, -r * 0.58);
  ctx.quadraticCurveTo(reach, -r * 0.38, reach, -r * 0.14);
  ctx.moveTo(reach * 1.12, -r * (0.53 + t * 0.26));
  ctx.quadraticCurveTo(reach * 1.27, -r * 0.8 + flutter, reach * 1.38, -r * (0.99 + t * 0.16));
  ctx.stroke();
  ctx.restore();
}

export function drawDizzyStars(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y - r - 9);
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2; i++) {
    const phase = time * 4.6 + i * Math.PI;
    const sx = Math.cos(phase) * r * 0.79;
    const sy = Math.sin(phase) * r * 0.21;
    const flap = Math.sin(time * 17 + i * 2.3) * 2;
    const dir = Math.sin(phase) > 0 ? -1 : 1;
    ctx.fillStyle = CANVAS_GOLD;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.beginPath();
    ctx.moveTo(sx - dir * 6, sy - 3 + flap);
    ctx.quadraticCurveTo(sx - dir * 1.3, sy - 3.1, sx, sy);
    ctx.quadraticCurveTo(sx + dir * 3.4, sy - 5.8 - flap, sx + dir * 6.4, sy - 4.3 - flap);
    ctx.quadraticCurveTo(sx + dir * 3.7, sy - 2.8, sx + dir * 1.2, sy + 1.9);
    ctx.quadraticCurveTo(sx - dir * 2.1, sy + 2.2, sx - dir * 6, sy - 3 + flap);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStatusRings(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  if (p.lifecycle !== 'ALIVE') return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (p.impulseImmune) {
    const brace = 0.5 + Math.sin(time * 8) * 0.12;
    ctx.fillStyle = '#E2B564';
    ctx.strokeStyle = '#765332';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      const foot = side * r * 0.65;
      const outside = foot + side * r * (side === p.facing ? 0.57 : 0.38);
      ctx.moveTo(foot, r * 0.96);
      ctx.quadraticCurveTo(outside, r * 0.94, outside + side * 2.2, r * brace);
      ctx.quadraticCurveTo(outside - side * 2, r * 0.79, foot - side * 2, r * 0.9);
    }
    ctx.fill();
    ctx.stroke();
  }

  if (p.invertControls) {
    const wave = Math.sin(time * 9) * 2;
    ctx.strokeStyle = '#704A85';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.82, -r * 0.87);
    ctx.bezierCurveTo(-r * 1.15, -r * 1.29 + wave, r * 0.42, -r * 1.22, r * 0.71, -r * 0.91);
    ctx.quadraticCurveTo(r * 1.02, -r * 0.62, r * 0.89, -r * 1.08);
    ctx.stroke();
    ctx.strokeStyle = '#DABDE8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.55, -r * 1.1);
    ctx.quadraticCurveTo(-r * 0.3, -r * 1.36 - wave, -r * 0.77, -r * 0.98);
    ctx.stroke();
  }

  if (p.slippery) {
    const skid = p.vx === 0 ? p.facing : Math.sign(p.vx);
    const tail = -skid * r * (0.8 + Math.min(0.85, Math.abs(p.vx) / 430));
    const heel = -skid * r * 0.43;
    const y = r * 0.93;
    ctx.fillStyle = '#82BACD';
    ctx.strokeStyle = '#466878';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(heel + skid * r * 0.4, y);
    ctx.quadraticCurveTo(heel, y + 3.4, tail, y + 0.7);
    ctx.quadraticCurveTo(tail * 0.77, y - 0.4, tail * 0.68, y - 3.1);
    ctx.quadraticCurveTo(heel - skid * 2, y - 1.4, heel + skid * r * 0.4, y);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawVectorLeaderCrown(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-11.5, -10.5);
  ctx.lineTo(-4.8, -5.5);
  ctx.lineTo(0, -13);
  ctx.lineTo(4.8, -5.5);
  ctx.lineTo(11.5, -10.5);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFF3B8';
  ctx.fillRect(-7.5, -3.2, 15, 1.8);

  ctx.fillStyle = CANVAS_VERMILION;
  ctx.beginPath();
  ctx.moveTo(0, -7.2);
  ctx.lineTo(2.1, -5.1);
  ctx.lineTo(0, -3.0);
  ctx.lineTo(-2.1, -5.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawDisconnectedBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.75 + Math.sin(time * 10) * 0.25;
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  traceRegularPolygon(ctx, 6, 10.5, -Math.PI / 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(1.5, -5.5);
  ctx.lineTo(-4, 0.8);
  ctx.lineTo(-0.4, 0.8);
  ctx.lineTo(-1.8, 5.5);
  ctx.lineTo(4, -0.8);
  ctx.lineTo(0.4, -0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
