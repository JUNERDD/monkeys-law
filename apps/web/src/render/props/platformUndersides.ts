import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
export { drawNeonGlassCornerLeds, drawNeonGlassFill } from './platformLedgeTile.js';

function drawQuad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
}

export function drawStoneFortressUnderside(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapVisualTheme,
  styleTag?: string,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const inset = Math.min(34, w * 0.14);
  const d = styleTag === 'vault' || styleTag === 'tower' ? 32 : 26;

  const traceOutline = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw + 6, hh - 4);
    ctx.lineTo(-hw + inset * 0.72, hh + d * 0.62);
    ctx.lineTo(-hw * 0.42, hh + d * 0.96);
    ctx.lineTo(-hw * 0.1, hh + d * 0.74);
    ctx.lineTo(hw * 0.16, hh + d * 1.08);
    ctx.lineTo(hw * 0.54, hh + d * 0.74);
    ctx.lineTo(hw - inset * 0.72, hh + d * 0.56);
    ctx.lineTo(hw - 6, hh - 4);
    ctx.closePath();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Base mid rock belly + lit left cel facets + deep right shadow cel facets
  ctx.fillStyle = theme.solidBodyStops[1];
  traceOutline();
  ctx.fill();

  ctx.fillStyle = theme.solidBodyStops[0];
  drawQuad(
    ctx,
    -hw + 8,
    hh - 2,
    -hw + inset * 0.72,
    hh + d * 0.62,
    -hw * 0.42,
    hh + d * 0.96,
    -hw * 0.24,
    hh - 2,
  );
  ctx.beginPath();
  ctx.moveTo(-hw * 0.04, hh - 2);
  ctx.lineTo(hw * 0.16, hh + d * 1.04);
  ctx.lineTo(hw * 0.02, hh - 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.solidUnderside;
  ctx.beginPath();
  ctx.moveTo(hw * 0.16, hh + d * 1.08);
  ctx.lineTo(hw * 0.54, hh + d * 0.74);
  ctx.lineTo(hw - inset * 0.72, hh + d * 0.56);
  ctx.lineTo(hw - 6, hh - 4);
  ctx.lineTo(hw * 0.22, hh - 4);
  ctx.closePath();
  ctx.fill();

  // Inner facet creases (1.5px) + bold 2.8px #181412 outer contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.42, hh + d * 0.94);
  ctx.lineTo(-hw * 0.24, hh);
  ctx.moveTo(-hw * 0.1, hh + d * 0.74);
  ctx.lineTo(-hw * 0.04, hh);
  ctx.moveTo(hw * 0.16, hh + d * 1.04);
  ctx.lineTo(hw * 0.22, hh);
  ctx.moveTo(hw * 0.54, hh + d * 0.74);
  ctx.lineTo(hw * 0.48, hh);
  ctx.stroke();

  ctx.lineWidth = 2.8;
  traceOutline();
  ctx.stroke();

  if ((styleTag === 'arch' || styleTag === 'vault') && w >= 180) {
    const archCount = Math.min(4, Math.max(1, Math.floor(w / 140)));
    const span = (w - inset * 2 - 24) / archCount;
    ctx.fillStyle = 'rgba(24, 20, 18, 0.26)';
    for (let i = 0; i < archCount; i++) {
      const ax = -hw + inset + 12 + span * (i + 0.5);
      ctx.beginPath();
      ctx.arc(ax, hh + d * 0.56, Math.min(14, span * 0.26), Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawFloatingIslandVines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const offsets = [-hw * 0.52, -hw * 0.12, hw * 0.38];
  for (let i = 0; i < offsets.length; i++) {
    const vx = offsets[i] ?? 0;
    const sway = Math.sin(time * 2.2 + i * 1.9 + hw) * 3.5;
    const len = 18 + (i % 2) * 10;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(vx, hh + 4);
    ctx.quadraticCurveTo(vx + sway * 0.6, hh + 4 + len * 0.5, vx + sway, hh + 4 + len);
    ctx.stroke();
    ctx.strokeStyle = '#4B693E';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFloatingIslandUnderside(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: MapVisualTheme,
  time: number,
  includeVines = true,
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const d = clamp(w * 0.12, 24, 48);

  const traceOutline = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw + 8, hh - 4);
    ctx.lineTo(-hw * 0.66, hh + d * 0.66);
    ctx.lineTo(-hw * 0.28, hh + d * 0.92);
    ctx.lineTo(0, hh + d * 1.12);
    ctx.lineTo(hw * 0.34, hh + d * 0.86);
    ctx.lineTo(hw * 0.7, hh + d * 0.56);
    ctx.lineTo(hw - 8, hh - 4);
    ctx.closePath();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = theme.solidBodyStops[1];
  traceOutline();
  ctx.fill();

  ctx.fillStyle = theme.solidBodyStops[0];
  drawQuad(
    ctx,
    -hw + 10,
    hh - 2,
    -hw * 0.66,
    hh + d * 0.66,
    -hw * 0.28,
    hh + d * 0.92,
    -hw * 0.18,
    hh - 2,
  );

  ctx.fillStyle = theme.solidUnderside;
  ctx.beginPath();
  ctx.moveTo(0, hh + d * 1.12);
  ctx.lineTo(hw * 0.34, hh + d * 0.86);
  ctx.lineTo(hw * 0.7, hh + d * 0.56);
  ctx.lineTo(hw - 8, hh - 4);
  ctx.lineTo(hw * 0.12, hh - 4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.28, hh + d * 0.9);
  ctx.lineTo(-hw * 0.18, hh);
  ctx.moveTo(0, hh + d * 1.1);
  ctx.lineTo(hw * 0.12, hh);
  ctx.moveTo(hw * 0.34, hh + d * 0.84);
  ctx.lineTo(hw * 0.38, hh);
  ctx.stroke();

  ctx.lineWidth = 2.8;
  traceOutline();
  ctx.stroke();
  ctx.restore();

  if (includeVines) drawFloatingIslandVines(ctx, w, h, time);
}

export function drawWoodTrussUnderside(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const trussH = 14;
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
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#684B2F';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(-hw + 10, hh + trussH);
  ctx.lineTo(hw - 10, hh + trussH);
  ctx.stroke();
  ctx.strokeStyle = '#8A6845';
  ctx.lineWidth = 3;
  ctx.stroke();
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
  const trussH = 14;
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
  ctx.lineWidth = 5.4;
  ctx.stroke();
  ctx.strokeStyle = theme.themeStyle === 'arcade' ? '#635C7A' : '#585C66';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(-hw + 12, hh + trussH);
  ctx.lineTo(hw - 12, hh + trussH);
  ctx.stroke();
  ctx.strokeStyle = '#434750';
  ctx.lineWidth = 2.4;
  ctx.stroke();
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
  const prevAlpha = ctx.globalAlpha;
  ctx.fillStyle =
    theme.themeStyle === 'arcade' || theme.themeStyle === 'astral'
      ? theme.movingGlow
      : theme.solidTopRim;
  ctx.globalAlpha = prevAlpha * (0.45 + Math.sin(time * 4.5) * 0.15);
  for (let x = -hw + 34; x < hw - 34; x += 64) {
    ctx.fillRect(x, -hh + h * 0.42, 22, Math.max(4, h * 0.22));
  }
  ctx.globalAlpha = prevAlpha;
}
