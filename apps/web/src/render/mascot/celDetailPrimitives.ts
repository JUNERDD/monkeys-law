import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from './celArtStyle.js';

export function strokeCelContour(ctx: CanvasRenderingContext2D, width = 2.8): void {
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export function drawCelFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  fill: string,
  inkWidth = 1.3,
  ry = rx,
  waist = 0.3,
): void {
  const wx = rx * waist;
  const wy = ry * waist;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - ry);
  ctx.lineTo(x + wx, y - wy);
  ctx.lineTo(x + rx, y);
  ctx.lineTo(x + wx, y + wy);
  ctx.lineTo(x, y + ry);
  ctx.lineTo(x - wx, y + wy);
  ctx.lineTo(x - rx, y);
  ctx.lineTo(x - wx, y - wy);
  ctx.closePath();
  ctx.fill();
  if (inkWidth > 0) strokeCelContour(ctx, inkWidth);
}

export function drawCelInkHatching(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing = 6.5,
  slope = 0.85,
  color = 'rgba(24, 20, 18, 0.34)',
  lineWidth = 1.25,
): void {
  if (w <= 2 || h <= 2 || spacing <= 1) return;
  const xMax = x + w;
  const dx = h * slope;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (
    let off = (dx >= 0 ? -dx : 0) + spacing * 0.5;
    off < (dx >= 0 ? w : w - dx);
    off += spacing
  ) {
    let x0 = x + off;
    let y0 = y;
    let x1 = x0 + dx;
    let y1 = y + h;
    if (x0 < x) {
      y0 += ((x - x0) / (dx || 1)) * h;
      x0 = x;
    } else if (x0 > xMax) {
      y0 += ((xMax - x0) / (dx || 1)) * h;
      x0 = xMax;
    }
    if (x1 < x) {
      y1 = y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0);
      x1 = x;
    } else if (x1 > xMax) {
      y1 = y0 + ((xMax - x0) / (x1 - x0 || 1)) * (y1 - y0);
      x1 = xMax;
    }
    if (y1 - y0 > 1.5) {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function drawCelRivetRow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  count: number,
  radius = 2.0,
  fill = '#8F96A3',
  highlight = '#F8FAFC',
): void {
  if (count <= 0) return;
  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(1.1, radius * 0.65);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const rx = x0 + (x1 - x0) * t;
    const ry = y0 + (y1 - y0) * t;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(rx, ry, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = highlight;
    ctx.beginPath();
    ctx.arc(rx - radius * 0.32, ry - radius * 0.32, Math.max(0.65, radius * 0.36), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCelWoodGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lines = 3,
  withKnot = false,
  color = 'rgba(24, 20, 18, 0.30)',
): void {
  if (w < 10 || h < 6) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const count = Math.max(1, lines);
  for (let i = 0; i < count; i++) {
    const fy = y + ((i + 0.5) / count) * h;
    const amp = Math.min(2.4, h * 0.14) * (i % 2 === 0 ? 1 : -1);
    ctx.moveTo(x + 3, fy);
    ctx.quadraticCurveTo(x + w * 0.35, fy + amp, x + w * 0.68, fy - amp * 0.6);
    ctx.quadraticCurveTo(x + w * 0.86, fy + amp * 0.35, x + w - 3, fy);
  }
  ctx.stroke();
  if (withKnot && w >= 24 && h >= 10) {
    const krx = Math.min(5.2, w * 0.12);
    ctx.beginPath();
    ctx.ellipse(x + w * 0.62, y + h * 0.52, krx, Math.min(2.6, h * 0.22), -0.1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCelMetalBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topHighlight = 'rgba(255, 253, 245, 0.44)',
  bottomShade = 'rgba(24, 20, 18, 0.28)',
  thickness = 2.6,
): void {
  if (w <= 4 || h <= 4) return;
  const t = Math.min(thickness, h * 0.34);
  ctx.fillStyle = topHighlight;
  ctx.fillRect(x + 1.5, y + 1, Math.max(0, w - 3), t);
  ctx.fillStyle = bottomShade;
  ctx.fillRect(x + 1.5, y + h - t - 1, Math.max(0, w - 3), t);
}

export function drawCelHighlightRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 2,
  color = 'rgba(255, 253, 245, 0.52)',
): void {
  if (w <= 2 || h <= 1) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(radius, h * 0.5));
  ctx.fill();
}

export function drawCelGemFacets(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  base: string,
  shade: string,
  spec: string,
  inkW = 2.2,
): void {
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx * 0.72, cy - ry * 0.36);
    ctx.lineTo(cx + rx, cy + ry * 0.08);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy + ry * 0.08);
    ctx.lineTo(cx - rx * 0.72, cy - ry * 0.36);
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = base;
  trace();
  ctx.fill();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx * 0.72, cy - ry * 0.36);
  ctx.lineTo(cx + rx, cy + ry * 0.08);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx * 0.14, cy + ry * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry * 0.78);
  ctx.lineTo(cx - rx * 0.5, cy - ry * 0.24);
  ctx.lineTo(cx - rx * 0.12, cy + ry * 0.06);
  ctx.lineTo(cx + rx * 0.28, cy - ry * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 20, 18, 0.46)';
  ctx.lineWidth = Math.max(1.1, inkW * 0.55);
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy + ry * 0.08);
  ctx.lineTo(cx - rx * 0.14, cy + ry * 0.12);
  ctx.lineTo(cx + rx, cy + ry * 0.08);
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx - rx * 0.14, cy + ry * 0.12);
  ctx.lineTo(cx, cy + ry);
  ctx.stroke();
  trace();
  strokeCelContour(ctx, inkW);
  drawCelSpecularDot(ctx, cx - rx * 0.28, cy - ry * 0.36, Math.max(1.3, rx * 0.18));
  ctx.restore();
}

export function drawCelLiquidBottle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  liquid: string,
  shade: string,
  bubble: string,
  cork = '#B45309',
  inkW = 2.4,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const neckW = Math.max(1.8, inkW * 0.85);
  ctx.fillStyle = cork;
  ctx.beginPath();
  ctx.roundRect(-r * 0.26, -r * 1.38, r * 0.52, r * 0.36, 2);
  ctx.fill();
  strokeCelContour(ctx, neckW);
  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.roundRect(-r * 0.36, -r * 1.08, r * 0.72, r * 0.22, r * 0.09);
  ctx.fill();
  strokeCelContour(ctx, neckW);
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = liquid;
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.84, -0.18, Math.PI + 0.18);
  ctx.fill();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.82, 0.35, Math.PI - 0.15);
  ctx.quadraticCurveTo(r * 0.1, r * 0.56, r * 0.76, r * 0.42);
  ctx.fill();
  ctx.fillStyle = bubble;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.02, r * 0.78, r * 0.16, 0, 0, Math.PI * 2);
  ctx.arc(-r * 0.22, r * 0.42, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.24, r * 0.56, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.92, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1.6, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.68, Math.PI * 1.12, Math.PI * 1.44);
  ctx.stroke();
  drawCelSpecularDot(ctx, -r * 0.36, -r * 0.18, Math.max(1.5, r * 0.16), Math.max(1.1, r * 0.1));
  ctx.restore();
}

export function drawCelGripWrap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  thickness: number,
  segments: number,
  baseColor = '#3F2E21',
  cordColor = '#78350F',
  diamond = false,
): void {
  const halfT = thickness * 0.5;
  ctx.fillStyle = baseColor;
  ctx.fillRect(x, y - halfT, len, thickness);
  const count = Math.max(2, segments);
  const segW = len / count;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE * 0.82;
  ctx.fillStyle = cordColor;
  for (let i = 0; i < count; i++) {
    const sx = x + i * segW;
    ctx.beginPath();
    if (diamond) {
      const mx = sx + segW * 0.5;
      ctx.moveTo(mx, y - halfT * 0.85);
      ctx.lineTo(sx + segW - 0.6, y);
      ctx.lineTo(mx, y + halfT * 0.85);
      ctx.lineTo(sx + 0.6, y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.moveTo(sx + 1, y - halfT);
      ctx.lineTo(sx + segW * 0.72, y + halfT);
    }
    ctx.stroke();
  }
}
