import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawCelRivetRow, strokeCelContour } from '../mascot/celDetailPrimitives.js';

/**
 * Structural wood truss, steel girder, and beveled steel vent underside helpers
 * split from `platformUndersides.ts` to keep every module compact and well under 350 lines.
 */

export function drawWoodTrussUnderside(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const trussH = 15;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const step = Math.max(44, w / Math.max(2, Math.round(w / 56)));
  ctx.beginPath();
  for (let x = -hw + 12; x < hw - 20; x += step) {
    const nextX = Math.min(hw - 12, x + step);
    ctx.moveTo(x, hh - 2);
    ctx.lineTo(nextX, hh + trussH);
    ctx.moveTo(nextX, hh - 2);
    ctx.lineTo(x, hh + trussH);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.2;
  ctx.stroke();
  ctx.strokeStyle = '#684B2F';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Horizontal lower timber tie beam
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.moveTo(-hw + 10, hh + trussH);
  ctx.lineTo(hw - 10, hh + trussH);
  ctx.stroke();
  ctx.strokeStyle = '#8A6845';
  ctx.lineWidth = 3.0;
  ctx.stroke();

  // Iron gusset bolts at X-brace intersections
  for (let x = -hw + 12; x < hw - 20; x += step) {
    const nextX = Math.min(hw - 12, x + step);
    const mx = (x + nextX) * 0.5;
    const my = hh + trussH * 0.45;
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(mx - 3.5, my - 3.5, 7, 7, 1.5);
    ctx.fill();
    strokeCelContour(ctx, 1.4);
  }
  ctx.restore();
}

export function drawSteelGirderUnderside(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapVisualTheme,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const trussH = 15;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const step = Math.max(36, w / Math.max(3, Math.round(w / 48)));
  ctx.beginPath();
  for (let x = -hw + 14; x < hw - 18; x += step) {
    const nextX = Math.min(hw - 14, x + step);
    ctx.moveTo(x, hh - 1);
    ctx.lineTo((x + nextX) * 0.5, hh + trussH);
    ctx.lineTo(nextX, hh - 1);
  }
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.6;
  ctx.stroke();
  ctx.strokeStyle = theme.themeStyle === 'arcade' ? '#635C7A' : '#585C66';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Lower steel flange beam with riveted gusset bolts
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.8;
  ctx.beginPath();
  ctx.moveTo(-hw + 12, hh + trussH);
  ctx.lineTo(hw - 12, hh + trussH);
  ctx.stroke();
  ctx.strokeStyle = '#434750';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  const rivetCount = Math.max(2, Math.min(8, Math.round(w / 68)));
  drawCelRivetRow(ctx, -hw + 18, hh + trussH, hw - 18, hh + trussH, rivetCount, 1.6, '#94A3B8');
  ctx.restore();
}

export function drawSteelVentPulse(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapVisualTheme,
  time: number,
): void {
  if (h <= 24) return;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const ventH = Math.max(4, h * 0.22);
  const ventY = -hh + h * 0.42;
  const prevAlpha = ctx.globalAlpha;

  ctx.fillStyle =
    theme.themeStyle === 'arcade' || theme.themeStyle === 'astral'
      ? theme.movingGlow
      : theme.solidTopRim;
  ctx.globalAlpha = prevAlpha * (0.45 + Math.sin(time * 4.5) * 0.15);
  for (let x = -hw + 34; x < hw - 34; x += 64) {
    ctx.fillRect(x, ventY, 22, ventH);
  }
  ctx.globalAlpha = prevAlpha;

  // Crisp warm-ink vent housing frame & horizontal louver slat
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.35;
  for (let x = -hw + 34; x < hw - 34; x += 64) {
    ctx.strokeRect(x, ventY, 22, ventH);
    ctx.beginPath();
    ctx.moveTo(x, ventY + ventH * 0.5);
    ctx.lineTo(x + 22, ventY + ventH * 0.5);
    ctx.stroke();
  }
}
