import {
  DT,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  getPlatformSurfaceYAtX,
  normalize2D,
  type BlastZone,
} from '@monkeys-law/shared';
import type { EntityState, PlatformState, WorldState } from '../world.js';
import { isCircleOverlappingZone } from './zoneStepping.js';

export function advanceEntityMotion(
  world: WorldState,
  e: EntityState,
  bounds: BlastZone,
  modGravityYDelta: number,
): void {
  // Zone gravity/repel/wind_tunnel influence on dynamic entities (telegraph- & shape-aware!)
  let zFx = 0;
  let zFy = 0;
  for (let zIdx = 0; zIdx < world.zones.length; zIdx++) {
    const z = world.zones[zIdx];
    if (!z || !isCircleOverlappingZone(e.x, e.y, e.radius, z)) {
      continue;
    }
    const isDirectionalWind =
      z.visualKind === 'wind_tunnel' ||
      ((z.effect === 'repel' || z.effect === 'custom') &&
        (z.dirX !== undefined || z.dirY !== undefined));
    if (isDirectionalWind) {
      const wDir = normalize2D(z.dirX ?? 1, z.dirY ?? 0);
      const wx = wDir.length > 1e-4 ? wDir.x : 1;
      const wy = wDir.length > 1e-4 ? wDir.y : 0;
      zFx += wx * z.strength * 2.0;
      zFy += wy * z.strength * 2.0;
      continue;
    }
    if (z.effect !== 'gravity' && z.effect !== 'repel') {
      continue;
    }
    const dx = e.x - z.x;
    const dy = e.y - z.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      continue;
    }
    const sign = z.effect === 'gravity' ? -1 : 1;
    zFx += (dx / d) * sign * z.strength * 2.0;
    zFy += (dy / d) * sign * z.strength * 2.0;
  }

  // Gravity: stage pickups & arcing projectiles fall with real gravity; Mod entities respond to Mod gravity deltas
  if (e.gravityScale !== undefined) {
    e.vx += (world.arena.gravityX * 0.35 + zFx) * DT;
    e.vy += (world.arena.gravityY * e.gravityScale + zFy) * DT;
  } else {
    e.vx += (world.arena.gravityX * 0.5 + zFx) * DT;
    e.vy += (modGravityYDelta * 0.5 + zFy) * DT;
  }

  if (!e.projectileKind) {
    const entDamp = Math.exp(-1.1 * DT);
    e.vx *= entDamp;
    if (e.gravityScale === undefined) {
      e.vy *= entDamp;
    }
  }

  const clampedEntVel = clampVector2D(e.vx, e.vy, TERMINAL_SPEED);
  e.vx = clampedEntVel.x;
  e.vy = clampedEntVel.y;

  e.x = clamp(e.x + e.vx * DT, bounds.left, bounds.right);
  e.y = clamp(e.y + e.vy * DT, bounds.top, bounds.bottom);
}

export function crossedEntitySurfaceY(
  plat: PlatformState,
  e: EntityState,
  previousY: number,
  shiftX = 0,
  shiftY = 0,
): number | undefined {
  if (plat.state === 'broken' || plat.kind === 'bumper' || plat.kind === 'spring') return undefined;
  const left = plat.x - plat.w * 0.5;
  const right = plat.x + plat.w * 0.5;
  const x = e.x - shiftX;
  if (x < left - e.radius * 0.3 || x > right + e.radius * 0.3) return undefined;
  const surfaceY = getPlatformSurfaceYAtX(plat, x) + shiftY;
  return e.vy >= 0 && previousY + e.radius <= surfaceY + 14 && e.y + e.radius >= surfaceY
    ? surfaceY
    : undefined;
}
