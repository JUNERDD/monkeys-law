import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computePuppetStrideBob,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import { drawCelFourPointStar, strokeCelContour } from './celDetailPrimitives.js';
import { actorAttackDrive } from './mascotTypes.js';

const SEEDS = [-0.56, -0.16, -0.39, 0.28, -0.12, 0.55, 0.48, 0.33, -0.46, -0.46] as const;

function drawLeafMantle(ctx: CanvasRenderingContext2D, flutter: number): void {
  ctx.fillStyle = '#327355';
  ctx.beginPath();
  ctx.moveTo(-0.17, 0.14);
  ctx.quadraticCurveTo(-0.8, 0.15, -1.21, 0.42 + flutter);
  ctx.lineTo(-1.06, 0.53 + flutter);
  ctx.lineTo(-1.37, 0.68 + flutter);
  ctx.quadraticCurveTo(-0.95, 0.85 + flutter, -0.64, 0.71);
  ctx.lineTo(-0.7, 0.89);
  ctx.quadraticCurveTo(-0.22, 0.72, 0.05, 0.34);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 0.105);
  ctx.fillStyle = '#70AF69';
  ctx.beginPath();
  ctx.moveTo(-0.18, 0.23);
  ctx.quadraticCurveTo(-0.76, 0.23, -1.11, 0.46 + flutter);
  ctx.quadraticCurveTo(-0.66, 0.42, -0.45, 0.53);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.45);
  ctx.quadraticCurveTo(-0.86, 0.67 + flutter, -1.18, 0.66 + flutter);
  ctx.strokeStyle = '#B6D785';
  ctx.lineWidth = 0.047;
  ctx.stroke();
}

function traceBerry(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.13, -0.7);
  ctx.bezierCurveTo(0.34, -0.81, 0.78, -0.65, 0.72, -0.1);
  ctx.bezierCurveTo(0.73, 0.23, 0.47, 0.56, 0.14, 0.71);
  ctx.quadraticCurveTo(-0.28, 0.78, -0.64, 0.25);
  ctx.bezierCurveTo(-0.87, -0.19, -0.7, -0.67, -0.13, -0.7);
  ctx.closePath();
}

function drawLeafCrest(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#49874B';
  ctx.beginPath();
  ctx.moveTo(-0.6, -0.53);
  ctx.quadraticCurveTo(-0.95, -0.61, -1.08, -0.93);
  ctx.quadraticCurveTo(-0.65, -0.97, -0.39, -0.8);
  ctx.quadraticCurveTo(-0.57, -1.07, -0.47, -1.23);
  ctx.quadraticCurveTo(-0.15, -1.16, 0.02, -0.86);
  ctx.quadraticCurveTo(0.2, -1.11, 0.47, -1.09);
  ctx.lineTo(0.35, -0.82);
  ctx.lineTo(0.61, -0.88);
  ctx.quadraticCurveTo(0.42, -0.48, 0.07, -0.55);
  ctx.quadraticCurveTo(-0.24, -0.67, -0.6, -0.53);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 0.1);
  ctx.strokeStyle = '#BADE8B';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-0.82, -0.85);
  ctx.quadraticCurveTo(-0.62, -0.83, -0.34, -0.7);
  ctx.moveTo(-0.39, -1.06);
  ctx.lineTo(-0.19, -0.78);
  ctx.stroke();
}

export function drawBrambleSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const bob = computePuppetStrideBob(p, r, time) / r;
  const stride = Math.min(1, Math.abs(p.vx) / 320);
  ctx.save();
  ctx.scale(r, r);
  drawLeafMantle(ctx, bob * 0.65 - 0.17 * stride - actorAttackDrive(p) * 0.11);
  ctx.restore();
  drawChunkyTunic(ctx, r, '#BA363D', '#792C38', '#653B29', '#EEC767', 1.12);
  ctx.save();
  ctx.scale(r, r);
  ctx.translate(0, -0.16 + bob);
  ctx.fillStyle = p.color || '#D54D52';
  traceBerry(ctx);
  ctx.fill();
  ctx.fillStyle = '#A72F45';
  ctx.beginPath();
  ctx.moveTo(-0.36, -0.61);
  ctx.bezierCurveTo(-0.73, -0.33, -0.64, 0.42, 0.13, 0.7);
  ctx.quadraticCurveTo(-0.23, 0.77, -0.62, 0.24);
  ctx.quadraticCurveTo(-0.85, -0.38, -0.36, -0.61);
  ctx.fill();
  traceBerry(ctx);
  strokeCelContour(ctx, getContourWidth(r) / r);
  ctx.fillStyle = '#FFD382';
  for (let i = 0; i < SEEDS.length; i += 2) {
    ctx.beginPath();
    ctx.ellipse(SEEDS[i]!, SEEDS[i + 1]!, 0.052, 0.085, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawLeafCrest(ctx);
  ctx.restore();

  ctx.save();
  ctx.scale(r, r);
  // Overlapping collar leaves and the field-clasp sit in front of the mantle.
  ctx.fillStyle = '#669961';
  ctx.beginPath();
  ctx.moveTo(-0.54, 0.36);
  ctx.lineTo(0.05, 0.57);
  ctx.lineTo(-0.13, 0.77);
  ctx.quadraticCurveTo(-0.48, 0.67, -0.54, 0.36);
  ctx.fill();
  strokeCelContour(ctx, 0.074);
  drawCelFourPointStar(ctx, 0.02, 0.59, 0.115, '#FCD581', 0.05);
  ctx.restore();
  drawCelSpecularDot(ctx, -r * 0.24, r * (-0.53 + bob), r * 0.1, r * 0.045);
}
