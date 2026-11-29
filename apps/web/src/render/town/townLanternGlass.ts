import { strokeCelContour } from '../mascot/celDetailPrimitives.js';

/** The wick and its reflection stay inside the glass, even on the smallest festoon lamps. */
export function drawLanternGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  light: number,
  cool = false,
): void {
  ctx.fillStyle = cool ? '#708989' : '#B67B43';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, w * 0.24);
  ctx.fill();
  strokeCelContour(ctx, w < 8 ? 1.35 : 1.8);

  ctx.fillStyle = cool ? '#A2C6BB' : '#E4B766';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.17, y + h * 0.13);
  ctx.lineTo(x + w * 0.74, y + h * 0.14);
  ctx.quadraticCurveTo(x + w * 0.83, y + h * 0.51, x + w * 0.59, y + h * 0.87);
  ctx.lineTo(x + w * 0.17, y + h * 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.globalAlpha *= light;
  ctx.fillStyle = cool ? '#DBF4DE' : '#FFF0BA';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.29, y + h * 0.79);
  ctx.quadraticCurveTo(x + w * 0.21, y + h * 0.6, x + w * 0.43, y + h * 0.43);
  ctx.lineTo(x + w * 0.54, y + h * (0.36 - light * 0.12));
  ctx.quadraticCurveTo(x + w * 0.72, y + h * 0.63, x + w * 0.51, y + h * 0.79);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
