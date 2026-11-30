import {
  DT,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  isWithinBeltPlatformDepth,
} from '@monkeys-law/shared';
import { getLavaCauldronHalfWidth } from '../combat.js';
import { onPvePropDestroyed } from '../pve.js';
import {
  getWorldClampBounds,
  type PlatformState,
  type PropState,
  type WorldState,
} from '../world.js';
import {
  activateStageFixture,
  computeBumperContact,
  createMutablePlatformAabb,
  fillPlatformAabb,
  isSpringContact,
  resolvePassThroughSurfaceY,
} from './platformContact.js';
import type { PendingDetonation } from './propShatter.js';

const PROP_PLAT_AABB = createMutablePlatformAabb();

function isAnchoredPropKind(kind: PropState['kind']): boolean {
  return kind === 'pillar' || kind === 'castle_gate' || kind === 'catapult';
}

function resolvePropPlatforms(
  world: WorldState,
  prop: PropState,
  prevX: number,
  prevY: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  let landedPlatform: PlatformState | null = null;
  let launchedByFixture = false;
  const depth = world.arena.beltPlane ? (prop.z ?? 0) : undefined;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.state === 'broken' || !isWithinBeltPlatformDepth(plat, depth)) {
      continue;
    }

    const box = fillPlatformAabb(plat, PROP_PLAT_AABB);

    // 1. Pinball Bumper pings movable props
    if (plat.kind === 'bumper') {
      if (isAnchoredPropKind(prop.kind)) {
        continue;
      }
      const hit = computeBumperContact(prop.x, prop.y, Math.max(hw, hh), plat, box);
      if (hit) {
        prop.x = plat.x + hit.nx * (hit.minDist + 1);
        prop.y = plat.y + hit.ny * (hit.minDist + 1);
        const speed = Math.max(
          (plat.bounceSpeed ?? 760) * 0.85,
          Math.hypot(prop.vx, prop.vy) * 1.1,
        );
        const nextVel = clampVector2D(hit.nx * speed, hit.ny * speed, TERMINAL_SPEED);
        prop.vx = nextVel.x;
        prop.vy = nextVel.y;
        landedPlatform = null;
        launchedByFixture = true;
        activateStageFixture(plat, 0.22);
        world.events.push({ k: 'sfx', id: 'boing', x: plat.x, y: plat.y, pitch: 1.15, vol: 0.7 });
      }
      continue;
    }

    // 2. Bounce Spring launches movable props upward
    if (plat.kind === 'spring') {
      if (isAnchoredPropKind(prop.kind)) {
        continue;
      }
      if (isSpringContact(prop.x, prop.y, hw, hh, 0.8, prop.vy, -40, box)) {
        prop.y = box.top - hh - 2;
        const nextVel = clampVector2D(
          prop.vx,
          -clamp((plat.bounceSpeed ?? 840) * 0.85, 420, TERMINAL_SPEED),
          TERMINAL_SPEED,
        );
        prop.vx = nextVel.x;
        prop.vy = nextVel.y;
        landedPlatform = null;
        launchedByFixture = true;
        activateStageFixture(plat, 0.22);
        world.events.push({ k: 'sfx', id: 'boing', x: plat.x, y: plat.y, vol: 0.7 });
      }
      continue;
    }

    // 3. Pass-Through One-Way Deck
    if (plat.passThrough) {
      if (launchedByFixture) {
        continue;
      }
      const surfaceY = resolvePassThroughSurfaceY(
        prop.x,
        prop.y,
        prevY,
        prop.vy,
        hw,
        hh,
        0.5,
        prop.standingPlatformId,
        plat,
        box,
      );
      if (surfaceY !== null) {
        prop.y = surfaceY - hh;
        prop.vy = 0;
        landedPlatform = plat;
      }
      continue;
    }

    // 4. Solid / Destructible / Crumbling AABB & swept crossing resolution
    const prevBottom = prevY + hh;
    const curBottom = prop.y + hh;
    const prevRight = prevX + hw;
    const curRight = prop.x + hw;
    const prevLeft = prevX - hw;
    const curLeft = prop.x - hw;

    if (
      !launchedByFixture &&
      prop.vy >= 0 &&
      prevBottom <= box.top + 10 &&
      curBottom >= box.top - 1
    ) {
      if (prop.x + hw * 0.6 >= box.left && prop.x - hw * 0.6 <= box.right) {
        prop.y = box.top - hh;
        if (Math.abs(prop.vy) > 260 && prop.kind !== 'pillar') {
          prop.vy = -Math.abs(prop.vy) * 0.32;
        } else {
          prop.vy = 0;
          landedPlatform = plat;
        }
        continue;
      }
    }

    if (prop.vx > 0 && prevRight <= box.left + 4 && curRight >= box.left - 1) {
      if (prop.y + hh * 0.6 >= box.top && prop.y - hh * 0.6 <= box.bottom) {
        prop.x = box.left - hw;
        prop.vx = -Math.abs(prop.vx) * 0.45;
        continue;
      }
    }

    if (prop.vx < 0 && prevLeft >= box.right - 4 && curLeft <= box.right + 1) {
      if (prop.y + hh * 0.6 >= box.top && prop.y - hh * 0.6 <= box.bottom) {
        prop.x = box.right + hw;
        prop.vx = Math.abs(prop.vx) * 0.45;
        continue;
      }
    }

    // Fallback AABB overlap separation
    const overlapX = Math.min(prop.x + hw, box.right) - Math.max(prop.x - hw, box.left);
    const overlapY = Math.min(prop.y + hh, box.bottom) - Math.max(prop.y - hh, box.top);
    if (overlapX > 0 && overlapY > 0) {
      if (overlapY <= overlapX || (plat.w > prop.w * 4 && prop.y < plat.y)) {
        if (prop.y < plat.y) {
          prop.y = box.top - hh;
          prop.vy = 0;
          if (!launchedByFixture) {
            landedPlatform = plat;
          }
        } else {
          prop.y = box.bottom + hh;
          prop.vy = Math.max(0, prop.vy);
        }
      } else if (prop.x < plat.x) {
        prop.x = box.left - hw;
        prop.vx = Math.min(0, prop.vx);
      } else {
        prop.x = box.right + hw;
        prop.vx = Math.max(0, prop.vx);
      }
    }
  }

  if (landedPlatform && !launchedByFixture) {
    prop.grounded = true;
    prop.standingPlatformId = landedPlatform.id;
  } else {
    prop.grounded = false;
    prop.standingPlatformId = null;
  }
}

export function stepPropKinematicsAndHazards(
  world: WorldState,
  detonationQueue: PendingDetonation[],
  detonatedIds: Set<string>,
): void {
  const bz = world.arena.blastZone;
  const bounds = getWorldClampBounds(world);
  const cauldronHalfW = getLavaCauldronHalfWidth(world);

  for (let i = world.arena.props.length - 1; i >= 0; i--) {
    const prop = world.arena.props[i];
    if (!prop || detonatedIds.has(prop.id)) {
      continue;
    }
    if (prop.catapultCooldownSec !== undefined && prop.catapultCooldownSec > 0) {
      prop.catapultCooldownSec = Math.max(0, prop.catapultCooldownSec - DT);
    }

    // Carry prop with moving / conveyor standing platform
    if (prop.grounded && prop.standingPlatformId) {
      const stand = world.arena.platforms.find((pl) => pl.id === prop.standingPlatformId);
      if (!stand || stand.state === 'broken') {
        prop.grounded = false;
        prop.standingPlatformId = null;
      } else {
        prop.x = clamp(prop.x + stand.vx * DT, bounds.left, bounds.right);
        prop.y = clamp(prop.y + stand.vy * DT, bounds.top, bounds.bottom);
        if (stand.kind === 'conveyor' && stand.conveyorSpeed && prop.kind !== 'pillar') {
          prop.x = clamp(prop.x + stand.conveyorSpeed * DT, bounds.left, bounds.right);
        }
      }
    }

    // Gravity & damping
    if (prop.grounded) {
      prop.vx *= Math.exp(-8.5 * DT);
      if (Math.abs(prop.vx) < 6) {
        prop.vx = 0;
      }
    } else {
      prop.vx *= Math.exp(-1.4 * DT);
      prop.vy += world.arena.gravityY * DT;
    }

    const clamped = clampVector2D(prop.vx, prop.vy, TERMINAL_SPEED);
    prop.vx = clamped.x;
    prop.vy = clamped.y;

    const prevX = prop.x;
    const prevY = prop.y;
    prop.x = clamp(prop.x + prop.vx * DT, bounds.left, bounds.right);
    prop.y = clamp(prop.y + prop.vy * DT, bounds.top, bounds.bottom);

    resolvePropPlatforms(world, prop, prevX, prevY);

    // Ignited barrel fuse countdown
    if (prop.kind === 'barrel' && prop.state === 'ignited') {
      prop.fuseTicks = Math.max(0, prop.fuseTicks - 1);
      if (prop.fuseTicks > 0 && prop.fuseTicks % 6 === 0) {
        world.events.push({
          k: 'fx',
          preset: 'flame',
          x: prop.x,
          y: prop.y - prop.h * 0.45,
          color: '#F97316',
          count: 2,
        });
      }
      if (prop.fuseTicks <= 0) {
        detonationQueue.push({
          prop,
          attackerId: prop.lastHitBy,
          ...(prop.lastHitTeam !== undefined ? { attackerTeam: prop.lastHitTeam } : {}),
        });
        continue;
      }
    }

    // Lava destruction on Magma Foundry
    if (
      world.arena.lavaY !== null &&
      Math.abs(prop.x) <= cauldronHalfW &&
      prop.y + prop.h * 0.5 >= world.arena.lavaY
    ) {
      if (prop.kind === 'barrel') {
        detonationQueue.push({
          prop,
          attackerId: prop.lastHitBy,
          ...(prop.lastHitTeam !== undefined ? { attackerTeam: prop.lastHitTeam } : {}),
        });
      } else {
        world.events.push(
          { k: 'sfx', id: 'lava_splash', x: prop.x, y: world.arena.lavaY, vol: 0.7 },
          {
            k: 'fx',
            preset: 'flame',
            x: prop.x,
            y: world.arena.lavaY,
            color: '#F97316',
            count: 4,
          },
        );
        world.arena.props.splice(i, 1);
        if (prop.corrupted) {
          onPvePropDestroyed(world, prop, null);
        }
      }
      continue;
    }

    // Blast-zone culling
    if (
      prop.y > bz.bottom + 90 ||
      prop.x < bz.left - 90 ||
      prop.x > bz.right + 90 ||
      prop.y < bz.top - 140
    ) {
      world.arena.props.splice(i, 1);
      if (prop.corrupted) {
        onPvePropDestroyed(world, prop, null);
      }
    }
  }
}
