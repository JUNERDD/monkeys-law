import type { PackedZone } from '../protocol/snapshot.js';

type ZoneFootprint = Pick<PackedZone, 'x' | 'y' | 'radius' | 'shape' | 'w' | 'h' | 'phase'>;

/** Lane depth is projected after contact. A telegraph never applies a zone's effect. */
export function isCircleOverlappingZone(
  x: number,
  y: number,
  radius: number,
  z: ZoneFootprint,
): boolean {
  if (z.phase === 'telegraph') {
    return false;
  }
  if (
    (z.shape === 'rect' || z.shape === 'beam' || z.shape === 'column') &&
    z.w !== undefined &&
    z.h !== undefined
  ) {
    return Math.abs(x - z.x) <= z.w * 0.5 + radius && Math.abs(y - z.y) <= z.h * 0.5 + radius;
  }
  return Math.hypot(x - z.x, y - z.y) <= z.radius + radius * 0.25;
}
