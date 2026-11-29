import { clamp, type SensoryEvent } from '@monkeys-law/shared';
import type { ArenaCamera } from './arenaCamera.js';
import type { DeathEchoSlot } from './deathEchoPool.js';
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

const fighterView = { left: 0, top: 0, right: 0, bottom: 0 };

/** Carry the last glimpse of the fighter along the flight line, clear of the HUD at the boundary. */
export function rememberDepartingFighter(
  echo: DeathEchoSlot,
  angle: number,
  camera: ArenaCamera,
  view: WorldBounds,
): void {
  const scale = Math.max(0.001, camera.activeScale);
  const w = view.right - view.left;
  const h = view.bottom - view.top;
  const lead = echo.duration * 0.48;
  const roomX = echo.radius * 1.25 + Math.abs(echo.vx) * lead;
  const roomY = echo.radius * 1.25 + Math.abs(echo.vy) * lead;
  fighterView.left = view.left + Math.min(w * 0.33, camera.safeInsets.left / scale + roomX);
  fighterView.right = view.right - Math.min(w * 0.33, camera.safeInsets.right / scale + roomX);
  fighterView.top = view.top + Math.min(h * 0.33, camera.safeInsets.top / scale + roomY);
  fighterView.bottom = view.bottom - Math.min(h * 0.33, camera.safeInsets.bottom / scale + roomY);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const entry = koWakeViewEntry(echo.x, echo.y, dx, dy, fighterView);
  rememberKoExit(
    echo,
    clamp(echo.x + dx * entry, fighterView.left, fighterView.right),
    clamp(echo.y + dy * entry, fighterView.top, fighterView.bottom),
    view,
  );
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
