import { clamp, type SensoryEvent } from '@monkeys-law/shared';
import type { WorldBounds } from './types.js';

/** Angles point upstream along the flight path. Grazing or stationary exits retain the edge cue. */
export function koWakeAngle(inward: number, vx: number, vy: number): number {
  if (vx * vx + vy * vy < 80 * 80) return inward;
  const along = -vx * Math.cos(inward) - vy * Math.sin(inward);
  if (along <= 0) return inward;
  const across = vx * Math.sin(inward) - vy * Math.cos(inward);
  return inward + clamp(Math.atan2(across, along), -0.92, 0.92);
}

/** Distance from the real exit to where its flight line enters the current camera. */
export function koWakeViewEntry(
  x: number,
  y: number,
  dx: number,
  dy: number,
  view: WorldBounds,
): number {
  if (Math.abs(dx) < 0.0001 && (x < view.left || x > view.right)) return 0;
  if (Math.abs(dy) < 0.0001 && (y < view.top || y > view.bottom)) return 0;
  const nearX = Math.abs(dx) < 0.0001 ? -Infinity : ((dx > 0 ? view.left : view.right) - x) / dx;
  const farX = Math.abs(dx) < 0.0001 ? Infinity : ((dx > 0 ? view.right : view.left) - x) / dx;
  const nearY = Math.abs(dy) < 0.0001 ? -Infinity : ((dy > 0 ? view.top : view.bottom) - y) / dy;
  const farY = Math.abs(dy) < 0.0001 ? Infinity : ((dy > 0 ? view.bottom : view.top) - y) / dy;
  const entry = Math.max(0, nearX, nearY);
  return entry <= Math.min(farX, farY) ? entry : 0;
}

export interface KoViewAnchor {
  exitU?: number;
  exitV?: number;
}

/** Record the last visible point on the outgoing path before the camera reframes the survivors. */
export function rememberKoExit(
  target: KoViewAnchor | undefined,
  x: number,
  y: number,
  view: WorldBounds,
): void {
  if (!target) return;
  target.exitU = clamp((x - view.left) / Math.max(1, view.right - view.left), 0, 1);
  target.exitV = clamp((y - view.top) / Math.max(1, view.bottom - view.top), 0, 1);
}

/** Older clients receive fallback effects alongside a stock loss in the same event batch. */
export function isKoBurstCompanion(ev: SensoryEvent, events: readonly SensoryEvent[]): boolean {
  if (
    !(
      (ev.k === 'fx' && (ev.preset === 'ko_beam' || ev.preset === 'ko_blast_cannon')) ||
      (ev.k === 'sfx' && ev.id === 'ko_cannon_blast' && ev.x !== undefined && ev.y !== undefined)
    )
  )
    return false;
  for (const burst of events) {
    if (
      burst.k === 'ko_burst' &&
      burst.deathStyle === 'blast_cannon' &&
      burst.x === ev.x &&
      burst.y === ev.y &&
      (ev.k !== 'fx' || ev.color === undefined || burst.color === ev.color)
    )
      return true;
  }
  return false;
}
