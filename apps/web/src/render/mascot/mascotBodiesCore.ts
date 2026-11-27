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

export function drawBrambleSilhouette(
  ctx: CanvasRenderingContext2D,
  r: number,
  p: PackedPlayer,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const bob = computePuppetStrideBob(p, r, time);
  const hy = -r * 0.16 + bob;
  const hr = r * 0.74;

  // Knight tunic + cross-belt
  drawChunkyTunic(ctx, r, '#B91C1C', '#7F1D1D', '#5C3A21', '#FFE14D');

  // Chunky berry-knight head (flat base + 22%-darker shadow crescent)
  ctx.fillStyle = p.color || '#EF4444';
  ctx.beginPath();
  ctx.moveTo(0, hy - hr * 0.94);
  ctx.bezierCurveTo(hr * 1.18, hy - hr * 0.88, hr * 1.06, hy + hr * 0.46, 0, hy + hr * 0.96);
  ctx.bezierCurveTo(-hr * 1.06, hy + hr * 0.46, -hr * 1.18, hy - hr * 0.88, 0, hy - hr * 0.94);
  ctx.closePath();
  ctx.fill();

  // Clean 2-tone cel shadow crescent on back edge
  ctx.fillStyle = '#B4232A';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.16, hy - hr * 0.9);
  ctx.bezierCurveTo(-hr * 1.12, hy - hr * 0.82, -hr * 1.04, hy + hr * 0.44, 0, hy + hr * 0.94);
  ctx.bezierCurveTo(
    -hr * 0.56,
    hy + hr * 0.48,
    -hr * 0.58,
    hy - hr * 0.44,
    -hr * 0.16,
    hy - hr * 0.9,
  );
  ctx.closePath();
  ctx.fill();

  // Crisp golden berry seeds
  ctx.fillStyle = '#FEF08A';
  for (const [sx, sy] of [
    [-0.48, -0.06],
    [-0.32, 0.36],
    [0.12, 0.52],
    [0.52, 0.28],
    [-0.52, -0.44],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(hr * sx, hy + hr * sy, hr * 0.08, hr * 0.05, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawCelSpecularDot(ctx, hr * 0.34, hy - hr * 0.56, hr * 0.18, hr * 0.1);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, hy - hr * 0.94);
  ctx.bezierCurveTo(hr * 1.18, hy - hr * 0.88, hr * 1.06, hy + hr * 0.46, 0, hy + hr * 0.96);
  ctx.bezierCurveTo(-hr * 1.06, hy + hr * 0.46, -hr * 1.18, hy - hr * 0.88, 0, hy - hr * 0.94);
  ctx.closePath();
  ctx.stroke();

  // Leafy knight crest plume
  ctx.fillStyle = '#43A047';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.62, hy - hr * 0.72);
  ctx.lineTo(-hr * 0.36, hy - hr * 1.26);
  ctx.lineTo(-hr * 0.06, hy - hr * 0.9);
  ctx.lineTo(hr * 0.16, hy - hr * 1.34);
  ctx.lineTo(hr * 0.4, hy - hr * 0.9);
  ctx.lineTo(hr * 0.66, hy - hr * 1.16);
  ctx.lineTo(hr * 0.56, hy - hr * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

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

  // Aviator goggles strap + cel yellow lenses
  ctx.fillStyle = '#2B2420';
  ctx.fillRect(-hr * 0.84, hy - hr * 0.62, hr * 1.68, hr * 0.28);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.8;
  ctx.strokeRect(-hr * 0.84, hy - hr * 0.62, hr * 1.68, hr * 0.28);

  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(hr * 0.08, hy - hr * 0.48, hr * 0.25, 0, Math.PI * 2);
  ctx.arc(hr * 0.56, hy - hr * 0.48, hr * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawCelSpecularDot(ctx, hr * 0.14, hy - hr * 0.54, hr * 0.08);
  drawCelSpecularDot(ctx, hr * 0.62, hy - hr * 0.54, hr * 0.08);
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
