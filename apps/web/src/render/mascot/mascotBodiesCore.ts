import type { PackedPlayer } from '@monkeys-law/shared';
import {
  CEL_INK,
  CEL_INNER_LINE,
  computePuppetStrideBob,
  drawCelSpecularDot,
  drawChunkyTunic,
  getContourWidth,
} from './celArtStyle.js';
import { isAttackAction } from './mascotTypes.js';

export { drawMascotFeet } from './celArtStyle.js';

export { drawBrambleSilhouette } from './brambleKnight.js';

export function drawVoltBeanSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.72;

  const showElectricSurge =
    p.dashing ||
    isAttackAction(p.actionState) ||
    p.actionState === 'special' ||
    p.actionState === 'up_special' ||
    p.actionState === 'down_special' ||
    p.actionState === 'ultimate' ||
    p.actionState === 'air_dodge';
  if (showElectricSurge) {
    ctx.save();
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 2.0;
    const boltPhase = time * 14;
    for (let i = 0; i < 2; i++) {
      const a = boltPhase + i * Math.PI;
      const bx = Math.cos(a) * (r * 1.12);
      const by = hy + Math.sin(a) * (r * 0.96);
      ctx.beginPath();
      ctx.moveTo(bx - 3.5, by - 4.5);
      ctx.lineTo(bx + 2, by);
      ctx.lineTo(bx - 2, by + 4.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Speedster tunic
  drawChunkyTunic(ctx, r, '#0369A1', '#075985', '#1E293B', '#FFE14D', 0.92);

  // Chunky bean head with 2-tone cel shadow
  ctx.fillStyle = p.color || '#00BBF9';
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.9, hr * 1.04, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0284C7';
  ctx.beginPath();
  ctx.ellipse(
    -hr * 0.24,
    hy + hr * 0.06,
    hr * 0.62,
    hr * 0.92,
    0.1,
    Math.PI * 0.52,
    Math.PI * 1.54,
  );
  ctx.fill();

  drawCelSpecularDot(ctx, hr * 0.34, hy - hr * 0.56, hr * 0.18, hr * 0.1);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.ellipse(0, hy, hr * 0.9, hr * 1.04, 0.1, 0, Math.PI * 2);
  ctx.stroke();

  // Inner cel crease
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.32, hy - hr * 0.78);
  ctx.quadraticCurveTo(-hr * 0.58, hy, -hr * 0.26, hy + hr * 0.78);
  ctx.stroke();

  // The goggle strap turns around the round temple. Separate amber lens rims sit on it.
  ctx.fillStyle = '#725340';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.85, hy - hr * 0.42);
  ctx.quadraticCurveTo(-hr * 0.14, hy - hr * 0.66, hr * 0.78, hy - hr * 0.6);
  ctx.lineTo(hr * 0.84, hy - hr * 0.38);
  ctx.quadraticCurveTo(-hr * 0.18, hy - hr * 0.42, -hr * 0.88, hy - hr * 0.17);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = inkW * 0.7;
  ctx.stroke();
  for (let side = 0; side < 2; side++) {
    const gx = hr * (side === 0 ? 0.01 : 0.51);
    const gy = hy - hr * (side === 0 ? 0.49 : 0.52);
    ctx.fillStyle = '#E6A44C';
    ctx.beginPath();
    ctx.ellipse(gx, gy, hr * (side === 0 ? 0.245 : 0.19), hr * 0.167, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFE49B';
    ctx.lineWidth = inkW * 0.55;
    ctx.beginPath();
    ctx.moveTo(gx - hr * 0.09, gy + hr * 0.035);
    ctx.lineTo(gx + hr * 0.04, gy - hr * 0.075);
    ctx.stroke();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW * 0.7;
  }
}

export function drawAubergoliathSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r, 1.06);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.12 + bob;
  const hr = r * 0.78;

  // Broad heavyweight shoulder armor + championship belt tunic
  drawChunkyTunic(ctx, r, '#5B21B6', '#3B0764', '#1E1B4B', '#FFE14D', 1.22);

  // Heavy eggplant body/head silhouette
  ctx.fillStyle = p.color || '#9B5DE5';
  ctx.beginPath();
  ctx.moveTo(0, hy - hr * 0.96);
  ctx.bezierCurveTo(hr * 0.88, hy - hr * 0.9, hr * 1.2, hy, hr * 1.06, hy + hr * 0.64);
  ctx.bezierCurveTo(
    hr * 0.86,
    hy + hr * 1.02,
    -hr * 0.86,
    hy + hr * 1.02,
    -hr * 1.06,
    hy + hr * 0.64,
  );
  ctx.bezierCurveTo(-hr * 1.2, hy, -hr * 0.88, hy - hr * 0.9, 0, hy - hr * 0.96);
  ctx.closePath();
  ctx.fill();

  // 2-tone cel shadow crescent
  ctx.fillStyle = '#7138B8';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.18, hy - hr * 0.92);
  ctx.bezierCurveTo(-hr * 0.92, hy - hr * 0.82, -hr * 1.18, hy, -hr * 1.04, hy + hr * 0.62);
  ctx.bezierCurveTo(
    -hr * 0.82,
    hy + hr * 0.98,
    -hr * 0.2,
    hy + hr * 0.98,
    -hr * 0.34,
    hy + hr * 0.56,
  );
  ctx.bezierCurveTo(-hr * 0.52, hy, -hr * 0.42, hy - hr * 0.54, -hr * 0.18, hy - hr * 0.92);
  ctx.closePath();
  ctx.fill();

  drawCelSpecularDot(ctx, hr * 0.34, hy - hr * 0.52, hr * 0.2, hr * 0.12);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(0, hy - hr * 0.96);
  ctx.bezierCurveTo(hr * 0.88, hy - hr * 0.9, hr * 1.2, hy, hr * 1.06, hy + hr * 0.64);
  ctx.bezierCurveTo(
    hr * 0.86,
    hy + hr * 1.02,
    -hr * 0.86,
    hy + hr * 1.02,
    -hr * 1.06,
    hy + hr * 0.64,
  );
  ctx.bezierCurveTo(-hr * 1.2, hy, -hr * 0.88, hy - hr * 0.9, 0, hy - hr * 0.96);
  ctx.closePath();
  ctx.stroke();

  // Green calyx crown cap
  ctx.fillStyle = '#38B000';
  ctx.lineWidth = inkW * 0.84;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.52, hy - hr * 0.78);
  ctx.lineTo(-hr * 0.26, hy - hr * 1.16);
  ctx.lineTo(0, hy - hr * 1.28);
  ctx.lineTo(hr * 0.26, hy - hr * 1.16);
  ctx.lineTo(hr * 0.52, hy - hr * 0.78);
  ctx.quadraticCurveTo(0, hy - hr * 0.62, -hr * 0.52, hy - hr * 0.78);
  ctx.fill();
  ctx.stroke();

  // A heavy plated shoulder balances the low brow and widens the weight-bearing side.
  ctx.fillStyle = '#776080';
  ctx.lineWidth = inkW * 0.72;
  ctx.beginPath();
  ctx.moveTo(-r * 0.61, r * 0.2);
  ctx.quadraticCurveTo(-r * 1.03, r * 0.01, -r * 1.15, r * 0.38);
  ctx.lineTo(-r * 0.94, r * 0.58);
  ctx.quadraticCurveTo(-r * 0.72, r * 0.51, -r * 0.61, r * 0.2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#CFB689';
  ctx.lineWidth = inkW * 0.6;
  ctx.beginPath();
  ctx.moveTo(-r * 1.03, r * 0.32);
  ctx.quadraticCurveTo(-r * 0.88, r * 0.18, -r * 0.74, r * 0.22);
  ctx.stroke();
}

export function drawPeachySilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.18 + bob;
  const hr = r * 0.74;

  // Flowing inked acrobat ribbon scarf
  ctx.save();
  const wave1 = Math.sin(time * 9) * r * 0.34;
  const wave2 = Math.cos(time * 8) * r * 0.36;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(7.5, r * 0.34);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, hy + r * 0.16);
  ctx.bezierCurveTo(
    -r * 1.2,
    hy - r * 0.35 + wave1,
    -r * 1.5,
    hy + r * 0.4 + wave2,
    -r * 1.95,
    hy + wave1,
  );
  ctx.stroke();
  ctx.strokeStyle = '#FFB5C2';
  ctx.lineWidth = Math.max(4, r * 0.2);
  ctx.stroke();
  ctx.restore();

  // Light acrobat tunic
  drawChunkyTunic(ctx, r, '#FB7185', '#E11D48', '#FFF1F2', '#FFE14D', 0.92);

  // Flat 2-tone cel peach head (no muddy radial gradient!)
  ctx.fillStyle = p.color || '#FF8C42';
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E86238';
  ctx.beginPath();
  ctx.arc(0, hy, hr * 0.94, Math.PI * 0.56, Math.PI * 1.52);
  ctx.fill();

  drawCelSpecularDot(ctx, hr * 0.32, hy - hr * 0.52, hr * 0.22, hr * 0.13);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp green leaf crest
  ctx.fillStyle = '#4ADE80';
  ctx.lineWidth = inkW * 0.82;
  ctx.beginPath();
  ctx.ellipse(hr * 0.2, hy - hr * 1.04, hr * 0.42, hr * 0.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
