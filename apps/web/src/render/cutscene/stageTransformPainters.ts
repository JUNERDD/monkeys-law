import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { fillSurfaceReflection, type SurfaceCurve } from '../props/materialReflection.js';
export { drawCitadelBridgeSever, drawKeepGateWeld } from './stageGateAndBridge.js';

const CLASH_SEAM: SurfaceCurve = [1, 0, 0, 0.5, -1, 1];
const ICE_CRACKS = [
  [-0.72, -0.62, -0.43, -0.28, -0.36, -0.1],
  [-0.36, -0.1, -0.16, -0.11, 0.12, 0.19],
  [0.12, 0.19, 0.23, 0.45, 0.64, 0.72],
  [-0.36, -0.1, -0.5, 0.1, -0.65, 0.34],
  [0.12, 0.19, 0.4, 0.17, 0.57, -0.04],
] as const;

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

  for (let i = 0; i < 3; i++) {
    const u = i === 0 ? 0.21 : i === 1 ? 0.56 : 0.78;
    const lx = waveX + (1 - u) * u * 72 - u * u * 14;
    const ly = -6 + (h + 12) * u;
    const bend = Math.sin(t * 3.6 + i) * 3;
    const length = 16 + (i % 2) * 9;
    ctx.fillStyle = i === 1 ? '#90B779' : '#6CA47E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(lx - 8, ly - 9 + bend, lx - length, ly - 7 + bend);
    ctx.quadraticCurveTo(lx - 14, ly + 2.5 + bend, lx, ly);
    ctx.closePath();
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
  const size = Math.min(134, h * 0.223);
  ctx.save();
  ctx.translate(cx, cy);
  // The frosted face thins as the rear blue stone becomes visible through the break.
  ctx.globalAlpha *= 0.26 * (1 - p);
  ctx.fillStyle = '#BBD3CB';
  ctx.beginPath();
  ctx.moveTo(-size * 0.72, -size * 0.62);
  ctx.lineTo(-size * 0.16, -size * 0.83);
  ctx.lineTo(size * 0.53, -size * 0.58);
  ctx.lineTo(size * 0.64, size * 0.72);
  ctx.lineTo(-size * 0.43, size * 0.67);
  ctx.lineTo(-size * 0.76, size * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < ICE_CRACKS.length; i++) {
    const growth = clamp(p * 3.9 - i * 0.52 + 0.4, 0, 1);
    if (growth <= 0) continue;
    const [ax, ay, bx, by, ex, ey] = ICE_CRACKS[i]!;
    const bend = Math.min(1, growth * 2);
    ctx.strokeStyle = '#425B60';
    ctx.lineWidth = i < 3 ? 3.3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(ax * size, ay * size);
    ctx.lineTo((ax + (bx - ax) * bend) * size, (ay + (by - ay) * bend) * size);
    if (growth > 0.5) {
      const tip = growth * 2 - 1;
      ctx.lineTo((bx + (ex - bx) * tip) * size, (by + (ey - by) * tip) * size);
    }
    ctx.stroke();
    ctx.fillStyle = i === 1 ? '#D5BE83' : '#C2E3DA';
    ctx.beginPath();
    ctx.moveTo(ax * size, ay * size - 1.2);
    ctx.lineTo((ax + (bx - ax) * bend) * size, (ay + (by - ay) * bend) * size - 1.3);
    ctx.lineTo((ax + (bx - ax) * bend * 0.6) * size, (ay + (by - ay) * bend * 0.6) * size - 3.3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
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
): void {
  const slantDx = Math.tan((18 * Math.PI) / 180) * height * 0.5;
  const cx = width * 0.5;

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
  ctx.translate(cx, -12);
  ctx.fillStyle = '#FFF0CB';
  fillSurfaceReflection(ctx, CLASH_SEAM, slantDx, height + 24, alpha * 0.29, 3.5, 0.18);
  fillSurfaceReflection(ctx, CLASH_SEAM, slantDx, height + 24, 0.82, 2.5, 0.09);
  ctx.restore();
}
