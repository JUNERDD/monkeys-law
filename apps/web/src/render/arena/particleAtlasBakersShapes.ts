import { CEL_INK } from '../mascot/celArtStyle.js';
import { drawAtlasPoly } from './particleAtlasBakers.js';
import type { AtlasCtx2d } from './particleAtlasBakers.js';

export function bakeShockArc(ctx: AtlasCtx2d, r: number, fill: string, rim: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, -r * 1.16);
  ctx.quadraticCurveTo(r * 1.06, 0, -r * 0.26, r * 1.16);
  ctx.quadraticCurveTo(r * 0.44, 0, -r * 0.26, -r * 1.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.moveTo(-r * 0.08, -r * 0.86);
  ctx.quadraticCurveTo(r * 0.74, 0, -r * 0.08, r * 0.86);
  ctx.quadraticCurveTo(r * 0.42, 0, -r * 0.08, -r * 0.86);
  ctx.closePath();
  ctx.fill();
}

export function bakeHeart(ctx: AtlasCtx2d, r: number, fill: string, hi: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.96);
  ctx.bezierCurveTo(-r * 1.38, r * 0.08, -r * 0.84, -r * 1.1, 0, -r * 0.28);
  ctx.bezierCurveTo(r * 0.84, -r * 1.1, r * 1.38, r * 0.08, 0, r * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.28, r * 0.24, r * 0.15, -0.55, 0, Math.PI * 2);
  ctx.fill();
}

export function bakeConfettiRibbon(ctx: AtlasCtx2d, r: number, fill: string, shade: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(-r * 1.08, -r * 0.22);
  ctx.quadraticCurveTo(-r * 0.22, -r * 0.68, r * 1.06, -r * 0.14);
  ctx.lineTo(r * 0.92, r * 0.36);
  ctx.quadraticCurveTo(-r * 0.18, -r * 0.14, -r * 1.02, r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawAtlasPoly(ctx, r, shade, 0, [-0.82, 0.04, 0.86, 0.08, 0.78, 0.26, -0.86, 0.22]);
}

export function bakeSoulBody(ctx: AtlasCtx2d, r: number): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.6;
  ctx.beginPath();
  ctx.arc(0, -r * 0.18, r * 0.82, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.84, r * 0.64, 0, r * 1.08);
  ctx.quadraticCurveTo(-r * 0.84, r * 0.64, -r * 0.82, -r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#DBEAFE';
  ctx.beginPath();
  ctx.moveTo(-r * 0.66, r * 0.18);
  ctx.quadraticCurveTo(0, r * 0.44, r * 0.66, r * 0.18);
  ctx.quadraticCurveTo(r * 0.42, r * 0.78, 0, r * 0.98);
  ctx.quadraticCurveTo(-r * 0.42, r * 0.78, -r * 0.66, r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -r * 0.18, r * 0.82, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.84, r * 0.64, 0, r * 1.08);
  ctx.quadraticCurveTo(-r * 0.84, r * 0.64, -r * 0.82, -r * 0.18);
  ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 4.2;
  for (const sx of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(sx * r * 0.28, -r * 0.18, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 8.4;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.24, r * 0.56, r * 0.19, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = 4.0;
  ctx.stroke();
}

export function bakeSoulWing(ctx: AtlasCtx2d, r: number, side: 1 | -1): void {
  if (side < 0) ctx.scale(-1, 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.28);
  ctx.quadraticCurveTo(r * 0.48, -r * 0.92, r * 0.96, -r * 0.06);
  ctx.quadraticCurveTo(r * 0.52, r * 0.54, -r * 0.62, r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#BFDBFE';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.06);
  ctx.lineTo(r * 0.56, -r * 0.22);
  ctx.moveTo(-r * 0.34, r * 0.12);
  ctx.lineTo(r * 0.44, r * 0.14);
  ctx.stroke();
}

export function bakeMiniLoot(
  ctx: AtlasCtx2d,
  r: number,
  kind: 'coin' | 'drumstick' | 'potion',
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  if (kind === 'coin') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.82, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.58, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    drawAtlasPoly(ctx, r, '#FFFDF5', 0, [0, -0.36, 0.18, 0, 0, 0.36, -0.18, 0]);
    return;
  }
  if (kind === 'drumstick') {
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.roundRect(r * 0.16, -r * 0.16, r * 0.82, r * 0.32, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C2621A';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, 0, r * 0.76, r * 0.58, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.ellipse(-r * 0.36, -r * 0.22, r * 0.32, r * 0.16, -0.25, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#FECDD3';
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.arc(0, r * 0.18, r * 0.66, 0.08, Math.PI - 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#92400E';
  ctx.fillRect(-r * 0.26, -r * 0.94, r * 0.52, r * 0.34);
  ctx.strokeRect(-r * 0.26, -r * 0.94, r * 0.52, r * 0.34);
}

export function bakePetal(ctx: AtlasCtx2d, r: number, fill: string, shade: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.98, 0);
  ctx.quadraticCurveTo(-r * 0.28, -r * 0.78, r * 0.88, -r * 0.28);
  ctx.lineTo(r * 0.64, 0);
  ctx.lineTo(r * 0.88, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.28, r * 0.78, -r * 0.98, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.18, r * 0.52, r * 0.18, 0.08, 0, Math.PI * 2);
  ctx.fill();
}
