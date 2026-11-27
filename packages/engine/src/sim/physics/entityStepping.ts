import { DT, TERMINAL_SPEED, clamp, clampVector2D, normalize2D } from '@monkeys-law/shared';
import { detonateBombEntity, shatterSupplyCrateEntity, type TickPhysicsEvents } from '../combat.js';
import { getPlatformSurfaceYAtX } from '../maps.js';
import { getWorldClampBounds, type WorldState } from '../world.js';
import { isCircleOverlappingZone } from './zoneStepping.js';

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

    const prevEntY = e.y;
    e.x = clamp(e.x + e.vx * DT, bounds.left, bounds.right);
    e.y = clamp(e.y + e.vy * DT, bounds.top, bounds.bottom);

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
      for (let pi = 0; pi < world.arena.platforms.length; pi++) {
        const plat = world.arena.platforms[pi];
        if (!plat || plat.state === 'broken' || plat.kind === 'bumper' || plat.kind === 'spring') {
          continue;
        }
        const left = plat.x - plat.w * 0.5;
        const right = plat.x + plat.w * 0.5;
        if (e.x < left - e.radius * 0.3 || e.x > right + e.radius * 0.3) {
          continue;
        }
        const surfaceY = getPlatformSurfaceYAtX(plat, e.x);
        if (e.vy >= 0 && prevEntY + e.radius <= surfaceY + 14 && e.y + e.radius >= surfaceY) {
          e.y = surfaceY - e.radius;
          if (
            e.projectileKind === 'arena_meteor' ||
            e.projectileKind === 'catapult_boulder' ||
            e.projectileKind === 'goblin_bomb'
          ) {
            detonateBombEntity(world, e, events, removedEntityIds);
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
