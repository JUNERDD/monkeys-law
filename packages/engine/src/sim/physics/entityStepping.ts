import { DT, isWithinBeltPlatformDepth } from '@monkeys-law/shared';
import { detonateBombEntity, shatterSupplyCrateEntity, type TickPhysicsEvents } from '../combat.js';
import { getWorldClampBounds, type WorldState } from '../world.js';
import { advanceEntityMotion, crossedEntitySurfaceY } from './entityMotion.js';

export function stepDynamicEntities(
  world: WorldState,
  events: TickPhysicsEvents,
  removedEntityIds: Set<string>,
): void {
  const bounds = getWorldClampBounds(world);
  const modGravityYDelta = world.arena.gravityY - world.arena.baseGravityY;

  for (let i = world.entities.length - 1; i >= 0; i--) {
    const e = world.entities[i];
    if (!e || removedEntityIds.has(e.id)) {
      continue;
    }

    if (!e.persistent) {
      e.ttl -= DT;
      const keepForExpiryHandler =
        e.projectileKind === 'thrown_bomb' ||
        e.projectileKind === 'citrus_mortar' ||
        e.projectileKind === 'petal_bomb' ||
        e.projectileKind === 'catapult_boulder' ||
        e.projectileKind === 'goblin_bomb' ||
        e.projectileKind === 'supply_crate';
      if (e.ttl <= 0 && !keepForExpiryHandler) {
        world.entities.splice(i, 1);
        continue;
      }
    }

    if (e.static) {
      e.vx = 0;
      e.vy = 0;
      continue;
    }

    if (world.arena.beltPlane && e.projectileKind) {
      e.motionStartX = e.x;
      e.motionStartY = e.y;
    }
    const prevEntY = e.y;
    advanceEntityMotion(world, e, bounds, modGravityYDelta);

    // Platform collision for pickups, arcing projectiles, mines, meteors, mortars & supply crates
    if (
      e.pickupKind !== undefined ||
      e.lootKind !== undefined ||
      e.projectileKind === 'acid_lob' ||
      e.projectileKind === 'thrown_bomb' ||
      e.projectileKind === 'spring_mine_trap' ||
      e.projectileKind === 'citrus_mortar' ||
      e.projectileKind === 'arena_meteor' ||
      e.projectileKind === 'catapult_boulder' ||
      e.projectileKind === 'goblin_bomb' ||
      e.projectileKind === 'magic_bolt' ||
      e.projectileKind === 'supply_crate' ||
      e.projectileKind === 'thrown_weapon'
    ) {
      const depth = world.arena.beltPlane ? (e.z ?? 0) : undefined;
      for (let pi = 0; pi < world.arena.platforms.length; pi++) {
        const plat = world.arena.platforms[pi];
        if (!plat || !isWithinBeltPlatformDepth(plat, depth)) continue;
        const surfaceY = crossedEntitySurfaceY(plat, e, prevEntY);
        if (surfaceY !== undefined) {
          e.y = surfaceY - e.radius;
          if (
            e.projectileKind === 'arena_meteor' ||
            e.projectileKind === 'catapult_boulder' ||
            e.projectileKind === 'goblin_bomb'
          ) {
            detonateBombEntity(world, e, events, removedEntityIds, surfaceY);
            break;
          }
          if (e.projectileKind === 'citrus_mortar' && (e.armedTimer ?? 0) <= 0) {
            detonateBombEntity(world, e, events, removedEntityIds);
            break;
          }
          if (e.projectileKind === 'supply_crate') {
            shatterSupplyCrateEntity(world, e, removedEntityIds);
            break;
          }
          if (e.projectileKind === 'acid_lob' && (e.bouncesLeft ?? 0) > 0) {
            e.vy = -Math.max(260, Math.abs(e.vy) * e.bounciness);
            e.bouncesLeft = (e.bouncesLeft ?? 1) - 1;
            world.events.push({ k: 'sfx', id: 'boing', x: e.x, y: surfaceY, pitch: 1.4, vol: 0.6 });
          } else if (
            (e.projectileKind === 'thrown_bomb' || e.projectileKind === 'thrown_weapon') &&
            Math.abs(e.vy) > 160
          ) {
            e.vy = -Math.abs(e.vy) * e.bounciness;
            e.vx *= 0.8;
            world.events.push({ k: 'sfx', id: 'bonk', x: e.x, y: surfaceY, vol: 0.6 });
          } else {
            e.vy = 0;
            e.vx *= 0.72;
            e.x += plat.vx * DT;
            if (plat.kind === 'conveyor' && plat.conveyorSpeed) {
              e.x += plat.conveyorSpeed * DT;
            }
          }
          break;
        }
      }
    }

    // Cull pickups / projectiles that drop far past bottom blast zone
    if (
      (e.pickupKind !== undefined || e.lootKind !== undefined || e.projectileKind !== undefined) &&
      (e.y > world.arena.blastZone.bottom + 80 ||
        e.x < world.arena.blastZone.left - 80 ||
        e.x > world.arena.blastZone.right + 80)
    ) {
      removedEntityIds.add(e.id);
    }
  }
}

export function pruneRemovedEntities(world: WorldState, removedEntityIds: Set<string>): void {
  if (removedEntityIds.size === 0) {
    return;
  }
  for (let i = world.entities.length - 1; i >= 0; i--) {
    const ent = world.entities[i];
    if (ent && removedEntityIds.has(ent.id)) {
      world.entities.splice(i, 1);
    }
  }
}
