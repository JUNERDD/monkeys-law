import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { drawCelFourPointStar } from '../mascot/celDetailPrimitives.js';

/**
 * Hand-inked 2D cel-vector torn-vellum rift fissure replacing flat orange/teal bands.
 * Zero per-frame gradients; strictly uses organic warm-ink contours, parchment tears,
 * and muted amber/harbor-teal facets tucked inside the jagged fissure.
 */
export function drawWorldlineSeamRift(
  ctx: CanvasRenderingContext2D,
  p: number,
  w: number,
  h: number,
  t: number,
): void {
  const env = Math.sin(p * Math.PI);
  if (env <= 0.02) return;

  const segs = 12;
  const baseY = h * 0.44;
  const maxHalf = (7 + env * 13) * (0.85 + Math.sin(t * 14) * 0.15);
  const startX = w * 0.04;
  const spanW = w * 0.92;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Organic jagged upper & lower torn-vellum fissure silhouette
  ctx.globalAlpha = clamp(env * 0.88, 0, 0.9);
  ctx.beginPath();
  ctx.moveTo(startX, baseY);
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const taper = Math.sin(u * Math.PI);
    const x = startX + spanW * u;
    const wave = Math.sin(u * 9.5 + t * 8) * 10 * taper;
    const jag = ((i & 1) === 0 ? -1 : 1) * (3.5 + (i % 3) * 1.8) * taper;
    ctx.lineTo(x, baseY + wave - maxHalf * taper + jag);
  }
  ctx.lineTo(startX + spanW, baseY);
  for (let i = segs - 1; i >= 1; i--) {
    const u = i / segs;
    const taper = Math.sin(u * Math.PI);
    const x = startX + spanW * u;
    const wave = Math.sin(u * 9.5 + t * 8) * 10 * taper;
    const jag = ((i & 1) === 0 ? 1 : -1) * (3 + ((i + 1) % 3) * 1.6) * taper;
    ctx.lineTo(x, baseY + wave + maxHalf * taper + jag);
  }
  ctx.closePath();

  // Warm torn parchment core
  ctx.fillStyle = '#F5EDE0';
  ctx.fill();

  // Subtle amber (left) vs harbor-teal (right) cel facet slivers nestled INSIDE the tear
  const midX = w * 0.5;
  ctx.globalAlpha = clamp(env * 0.72, 0, 0.75);
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(startX + spanW * 0.08, baseY);
  ctx.lineTo(midX - 6, baseY - maxHalf * 0.52);
  ctx.lineTo(midX - 18, baseY + maxHalf * 0.44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#2D8A84';
  ctx.beginPath();
  ctx.moveTo(startX + spanW * 0.92, baseY);
  ctx.lineTo(midX + 6, baseY + maxHalf * 0.52);
  ctx.lineTo(midX + 18, baseY - maxHalf * 0.44);
  ctx.closePath();
  ctx.fill();

  // Bold warm-ink torn edges + crackling inner amber lightning spine
  ctx.globalAlpha = clamp(env * 0.95, 0, 1);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(startX, baseY);
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const taper = Math.sin(u * Math.PI);
    const x = startX + spanW * u;
    const wave = Math.sin(u * 9.5 + t * 8) * 10 * taper;
    const jag = ((i & 1) === 0 ? -1 : 1) * (3.5 + (i % 3) * 1.8) * taper;
    ctx.lineTo(x, baseY + wave - maxHalf * taper + jag);
  }
  ctx.lineTo(startX + spanW, baseY);
  for (let i = segs - 1; i >= 1; i--) {
    const u = i / segs;
    const taper = Math.sin(u * Math.PI);
    const x = startX + spanW * u;
    const wave = Math.sin(u * 9.5 + t * 8) * 10 * taper;
    const jag = ((i & 1) === 0 ? 1 : -1) * (3 + ((i + 1) % 3) * 1.6) * taper;
    ctx.lineTo(x, baseY + wave + maxHalf * taper + jag);
  }
  ctx.closePath();
  ctx.stroke();

  // Inner gold-amber fracture arc + short branching parchment cracks
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(startX + 16, baseY);
  for (let i = 1; i < segs; i++) {
    const u = i / segs;
    const taper = Math.sin(u * Math.PI);
    const x = startX + spanW * u;
    const y = baseY + Math.sin(u * 9.5 + t * 8) * 10 * taper + ((i & 1) === 0 ? -2.5 : 2.5);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(startX + spanW - 16, baseY);
  ctx.stroke();

  // Short organic lightning crack forks & golden cel sparks along the rift
  for (let i = 0; i < 5; i++) {
    const u = 0.16 + i * 0.17;
    const sx = startX + spanW * u;
    const dir = (i & 1) === 0 ? -1 : 1;
    const sy = baseY + Math.sin(u * 9.5 + t * 8) * 9;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy + dir * 4);
    ctx.lineTo(sx + dir * 10, sy + dir * (16 + (i % 2) * 8));
    ctx.lineTo(sx + dir * 20, sy + dir * (24 + (i % 3) * 5));
    ctx.stroke();

    drawCelFourPointStar(
      ctx,
      sx + Math.sin(t * 15 + i * 1.9) * 10,
      sy + dir * (12 + (i % 2) * 10),
      4.2 + (i % 2) * 2.2,
      i % 2 === 0 ? '#FEF08A' : '#F59E0B',
      1.4,
    );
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
    ctx.globalAlpha = 0.72 * fade;
    ctx.fillStyle = '#F5EDE0';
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
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Hand-inked golden quill sparks trailing off the sweep
  for (let i = 0; i < 4; i++) {
    const fy = h * (0.18 + i * 0.21);
    const fx = sweepX - 10 + (i % 2 === 0 ? 14 : -8);
    drawCelFourPointStar(ctx, fx, fy, 4.5 + (i % 2) * 2, '#FEF08A', 1.4);
  }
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
  const corners: readonly [number, number, number, number][] = [
    [0, 0, 1, 1],
    [w, 0, -1, 1],
    [0, h, 1, -1],
    [w, h, -1, -1],
  ];

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let c = 0; c < corners.length; c++) {
    const [cx, cy, dx, dy] = corners[c]!;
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

    ctx.strokeStyle = c % 2 === 0 ? CANVAS_GOLD : '#F5EDE0';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Short comic speed-corner framing strokes hugging the outer margin
    ctx.globalAlpha = clamp(pct * 0.42, 0.08, 0.44);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + dx * r * 0.82, cy + dy * 8);
    ctx.lineTo(cx + dx * r * 1.28, cy + dy * 8);
    ctx.moveTo(cx + dx * 8, cy + dy * r * 0.76);
    ctx.lineTo(cx + dx * 8, cy + dy * r * 1.16);
    ctx.stroke();
  }

  // Two subtle floating amber parchment sparks tucked along outer left/right edges
  if (pct > 0.22) {
    ctx.globalAlpha = clamp(pct * 0.7, 0.18, 0.72);
    const syL = h * (0.28 + Math.sin(t * 2.1) * 0.06);
    const syR = h * (0.68 + Math.cos(t * 1.9) * 0.06);
    drawCelFourPointStar(ctx, 22, syL, 4.0, '#FEF08A', 1.3);
    drawCelFourPointStar(ctx, w - 22, syR, 4.0, CANVAS_GOLD, 1.3);
  }

  ctx.restore();
}
