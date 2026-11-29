import { CEL_INK } from '../mascot/celArtStyle.js';

/** Local +x follows the impact. A torn hot edge folds back into a thinner, cooling tail. */
export function drawImpactFlare(
  ctx: CanvasRenderingContext2D,
  r: number,
  tint: string,
  bend: number,
): void {
  const back = -r * (1.1 + bend * 0.25);
  ctx.fillStyle = tint;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.min(1.65, r * 0.18);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.83, -r * 0.12);
  ctx.quadraticCurveTo(r * 0.56, r * 0.36, -r * 0.16, r * 0.25);
  ctx.lineTo(back * 0.75, r * (0.55 + bend * 0.16));
  ctx.quadraticCurveTo(-r * 0.46, r * 0.15, -r * 0.28, r * 0.09);
  ctx.quadraticCurveTo(-r * 0.73, r * 0.05, back, -r * (0.26 + bend * 0.28));
  ctx.quadraticCurveTo(-r * 0.19, -r * 0.03, r * 0.29, -r * 0.23);
  ctx.quadraticCurveTo(r * 0.59, -r * 0.36, r * 0.83, -r * 0.12);
  ctx.closePath();
  ctx.fill();
  if (r >= 5) ctx.stroke();
  ctx.fillStyle = '#FFF4D0';
  ctx.beginPath();
  ctx.moveTo(r * 0.66, -r * 0.16);
  ctx.quadraticCurveTo(r * 0.48, r * 0.11, -r * 0.25, r * 0.04);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.06, r * 0.43, -r * 0.18);
  ctx.fill();
}
