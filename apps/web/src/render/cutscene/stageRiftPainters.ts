import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { fillSurfaceReflection, type SurfaceCurve } from '../props/materialReflection.js';

const QUILL_EDGE: SurfaceCurve = [24, 0, -30, 0.5, 16, 1];
const RIFT_SEGMENTS = 12;
const RIFT_LIPS = [
  [1, -1, '#B5814F', '#E6BB78'],
  [5, 1, '#977B52', '#DFC38F'],
  [8, -1, '#548984', '#A4CBB8'],
] as const;

function riftEdgeY(i: number, side: number, half: number, scale: number, t: number): number {
  const u = i / RIFT_SEGMENTS;
  const taper = Math.sin(u * Math.PI);
  const tooth = ((i & 1) === 0 ? 1 : -1) * (2.2 + ((i + (side > 0 ? 1 : 0)) % 3));
  return (Math.sin(u * 9.5 + t * 8) * 7.5 * scale + side * (half + tooth * scale)) * taper;
}

/** Split lips of parchment catch amber and verdigris as the worldline opens. */
export function drawWorldlineSeamRift(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  const env = Math.sin(p * Math.PI);
  if (env <= 0.02) return;
  const compact = h <= 500 || w <= 900;
  const scale = compact ? 0.6 : 1;
  const half = (4.5 + env * 8.5) * scale * (0.86 + Math.sin(t * 7) * 0.14);
  const step = (w * 0.92) / RIFT_SEGMENTS;
  ctx.save();
  ctx.translate(w * 0.04, h * (compact ? 0.36 : 0.42));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 1; i < RIFT_SEGMENTS; i++) {
    ctx.lineTo(i * step, riftEdgeY(i, -1, half, scale, t));
  }
  ctx.lineTo(RIFT_SEGMENTS * step, 0);
  for (let i = RIFT_SEGMENTS - 1; i > 0; i--) {
    ctx.lineTo(i * step, riftEdgeY(i, 1, half, scale, t));
  }
  ctx.closePath();
  ctx.globalAlpha = env * 0.44;
  ctx.fillStyle = '#EFE3CC';
  ctx.fill();
  ctx.globalAlpha = env * 0.76;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = compact ? 2.2 : 2.6;
  ctx.stroke();

  for (const [i, side, pigment, edge] of RIFT_LIPS) {
    const x = i * step;
    const y0 = riftEdgeY(i, side, half, scale, t);
    const y1 = riftEdgeY(i + 1, side, half, scale, t);
    const y2 = riftEdgeY(i + 2, side, half, scale, t);
    const fold = side * half * Math.sin(((i + 1) / RIFT_SEGMENTS) * Math.PI);
    ctx.globalAlpha = env * 0.79;
    ctx.fillStyle = pigment;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + step, y1);
    ctx.lineTo(x + 2 * step, y2);
    ctx.lineTo(x + step * 1.16, y1 + (y2 - y1) * 0.16 - fold * 0.88);
    ctx.closePath();
    ctx.fill();
    const travel = 0.18 + 0.13 * Math.sin(t * 2.4 + i);
    ctx.globalAlpha = env * 0.84;
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.moveTo(x + step * travel, y0 + (y1 - y0) * travel);
    ctx.lineTo(x + step, y1);
    ctx.lineTo(x + step * 0.83, y0 + (y1 - y0) * 0.83 - fold * 0.36);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Hand-inked torn-parchment deckle curtain peeling away behind a golden Counter-Quill arc.
 */
export function drawVeilParchmentWipe(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
): void {
  const sweepX = p * (w + 180) - 90;
  const fade = 1 - p;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Narrow organic torn-vellum flutter strip hugging the trailing edge of the brush sweep
  if (fade > 0.04) {
    const stripW = 28 + fade * 26;
    ctx.globalAlpha = 0.28 * fade;
    ctx.fillStyle = '#9F2B2B';
    ctx.beginPath();
    ctx.moveTo(sweepX + 22, -8);
    ctx.quadraticCurveTo(sweepX - 28, h * 0.5, sweepX + 14, h + 8);
    for (let i = 6; i >= 0; i--) {
      const fy = (i / 6) * h;
      const deckle = ((i & 1) === 0 ? 12 : -4) + stripW;
      ctx.lineTo(sweepX + deckle, fy);
    }
    ctx.closePath();
    ctx.fill();

    // Crisp torn parchment rim curling off the veil
    ctx.globalAlpha = 0.52 * fade;
    ctx.fillStyle = '#EFE3CC';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(sweepX + 24, -8);
    ctx.quadraticCurveTo(sweepX - 24, h * 0.5, sweepX + 16, h + 8);
    ctx.lineTo(sweepX + 28, h + 8);
    ctx.quadraticCurveTo(sweepX - 8, h * 0.5, sweepX + 36, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Sweeping gold-and-ink Counter-Quill calligraphy arc
  ctx.globalAlpha = 0.94;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(sweepX + 24, -10);
  ctx.quadraticCurveTo(sweepX - 30, h * 0.5, sweepX + 16, h + 10);
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 4.2;
  ctx.stroke();
  ctx.translate(sweepX, -10);
  ctx.fillStyle = '#F8DE9F';
  fillSurfaceReflection(ctx, QUILL_EDGE, 1, h + 20, p, 3.7, 0.29);
  fillSurfaceReflection(ctx, QUILL_EDGE, 1, h + 20, 0.86 - p * 0.18, 2.6, 0.09);
  ctx.restore();
}

/**
 * Refined hand-inked corner parchment fracture vignettes driven by `veilGlitchPct` (`0..1`).
 * Confined strictly to outer frame corners so the central gameplay stage stays 100% clean.
 */
export function drawCornerParchmentFractures(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pct: number,
  t: number,
): void {
  const reach = 30 + pct * 48;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let c = 0; c < 4; c++) {
    const dx = (c & 1) === 0 ? 1 : -1;
    const dy = c < 2 ? 1 : -1;
    const cx = dx > 0 ? 0 : w;
    const cy = dy > 0 ? 0 : h;
    const pulse = 0.85 + Math.sin(t * 7 + c * 1.7) * 0.15;
    const r = reach * pulse;

    // Subtle torn-parchment corner wedge tint (warm dark ink, never neon bars)
    ctx.globalAlpha = clamp(pct * 0.22, 0.05, 0.24);
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * r * 1.15, cy);
    ctx.lineTo(cx + dx * r * 0.56, cy + dy * r * 0.36);
    ctx.lineTo(cx + dx * r * 0.34, cy + dy * r * 0.62);
    ctx.lineTo(cx, cy + dy * r * 1.05);
    ctx.closePath();
    ctx.fill();

    // Jagged ink fracture hairline + golden crack highlight radiating gently from corner
    ctx.globalAlpha = clamp(pct * 0.68, 0.14, 0.72);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + dx * 4, cy + dy * 4);
    ctx.lineTo(cx + dx * r * 0.42, cy + dy * r * 0.28);
    ctx.lineTo(cx + dx * r * 0.74, cy + dy * r * 0.46);
    ctx.moveTo(cx + dx * r * 0.42, cy + dy * r * 0.28);
    ctx.lineTo(cx + dx * r * 0.3, cy + dy * r * 0.7);
    ctx.stroke();

    // Only the lifted lip of each tear reflects light.
    const fold = 0.42 + Math.sin(t * 2.1 + c) * 0.08;
    ctx.globalAlpha = pct * (c === 2 ? 0.49 : 0.67);
    ctx.fillStyle = (c & 1) === 0 ? '#D2AC70' : '#E3D3B6';
    ctx.beginPath();
    ctx.moveTo(cx + dx * r * 0.42, cy + dy * r * 0.28);
    ctx.lineTo(cx + dx * r * 0.74, cy + dy * r * 0.46);
    ctx.lineTo(cx + dx * r * (0.42 + 0.32 * fold), cy + dy * (r * (0.28 + 0.18 * fold) + 2.2));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
