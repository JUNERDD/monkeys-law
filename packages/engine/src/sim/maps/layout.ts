import {
  PROP_RESPAWN_MAX_SEC,
  PROP_RESPAWN_MIN_SEC,
  R_BASE,
  STAGE_ITEM_SPAWN_MAX_SEC,
  STAGE_ITEM_SPAWN_MIN_SEC,
  getMapCatalogEntry,
  normalizeMapId,
} from '@monkeys-law/shared';
import type { MapId } from '@monkeys-law/shared';
import { createStagePlatforms, createStageProps, getStagePropAnchors } from '../stageLayouts.js';
import {
  MAP_OWNER_MOD_ID,
  recomputeAllModifiers,
  recomputePlayerModifiers,
  removeModFromRegistry,
  resetPlayerTransientCombatState,
  type WorldState,
} from '../world.js';
import { LAVA_LOW_Y } from './constants.js';
import { findSafeSpawnPoint } from './geometry.js';

/**
 * Populates multi-zone 4x side-view platforms, destructible props, blast zones, default gravity,
 * and lava hazard state for the selected stage (`world.arena.mapId` or optional `mapId` override).
 * Idempotent: clears any prior `'__map__'` entities, zones, and modifiers first.
 */
export function populateMapLayout(world: WorldState, mapId?: MapId | string): void {
  const targetMapId = normalizeMapId(mapId ?? world.arena.mapId);
  const catalogEntry = getMapCatalogEntry(targetMapId);
  const baseRadius =
    catalogEntry.sizeTier === 'standard'
      ? R_BASE
      : Math.round((catalogEntry.playableBounds.right - catalogEntry.playableBounds.left) * 0.5);

  world.arena.mapId = targetMapId;
  delete world.arena.beltPlane;
  world.arena.baseBlastZone = { ...catalogEntry.blastZone };
  world.arena.blastZone = { ...catalogEntry.blastZone };
  world.arena.playableBounds = { ...catalogEntry.playableBounds };
  world.arena.worldBounds = { ...catalogEntry.worldBounds };
  world.arena.spawnCorridorHalfWidth = catalogEntry.spawnCorridorHalfWidth;
  world.arena.baseRadius = baseRadius;
  world.arena.radius = baseRadius;
  world.arena.baseGravityY = catalogEntry.defaultGravityY;
  world.arena.lavaY = catalogEntry.hasLavaHazard ? LAVA_LOW_Y : null;
  world.arena.lavaPhaseSec = 0;
  world.arena.lavaWarnedThisCycle = false;
  world.arena.suddenDeath = false;
  world.arena.suddenDeathElapsedSec = 0;
  world.arena.itemSpawnTimer =
    STAGE_ITEM_SPAWN_MIN_SEC +
    world.mapRng() * (STAGE_ITEM_SPAWN_MAX_SEC - STAGE_ITEM_SPAWN_MIN_SEC);
  world.arena.propRespawnTimer =
    PROP_RESPAWN_MIN_SEC + world.mapRng() * (PROP_RESPAWN_MAX_SEC - PROP_RESPAWN_MIN_SEC);

  // Clean up prior map-owned resources so switching maps in LOBBY_WARMUP is clean
  for (let i = world.entities.length - 1; i >= 0; i--) {
    if (world.entities[i]?.ownerModId === MAP_OWNER_MOD_ID) {
      world.entities.splice(i, 1);
    }
  }
  for (let i = world.zones.length - 1; i >= 0; i--) {
    if (world.zones[i]?.ownerModId === MAP_OWNER_MOD_ID) {
      world.zones.splice(i, 1);
    }
  }
  removeModFromRegistry(world.modifiers, MAP_OWNER_MOD_ID);

  world.arena.platforms = createStagePlatforms(targetMapId);
  world.arena.propAnchors = getStagePropAnchors(targetMapId);
  world.arena.props = createStageProps(targetMapId);
  recomputeAllModifiers(world);
}

/**
 * Spawns all non-spectator combatants cleanly onto intact stage platforms,
 * resetting stocks, damage %, combat timers, and facing toward center.
 */
export function resetCombatantsOnStage(world: WorldState): void {
  const combatants = world.players.filter((p) => p.lifecycle !== 'SPECTATOR_QUEUED');
  const count = combatants.length;

  for (let i = 0; i < count; i++) {
    const p = combatants[i];
    if (!p) {
      continue;
    }
    resetPlayerTransientCombatState(p, {
      resetStocksTo: world.roundStocks,
      resetUltimateCharge: true,
    });
    recomputePlayerModifiers(world, p);
    const spawn = findSafeSpawnPoint(world, i, count, p.radius, 0);
    p.lifecycle = 'ALIVE';
    p.x = spawn.x;
    p.y = spawn.y;
    p.grounded = spawn.platformId !== null;
    p.standingPlatformId = spawn.platformId;
    p.facing = spawn.x > 0 ? -1 : 1;
    p.aimX = p.facing;
    p.aimY = 0;
    p.roundScoreDelta = 0;
    p.roundKoCount = 0;
  }
}

/**
 * Backward-compatible export alias for `resetCombatantsOnStage` (used by `dryRunVerifier` & tests).
 */
export function resetCombatantsInRing(world: WorldState): void {
  resetCombatantsOnStage(world);
}
