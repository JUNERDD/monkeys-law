import { clamp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawCelInkHatching, strokeCelContour } from '../mascot/celDetailPrimitives.js';

export { drawNeonGlassCornerLeds, drawNeonGlassFill } from './platformLedgeTile.js';
export {
  drawSteelGirderUnderside,
  drawSteelVentPulse,
  drawWoodTrussUnderside,
} from './platformUndersidesStructure.js';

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

  // Diagonal warm-ink cross-hatching along shaded right underside facets
  drawCelInkHatching(ctx, hw * 0.2, hh, hw * 0.62, d * 0.68, 6.5, 0.8, 'rgba(24,20,18,0.34)');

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

  traceOutline();
  strokeCelContour(ctx, 2.8);

  if ((styleTag === 'arch' || styleTag === 'vault') && w >= 180) {
    const archCount = Math.min(4, Math.max(1, Math.floor(w / 140)));
    const span = (w - inset * 2 - 24) / archCount;
    ctx.fillStyle = 'rgba(24, 20, 18, 0.30)';
    for (let i = 0; i < archCount; i++) {
      const ax = -hw + inset + 12 + span * (i + 0.5);
      const ar = Math.min(14, span * 0.26);
      ctx.beginPath();
      ctx.arc(ax, hh + d * 0.56, ar, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 1.5);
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

  // Shadow cross-hatching on deep right cliff face
  drawCelInkHatching(ctx, hw * 0.14, hh, hw * 0.5, d * 0.72, 6.5, 0.8, 'rgba(24,20,18,0.34)');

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

  traceOutline();
  strokeCelContour(ctx, 2.8);
  ctx.restore();

  if (includeVines) drawFloatingIslandVines(ctx, w, h, time);
}
