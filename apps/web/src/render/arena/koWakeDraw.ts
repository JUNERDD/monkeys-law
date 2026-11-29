import type { Particle } from './types.js';

/** Local +X follows the air back into the arena after the fighter has left. */
export function drawKoBlastCannon(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  t: number,
  alpha: number,
): void {
  const r = p.size;
  const hand = p.variant % 2 === 0 ? 1 : -1;
  const reach = r * (3.3 + (p.variant % 3) * 0.19);
  const decay = (1 - t) * (1 - t);
  ctx.scale(1, hand);
  ctx.lineCap = 'round';

  // A brief dense slipstream unwinds into short filaments. Air ahead of each tip stays clear.
  for (let i = 0; i < 3; i++) {
    const side = i === 1 ? -1 : 1;
    const start = reach * (0.02 + i * 0.08 + t * (0.36 + i * 0.08));
    const length = reach * (0.92 - i * 0.18) * (0.91 - t * 0.53);
    const y = side * r * (0.017 + i * 0.027 + t * (0.06 + i * 0.024));
    const sweep = y + side * r * (0.14 + i * 0.043) * (0.63 + t * 0.52);
    const width = r * (i === 0 ? 0.085 : 0.035) * (0.32 + decay * 0.68);
    const curl = side * r * Math.sin(p.variant * 0.8 + i * 2.1 + t * 5) * (0.045 + t * 0.12);
    ctx.globalAlpha = alpha * (0.78 - i * 0.13) * (1 - t);
    ctx.fillStyle = i === 0 ? '#FFF0CE' : i === 1 ? p.color : '#D9CFBA';
    ctx.beginPath();
    ctx.moveTo(start, y);
    ctx.bezierCurveTo(
      start + length * 0.23,
      y + width,
      start + length * 0.56,
      sweep + width,
      start + length,
      sweep + curl,
    );
    ctx.bezierCurveTo(
      start + length * 0.63,
      sweep - width * 0.45,
      start + length * 0.31,
      y - width * 0.8,
      start,
      y,
    );
    ctx.fill();
  }

  // Broken trailing currents peel off at different rates and vanish before the body fades out.
  for (let i = 0; i < 6; i++) {
    const k = (i * 5 + p.variant) % 7;
    const side = i % 2 === 0 ? -1 : 1;
    const x = reach * (0.08 + k * 0.105 + t * (0.14 + 0.026 * i));
    const y = side * r * (0.06 + i * 0.034 + t * (0.12 + k * 0.025));
    const length = r * (0.32 + k * 0.082) * (1 - t * 0.56);
    const drift = side * r * (0.04 + 0.13 * t) * Math.sin(i + p.variant * 0.91);
    ctx.globalAlpha = alpha * (0.21 + (i % 3) * 0.12) * (1 - t);
    ctx.strokeStyle = i === 2 ? p.color : '#F6EBD0';
    ctx.lineWidth = r * (0.016 + decay * 0.013);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * 0.44, y + drift * 1.3, x + length, y + drift);
    ctx.stroke();
  }
}
