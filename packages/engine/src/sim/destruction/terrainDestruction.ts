import {
  HITSTOP_LIGHT_MS,
  clamp,
  type EngineSfxId,
  type ParticlePreset,
  type PlatformMaterial,
  type SfxId,
} from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat.js';
import {
  DESTRUCTIBLE_REBUILD_TICKS,
  detachRidersFromPlatform,
  triggerCrumblingPlatform,
} from '../maps.js';
import type { PlatformState, WorldState } from '../world.js';

export function materialDebrisPreset(material?: PlatformMaterial): ParticlePreset {
  switch (material) {
    case 'wood':
      return 'debris_wood';
    case 'steel':
      return 'debris_metal';
    case 'glass':
    case 'crystal':
      return 'debris_glass';
    case 'stone':
    case 'earth':
    default:
      return 'debris_stone';
  }
}

export function materialCrackSfx(material?: PlatformMaterial): SfxId {
  switch (material) {
    case 'wood':
      return 'wood_crack';
    case 'glass':
    case 'crystal':
      return 'glass_shatter';
    case 'stone':
    case 'steel':
    case 'earth':
    default:
      return 'stone_crack';
  }
}

export function materialShatterSfx(material?: PlatformMaterial): EngineSfxId | 'boom' {
  switch (material) {
    case 'wood':
      return 'wood_shatter';
    case 'steel':
      return 'boom';
    case 'glass':
      return 'glass_shatter';
    case 'crystal':
      return 'crystal_shatter';
    case 'stone':
    case 'earth':
    default:
      return 'stone_shatter';
  }
}

export function circleIntersectsAabb(
  cx: number,
  cy: number,
  radius: number,
  ax: number,
  ay: number,
  aw: number,
  ah: number,
): boolean {
  const closestX = clamp(cx, ax - aw * 0.5, ax + aw * 0.5);
  const closestY = clamp(cy, ay - ah * 0.5, ay + ah * 0.5);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= radius * radius;
}

export interface PlatformDamageResult {
  readonly damaged: boolean;
  readonly broken: boolean;
}

/**
 * Applies impact/attack/explosion damage to a destructible platform (`breakable_floor`,
 * `breakable_wall`, or `crumbling`). Returns `{ damaged, broken }` so wall-slams can
 * burst straight through a freshly shattered wall or bridge!
 */
export function damageDestructiblePlatform(
  world: WorldState,
  plat: PlatformState,
  damage: number,
  impactX?: number,
  impactY?: number,
): PlatformDamageResult {
  if (plat.state === 'broken' || damage <= 0) {
    return { damaged: false, broken: false };
  }

  const fxX = impactX ?? plat.x;
  const fxY = impactY ?? plat.y;

  // Crumbling ledges crack on first hit and shatter immediately if hit hard while already cracked
  if (plat.kind === 'crumbling' && !plat.destructible) {
    if (plat.state === 'intact') {
      triggerCrumblingPlatform(world, plat);
      return { damaged: true, broken: false };
    }
    if (plat.state === 'cracked' && damage >= 18) {
      plat.crumbleTimer = 0;
      plat.state = 'broken';
      plat.respawnTimer = 4.2;
      detachRidersFromPlatform(world, plat.id);
      world.events.push(
        { k: 'sfx', id: 'stone_shatter', x: fxX, y: fxY },
        { k: 'fx', preset: 'debris_stone', x: fxX, y: fxY, count: 6 },
      );
      pushCoalescedShake(world, 0.28, 125);
      return { damaged: true, broken: true };
    }
    return { damaged: false, broken: false };
  }

  if (!plat.destructible || plat.maxHp === undefined) {
    return { damaged: false, broken: false };
  }

  const currentHp = plat.hp ?? plat.maxHp;
  const nextHp = Math.max(0, currentHp - damage);
  plat.hp = nextHp;

  const debrisPreset = materialDebrisPreset(plat.material);

  if (nextHp <= 0) {
    plat.state = 'broken';
    plat.rebuildTicks = DESTRUCTIBLE_REBUILD_TICKS;
    detachRidersFromPlatform(world, plat.id);

    const shatterSfx = materialShatterSfx(plat.material);
    world.events.push(
      { k: 'sfx', id: shatterSfx, x: fxX, y: fxY },
      { k: 'fx', preset: debrisPreset, x: fxX, y: fxY, count: 7 },
      { k: 'fx', preset: 'smoke', x: plat.x, y: plat.y, count: 3 },
      { k: 'hitstop', ms: HITSTOP_LIGHT_MS },
    );
    pushCoalescedShake(world, 0.34, 150);
    return { damaged: true, broken: true };
  }

  const becameCracked = plat.state === 'intact' && nextHp <= plat.maxHp * 0.55;
  if (becameCracked) {
    plat.state = 'cracked';
  }

  const crackSfx = materialCrackSfx(plat.material);
  const isGlass = plat.material === 'glass' || plat.material === 'crystal';
  world.events.push(
    {
      k: 'sfx',
      id: crackSfx,
      x: fxX,
      y: fxY,
      vol: becameCracked ? 0.85 : 0.55,
      ...(isGlass ? { pitch: 1.35 } : {}),
    },
    { k: 'fx', preset: debrisPreset, x: fxX, y: fxY, count: becameCracked ? 4 : 2 },
  );
  return { damaged: true, broken: false };
}
