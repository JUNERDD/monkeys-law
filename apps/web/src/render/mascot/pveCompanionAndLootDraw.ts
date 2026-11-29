import { clamp, type PackedPlayer } from '@monkeys-law/shared';

export { drawHeroCompanion } from './pveCompanionDraw.js';
export { drawHeroMount } from './pveMountDraw.js';
export { drawPveLootEntity } from './pveLootDraw.js';

/** Draws the light shed by a Titan fighter's shoulders and heels behind their silhouette. */
export function drawTitanWake(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  const lean = Math.max(-0.26, Math.min(0.36, (p.vx * p.facing) / 900));
  const breath = Math.sin(time * 7 + p.x * 0.006) * 0.07;
  const lift = (p.grounded ? 0 : 0.14) + breath;
  const shoulder = -(1.03 + lift) * r;
  const heel = (p.actionState === 'smash_charge' ? 0.63 : 0.84) * r;
  const back = -(1.03 + lean) * r;

  ctx.save();
  ctx.globalAlpha *= clamp((p.titanTicks ?? 0) / 21, 0, 1);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#CD7735';
  ctx.strokeStyle = '#633D29';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, shoulder * 0.78);
  ctx.quadraticCurveTo(back * 0.83, shoulder * 0.64, back * 1.17, shoulder - r * 0.13);
  ctx.bezierCurveTo(back * 1.14, shoulder * 0.42, back * 0.91, -r * 0.12, back, r * 0.12);
  ctx.quadraticCurveTo(back * 1.12, r * 0.01, back * 1.22, -r * 0.18);
  ctx.quadraticCurveTo(back * 1.13, heel * 0.8, -r * 0.42, heel);
  ctx.quadraticCurveTo(-r * 0.66, -r * 0.11, -r * 0.35, shoulder * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFCF76';
  ctx.beginPath();
  ctx.moveTo(back * 1.14, shoulder * 0.93);
  ctx.quadraticCurveTo(back * 0.92, shoulder * 0.51, back * 0.97, -r * 0.07);
  ctx.quadraticCurveTo(back * 1.13, -r * 0.3, back * 1.14, shoulder * 0.93);
  ctx.moveTo(r * 0.51, -r * 0.79);
  ctx.quadraticCurveTo(r * (1.17 - breath), -r * 0.7, r * 1.08, r * 0.12);
  ctx.quadraticCurveTo(r * 0.99, -r * 0.32, r * 0.51, -r * 0.79);
  ctx.fill();

  const phase = time * 1.7 + p.x * 0.009;
  const rise = phase - Math.floor(phase);
  const emberX = back * (1.05 + rise * 0.24);
  const emberY = heel * 0.38 - r * rise * 1.52;
  const length = r * (0.12 + rise * 0.14);
  ctx.globalAlpha *= 4 * rise * (1 - rise);
  ctx.strokeStyle = '#FFE6A0';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(emberX, emberY);
  ctx.quadraticCurveTo(
    emberX - length * 0.35,
    emberY - length * 0.28,
    emberX - length * 0.55,
    emberY - length,
  );
  ctx.stroke();
  ctx.restore();
}
