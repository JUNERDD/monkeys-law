import { DT, clamp } from '@monkeys-law/shared';
import type { PlatformState, WorldState } from '../world.js';
import { movingPlatformPositionAt } from './platformMotion.js';
import {
  CRUMBLE_DELAY_SEC,
  CRUMBLE_RESPAWN_SEC,
  LAVA_CYCLE_SEC,
  LAVA_HIGH_Y,
  LAVA_LOW_Y,
  LAVA_WARN_Y,
  SEESAW_MAX_TILT_RAD,
} from './constants.js';

const movingPosition = { x: 0, y: 0 };

/**
 * Detaches any players or props standing on (or hanging from) a newly broken platform.
 */
export function detachRidersFromPlatform(world: WorldState, platformId: string): void {
  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (!p) {
      continue;
    }
    if (p.standingPlatformId === platformId) {
      p.grounded = false;
      p.standingPlatformId = null;
    }
    if (p.ledgePlatformId === platformId) {
      p.ledgePlatformId = null;
      p.ledgeSide = null;
      p.actionState = 'fall';
    }
  }
  for (let i = 0; i < world.arena.props.length; i++) {
    const prop = world.arena.props[i];
    if (prop && prop.standingPlatformId === platformId) {
      prop.grounded = false;
      prop.standingPlatformId = null;
    }
  }
}

/**
 * Triggers a crumbling platform into its shaking/cracked state if currently intact.
 */
export function triggerCrumblingPlatform(world: WorldState, platform: PlatformState): boolean {
  if (platform.kind !== 'crumbling' || platform.state !== 'intact') {
    return false;
  }
  platform.state = 'cracked';
  platform.crumbleTimer = CRUMBLE_DELAY_SEC;
  world.events.push(
    { k: 'sfx', id: 'stone_crack', x: platform.x, y: platform.y, pitch: 0.9 },
    { k: 'fx', preset: 'debris_stone', x: platform.x, y: platform.y, count: 6 },
  );
  return true;
}

/**
 * Pushes any overlapping player or prop cleanly out of a freshly rebuilt destructible platform.
 */
function ejectOverlapsFromRebuiltPlatform(world: WorldState, plat: PlatformState): void {
  const left = plat.x - plat.w * 0.5;
  const right = plat.x + plat.w * 0.5;
  const top = plat.y - plat.h * 0.5;
  const bottom = plat.y + plat.h * 0.5;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE') {
      continue;
    }
    if (
      p.x + p.radius > left &&
      p.x - p.radius < right &&
      p.y + p.radius > top &&
      p.y - p.radius < bottom
    ) {
      if (p.actionState === 'ledge_hang') {
        p.ledgePlatformId = null;
        p.ledgeSide = null;
        p.ledgeHangTicks = 0;
        p.actionState = 'idle';
        p.actionTick = 0;
      }
      if (plat.kind === 'breakable_wall') {
        p.x = p.x < plat.x ? left - p.radius - 2 : right + p.radius + 2;
      } else {
        p.y = top - p.radius - 2;
        p.vy = Math.min(p.vy, 0);
      }
    }
  }

  for (let i = 0; i < world.arena.props.length; i++) {
    const prop = world.arena.props[i];
    if (!prop) {
      continue;
    }
    const hw = prop.w * 0.5;
    const hh = prop.h * 0.5;
    if (prop.x + hw > left && prop.x - hw < right && prop.y + hh > top && prop.y - hh < bottom) {
      if (plat.kind === 'breakable_wall') {
        prop.x = prop.x < plat.x ? left - hw - 2 : right + hw + 2;
      } else {
        prop.y = top - hh;
        prop.vy = Math.min(prop.vy, 0);
      }
    }
  }
}

/**
 * Advances all dynamic stage platforms (moving elevators, seesaws, crumbling ledges,
 * destructible platform rebuilds, spring/bumper flash state) and Magma Foundry's lava tide.
 */
export function stepDynamicStageMechanics(world: WorldState): void {
  const elapsedSec = world.matchTick * DT;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat) {
      continue;
    }

    // Active flash decay for springs and bumpers
    if (plat.activeFlashTimer > 0) {
      plat.activeFlashTimer = Math.max(0, plat.activeFlashTimer - DT);
      if (plat.activeFlashTimer <= 0 && plat.state === 'active') {
        const isCracked =
          plat.collapsedByZone === true ||
          (plat.destructible === true &&
            plat.hp !== undefined &&
            plat.maxHp !== undefined &&
            plat.hp <= plat.maxHp * 0.55);
        plat.state = isCracked ? 'cracked' : 'intact';
      }
    }

    // Sinusoidal moving platforms (Sky Citadel elevators, Foundry lifts, Neon Arcade seesaw drift)
    if (plat.state !== 'broken' && movingPlatformPositionAt(plat, elapsedSec, movingPosition)) {
      plat.vx = (movingPosition.x - plat.x) / DT;
      plat.vy = (movingPosition.y - plat.y) / DT;
      plat.x = movingPosition.x;
      plat.y = movingPosition.y;
    } else {
      plat.vx = 0;
      plat.vy = 0;
    }

    // Neon Arcade tilting seesaw torque based on standing fighters
    if (plat.isSeesaw && plat.state !== 'broken') {
      let torque = 0;
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (!p || p.lifecycle !== 'ALIVE' || !p.grounded || p.standingPlatformId !== plat.id) {
          continue;
        }
        const lever = clamp((p.x - plat.x) / Math.max(1, plat.w * 0.5), -1, 1);
        torque += lever * 0.9;
      }
      const currentTilt = plat.tilt ?? 0;
      const targetTilt = clamp(
        currentTilt + torque * DT * 1.15 - currentTilt * DT * 2.4,
        -SEESAW_MAX_TILT_RAD,
        SEESAW_MAX_TILT_RAD,
      );
      plat.tilt = Math.abs(targetTilt) < 1e-4 ? 0 : targetTilt;
    }

    // Sketch constructs are managed exclusively by sketchLifecycle (never rebuilt or crumbled here)
    if (plat.sketchId !== undefined) {
      continue;
    }

    // Zone-collapsed platforms are stepped exclusively by stageCollapse and never rebuild/respawn
    if (plat.collapsedByZone) {
      continue;
    }

    // Destructible platform rebuild timer (breakable_floor / breakable_wall)
    if (plat.destructible && plat.state === 'broken') {
      plat.rebuildTicks = Math.max(0, plat.rebuildTicks - 1);
      if (plat.rebuildTicks <= 0) {
        plat.state = 'intact';
        if (plat.maxHp !== undefined) {
          plat.hp = plat.maxHp;
        }
        ejectOverlapsFromRebuiltPlatform(world, plat);
        world.events.push(
          { k: 'sfx', id: 'pop', x: plat.x, y: plat.y, vol: 0.65 },
          { k: 'fx', preset: 'ring', x: plat.x, y: plat.y, color: '#38BDF8', count: 8 },
        );
      }
      continue;
    }

    // Crumbling ledge lifecycle: intact -> cracked (1.15s) -> broken (4.2s) -> intact
    if (plat.kind === 'crumbling') {
      if (plat.state === 'cracked') {
        plat.crumbleTimer = Math.max(0, plat.crumbleTimer - DT);
        if (plat.crumbleTimer <= 0) {
          plat.state = 'broken';
          plat.respawnTimer = CRUMBLE_RESPAWN_SEC;
          world.events.push(
            { k: 'sfx', id: 'stone_shatter', x: plat.x, y: plat.y, vol: 0.75 },
            { k: 'fx', preset: 'debris_stone', x: plat.x, y: plat.y, count: 12 },
            { k: 'fx', preset: 'sparks', x: plat.x, y: plat.y, color: '#EA580C', count: 8 },
          );
          detachRidersFromPlatform(world, plat.id);
        }
      } else if (plat.state === 'broken') {
        plat.respawnTimer = Math.max(0, plat.respawnTimer - DT);
        if (plat.respawnTimer <= 0) {
          plat.state = 'intact';
          ejectOverlapsFromRebuiltPlatform(world, plat);
          world.events.push(
            { k: 'sfx', id: 'pop', x: plat.x, y: plat.y, vol: 0.6 },
            { k: 'fx', preset: 'ring', x: plat.x, y: plat.y, color: '#F59E0B', count: 8 },
          );
        }
      }
    }
  }

  // Magma Foundry oscillating rising/falling molten lava tide (lifted during Rising Inferno collapse)
  if (world.arena.lavaY !== null) {
    world.arena.lavaPhaseSec += DT;
    const cyclePhase = (world.arena.lavaPhaseSec % LAVA_CYCLE_SEC) / LAVA_CYCLE_SEC;
    const wave = 0.5 - 0.5 * Math.cos(cyclePhase * Math.PI * 2);
    const surge = Math.pow(wave, 1.45);
    const prevLavaY = world.arena.lavaY;
    const collapseLift =
      world.arena.mapId === 'magma_foundry' && world.arena.collapseBounds !== null
        ? clamp(world.arena.collapseProgress, 0, 1)
        : 0;
    const effectiveLowY = LAVA_LOW_Y - (LAVA_LOW_Y - 470) * collapseLift;
    const effectiveHighY = LAVA_HIGH_Y - (LAVA_HIGH_Y - 315) * collapseLift;
    world.arena.lavaY = effectiveLowY - surge * (effectiveLowY - effectiveHighY);

    if (cyclePhase < 0.15) {
      world.arena.lavaWarnedThisCycle = false;
    } else if (
      !world.arena.lavaWarnedThisCycle &&
      world.arena.lavaY < prevLavaY &&
      world.arena.lavaY <= LAVA_WARN_Y
    ) {
      world.arena.lavaWarnedThisCycle = true;
      world.events.push({
        k: 'float',
        text: 'LAVA RISING!',
        textZh: '岩浆上涨！',
        x: 0,
        y: world.arena.lavaY - 40,
        color: '#F97316',
      });
    }
  }
}
