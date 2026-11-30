import {
  DT,
  STAGE_ITEM_STATS,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  getWeaponDef,
  normalize2D,
} from '@monkeys-law/shared';
import { BELT_MELEE_Z_TOLERANCE, isBeltGateBetween, isWithinZLane } from '../pve/beltScroll.js';
import {
  findPlayer,
  isOwnerHostileToVictim,
  type EntityState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import type { TickPhysicsEvents } from './combatTypes.js';
import { detonateBombEntity } from './explosivesAndBeams.js';
import { applyCombatHit } from './hitResolution.js';
import { shatterSupplyCrateEntity } from './weaponGrants.js';

/**
 * Advances boomerang outbound deceleration -> return homing -> owner catch (+1 use).
 * Returns `true` if caught & removed.
 */
export function stepBoomerangFlight(
  world: WorldState,
  ent: EntityState,
  removedIds: Set<string>,
): boolean {
  const owner = ent.ownerPlayerId ? (findPlayer(world, ent.ownerPlayerId) ?? null) : null;
  if (!ent.returning) {
    ent.outboundTimer = Math.max(0, (ent.outboundTimer ?? 0) - DT);
    ent.vx *= Math.exp(-1.2 * DT);
    if (ent.outboundTimer <= 0) {
      ent.returning = true;
      ent.hitTargetIds?.clear();
    }
    return false;
  }
  if (!owner || owner.lifecycle !== 'ALIVE') {
    return false;
  }
  const dx = owner.x - ent.x;
  const dy = owner.y - ent.y;
  const belt = world.arena.beltPlane;
  const dz = belt ? owner.z - (ent.z ?? 0) : 0;
  const d = Math.hypot(dx, dy, dz);
  if (d <= owner.radius + ent.radius + 14 && !isBeltGateBetween(world, ent.x, owner.x)) {
    // Owner catches returning boomerang -> restore +1 use up to maxUses!
    const boomDef = getWeaponDef('boomerang');
    if (owner.heldItem === 'boomerang') {
      const cap = owner.heldItemMaxUses > 0 ? owner.heldItemMaxUses : boomDef.uses;
      owner.heldItemUses = Math.min(cap, owner.heldItemUses + 1);
      owner.heldItemMaxUses = cap;
    } else if (owner.heldItem === null) {
      owner.heldItem = 'boomerang';
      owner.heldItemUses = 1;
      owner.heldItemMaxUses = boomDef.uses;
    }
    world.events.push({
      k: 'sfx',
      id: 'pop',
      x: owner.x,
      y: owner.y + (belt ? owner.z : 0),
      pitch: 1.35,
    });
    removedIds.add(ent.id);
    return true;
  }
  if (belt) ent.z = (ent.z ?? 0) + clamp(dz, -360 * DT, 360 * DT);
  const dir = normalize2D(dx, dy);
  const targetSpeed = 740;
  const nextVel = clampVector2D(
    ent.vx + (dir.x * targetSpeed - ent.vx) * Math.min(1, DT * 9),
    ent.vy + (dir.y * targetSpeed - ent.vy) * Math.min(1, DT * 9),
    TERMINAL_SPEED,
  );
  ent.vx = nextVel.x;
  ent.vy = nextVel.y;
  return false;
}

export function isProximityProjectile(kind: EntityState['projectileKind']): boolean {
  return (
    kind === 'supply_crate' ||
    kind === 'spring_mine_trap' ||
    kind === 'petal_bomb' ||
    kind === 'vault_trap'
  );
}

/**
 * Handles deployed trap & supply crate contact against a single living target.
 * Returns `'break'` when the entity was consumed, `'continue'` when handled as a trap/crate
 * (even if no contact), or `'not_trap'` for ordinary flying projectiles.
 */
export function resolveTrapOrCrateTargetContact(
  world: WorldState,
  ent: EntityState,
  projOwner: PlayerState | null,
  target: PlayerState,
  events: TickPhysicsEvents,
  removedIds: Set<string>,
): 'break' | 'continue' | 'not_trap' {
  if (!isProximityProjectile(ent.projectileKind)) return 'not_trap';
  if (
    !isWithinZLane(world, ent.z, target.z, BELT_MELEE_Z_TOLERANCE) ||
    isBeltGateBetween(world, ent.x, target.x)
  ) {
    return 'continue';
  }
  const contactY = ent.y + (world.arena.beltPlane ? (ent.z ?? 0) : 0);
  if (ent.projectileKind === 'supply_crate') {
    if (world.pve !== null && (target.team === 'enemies' || target.team === 'neutral')) {
      return 'continue';
    }
    if (Math.hypot(target.x - ent.x, target.y - ent.y) <= ent.radius + target.radius) {
      shatterSupplyCrateEntity(world, ent, removedIds);
      return 'break';
    }
    return 'continue';
  }

  if (ent.projectileKind === 'spring_mine_trap') {
    if (
      (ent.armedTimer ?? 0) > 0 ||
      ent.ownerPlayerId === target.id ||
      !isOwnerHostileToVictim(projOwner, ent.ownerTeam, target)
    ) {
      return 'continue';
    }
    const stats = STAGE_ITEM_STATS.spring_mine;
    const d = Math.hypot(target.x - ent.x, target.y - ent.y);
    if (d <= stats.triggerRadius + target.radius * 0.5) {
      removedIds.add(ent.id);
      world.events.push(
        { k: 'sfx', id: 'boing', x: ent.x, y: contactY, pitch: 1.2 },
        { k: 'fx', preset: 'shockwave', x: ent.x, y: contactY, color: stats.color, count: 1 },
      );
      applyCombatHit(world, events, {
        attacker: projOwner,
        projectileEntity: ent,
        ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
        victim: target,
        damage: ent.damage ?? stats.damage,
        baseKb: ent.baseKb ?? stats.baseKb,
        kbScaling: ent.kbScaling ?? stats.kbScaling,
        dirX: (target.x - ent.x) * 0.02,
        dirY: -1,
        attackKind: 'spring_mine',
        isWeaponHit: true,
        isRemoteHazard: true,
      });
      return 'break';
    }
    return 'continue';
  }

  if (ent.projectileKind === 'petal_bomb') {
    if (
      ent.ownerPlayerId === target.id ||
      !isOwnerHostileToVictim(projOwner, ent.ownerTeam, target)
    ) {
      return 'continue';
    }
    if (Math.hypot(target.x - ent.x, target.y - ent.y) <= ent.radius + target.radius + 14) {
      detonateBombEntity(world, ent, events, removedIds);
      return 'break';
    }
    return 'continue';
  }

  if (ent.projectileKind === 'vault_trap') {
    if (
      (ent.armedTimer ?? 0) > 0 ||
      ent.ownerPlayerId === target.id ||
      !isOwnerHostileToVictim(projOwner, ent.ownerTeam, target)
    ) {
      return 'continue';
    }
    if (Math.hypot(target.x - ent.x, target.y - ent.y) <= ent.radius + target.radius) {
      removedIds.add(ent.id);
      const outcome = applyCombatHit(world, events, {
        attacker: projOwner,
        projectileEntity: ent,
        ...(ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : {}),
        victim: target,
        damage: ent.damage ?? 12,
        baseKb: ent.baseKb ?? 140,
        kbScaling: ent.kbScaling ?? 110,
        dirX: target.x >= ent.x ? 0.3 : -0.3,
        dirY: -0.4,
        attackKind: 'gilded_snare',
        isRemoteHazard: true,
      });
      if (outcome === 'hit') {
        target.hitstunTicks = Math.max(target.hitstunTicks, 22);
        target.actionDurationTicks = Math.max(target.actionDurationTicks, 22);
        target.vx *= 0.15;
        target.vy *= 0.15;
        world.events.push(
          { k: 'sfx', id: 'parry_clang', x: target.x, y: target.y, pitch: 1.45 },
          { k: 'fx', preset: 'stars', x: target.x, y: target.y, color: '#FFCA3A', count: 5 },
        );
      }
      return 'break';
    }
    return 'continue';
  }

  return 'not_trap';
}
