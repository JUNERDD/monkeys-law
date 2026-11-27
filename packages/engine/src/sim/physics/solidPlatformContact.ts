import {
  TERMINAL_SPEED,
  WALL_SLAM_BASE_DAMAGE,
  WALL_SLAM_DESTRUCT_SPEED,
  clamp,
  clampVector2D,
  resolveSolidPlatformLocomotion,
  type PlatformAabb,
} from '@monkeys-law/shared';
import { damageDestructiblePlatform } from '../destruction.js';
import type { PlatformState, PlayerState, WorldState } from '../world.js';

function tryWallSlamDestructible(
  world: WorldState,
  p: PlayerState,
  plat: PlatformState,
  impactSpeed: number,
  impactX: number,
  impactY: number,
): boolean {
  if (
    p.hitstunTicks <= 0 ||
    impactSpeed < WALL_SLAM_DESTRUCT_SPEED ||
    (!plat.destructible && plat.kind !== 'crumbling')
  ) {
    return false;
  }
  const slamDamage = Math.round(WALL_SLAM_BASE_DAMAGE * (impactSpeed / WALL_SLAM_DESTRUCT_SPEED));
  const res = damageDestructiblePlatform(world, plat, slamDamage, impactX, impactY);
  if (res.broken) {
    const burst = clampVector2D(p.vx * 0.72, p.vy * 0.72, TERMINAL_SPEED);
    p.vx = burst.x;
    p.vy = burst.y;
    return true;
  }
  return false;
}

function bounceSweptSideWall(
  world: WorldState,
  p: PlayerState,
  wallX: number,
  hitY: number,
  outwardSign: -1 | 1,
  bounceMult: number,
): void {
  p.x = wallX + outwardSign * p.radius;
  if (p.hitstunTicks > 0) {
    const impactSpeed = Math.abs(p.vx);
    const bounceVx = outwardSign * impactSpeed * 0.68 * p.mods.bounciness * bounceMult;
    const postBounce = clampVector2D(bounceVx, p.vy, TERMINAL_SPEED);
    p.vx = postBounce.x;
    p.vy = postBounce.y;
    if (impactSpeed > 240) {
      world.events.push(
        { k: 'sfx', id: 'boing', x: wallX, y: hitY, pitch: 0.9 },
        { k: 'fx', preset: 'sparks', x: wallX, y: hitY, count: 3 },
      );
    }
  } else {
    p.vx = 0;
  }
}

/**
 * Resolves swept vertical/horizontal crossing and full circle-vs-AABB separation against
 * a single solid/destructible/crumbling platform. Returns `true` if `p` landed on `plat`.
 */
export function resolveSolidPlatformContact(
  world: WorldState,
  p: PlayerState,
  plat: PlatformState,
  box: PlatformAabb,
  prevX: number,
  prevY: number,
  bounceMult: number,
  launchedByFixture: boolean,
): boolean {
  if (p.hitstunTicks === 0) {
    return resolveSolidPlatformLocomotion(p, box, prevX, prevY, launchedByFixture);
  }
  const { left, right, top, bottom } = box;

  const prevFootY = prevY + p.radius;
  const curFootY = p.y + p.radius;
  const prevHeadY = prevY - p.radius;
  const curHeadY = p.y - p.radius;

  // Swept top-surface crossing: prevents high-speed downward meteor launches from tunneling
  if (!launchedByFixture && p.vy >= 0 && prevFootY <= top + 8 && curFootY >= top - 1) {
    const dyStep = curFootY - prevFootY;
    const frac = dyStep > 1e-4 ? clamp((top - prevFootY) / dyStep, 0, 1) : 1;
    const crossX = prevX + (p.x - prevX) * frac;
    if (crossX >= left - p.radius * 0.45 && crossX <= right + p.radius * 0.45) {
      if (tryWallSlamDestructible(world, p, plat, Math.hypot(p.vx, p.vy), crossX, top)) {
        return false;
      }
      p.y = top - p.radius;
      if (p.hitstunTicks > 0 && p.vy > 480) {
        const bounceVy = -p.vy * 0.48 * p.mods.bounciness * bounceMult;
        const postBounce = clampVector2D(p.vx, bounceVy, TERMINAL_SPEED);
        p.vx = postBounce.x;
        p.vy = postBounce.y;
        world.events.push(
          { k: 'sfx', id: 'bonk', x: p.x, y: top },
          { k: 'fx', preset: 'sparks', x: p.x, y: top, count: 3 },
        );
        return false;
      }
      p.vy = 0;
      return true;
    }
  }

  // Swept bottom-surface crossing: ensures fast upward launches rebound cleanly off overhead rails
  if (p.vy < 0 && prevHeadY >= bottom - 8 && curHeadY <= bottom + 1) {
    const dyStep = prevHeadY - curHeadY;
    const frac = dyStep > 1e-4 ? clamp((prevHeadY - bottom) / dyStep, 0, 1) : 1;
    const crossX = prevX + (p.x - prevX) * frac;
    if (crossX >= left - p.radius * 0.45 && crossX <= right + p.radius * 0.45) {
      if (tryWallSlamDestructible(world, p, plat, Math.hypot(p.vx, p.vy), crossX, bottom)) {
        return false;
      }
      p.y = bottom + p.radius;
      if (p.hitstunTicks > 0 && -p.vy > 240) {
        const bounceVy = Math.abs(p.vy) * 0.68 * p.mods.bounciness * bounceMult;
        const postBounce = clampVector2D(p.vx, bounceVy, TERMINAL_SPEED);
        p.vx = postBounce.x;
        p.vy = postBounce.y;
        world.events.push(
          { k: 'sfx', id: 'boing', x: p.x, y: bottom, pitch: 0.9 },
          { k: 'fx', preset: 'sparks', x: p.x, y: bottom, count: 3 },
        );
      } else {
        p.vy = 0;
      }
      return false;
    }
  }

  // Swept left/right side-wall crossing
  const prevRightX = prevX + p.radius;
  const curRightX = p.x + p.radius;
  const prevLeftX = prevX - p.radius;
  const curLeftX = p.x - p.radius;

  if (p.vx > 0 && prevRightX <= left + 4 && curRightX >= left - 1) {
    const dxStep = curRightX - prevRightX;
    const frac = dxStep > 1e-4 ? clamp((left - prevRightX) / dxStep, 0, 1) : 1;
    const crossY = prevY + (p.y - prevY) * frac;
    if (crossY >= top - p.radius * 0.45 && crossY <= bottom + p.radius * 0.45) {
      const hitY = clamp(crossY, top, bottom);
      if (tryWallSlamDestructible(world, p, plat, Math.hypot(p.vx, p.vy), left, hitY)) {
        return false;
      }
      bounceSweptSideWall(world, p, left, hitY, -1, bounceMult);
      return false;
    }
  }

  if (p.vx < 0 && prevLeftX >= right - 4 && curLeftX <= right + 1) {
    const dxStep = prevLeftX - curLeftX;
    const frac = dxStep > 1e-4 ? clamp((prevLeftX - right) / dxStep, 0, 1) : 1;
    const crossY = prevY + (p.y - prevY) * frac;
    if (crossY >= top - p.radius * 0.45 && crossY <= bottom + p.radius * 0.45) {
      const hitY = clamp(crossY, top, bottom);
      if (tryWallSlamDestructible(world, p, plat, Math.hypot(p.vx, p.vy), right, hitY)) {
        return false;
      }
      bounceSweptSideWall(world, p, right, hitY, 1, bounceMult);
      return false;
    }
  }

  const closestX = clamp(p.x, left, right);
  const closestY = clamp(p.y, top, bottom);
  const dx = p.x - closestX;
  const dy = p.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= p.radius * p.radius) {
    return false;
  }

  if (tryWallSlamDestructible(world, p, plat, Math.hypot(p.vx, p.vy), closestX, closestY)) {
    return false;
  }

  let landed = false;
  const insideX = p.x >= left && p.x <= right;
  const insideY = p.y >= top && p.y <= bottom;

  if (insideX && insideY) {
    const penTop = Math.abs(p.y - top);
    const penBottom = Math.abs(bottom - p.y);
    const penLeft = Math.abs(p.x - left);
    const penRight = Math.abs(right - p.x);
    const minPen = Math.min(penTop, penBottom, penLeft, penRight);
    if (minPen === penTop) {
      p.y = top - p.radius;
      if (p.vy > 0) p.vy = 0;
      if (!launchedByFixture) landed = true;
    } else if (minPen === penBottom) {
      p.y = bottom + p.radius;
      if (p.vy < 0) p.vy = p.hitstunTicks > 0 ? Math.abs(p.vy) * 0.65 * p.mods.bounciness : 0;
    } else if (minPen === penLeft) {
      p.x = left - p.radius;
      if (p.vx > 0) p.vx = p.hitstunTicks > 0 ? -Math.abs(p.vx) * 0.65 * p.mods.bounciness : 0;
    } else {
      p.x = right + p.radius;
      if (p.vx < 0) p.vx = p.hitstunTicks > 0 ? Math.abs(p.vx) * 0.65 * p.mods.bounciness : 0;
    }
  } else {
    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-4 ? dx / dist : 0;
    const ny = dist > 1e-4 ? dy / dist : -1;
    const overlap = p.radius - dist;
    p.x += nx * overlap;
    p.y += ny * overlap;

    if (ny < -0.55 && p.vy >= -20 && !launchedByFixture) {
      p.y = top - p.radius;
      if (p.hitstunTicks > 0 && p.vy > 480) {
        p.vy = -p.vy * 0.45 * p.mods.bounciness;
        world.events.push({ k: 'sfx', id: 'bonk', x: p.x, y: top });
      } else {
        p.vy = 0;
        landed = true;
      }
    } else {
      const velInto = p.vx * nx + p.vy * ny;
      if (velInto < 0) {
        const bounce = p.hitstunTicks > 0 ? 0.68 * p.mods.bounciness * bounceMult : 0.1;
        p.vx -= (1 + bounce) * velInto * nx;
        p.vy -= (1 + bounce) * velInto * ny;
        if (p.hitstunTicks > 0 && -velInto > 240) {
          world.events.push(
            { k: 'sfx', id: 'boing', x: closestX, y: closestY, pitch: 0.9 },
            { k: 'fx', preset: 'sparks', x: closestX, y: closestY, count: 3 },
          );
        }
      }
    }
  }

  const postPlatVel = clampVector2D(p.vx, p.vy, TERMINAL_SPEED);
  p.vx = postPlatVel.x;
  p.vy = postPlatVel.y;
  return landed;
}
