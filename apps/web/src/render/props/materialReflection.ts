/** A highlight follows a quadratic seam in the normalized coordinates of its material. */
export type SurfaceCurve = readonly [
  startX: number,
  startY: number,
  controlX: number,
  controlY: number,
  endX: number,
  endY: number,
];

function pointOnCurve(start: number, control: number, end: number, t: number): number {
  return start + t * (2 * (control - start) + t * (start - 2 * control + end));
}

/** Paint a tapered section of a blade edge, glass shoulder or metal lip in its current fill. */
export function fillSurfaceReflection(
  ctx: CanvasRenderingContext2D,
  curve: SurfaceCurve,
  sx: number,
  sy: number,
  travel: number,
  width: number,
  coverage = 0.56,
): void {
  const [ax, ay, cx, cy, bx, by] = curve;
  const from = (1 - coverage) * travel;
  const to = from + coverage;
  const mid = (from + to) * 0.5;
  const x0 = sx * pointOnCurve(ax, cx, bx, from);
  const y0 = sy * pointOnCurve(ay, cy, by, from);
  const x1 = sx * pointOnCurve(ax, cx, bx, to);
  const y1 = sy * pointOnCurve(ay, cy, by, to);
  const ctrlX = 2 * sx * pointOnCurve(ax, cx, bx, mid) - (x0 + x1) * 0.5;
  const ctrlY = 2 * sy * pointOnCurve(ay, cy, by, mid) - (y0 + y1) * 0.5;
  const length = Math.max(0.001, Math.hypot(x1 - x0, y1 - y0));
  const nx = ((y0 - y1) / length) * width;
  const ny = ((x1 - x0) / length) * width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(ctrlX + nx, ctrlY + ny, x1, y1);
  ctx.quadraticCurveTo(ctrlX - nx * 0.4, ctrlY - ny * 0.4, x0, y0);
  ctx.fill();
}

/** A two-tone flame at the hot end of a braided fuse. */
export function drawFuseEmber(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  flame: number,
  flicker: number,
  hot: boolean,
): void {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.fillStyle = '#E58A45';
  ctx.strokeStyle = '#603B30';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-1, 2);
  ctx.quadraticCurveTo(-flame * 0.64, 0, -flame * 0.29, -flame * 0.59);
  ctx.quadraticCurveTo(-flame * 0.11, -flame * 0.37, flicker + 1, -flame * 1.05);
  ctx.quadraticCurveTo(flicker + flame * 0.43, -flame * 0.5, flame * 0.31, -flame * 0.31);
  ctx.quadraticCurveTo(flame * 0.58, flame * 0.12, -1, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hot ? '#FFF8DF' : '#FFE19A';
  ctx.beginPath();
  ctx.moveTo(-1.1, 1.4);
  ctx.quadraticCurveTo(-flame * 0.22, 0, flicker * 0.35 + 1, -flame * 0.48);
  ctx.quadraticCurveTo(flame * 0.38, 0, -1.1, 1.4);
  ctx.fill();
  ctx.restore();
}

/** The game's mint mark, stamped into the coin face and the shrine's stone. */
export function fillPawStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.16, size * 0.52, size * 0.31, 0, 0, Math.PI * 2);
  for (let toe = -1; toe <= 1; toe++) {
    const tx = x + toe * size * 0.42;
    const ty = y + (-0.42 + Math.abs(toe) * 0.15) * size;
    ctx.moveTo(tx, ty);
    ctx.ellipse(tx, ty, size * 0.15, size * 0.22, toe * 0.4, 0, Math.PI * 2);
  }
  ctx.fill();
}
