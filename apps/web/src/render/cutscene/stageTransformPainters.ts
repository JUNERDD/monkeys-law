import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { drawCelFourPointStar } from '../mascot/celDetailPrimitives.js';

export function drawKeepGateWeld(
  ctx: CanvasRenderingContext2D,
  p: number,
  ox: number,
  h: number,
  t: number,
): void {
  const gx = clamp(ox, 90, 1200);
  for (let i = 0; i < 3; i++) {
    const drop = clamp((p - i * 0.14) / 0.35, 0, 1);
    const by = h * (0.24 + i * 0.2) - (1 - drop) * 48;
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.roundRect(gx - 38, by, 76, 18, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = '#F97316';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gx, h * 0.18);
  ctx.lineTo(gx, h * (0.18 + p * 0.62));
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = t * 14 + i * 1.1;
    const sx = gx + Math.cos(a) * (18 + i * 10);
    const sy = h * (0.2 + p * 0.52) + Math.sin(a * 1.4) * 26;
    drawCelFourPointStar(ctx, sx, sy, 5.5, i % 2 === 0 ? '#FEF08A' : '#F97316', 1.5);
  }
}

export function drawCanopySapPurge(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  const waveX = p * (w + 140) - 70;
  const fade = Math.sin(p * Math.PI);

  // Scalloped hand-inked botanical ribbon sweeping cleanly across the frame (zero flat screen boxes)
  ctx.globalAlpha = 0.24 * fade;
  ctx.fillStyle = '#34D399';
  ctx.beginPath();
  ctx.moveTo(waveX - 44, -8);
  ctx.quadraticCurveTo(waveX + 12, h * 0.5, waveX - 58, h + 8);
  ctx.lineTo(waveX - 8, h + 8);
  ctx.quadraticCurveTo(waveX + 42, h * 0.5, waveX + 8, -8);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(waveX, -6);
  ctx.quadraticCurveTo(waveX + 36, h * 0.5, waveX - 14, h + 6);
  ctx.stroke();
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const ly = ((i + 0.5) / 6) * h + Math.sin(t * 9 + i) * 14;
    ctx.fillStyle = '#4ADE80';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(waveX - 18 - (i % 3) * 18, ly, 9, 4.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawCitadelBridgeSever(
  ctx: CanvasRenderingContext2D,
  p: number,
  ox: number,
  w: number,
  h: number,
): void {
  const cx = clamp(ox, w * 0.2, w * 0.8);
  ctx.globalAlpha = clamp(1 - p * 0.65, 0.25, 1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(cx + 120, 0);
  ctx.lineTo(cx - 120, h);
  ctx.stroke();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 5;
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const fx = cx + (i - 2.5) * 44;
    const fy = h * 0.35 + p * p * (h * 0.62) + (i % 2) * 26;
    ctx.fillStyle = i % 2 === 0 ? '#E0F2FE' : '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(fx - 12, fy - 8, 24, 16, 3);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawGlacierOracleThaw(
  ctx: CanvasRenderingContext2D,
  p: number,
  ox: number,
  h: number,
): void {
  const cx = clamp(ox, 160, 1120);
  const cy = h * 0.48;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.6;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.2;
    const len = (40 + p * 180) * (i % 2 === 0 ? 1 : 0.78);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.6;
  }
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.arc(cx, cy, 24 + p * 68, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Draws refined 18-degree hand-inked comic clash gutter & speed-corner framing
 * without loud full-screen blue/red washes.
 */
export function drawSplitFrameClashChrome(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  leftActor: PackedPlayer | null,
  rightActor: PackedPlayer | null,
  alpha: number,
  nowMs: number,
): void {
  const slantDx = Math.tan((18 * Math.PI) / 180) * height * 0.5;
  const cx = width * 0.5;
  const t = nowMs * 0.001;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Refined comic speed-corner frame trims (replaces loud full-screen blue/red washes)
  ctx.globalAlpha = clamp(alpha * 0.72, 0, 0.76);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  for (let i = 0; i < 4; i++) {
    const len = 34 + i * 16;
    const off = 14 + i * 12;
    ctx.beginPath();
    ctx.moveTo(8, off);
    ctx.lineTo(8 + len, off - 6);
    ctx.moveTo(width - 8, height - off);
    ctx.lineTo(width - 8 - len, height - off + 6);
    ctx.stroke();
  }

  // Narrow muted actor-color framing bevel strictly along outer vertical margins
  ctx.globalAlpha = clamp(alpha * 0.58, 0, 0.6);
  ctx.fillStyle = leftActor?.color ?? '#475569';
  ctx.fillRect(0, 0, 6, height);
  ctx.fillStyle = rightActor?.color ?? '#7C2D12';
  ctx.fillRect(width - 6, 0, 6, height);

  // Bold 18-degree warm-ink diagonal clash gutter with parchment & gold inner seam
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx + slantDx, -12);
  ctx.lineTo(cx - slantDx, height + 12);
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Live 2-tone cel clash sparks bursting along the seam
  for (let i = 0; i < 4; i++) {
    const frac = 0.22 + i * 0.18;
    const sx = cx + slantDx * (1 - frac * 2) + Math.sin(t * 22 + i * 2) * 8;
    const sy = height * frac;
    drawCelFourPointStar(ctx, sx, sy, 7 + (i % 2) * 3.5, i % 2 === 0 ? '#FEF08A' : '#FFFDF5', 1.8);
  }
  ctx.restore();
}
