import { CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';
import {
  drawBlackHoleVector,
  drawTornadoVector,
  drawWarpPortalVector,
} from './entityVortexDraw.js';

export type SpecialHazardVectorKind = 'turret' | 'portal' | 'black_hole' | 'tornado' | 'boulder';

/**
 * Pure 2D orthographic side-view hand-inked vector-cel hazard drawers for
 * `turret`, `portal`, `black_hole`, `tornado`, and `boulder`.
 */
export function drawSpecialHazardVector(
  ctx: CanvasRenderingContext2D,
  kind: SpecialHazardVectorKind,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = baseAlpha;
  try {
    switch (kind) {
      case 'turret':
        drawAutoTurretVector(ctx, r);
        break;
      case 'portal':
        drawWarpPortalVector(ctx, r, time, baseAlpha);
        break;
      case 'black_hole':
        drawBlackHoleVector(ctx, r, time, baseAlpha);
        break;
      case 'tornado':
        drawTornadoVector(ctx, r, time);
        break;
      case 'boulder':
        drawRollingBoulderVector(ctx, r, time);
        break;
    }
  } finally {
    ctx.restore();
  }
}

function drawAutoTurretVector(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.save();
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.92, r * 1.05, Math.max(4.5, r * 0.24), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.65, r * 0.85);
  ctx.lineTo(0, r * 0.08);
  ctx.lineTo(r * 0.65, r * 0.85);
  ctx.moveTo(0, r * 0.85);
  ctx.lineTo(0, r * 0.14);
  ctx.stroke();
  ctx.strokeStyle = '#525661';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = '#6B707C';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, -r * 0.62, r * 1.12, r * 0.86, 5);
  ctx.fill();
  ctx.fillStyle = '#4B4F5A';
  ctx.fillRect(-r * 0.7, -r * 0.16, r * 1.08, r * 0.38);
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, -r * 0.62, r * 1.12, r * 0.86, 5);
  ctx.stroke();

  ctx.fillStyle = '#585D69';
  ctx.beginPath();
  ctx.roundRect(r * 0.24, -r * 0.44, r * 0.88, r * 0.48, 3);
  ctx.fill();
  ctx.fillStyle = '#3C404A';
  ctx.fillRect(r * 0.26, -r * 0.18, r * 0.84, r * 0.2);
  ctx.beginPath();
  ctx.roundRect(r * 0.24, -r * 0.44, r * 0.88, r * 0.48, 3);
  ctx.stroke();

  ctx.fillStyle = '#DCA23A';
  ctx.beginPath();
  ctx.roundRect(r * 0.94, -r * 0.52, r * 0.24, r * 0.64, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#DCA23A';
  ctx.beginPath();
  ctx.arc(-r * 0.16, -r * 0.62, r * 0.34, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawRollingBoulderVector(ctx: CanvasRenderingContext2D, r: number, time: number): void {
  ctx.save();
  ctx.rotate(time * 7.5);
  ctx.fillStyle = '#6E6862';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.58, -r * 0.85);
  ctx.lineTo(-r * 0.22, -r * 0.94);
  ctx.lineTo(-r * 0.88, -r * 0.42);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4D4844';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.1);
  ctx.lineTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.58, -r * 0.85);
  ctx.lineTo(-r * 0.22, -r * 0.94);
  ctx.lineTo(-r * 0.88, -r * 0.42);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.25);
  ctx.lineTo(r * 0.1, r * 0.05);
  ctx.lineTo(r * 0.35, -r * 0.12);
  ctx.stroke();
  ctx.restore();
}
