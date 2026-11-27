/**
 * Shared Canvas 2D geometric path helpers used across event, zone, and pickup renderers.
 */

export function traceRegularPolygon(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  angleOffset = -Math.PI * 0.5,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = angleOffset + (i * Math.PI * 2) / sides;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function traceHexCrest(ctx: CanvasRenderingContext2D, radius: number): void {
  traceRegularPolygon(ctx, 6, radius, -Math.PI / 6);
}
