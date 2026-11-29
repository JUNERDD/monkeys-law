import { CEL_INK } from '../arenaTheme.js';
import { BEAM_FADE_BANDS, beamBandAlpha, beamBandTop } from './beamTaper.js';

function bandAt(y: number, start: number, end: number): number {
  let band = -1;
  while (band < BEAM_FADE_BANDS && y >= beamBandTop(band + 1, start, end)) band++;
  return band;
}

function strokeLayers(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  ink: number,
  glow: number,
  core: number,
  branch: boolean,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.globalAlpha = alpha * (branch ? 0.92 : 0.94);
  ctx.lineWidth = ink;
  ctx.stroke();
  ctx.strokeStyle = '#38BDF8';
  ctx.globalAlpha = alpha * (branch ? 0.95 : 0.96);
  ctx.lineWidth = glow;
  ctx.stroke();
  ctx.strokeStyle = '#FFFDF5';
  ctx.globalAlpha = alpha * 0.98;
  ctx.lineWidth = core;
  ctx.stroke();
}

function traceStrandBand(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  minY: number,
  maxY: number,
): void {
  ctx.beginPath();
  let connected = false;
  for (let i = 0; i < count; i++) {
    const x0 = xs[i]!,
      y0 = ys[i]!;
    const x1 = xs[i + 1]!,
      y1 = ys[i + 1]!;
    if (Math.max(y0, y1) < minY || Math.min(y0, y1) > maxY) {
      connected = false;
      continue;
    }
    const from = Math.max(minY, Math.min(maxY, y0));
    const to = Math.max(minY, Math.min(maxY, y1));
    if (!connected) ctx.moveTo(from === y0 ? x0 : x0 + ((x1 - x0) * (from - y0)) / (y1 - y0), from);
    ctx.lineTo(to === y1 ? x1 : x0 + ((x1 - x0) * (to - y0)) / (y1 - y0), to);
    connected = to === y1;
  }
}

// Butt caps meet exactly at an artificial split. Only the two original ends receive a
// semicircle, facing away from their adjacent segment; their bodies have already been painted.
function fillNaturalCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  width: number,
  color: string,
  alpha: number,
): void {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, width * 0.5, angle - Math.PI / 2, angle + Math.PI / 2);
  ctx.closePath();
  ctx.fill();
}

export function drawLightningStrand(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  count: number,
  glowWidth: number,
  coreWidth: number,
  baseAlpha: number,
  branch: boolean,
  fadeStart: number,
  fadeEnd: number,
): void {
  const ink = branch ? Math.max(5, glowWidth * 0.62) : glowWidth + 3.4;
  const glow = branch ? Math.max(2.8, glowWidth * 0.36) : glowWidth * 0.72;
  const core = branch ? Math.max(1.4, coreWidth * 0.58) : coreWidth;
  let top = ys[0]!,
    bottom = top;
  for (let i = 1; i <= count; i++) {
    top = Math.min(top, ys[i]!);
    bottom = Math.max(bottom, ys[i]!);
  }
  ctx.lineCap = 'round';
  const fading = fadeEnd > fadeStart + 1;
  const lowBand = fading ? bandAt(top - ink / 2, fadeStart, fadeEnd) : BEAM_FADE_BANDS;
  const highBand = fading ? bandAt(bottom + ink / 2, fadeStart, fadeEnd) : BEAM_FADE_BANDS;
  if (lowBand === highBand || top === bottom) {
    const band = lowBand === highBand ? lowBand : bandAt(top, fadeStart, fadeEnd);
    if (band < 0) return;
    ctx.beginPath();
    ctx.moveTo(xs[0]!, ys[0]!);
    for (let i = 1; i <= count; i++) ctx.lineTo(xs[i]!, ys[i]!);
    strokeLayers(ctx, baseAlpha * beamBandAlpha(band), ink, glow, core, branch);
    return;
  }
  ctx.lineCap = 'butt';
  for (let i = 0; i <= BEAM_FADE_BANDS; i++) {
    const y = Math.max(top, beamBandTop(i, fadeStart, fadeEnd));
    const end =
      i === BEAM_FADE_BANDS ? bottom : Math.min(bottom, beamBandTop(i + 1, fadeStart, fadeEnd));
    if (end <= y) continue;
    traceStrandBand(ctx, xs, ys, count, y, end);
    strokeLayers(ctx, baseAlpha * beamBandAlpha(i), ink, glow, core, branch);
  }
  ctx.lineCap = 'round';
  for (let endpoint = 0; endpoint < 2; endpoint++) {
    const endIdx = endpoint === 0 ? 0 : count;
    const y = ys[endIdx]!;
    const band = bandAt(y, fadeStart, fadeEnd);
    if (band < 0) continue;
    const x = xs[endIdx]!;
    const adjacent = endIdx === 0 ? 1 : count - 1;
    const angle = Math.atan2(y - ys[adjacent]!, x - xs[adjacent]!);
    const alpha = baseAlpha * beamBandAlpha(band);
    fillNaturalCap(ctx, x, y, angle, ink, CEL_INK, alpha * (branch ? 0.92 : 0.94));
    fillNaturalCap(ctx, x, y, angle, glow, '#38BDF8', alpha * (branch ? 0.95 : 0.96));
    fillNaturalCap(ctx, x, y, angle, core, '#FFFDF5', alpha * 0.98);
  }
}
