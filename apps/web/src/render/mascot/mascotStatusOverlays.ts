import { SHIELD_MAX_HP, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import {
  CANVAS_FONT_NAMEPLATE,
  CANVAS_GOLD,
  CANVAS_MINT,
  CANVAS_VERMILION,
} from '../arenaTheme.js';
import { measureCachedTextWidth } from '../canvasRenderUtils.js';
import { CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';

export function drawShieldBubble(ctx: CanvasRenderingContext2D, p: PackedPlayer, r: number): void {
  const hpRatio = clamp(p.shieldHp / SHIELD_MAX_HP, 0.15, 1);
  const bubbleR = r * (0.82 + hpRatio * 0.72);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = p.color;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.arc(0, 0, bubbleR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.arc(0, 0, bubbleR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = hpRatio < 0.3 ? '#EF4444' : '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(
    -bubbleR * 0.35,
    -bubbleR * 0.35,
    bubbleR * 0.26,
    bubbleR * 0.12,
    -0.7,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

export function drawParryGoldRing(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = '#FFE14D';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, r + 15 + Math.sin(time * 30) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawDizzyStars(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(p.x, p.y - r - 10);
  for (let i = 0; i < 3; i++) {
    const a = time * 5.2 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * (r * 0.9);
    const sy = Math.sin(a) * 6;
    ctx.fillStyle = CANVAS_GOLD;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE + 0.3;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStatusRings(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
): void {
  if (p.lifecycle !== 'ALIVE') return;
  const baseY = r * 0.9;
  const rx = r * 1.18;
  const ry = Math.max(5.5, r * 0.3);

  if (p.impulseImmune) {
    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.55 + Math.sin(time * 16) * 0.25).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(0, baseY, rx + 2, ry + 1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (p.invertControls) {
    ctx.strokeStyle = 'rgba(200, 155, 255, 0.82)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, baseY, rx + 1, ry + 0.6, 0, time * 4.5, time * 4.5 + Math.PI);
    ctx.stroke();
  }

  if (p.slippery) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.ellipse(0, baseY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawVectorLeaderCrown(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-11.5, -10.5);
  ctx.lineTo(-4.8, -5.5);
  ctx.lineTo(0, -13);
  ctx.lineTo(4.8, -5.5);
  ctx.lineTo(11.5, -10.5);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFF3B8';
  ctx.fillRect(-7.5, -3.2, 15, 1.8);

  ctx.fillStyle = CANVAS_VERMILION;
  ctx.beginPath();
  ctx.arc(0, -5.2, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawDisconnectedBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.75 + Math.sin(time * 10) * 0.25;
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(1.5, -5.5);
  ctx.lineTo(-4, 0.8);
  ctx.lineTo(-0.4, 0.8);
  ctx.lineTo(-1.8, 5.5);
  ctx.lineTo(4, -0.8);
  ctx.lineTo(0.4, -0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Compact PvP nameplate pill (never rendered in PvE / belt-scroll mode where hero names live in the top HUD).
 */
export function drawPlayerNameplate(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
): void {
  ctx.save();
  ctx.font = CANVAS_FONT_NAMEPLATE;
  const textWidth = measureCachedTextWidth(ctx, CANVAS_FONT_NAMEPLATE, p.name);
  const botMarkerW = p.isBot && p.team !== 'enemies' && p.team !== 'neutral' ? 10 : 0;
  const padX = 8;
  const pillW = textWidth + padX * 2 + botMarkerW;
  const pillH = 20;
  const pillX = p.x - pillW * 0.5;
  const pillY = p.y - visualR - 32;

  ctx.fillStyle = 'rgba(24, 20, 18, 0.86)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 6);
  ctx.fill();

  ctx.strokeStyle = p.color || CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (botMarkerW > 0) {
    const mx = pillX + padX + 3;
    const my = pillY + pillH * 0.5;
    ctx.fillStyle = CANVAS_MINT;
    ctx.beginPath();
    ctx.moveTo(mx, my - 3.2);
    ctx.lineTo(mx + 3.2, my);
    ctx.lineTo(mx, my + 3.2);
    ctx.lineTo(mx - 3.2, my);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.name, p.x + botMarkerW * 0.5, pillY + pillH * 0.5 + 0.5);
  ctx.restore();
}
