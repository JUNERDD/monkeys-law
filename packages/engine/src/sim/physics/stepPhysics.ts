import {
  clampBeltGateX,
  clampBeltRoadX,
  findBeltPillarSupport,
  isWithinBeltPlatformDepth,
} from '@monkeys-law/shared';
import { stepArenaEvents } from '../arenaEvents.js';
import {
  createEmptyTickPhysicsEvents,
  resolveActiveAttackHitboxes,
  stepBlastZonesAndStocks,
  stepCombatProjectiles,
  stepLavaHazard,
  stepSuddenDeath,
  type TickPhysicsEvents,
} from '../combat.js';
import {
  flushBlastPulses,
  resolveMeleeDestruction,
  stepPropsAndCollisions,
} from '../destruction.js';
import { stepDynamicStageMechanics, stepStageItemSpawner } from '../maps.js';
import {
  pruneBrokenSketchConstructs,
  stepReflectiveInkWalls,
  stepSketchSimulation,
} from '../sketch.js';
import { findPlatform, isPveSquadHero, type WorldState } from '../world.js';
import { stepPlayerVsEntityCollisions, stepPlayerVsPlayerCollisions } from './bodyCollisions.js';
import { stepEntityVsEntityCollisions } from './entityBodyCollisions.js';
import { pruneRemovedEntities, stepDynamicEntities } from './entityStepping.js';
import { stepAlivePlayers } from './playerKinematics.js';
import { stepSpecialEngineZones, stepZoneTtls } from './zoneStepping.js';

export function stepPhysics(world: WorldState): TickPhysicsEvents {
  const events = createEmptyTickPhysicsEvents();
  const removedEntityIds = new Set<string>();
  const isChapterRoad = world.pve?.stageStyle === 'belt_scroll';
  const gateStartXs =
    isChapterRoad && world.arena.props.some((prop) => prop.kind === 'castle_gate')
      ? new Map<string, number>()
      : undefined;
  if (gateStartXs) {
    for (const player of world.players) gateStartXs.set(player.id, player.x);
  }

  // 1. Dynamic Stage Platforms, Ink Forge Lifecycle, Periodic Stage Items & Arena Events
  stepDynamicStageMechanics(world);
  stepSketchSimulation(world);
  stepStageItemSpawner(world);
  stepArenaEvents(world);

  // 2. Tick zone TTLs & remove expired non-persistent zones, then tick special engine zones
  stepZoneTtls(world);
  stepSpecialEngineZones(world, events);

  // 3. Step all ALIVE fighters
  const playerBounceMult = stepAlivePlayers(world, events, gateStartXs);

  // 4. Resolve Active Melee & Special Hitboxes (fighters + destructible terrain & props)
  resolveActiveAttackHitboxes(world, events);
  resolveMeleeDestruction(world, events);

  // 5. Entity TTL Decay, Gravity, Platform Landing/Bouncing & Zone Forces
  stepDynamicEntities(world, events, removedEntityIds);

  // 5.5. Curved Ink Barrier Reflection (after movement, before projectile/terrain collisions)
  stepReflectiveInkWalls(world, removedEntityIds);

  // 6. Combat Projectile / Bomb / Spring-Mine Resolution + Environmental Destruction & Props
  stepCombatProjectiles(world, events, removedEntityIds);
  flushBlastPulses(world, events);
  stepPropsAndCollisions(world, events, removedEntityIds);
  pruneBrokenSketchConstructs(world);

  // 7. Player-vs-Player Soft Separation & Dash/Fast Collision Events
  stepPlayerVsPlayerCollisions(world, events, playerBounceMult);

  // 8. Player-vs-Entity Collisions (Stage Item Pickups + Solid Mod Entities)
  stepPlayerVsEntityCollisions(world, events, playerBounceMult, removedEntityIds);

  // 9. Solid Entity-vs-Entity Collisions (overlap separation <= 12 u/tick)
  stepEntityVsEntityCollisions(world, events, removedEntityIds);

  // 10. Remove consumed pickups / detonated bombs / expired projectiles
  pruneRemovedEntities(world, removedEntityIds);

  // 11. Magma Foundry Lava Hazard
  stepLavaHazard(world, events);

  // Body and prop separation can move heroes again after locomotion.
  if (isChapterRoad) {
    for (const player of world.players) {
      if (player.lifecycle !== 'ALIVE') continue;
      if (isPveSquadHero(player)) clampBeltRoadX(player, world.arena.playableBounds);
      const gateStartX = gateStartXs?.get(player.id);
      if (gateStartX !== undefined) clampBeltGateX(player, gateStartX, world.arena.props);
      const supportId = player.standingPlatformId;
      if (!player.grounded || !supportId || supportId === 'belt_road_floor') continue;
      const platform = findPlatform(world, supportId);
      const canStand = platform
        ? platform.state !== 'broken' &&
          isWithinBeltPlatformDepth(platform, player.z) &&
          (platform.styleTag !== 'catwalk' ||
            Math.abs(player.x - platform.x) <= platform.w * 0.5 + player.radius * 0.45)
        : findBeltPillarSupport(player, player.y, world.arena.props)?.id === supportId;
      if (!canStand) {
        player.grounded = false;
        player.standingPlatformId = null;
      }
    }
  }

  return events;
}

/**
 * Delegates to Sudden Death & blast-zone tightening.
 */
export function stepEndgameShrink(world: WorldState, events?: TickPhysicsEvents): void {
  stepSuddenDeath(world, events);
}

/**
 * Delegates to 4-way blast-zone, Star-KO, stocks, and respawn resolution.
 */
export function stepFallAndKo(world: WorldState, events: TickPhysicsEvents): void {
  stepBlastZonesAndStocks(world, events);
}
