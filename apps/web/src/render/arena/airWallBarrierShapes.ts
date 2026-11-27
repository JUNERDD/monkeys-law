import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed } from './beltBiomePalettes.js';

export const AIR_WALL_SHATTER_SEC = 0.35;

export function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  lw = 2.0,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  fillStrokeClosed(ctx, fill, stroke, lw);
}

export function drawRunePylon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  runeFill: string,
  stoneFill: string,
  pulse: number,
): void {
  ctx.fillStyle = 'rgba(16, 13, 10, 0.36)';
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 3);
  ctx.lineTo(x + 16, y + 3);
  ctx.lineTo(x + 11, y + 8);
  ctx.lineTo(x - 11, y + 8);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x - 11, y + 2);
  ctx.lineTo(x - 8, y - 34);
  ctx.lineTo(x, y - 46);
  ctx.lineTo(x + 8, y - 34);
  ctx.lineTo(x + 11, y + 2);
  fillStrokeClosed(ctx, stoneFill, CEL_INK, 2.6);

  ctx.fillStyle = '#2B2624';
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x + 5, y - 20);
  ctx.lineTo(x, y - 8);
  ctx.lineTo(x - 5, y - 20);
  ctx.closePath();
  ctx.fill();

  drawDiamond(ctx, x, y - 21, 3.8 + pulse * 1.4, 7.5 + pulse * 2.2, runeFill, CEL_INK, 1.5);
}

export function drawProximityWallFlare(
  ctx: CanvasRenderingContext2D,
  wallX: number,
  focusY: number,
  inwardDir: 1 | -1,
  intensity: number,
  primaryColor: string,
  accentColor: string,
  time: number,
): void {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const phase = (((time * 2.4 + i * 0.5) % 1) + 1) % 1;
    const ry = 18 + phase * 38;
    const rx = 5 + phase * 10;
    ctx.globalAlpha = intensity * (1 - phase) * 0.85;
    ctx.strokeStyle = i === 0 ? accentColor : primaryColor;
    ctx.lineWidth = 2.6 - phase * 1.2;
    ctx.beginPath();
    ctx.moveTo(wallX, focusY - ry);
    ctx.lineTo(wallX + inwardDir * rx, focusY);
    ctx.lineTo(wallX, focusY + ry);
    ctx.lineTo(wallX - inwardDir * rx * 0.45, focusY);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.globalAlpha = intensity * 0.92;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = -1; k <= 1; k++) {
    const cy = focusY + k * 20;
    ctx.beginPath();
    ctx.moveTo(wallX + inwardDir * 3, cy - 8);
    ctx.lineTo(wallX + inwardDir * 13, cy);
    ctx.lineTo(wallX + inwardDir * 3, cy + 8);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.0;
  for (let s = 0; s < 4; s++) {
    const sy = focusY + (s - 1.5) * 14 + Math.sin(time * 16 + s) * 4;
    const len = 10 + intensity * 14 + (s % 2) * 5;
    ctx.beginPath();
    ctx.moveTo(wallX + inwardDir * 4, sy);
    ctx.lineTo(wallX + inwardDir * (4 + len), sy + (s - 1.5) * 4);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLockedZoneCurtain(
  ctx: CanvasRenderingContext2D,
  wallX: number,
  topY: number,
  botY: number,
  inwardDir: 1 | -1,
  time: number,
  stoneFill: string,
  maxProx: number,
  proxY: number,
): void {
  const curtainTop = topY - 74;
  const curtainH = botY - curtainTop;
  const primary = '#EF4444';
  const amber = '#F59E0B';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.globalAlpha = 0.44 + maxProx * 0.25;
  ctx.fillStyle = amber;
  ctx.fillRect(wallX - 5, topY, 10, botY - topY);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(wallX - 5, topY, 10, botY - topY);

  ctx.globalAlpha = 0.2 + maxProx * 0.16;
  ctx.fillStyle = primary;
  ctx.fillRect(wallX - 8, curtainTop, 16, curtainH);

  const step = 34;
  const scroll = (time * 36) % step;
  ctx.globalAlpha = 0.56 + maxProx * 0.34;
  for (let cy = curtainTop + scroll; cy < botY - 8; cy += step) {
    ctx.beginPath();
    ctx.moveTo(wallX - inwardDir * 4, cy - 9);
    ctx.lineTo(wallX + inwardDir * 7, cy);
    ctx.lineTo(wallX - inwardDir * 4, cy + 9);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.8;
    ctx.stroke();
    ctx.strokeStyle = amber;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(wallX, curtainTop);
  ctx.lineTo(wallX, botY);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  ctx.stroke();
  ctx.strokeStyle = amber;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  drawDiamond(ctx, wallX, topY - 36, 5.5, 9, amber, CEL_INK, 1.8);
  drawDiamond(ctx, wallX, (topY + botY) * 0.5, 6.5, 11, primary, CEL_INK, 1.8);

  ctx.globalAlpha = 1;
  drawRunePylon(ctx, wallX, topY, amber, stoneFill, maxProx);
  drawRunePylon(ctx, wallX, botY, primary, stoneFill, maxProx);

  if (maxProx > 0.01) {
    drawProximityWallFlare(ctx, wallX, proxY, inwardDir, maxProx, primary, '#FDE047', time);
  }
  ctx.restore();
}

export function drawUnlockShatterEffect(
  ctx: CanvasRenderingContext2D,
  wallX: number,
  topY: number,
  botY: number,
  ageSec: number,
): void {
  const progress = clamp(ageSec / AIR_WALL_SHATTER_SEC, 0, 1);
  const fade = 1 - progress;
  const span = botY - topY + 64;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.globalAlpha = fade * 0.92;

  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = Math.max(1.5, 6 * fade);
  ctx.beginPath();
  ctx.moveTo(wallX, topY - 64);
  ctx.lineTo(wallX + 10 * progress, (topY + botY) * 0.5);
  ctx.lineTo(wallX - 6 * progress, botY);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const sx = wallX + dir * (16 + progress * (48 + (i % 3) * 18));
    const sy = topY - 48 + (i / 7) * span + progress * progress * 34 - progress * 14;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(dir * progress * (2.6 + (i % 3) * 0.7));
    drawDiamond(
      ctx,
      0,
      0,
      6 * fade + 2,
      11 * fade + 3,
      i % 2 === 0 ? '#F59E0B' : '#EF4444',
      CEL_INK,
      1.8,
    );
    ctx.restore();
  }
  ctx.restore();
}

export function drawZCurbProximityShimmer(
  ctx: CanvasRenderingContext2D,
  heroX: number,
  curbY: number,
  inwardDirY: 1 | -1,
  intensity: number,
  accent: string,
): void {
  ctx.save();
  ctx.globalAlpha = intensity * 0.85;
  ctx.beginPath();
  ctx.moveTo(heroX - 44, curbY);
  ctx.lineTo(heroX + 44, curbY);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (let i = -1; i <= 1; i++) {
    const cx = heroX + i * 24;
    ctx.beginPath();
    ctx.moveTo(cx - 7, curbY + inwardDirY * 3);
    ctx.lineTo(cx, curbY + inwardDirY * 11);
    ctx.lineTo(cx + 7, curbY + inwardDirY * 3);
    ctx.stroke();
  }
  drawDiamond(ctx, heroX, curbY, 6, 4, '#FEF08A', CEL_INK, 1.4);
  ctx.restore();
}
