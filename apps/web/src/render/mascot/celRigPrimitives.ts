import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot, getContourWidth } from './celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';

export interface CelTorsoColors {
  readonly base: string;
  readonly shadow: string;
  readonly rim?: string;
  readonly trim?: string;
  readonly belt?: string;
  readonly buckle?: string;
}

/** Beveled, 2-tone cel-shaded torso with warm front-top rim so dark armor pops on dark stone. */
export function drawCelArmoredTorso(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  colors: CelTorsoColors,
  inkW = 2.8,
  rivets = false,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = colors.base;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.fillStyle = colors.shadow;
  ctx.beginPath();
  ctx.roundRect(x, y, w * 0.42, h, [radius, 0, 0, radius]);
  ctx.fill();
  drawCelHighlightRim(
    ctx,
    x + w * 0.24,
    y + 2.2,
    w * 0.68,
    Math.max(2.6, h * 0.12),
    radius * 0.45,
    colors.rim ?? 'rgba(255, 250, 235, 0.34)',
  );
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  strokeCelContour(ctx, inkW);

  if (colors.trim) {
    const trimH = Math.max(3, h * 0.14);
    ctx.fillStyle = colors.trim;
    ctx.fillRect(x + 2, y + 2, w - 4, trimH);
    drawCelMetalBevel(ctx, x + 2, y + 2, w - 4, trimH);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.strokeRect(x + 2, y + 2, w - 4, trimH);
  }
  if (colors.belt) {
    const beltY = y + h * 0.62;
    const beltH = Math.max(3.6, h * 0.17);
    ctx.fillStyle = colors.belt;
    ctx.fillRect(x + 1, beltY, w - 2, beltH);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.strokeRect(x + 1, beltY, w - 2, beltH);
    if (colors.buckle) {
      const bkW = Math.max(5, w * 0.24);
      ctx.fillStyle = colors.buckle;
      ctx.fillRect(x + w * 0.46, beltY - 1, bkW, beltH + 2);
      ctx.strokeRect(x + w * 0.46, beltY - 1, bkW, beltH + 2);
      drawCelSpecularDot(ctx, x + w * 0.46 + bkW * 0.35, beltY + beltH * 0.35, 1.3);
    }
  }
  if (rivets) drawCelRivetRow(ctx, x + w * 0.16, y + h * 0.22, x + w * 0.84, y + h * 0.22, 3, 1.8);
  ctx.restore();
}

/** Layered curved cel-shaded shoulder pauldron with 2-tone shade, rim highlight, and rivets. */
export function drawCelPauldron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  base: string,
  shadow: string,
  trim: string,
  inkW = 2.6,
  rot = -0.18,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.lineJoin = 'round';
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.94, ry * 0.94, 0, Math.PI * 0.2, Math.PI * 1.15);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = Math.max(2.2, ry * 0.28);
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(rx, ry) * 0.82, 0.25, Math.PI - 0.25);
  ctx.stroke();
  drawCelHighlightRim(ctx, -rx * 0.48, -ry * 0.62, rx * 0.96, Math.max(2.2, ry * 0.28), 3);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  strokeCelContour(ctx, inkW);
  drawCelRivetRow(ctx, -rx * 0.45, ry * 0.18, rx * 0.45, ry * 0.18, 2, Math.max(1.4, rx * 0.11));
  ctx.restore();
}

/** Articulated armored greaves with 2-tone knee plates, sole trim, and warm highlights. */
export function drawCelGreavePair(
  ctx: CanvasRenderingContext2D,
  r: number,
  stride: number,
  base: string,
  shadow: string,
  trim: string,
  inkW = 3.0,
  widthMult = 1,
): void {
  const gw = r * 0.34 * widthMult;
  const gh = r * 0.42;
  const topY = r * 0.54;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const gx of [-r * 0.44 - stride, r * 0.1 + stride]) {
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.roundRect(gx, topY, gw, gh, 4);
    ctx.fill();
    ctx.fillStyle = shadow;
    ctx.fillRect(gx + 1, topY + 1, gw * 0.42, gh - 2);
    ctx.fillStyle = trim;
    ctx.fillRect(gx + 1, topY + 1, gw - 2, Math.max(3, gh * 0.24));
    drawCelHighlightRim(ctx, gx + gw * 0.48, topY + gh * 0.3, gw * 0.36, gh * 0.42, 2);
    ctx.beginPath();
    ctx.roundRect(gx, topY, gw, gh, 4);
    strokeCelContour(ctx, inkW);
    ctx.fillStyle = CEL_INK;
    ctx.fillRect(gx - 1, topY + gh - 3.5, gw + 4, 3.5);
  }
  ctx.restore();
}

/** Glowing cel visor slit inside a dark recessed eye-bar with crisp specular glint. */
export function drawCelGlowingVisor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glowColor: string,
  deadEyes: boolean,
  deadColor = '#B91C1C',
): void {
  ctx.save();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, Math.max(2, h * 0.4));
  ctx.fill();
  ctx.fillStyle = deadEyes ? deadColor : glowColor;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(1.5, h * 0.35));
  ctx.fill();
  if (!deadEyes) {
    drawCelHighlightRim(
      ctx,
      x + w * 0.15,
      y + 0.8,
      w * 0.58,
      Math.max(1.4, h * 0.36),
      1.5,
      '#FFFDF5',
    );
  }
  ctx.restore();
}

/** Bright specular blade edge over a weapon contour so weapons pop at 60fps. */
export function drawCelBladeSheen(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width = 2.2,
  color = '#FFFDF5',
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

/** Articulated beveled armored gauntlet with knuckle ridges, wrist cuff, and rivets. */
export function drawCelGauntlet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  shadow: string,
  trim: string,
  inkW = 3.2,
): void {
  const rad = Math.min(w, h) * 0.22;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.roundRect(-w * 0.5, -h * 0.5, w, h, rad);
  ctx.fill();
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.roundRect(-w * 0.5, h * 0.04, w, h * 0.46, [0, 0, rad, rad]);
  ctx.fill();
  drawCelMetalBevel(ctx, -w * 0.46, -h * 0.46, w * 0.92, h * 0.92);
  ctx.fillStyle = trim;
  ctx.fillRect(w * 0.14, -h * 0.46, w * 0.28, h * 0.92);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.strokeRect(w * 0.14, -h * 0.46, w * 0.28, h * 0.92);
  ctx.beginPath();
  ctx.moveTo(w * 0.14, -h * 0.16);
  ctx.lineTo(w * 0.48, -h * 0.16);
  ctx.moveTo(w * 0.14, h * 0.16);
  ctx.lineTo(w * 0.48, h * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-w * 0.5, -h * 0.5, w, h, rad);
  strokeCelContour(ctx, inkW);
  drawCelRivetRow(ctx, -w * 0.3, -h * 0.26, -w * 0.3, h * 0.26, 2, Math.max(1.5, w * 0.06));
  ctx.restore();
}

/** Layered cel-shaded cloak with shadowed fold wedge and warm leading-edge rim highlight. */
export function drawCelCloakShape(
  ctx: CanvasRenderingContext2D,
  pts: readonly (readonly [number, number])[],
  foldPts: readonly (readonly [number, number])[],
  base: string,
  shadow: string,
  rimColor: string,
  r: number,
): void {
  if (pts.length < 3) return;
  const trace = (poly: readonly (readonly [number, number])[]): void => {
    ctx.beginPath();
    ctx.moveTo(poly[0]![0], poly[0]![1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i]![0], poly[i]![1]);
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = base;
  trace(pts);
  ctx.fill();
  if (foldPts.length >= 3) {
    ctx.fillStyle = shadow;
    trace(foldPts);
    ctx.fill();
  }
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(1.8, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  ctx.lineTo(pts[1]![0], pts[1]![1]);
  ctx.stroke();
  trace(pts);
  strokeCelContour(ctx, getContourWidth(r, 0.96));
  ctx.restore();
}
