import { BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

/** Local ironwork coordinates in the courtyard's alternating gatehouse strip. */
export const COURTYARD_GATE_X = 539;
export const COURTYARD_GATE_RAILS = [113, 139, 168] as const;
export const COURTYARD_GATE_LOCK_Y = 143;

// Cached strips overlap by one world pixel at the right edge to seal their seams.
export const BELT_WALL_DRAW_OVERLAP = 1;
export const COURTYARD_GATE_X_SCALE =
  (BELT_WALL_STRIP_W + BELT_WALL_DRAW_OVERLAP) / BELT_WALL_STRIP_W;

export function courtyardGateNear(worldX: number): number {
  const interval = BELT_WALL_STRIP_W * 2;
  const center = COURTYARD_GATE_X * COURTYARD_GATE_X_SCALE;
  return center + Math.round((worldX - center) / interval) * interval;
}
