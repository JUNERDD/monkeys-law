import { clamp } from '@monkeys-law/shared';
import { detonateBombEntity, type TickPhysicsEvents } from '../combat.js';
import { BELT_AOE_Z_TOLERANCE, BELT_MELEE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import type { WorldState } from '../world.js';
import { damageProp } from './propDamage.js';
import type { PendingDetonation } from './propShatter.js';
import { circleIntersectsAabb, damageDestructiblePlatform } from './terrainDestruction.js';

/**
 * Resolves projectiles, piercing beams/columns, and fast solid Mod entities against
 * intact destructible platforms and interactive stage props.
 */
export function stepEntityVsTerrainAndProps(
  world: WorldState,
  events: TickPhysicsEvents,
  removedEntityIds: Set<string>,
  detonationQueue: PendingDetonation[],
  detonatedIds: Set<string>,
): void {
  for (let i = 0; i < world.entities.length; i++) {
    const ent = world.entities[i];
    if (
      !ent ||
      removedEntityIds.has(ent.id) ||
      ent.pickupKind !== undefined ||
      ent.lootKind !== undefined ||
      ent.mountKind !== undefined ||
      ent.phase === 'telegraph'
    ) {
      continue;
    }

    const isAreaShape =
      (ent.shape === 'beam' || ent.shape === 'column' || ent.shape === 'rect') &&
      ent.w !== undefined &&
      ent.h !== undefined;
    const isPiercingBeamOrCol =
      isAreaShape &&
      (ent.projectileKind === 'rail_beam' ||
        ent.projectileKind === 'solar_beam' ||
        ent.projectileKind === 'lightning_strike' ||
        ent.projectileKind === 'arena_geyser');

    const isPassiveTrap =
      ent.projectileKind === 'spring_mine_trap' ||
      ent.projectileKind === 'tesla_pylon' ||
      ent.projectileKind === 'petal_bomb' ||
      ent.projectileKind === 'vault_trap' ||
      ent.projectileKind === 'supply_crate';

    const isProjectile = ent.projectileKind !== undefined && !isPassiveTrap;
    const entSpeed = Math.hypot(ent.vx, ent.vy);
    const isHeavySolidModEntity = !isProjectile && ent.solid && !ent.static && entSpeed >= 220;

    if (!isProjectile && !isHeavySolidModEntity) {
      continue;
    }

    const intersectsRect = (ax: number, ay: number, aw: number, ah: number): boolean => {
      if (isAreaShape && ent.w !== undefined && ent.h !== undefined) {
        return (
          Math.abs(ent.x - ax) <= (ent.w + aw) * 0.5 && Math.abs(ent.y - ay) <= (ent.h + ah) * 0.5
        );
      }
      return circleIntersectsAabb(ent.x, ent.y, ent.radius, ax, ay, aw, ah);
    };

    // 3a. Check against intact destructible platforms (`breakable_wall`, `breakable_floor`, `crumbling`)
    let consumed = false;
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (!plat || plat.state === 'broken' || (!plat.destructible && plat.kind !== 'crumbling')) {
        continue;
      }
      if (!intersectsRect(plat.x, plat.y, plat.w, plat.h)) {
        continue;
      }

      if (isPiercingBeamOrCol) {
        const hitKey = `plat:${plat.id}`;
        if (ent.hitTargetIds?.has(hitKey)) {
          continue;
        }
        ent.hitTargetIds?.add(hitKey);
        const beamDmg = Math.max(14, ent.damage ?? 20);
        damageDestructiblePlatform(world, plat, beamDmg, plat.x, plat.y);
        continue;
      }

      if (
        ent.projectileKind === 'thrown_bomb' ||
        ent.projectileKind === 'citrus_mortar' ||
        ent.projectileKind === 'arena_meteor' ||
        ent.projectileKind === 'catapult_boulder' ||
        ent.projectileKind === 'goblin_bomb'
      ) {
        detonateBombEntity(world, ent, events, removedEntityIds);
        consumed = true;
        break;
      }

      if (isProjectile) {
        const projDmg = Math.max(8, ent.damage ?? 10);
        damageDestructiblePlatform(world, plat, projDmg, ent.x, ent.y);
        if (ent.projectileKind === 'acid_lob' && (ent.bouncesLeft ?? 0) > 0) {
          ent.bouncesLeft = (ent.bouncesLeft ?? 1) - 1;
          ent.vx = -ent.vx * 0.7;
          ent.vy = -Math.max(220, Math.abs(ent.vy) * 0.6);
        } else if (ent.projectileKind === 'boomerang') {
          ent.returning = true;
          ent.outboundTimer = 0;
        } else {
          removedEntityIds.add(ent.id);
          consumed = true;
        }
        break;
      }

      // Heavy solid Mod entity (e.g. Falling Anvil) colliding at speed >= 220
      const modImpactDmg = clamp(Math.round(entSpeed * 0.045), 12, 40);
      const res = damageDestructiblePlatform(world, plat, modImpactDmg, ent.x, ent.y);
      if (!res.broken) {
        ent.vx *= -0.45;
        ent.vy *= -0.45;
      } else {
        ent.vx *= 0.75;
        ent.vy *= 0.75;
      }
      break;
    }

    if (consumed) {
      continue;
    }

    // 3b. Check against interactive stage props (`pillar` blocks projectiles, `crate`/`barrel`/`crystal` take damage)
    for (let pi = world.arena.props.length - 1; pi >= 0; pi--) {
      const prop = world.arena.props[pi];
      if (!prop || detonatedIds.has(prop.id)) {
        continue;
      }
      if (
        prop.kind !== 'castle_gate' &&
        !isWithinZLane(
          world,
          ent.z,
          prop.z,
          isPiercingBeamOrCol ? BELT_AOE_Z_TOLERANCE : BELT_MELEE_Z_TOLERANCE,
        )
      ) {
        continue;
      }
      if (!intersectsRect(prop.x, prop.y, prop.w, prop.h)) {
        continue;
      }

      if (isPiercingBeamOrCol) {
        const hitKey = `prop:${prop.id}`;
        if (ent.hitTargetIds?.has(hitKey)) {
          continue;
        }
        ent.hitTargetIds?.add(hitKey);
        const beamDmg = Math.max(16, ent.damage ?? 20);
        const dirSign = ent.dirX ?? 1;
        damageProp(world, prop, beamDmg, dirSign * 340, -180, ent.ownerPlayerId ?? null, events, {
          detonationQueue,
          detonatedIds,
          ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
        });
        continue;
      }

      if (
        ent.projectileKind === 'thrown_bomb' ||
        ent.projectileKind === 'citrus_mortar' ||
        ent.projectileKind === 'arena_meteor' ||
        ent.projectileKind === 'catapult_boulder' ||
        ent.projectileKind === 'goblin_bomb'
      ) {
        detonateBombEntity(world, ent, events, removedEntityIds);
        break;
      }

      if (isProjectile) {
        const projDmg = Math.max(8, ent.damage ?? 10);
        const facingSign = ent.vx >= 0 ? 1 : -1;
        damageProp(
          world,
          prop,
          projDmg,
          facingSign * 260,
          -140,
          ent.ownerPlayerId ?? null,
          events,
          {
            detonationQueue,
            detonatedIds,
            ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
          },
        );
        if (ent.projectileKind === 'boomerang') {
          ent.returning = true;
          ent.outboundTimer = 0;
        } else {
          removedEntityIds.add(ent.id);
        }
        break;
      }

      // Solid Mod entity colliding with prop
      const modImpactDmg = clamp(Math.round(entSpeed * 0.045), 12, 36);
      damageProp(world, prop, modImpactDmg, ent.vx * 0.5, -140, null, events, {
        detonationQueue,
        detonatedIds,
      });
      ent.vx *= 0.55;
      ent.vy *= 0.55;
      break;
    }
  }
}
