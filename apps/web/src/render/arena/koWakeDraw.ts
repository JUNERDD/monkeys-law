import { CEL_INK } from '../mascot/celArtStyle.js';
import type { Particle } from './types.js';

/** A torn slipstream follows the departing fighter. Local +X points back into the arena. */
export function drawKoBlastCannon(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  progress: number,
  alpha: number,
): void {
  const t = progress;
  const spread = Math.sqrt(t);
  const hand = p.variant % 2 === 0 ? 1 : -1;
  const width = p.size * (0.84 + 0.34 * spread);
  const reach = p.size * (4.7 + (p.variant % 3) * 0.26) * (0.67 + 0.53 * spread);
  const pull = reach * t * t * 0.65;
  ctx.scale(1, hand);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // The trailing sheet tears along two different shear lines. The stage shows through the split.
  ctx.fillStyle = p.color;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const span = width * side * (i === 0 ? 0.69 : 0.42);
    const len = reach * (i === 0 ? 1 : 0.76);
    const start = -width * 0.34 - pull * (i === 0 ? 0.32 : 0.56);
    const end = len - pull;
    const bend = span * (0.66 + spread * 0.7);
    ctx.globalAlpha = alpha * (0.82 - 0.48 * t);
    ctx.beginPath();
    ctx.moveTo(start, span * (0.1 + 0.15 * t));
    ctx.bezierCurveTo(
      start + len * 0.19,
      -span * 0.21,
      end * 0.34,
      bend * 0.92,
      end * 0.55,
      bend * 0.91,
    );
    ctx.bezierCurveTo(end * 0.77, bend * 1.03, end * 0.84, bend * 0.46, end, bend * 0.54);
    ctx.bezierCurveTo(end * 0.83, bend * 0.42, end * 0.72, bend * 0.69, end * 0.61, bend * 0.62);
    ctx.quadraticCurveTo(end * 0.44, bend * 0.55, end * 0.31, bend * 0.16);
    ctx.quadraticCurveTo(end * 0.22, bend * 0.01, end * 0.26, bend * 0.15);
    ctx.bezierCurveTo(
      end * 0.18,
      bend * 0.04,
      start + len * 0.05,
      -span * 0.12,
      start,
      span * (0.1 + 0.15 * t),
    );
    ctx.fill();
    ctx.globalAlpha *= 0.63;
    ctx.stroke();
    ctx.globalAlpha = alpha * (0.86 - 0.63 * t);
    ctx.fillStyle = '#FFEDC1';
    ctx.beginPath();
    ctx.moveTo(start, span * 0.06);
    ctx.bezierCurveTo(end * 0.19, -span * 0.09, end * 0.32, bend * 0.68, end * 0.53, bend * 0.78);
    ctx.bezierCurveTo(end * 0.36, bend * 0.73, end * 0.14, -span * 0.02, start, span * 0.06);
    ctx.fill();
    ctx.fillStyle = p.color;
  }

  // Air rolls back into the empty wake after the launch. Each roll opens and drifts on its own.
  for (let i = 0; i < 3; i++) {
    const side = i === 1 ? -1 : 1;
    const x = reach * (0.19 + i * 0.24) - pull * (0.66 + i * 0.12);
    const y = side * width * (0.22 + i * 0.11 + spread * 0.32);
    const r = width * (0.21 + 0.48 * spread) * (1 - 0.17 * i);
    ctx.globalAlpha = alpha * (0.29 + Math.sin(t * Math.PI) * 0.4);
    ctx.fillStyle = i === 1 ? '#E8CFAB' : '#FFF5DF';
    ctx.beginPath();
    ctx.moveTo(x - 2.6 * r, y - side * r * 0.42);
    ctx.bezierCurveTo(
      x - 0.6 * r,
      y - side * r * 0.37,
      x - r * 0.25,
      y + side * r * 1.31,
      x + r * 0.79,
      y + side * r * 0.82,
    );
    ctx.bezierCurveTo(
      x + r * 1.58,
      y + side * r * 0.37,
      x + r * 0.64,
      y - side * r * 0.39,
      x + r * 0.35,
      y + side * r * 0.08,
    );
    ctx.bezierCurveTo(
      x + r * 0.9,
      y - side * r * 0.12,
      x + r * 1.1,
      y + side * r * 0.52,
      x + r * 0.55,
      y + side * r * 0.62,
    );
    ctx.bezierCurveTo(
      x - r * 0.12,
      y + side * r * 0.77,
      x - r * 0.79,
      y - side * r * 0.51,
      x - 2.6 * r,
      y - side * r * 0.42,
    );
    ctx.fill();
  }

  // Fine fragments strip off along the same trajectory and separate as the core goes dark.
  ctx.globalAlpha = alpha * (0.82 - 0.36 * t);
  for (let i = 0; i < 5; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const phase = Math.sin(p.variant + i * 3.8);
    const x = reach * (0.15 + i * 0.14 + 0.05 * phase) - pull * (0.76 + i * 0.06);
    const y = side * width * (0.13 + 0.4 * spread + i * 0.09 + 0.11 * phase);
    const len = width * (0.28 + 0.19 * phase + 0.46 * (1 - t));
    ctx.fillStyle = i % 3 === 0 ? p.color : '#FFE7AF';
    ctx.beginPath();
    ctx.moveTo(x - len, y - side * 2.5);
    ctx.quadraticCurveTo(
      x - len * 0.3,
      y + side * 3.8,
      x + len * 0.31,
      y + side * (5 + spread * 3),
    );
    ctx.quadraticCurveTo(x - len * 0.42, y + side * 0.3, x - len, y - side * 2.5);
    ctx.fill();
  }
}
