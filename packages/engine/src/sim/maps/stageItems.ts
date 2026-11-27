import {
  DT,
  MAX_ENTITIES_PER_ROOM,
  STAGE_ITEM_MAX_ACTIVE,
  STAGE_ITEM_SPAWN_MAX_SEC,
  STAGE_ITEM_SPAWN_MIN_SEC,
  clamp,
  getWeaponDef,
  pickWeightedWeaponKind,
} from '@monkeys-law/shared';
import type { MapPickupKind } from '@monkeys-law/shared';
import {
  MAP_OWNER_MOD_ID,
  getWorldClampBounds,
  type EntityState,
  type WorldState,
} from '../world.js';
import { STAGE_ITEM_ENTITY_RADIUS } from './constants.js';
import { getLandablePlatforms, getPlatformSurfaceYAtX, hasLandablePlatform } from './geometry.js';

/**
 * Creates an arena stage item entity (`hammer`, `bomb`, `peach_heal`, `star_orb`,
 * `slime_blaster`, `spring_mine`) with deterministic ID and stats from `STAGE_ITEM_STATS`.
 */
export function createStageItemEntity(
  world: WorldState,
  kind: MapPickupKind,
  x: number,
  y: number,
  ownerModId: string = MAP_OWNER_MOD_ID,
  explicitId?: string,
): EntityState {
  const def = getWeaponDef(kind);
  const bounds = getWorldClampBounds(world);
  const id = explicitId ?? `stage_item_${world.nextMapEntitySeq++}`;
  return {
    id,
    ownerModId,
    kind: `item_${kind}`,
    x: clamp(x, bounds.left, bounds.right),
    y: clamp(y, bounds.top, bounds.bottom),
    vx: 0,
    vy: 30,
    radius: STAGE_ITEM_ENTITY_RADIUS,
    solid: false,
    bounciness: 0.35,
    color: def.color,
    emoji: def.emoji,
    ttl: def.ttlSec,
    tag: kind,
    pickupKind: kind,
    static: false,
    persistent: false,
    gravityScale: 0.75,
  };
}

/**
 * Periodically drops dynamic stage items onto random intact platforms every `8..12s`
 * (capped at `STAGE_ITEM_MAX_ACTIVE = 6`).
 */
export function stepStageItemSpawner(world: WorldState): void {
  if (world.phase !== 'ROUND_ACTIVE' && world.phase !== 'LOBBY_WARMUP') {
    return;
  }
  if (world.arena.itemSpawnTimer > DT) {
    if (hasLandablePlatform(world)) {
      world.arena.itemSpawnTimer -= DT;
    }
    return;
  }

  const landable = getLandablePlatforms(world);
  if (landable.length === 0) {
    return;
  }

  world.arena.itemSpawnTimer = Math.max(0, world.arena.itemSpawnTimer - DT);
  if (world.arena.itemSpawnTimer > 0) {
    return;
  }

  // Schedule next spawn deterministically via mapRng
  world.arena.itemSpawnTimer =
    STAGE_ITEM_SPAWN_MIN_SEC +
    world.mapRng() * (STAGE_ITEM_SPAWN_MAX_SEC - STAGE_ITEM_SPAWN_MIN_SEC);

  let activeItemCount = 0;
  for (let i = 0; i < world.entities.length; i++) {
    if (world.entities[i]?.pickupKind !== undefined) {
      activeItemCount++;
    }
  }
  if (activeItemCount >= STAGE_ITEM_MAX_ACTIVE || world.entities.length >= MAX_ENTITIES_PER_ROOM) {
    return;
  }

  const platIdx = Math.floor(world.mapRng() * landable.length) % landable.length;
  const plat = landable[platIdx]!;
  const xSpan = Math.max(0, plat.w * 0.38);
  const spawnX = plat.x + (world.mapRng() * 2 - 1) * xSpan;
  const spawnY = getPlatformSurfaceYAtX(plat, spawnX) - 90;
  const kind: MapPickupKind = pickWeightedWeaponKind(world.mapRng());

  const item = createStageItemEntity(world, kind, spawnX, spawnY, MAP_OWNER_MOD_ID);
  world.entities.push(item);
  world.events.push({
    k: 'fx',
    preset: 'stars',
    x: item.x,
    y: item.y,
    color: item.color,
    count: 6,
  });
}
