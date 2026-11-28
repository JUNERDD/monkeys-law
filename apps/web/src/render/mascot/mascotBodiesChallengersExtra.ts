import type { PackedPlayer } from '@monkeys-law/shared';
import {
  computePuppetStrideBob,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import { drawCelFourPointStar, strokeCelContour } from './celDetailPrimitives.js';
import { drawCelPauldron } from './celRigPrimitives.js';

export function drawAerisPlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.18 + bob;
  const hr = r * 0.72;
  const wingOpen = !p.grounded || p.dashing ? 1.28 : 0.86;
  const flutter = Math.sin(time * 12) * 0.14;

  ctx.save();
  ctx.translate(-r * 0.34, hy + r * 0.14);
  ctx.rotate(-0.22 + flutter);
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === 0 ? '#FDE047' : '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(0, i * r * 0.14);
    ctx.lineTo(-r * (1.06 - i * 0.16) * wingOpen, -r * 0.42 + i * r * 0.32);
    ctx.lineTo(-r * (0.68 - i * 0.1) * wingOpen, -r * 0.08 + i * r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = i === 0 ? '#CA8A04' : '#93C5FD';
    ctx.beginPath();
    ctx.moveTo(0, i * r * 0.14 + r * 0.04);
    ctx.lineTo(-r * (1.06 - i * 0.16) * wingOpen, -r * 0.42 + i * r * 0.32);
    ctx.lineTo(-r * (0.68 - i * 0.1) * wingOpen, -r * 0.08 + i * r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, i * r * 0.14);
    ctx.lineTo(-r * (1.06 - i * 0.16) * wingOpen, -r * 0.42 + i * r * 0.32);
    ctx.lineTo(-r * (0.68 - i * 0.1) * wingOpen, -r * 0.08 + i * r * 0.34);
    ctx.closePath();
    strokeCelContour(ctx, inkW * 0.88);
  }
  ctx.restore();

  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.46, hy - hr * 0.56);
  ctx.quadraticCurveTo(-hr * 1.48, hy - hr * 0.72 + flutter * r, -hr * 1.62, hy - hr * 0.12);
  ctx.quadraticCurveTo(-hr * 0.98, hy - hr * 0.24, -hr * 0.42, hy - hr * 0.36);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.85);

  drawChunkyTunic(ctx, r, '#0284C7', '#075985', '#1E3A8A', '#FDE047', 0.96);
  drawCelPauldron(
    ctx,
    -r * 0.48,
    r * 0.28,
    r * 0.24,
    r * 0.18,
    '#38BDF8',
    '#0369A1',
    '#FDE047',
    inkW * 0.8,
  );

  ctx.fillStyle = p.color || '#0284C7';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0369A1';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.56, Math.PI * 1.5);
  ctx.fill();
  drawCelSpecularDot(ctx, hr * 0.32, hy - hr * 0.52, hr * 0.18, hr * 0.1);
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.54, hy - hr * 0.72);
  ctx.lineTo(-hr * 0.94, hy - hr * 1.2);
  ctx.lineTo(-hr * 0.16, hy - hr * 0.88);
  ctx.lineTo(hr * 0.44, hy - hr * 1.26);
  ctx.lineTo(hr * 0.5, hy - hr * 0.74);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.86);
  drawCelFourPointStar(ctx, hr * 0.1, hy - hr * 0.88, hr * 0.16, '#38BDF8', 1.3);
}

export function drawVesperPlayable(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.72;

  drawChunkyTunic(ctx, r, '#4338CA', '#312E81', '#1E1B4B', '#FDE047', 0.96);
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, r * 0.42, r * 0.28, r * 0.34, 4);
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.78);
  drawCelSpecularDot(ctx, -r * 0.58, r * 0.54, 1.8);

  ctx.fillStyle = p.color || '#4338CA';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#312E81';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.56, Math.PI * 1.52);
  ctx.fill();
  drawCelSpecularDot(ctx, hr * 0.32, hy - hr * 0.5, hr * 0.18, hr * 0.1);
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);

  ctx.fillStyle = '#6366F1';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.84, hy - hr * 0.32);
  ctx.quadraticCurveTo(-hr * 1.08, hy - hr * 1.26, -hr * 0.08, hy - hr * 1.34);
  ctx.quadraticCurveTo(hr * 0.58, hy - hr * 1.04, hr * 0.78, hy - hr * 0.42);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, inkW * 0.86);
  drawCelFourPointStar(ctx, -hr * 0.12, hy - hr * 0.9, hr * 0.17, '#FDE047', 1.3);

  for (let i = 0; i < 2; i++) {
    const a = time * 4 + i * Math.PI;
    const dx = Math.cos(a) * r * 1.02;
    const dy = hy + Math.sin(a) * r * 0.38;
    ctx.fillStyle = i === 0 ? '#FDE047' : '#818CF8';
    ctx.beginPath();
    ctx.arc(dx, dy, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, inkW * 0.72);
    drawCelSpecularDot(ctx, dx + r * 0.03, dy - r * 0.03, 1.3);
  }
}
