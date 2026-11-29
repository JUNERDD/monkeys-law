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

/** A short reflection lies on the two ends of each protected stretch of walkable surface. */
function drawLitDeck(
  ctx: CanvasRenderingContext2D,
  r: number,
  dy: number,
  slope: number,
  xmin: number,
  xmax: number,
): void {
  const a = 1 + slope * slope;
  const disc = a * r * r - dy * dy;
  if (disc <= 0) return;
  const root = Math.sqrt(disc);
  const left = Math.max(xmin, (-dy * slope - root) / a);
  const right = Math.min(xmax, (-dy * slope + root) / a);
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
}

export function drawRangeOnSurfaces(
  ctx: CanvasRenderingContext2D,
  x: number,
  yCenter: number,
  r: number,
  platforms: readonly PackedPlatform[] | undefined,
  roadY?: number,
  floor?: number,
): number {
  let rootSlope = 0;
  if (roadY !== undefined) drawLitDeck(ctx, r, roadY - yCenter, 0, -r, r);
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
      drawLitDeck(ctx, r, y - yCenter - slope * dx, slope, dx - p.w * 0.5, dx + p.w * 0.5);
    }
  }
  return rootSlope;
}
