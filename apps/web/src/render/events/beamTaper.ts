export const BEAM_TOP_FADE_SPAN = 84;
export const BEAM_VIEWPORT_PAD = 140;
export const BEAM_FADE_BANDS = 4;

// The top 24% is clear. Four equal steps sample the original linear alpha at their midpoints.
export function beamBandTop(band: number, start: number, end: number): number {
  if (band === BEAM_FADE_BANDS) return end;
  return start + (end - start) * (0.24 + (band * 0.76) / BEAM_FADE_BANDS);
}

export function beamBandAlpha(band: number): number {
  return band === BEAM_FADE_BANDS ? 1 : (band + 0.5) / BEAM_FADE_BANDS;
}

export function fillBeamColumn(
  ctx: CanvasRenderingContext2D,
  x: number,
  top: number,
  width: number,
  height: number,
  fadeEnd: number,
): void {
  if (fadeEnd <= top + 1) {
    ctx.fillRect(x, top, width, height);
    return;
  }
  const alpha = ctx.globalAlpha;
  const bottom = top + height;
  for (let i = 0; i <= BEAM_FADE_BANDS; i++) {
    const y = beamBandTop(i, top, fadeEnd);
    const end = i === BEAM_FADE_BANDS ? bottom : beamBandTop(i + 1, top, fadeEnd);
    if (end <= y) continue;
    ctx.globalAlpha = alpha * beamBandAlpha(i);
    ctx.fillRect(x, y, width, end - y);
  }
  ctx.globalAlpha = alpha;
}

export function strokeBeamColumn(
  ctx: CanvasRenderingContext2D,
  x: number,
  top: number,
  width: number,
  height: number,
  fadeEnd: number,
): void {
  if (fadeEnd <= top + 1) {
    ctx.strokeRect(x, top, width, height);
    return;
  }
  const alpha = ctx.globalAlpha;
  const dash = ctx.lineDashOffset;
  const bottom = top + height;
  const cap = ctx.lineCap;
  for (let i = 0; i <= BEAM_FADE_BANDS; i++) {
    const y = beamBandTop(i, top, fadeEnd);
    const end = i === BEAM_FADE_BANDS ? bottom : beamBandTop(i + 1, top, fadeEnd);
    // Each side starts at its original arclength around the rectangle, so camera motion
    // and opacity boundaries never restart the moving dash pattern.
    ctx.lineCap = i === BEAM_FADE_BANDS ? cap : 'butt';
    ctx.globalAlpha = alpha * beamBandAlpha(i);
    ctx.lineDashOffset = dash + width + y - top;
    ctx.beginPath();
    ctx.moveTo(x + width, y);
    ctx.lineTo(x + width, end);
    if (i === BEAM_FADE_BANDS) {
      ctx.lineTo(x, bottom);
    } else {
      ctx.stroke();
      ctx.lineDashOffset = dash + 2 * width + height + bottom - end;
      ctx.beginPath();
      ctx.moveTo(x, end);
    }
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;
  ctx.lineDashOffset = dash;
  ctx.lineCap = cap;
}
