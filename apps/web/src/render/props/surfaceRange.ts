import { getPlatformSurfaceYAtX, isBeltCollisionFloor } from '@monkeys-law/shared';
import type { PackedPlatform } from '@monkeys-law/shared';

export function isRangeSurface(p: PackedPlatform, roadY?: number): boolean {
  return (
    p.state !== 'broken' &&
    p.kind !== 'bumper' &&
    p.kind !== 'spring' &&
    p.kind !== 'breakable_wall' &&
    (roadY === undefined || !isBeltCollisionFloor(p, roadY))
  );
}

export type SurfaceSpanPainter = (
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  dy: number,
  slope: number,
) => void;

function paintIntersection(
  ctx: CanvasRenderingContext2D,
  hw: number,
  halfHeight: number | undefined,
  dy: number,
  slope: number,
  xmin: number,
  xmax: number,
  paint: SurfaceSpanPainter,
): void {
  let left = Math.max(-hw, xmin);
  let right = Math.min(hw, xmax);
  if (halfHeight === undefined) {
    const a = 1 + slope * slope;
    const disc = a * hw * hw - dy * dy;
    if (disc <= 0) return;
    const root = Math.sqrt(disc);
    left = Math.max(left, (-dy * slope - root) / a);
    right = Math.min(right, (-dy * slope + root) / a);
  } else if (Math.abs(slope) < 1e-6) {
    if (Math.abs(dy) > halfHeight) return;
  } else {
    const first = (-halfHeight - dy) / slope;
    const last = (halfHeight - dy) / slope;
    left = Math.max(left, Math.min(first, last));
    right = Math.min(right, Math.max(first, last));
  }
  if (right - left > 1) paint(ctx, left, right, dy, slope);
}

/** A short reflection lies on the two ends of each protected stretch of walkable surface. */
const drawLitDeck: SurfaceSpanPainter = (ctx, left, right, dy, slope) => {
  const length = Math.min(27, (right - left) * 0.27);
  if (length < 1) return;
  ctx.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    const x = side < 0 ? left : right;
    const y = dy + slope * x;
    const dx = -side * length;
    const rise = slope * dx;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + dx * 0.22,
      y + rise * 0.22 - 3.4,
      x + dx * 0.51,
      y + rise * 0.51 - 1.5,
    );
    ctx.quadraticCurveTo(x + dx * 0.72, y + rise * 0.72 - 3, x + dx, y + rise);
    ctx.quadraticCurveTo(x + dx * 0.5, y + rise * 0.5 + 1.4, x, y);
  }
  ctx.fill();
};

export function drawRangeOnSurfaces(
  ctx: CanvasRenderingContext2D,
  x: number,
  yCenter: number,
  r: number,
  platforms: readonly PackedPlatform[] | undefined,
  roadY?: number,
  floor?: number,
  paint: SurfaceSpanPainter = drawLitDeck,
  halfHeight?: number,
): number {
  let rootSlope = 0;
  if (roadY !== undefined) paintIntersection(ctx, r, halfHeight, roadY - yCenter, 0, -r, r, paint);
  if (platforms) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i]!;
      const dx = p.x - x;
      if (Math.abs(dx) > p.w * 0.5 + r || !isRangeSurface(p, roadY)) continue;
      const y = getPlatformSurfaceYAtX(p, p.x);
      const slope = getPlatformSurfaceYAtX(p, p.x + 1) - y;
      if (
        floor !== undefined &&
        Math.abs(dx) <= p.w * 0.5 &&
        Math.abs(y - slope * dx - floor) < 0.01
      )
        rootSlope = slope;
      paintIntersection(
        ctx,
        r,
        halfHeight,
        y - yCenter - slope * dx,
        slope,
        dx - p.w * 0.5,
        dx + p.w * 0.5,
        paint,
      );
    }
  }
  return rootSlope;
}
