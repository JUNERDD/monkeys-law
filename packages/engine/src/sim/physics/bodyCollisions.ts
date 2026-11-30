import {
  PLAYER_BASE_BOUNCINESS,
  SOLID_OVERLAP_MAX_SEPARATION_PER_TICK,
  STAGE_ITEM_PICKUP_RADIUS,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
} from '@monkeys-law/shared';
import { collectStageItem, type TickPhysicsEvents } from '../combat.js';
import {
  BELT_MELEE_Z_TOLERANCE,
  collectPveLootEntity,
  isWithinZLane,
  mountPveMountEntity,
} from '../pve.js';
import { isBeltGateBetween } from '../pve/beltScroll.js';
import {
  ENGINE_OWNER_MOD_ID,
  MAP_OWNER_MOD_ID,
  areHostileCombatants,
  getWorldClampBounds,
  type WorldState,
} from '../world.js';

export function stepPlayerVsPlayerCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  playerBounceMult: Map<string, number>,
): void {
  const bounds = getWorldClampBounds(world);
  const belt = world.arena.beltPlane;
  for (let i = 0; i < world.players.length; i++) {
    const a = world.players[i];
    if (!a || a.lifecycle !== 'ALIVE') {
      continue;
    }
    for (let j = i + 1; j < world.players.length; j++) {
      const b = world.players[j];
      if (!b || b.lifecycle !== 'ALIVE') {
        continue;
      }
      // Co-op partners can cross paths in the same lane, including a returning scout.
      if (belt && a.team === 'heroes' && b.team === 'heroes') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = belt ? b.z - a.z : 0;
      const d = belt ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (d >= minDist || isBeltGateBetween(world, a.x, b.x)) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const nz = d > 1e-4 ? dz / d : 0;
      const overlap = minDist - d;
      const sep = Math.min(overlap * 0.45, SOLID_OVERLAP_MAX_SEPARATION_PER_TICK);
      // Primarily push apart horizontally in side-view so fighters don't boost each other vertically randomly
      a.x = clamp(a.x - nx * sep, bounds.left, bounds.right);
      b.x = clamp(b.x + nx * sep, bounds.left, bounds.right);
      if (belt) {
        a.z = clamp(a.z - nz * sep, belt.minZ, belt.maxZ);
        b.z = clamp(b.z + nz * sep, belt.minZ, belt.maxZ);
      }

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const rvz = belt ? b.vz - a.vz : 0;
      const relSpeed = belt ? Math.hypot(rvx, rvy, rvz) : Math.hypot(rvx, rvy);
      const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;
      const aDashing = a.dashTimer > 0;
      const bDashing = b.dashTimer > 0;

      if (areHostileCombatants(a, b) && (velAlongNormal < -25 || aDashing || bDashing)) {
        const zoneBounce = Math.max(
          playerBounceMult.get(a.id) ?? 1,
          playerBounceMult.get(b.id) ?? 1,
        );
        const restitution =
          PLAYER_BASE_BOUNCINESS *
          0.45 *
          Math.sqrt(a.mods.bounciness * b.mods.bounciness) *
          zoneBounce;
        const approach = Math.min(velAlongNormal, -40);
        const impulse = -(1 + restitution) * approach * 0.45;
        const nextVelA = clampVector2D(
          a.vx - nx * impulse * a.mods.knockbackTakenMult,
          a.vy,
          TERMINAL_SPEED,
        );
        const nextVelB = clampVector2D(
          b.vx + nx * impulse * b.mods.knockbackTakenMult,
          b.vy,
          TERMINAL_SPEED,
        );
        a.vx = nextVelA.x;
        a.vy = nextVelA.y;
        b.vx = nextVelB.x;
        b.vy = nextVelB.y;
        if (belt) {
          a.vz = clamp(
            a.vz - nz * impulse * a.mods.knockbackTakenMult,
            -TERMINAL_SPEED,
            TERMINAL_SPEED,
          );
          b.vz = clamp(
            b.vz + nz * impulse * b.mods.knockbackTakenMult,
            -TERMINAL_SPEED,
            TERMINAL_SPEED,
          );
        }

        events.collideEvents.push({
          playerAId: a.id,
          playerBId: b.id,
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          relSpeed,
          wasDash: aDashing || bDashing,
        });
      }
    }
  }
}

export function stepPlayerVsEntityCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  playerBounceMult: Map<string, number>,
  removedEntityIds: Set<string>,
): void {
  const bounds = getWorldClampBounds(world);
  const belt = world.arena.beltPlane;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE') {
      continue;
    }
    for (let j = 0; j < world.entities.length; j++) {
      const e = world.entities[j];
      if (
        !e ||
        removedEntityIds.has(e.id) ||
        e.projectileKind !== undefined ||
        e.phase === 'telegraph'
      ) {
        continue;
      }
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const isPickupOrMount =
        e.pickupKind !== undefined || e.lootKind !== undefined || e.mountKind !== undefined;
      if (isPickupOrMount && !isWithinZLane(world, p.z, e.z, BELT_MELEE_Z_TOLERANCE)) {
        continue;
      }
      const dz = belt && !isPickupOrMount ? p.z - (e.z ?? 0) : 0;
      const d = belt && !isPickupOrMount ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dy);
      const reach = isPickupOrMount
        ? Math.max(p.radius + e.radius, STAGE_ITEM_PICKUP_RADIUS)
        : p.radius + e.radius;
      if (d >= reach || isBeltGateBetween(world, p.x, e.x)) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const nz = d > 1e-4 ? dz / d : 0;
      const relSpeed = Math.hypot(p.vx - e.vx, p.vy - e.vy);

      if (e.lootKind !== undefined) {
        collectPveLootEntity(world, p, e, removedEntityIds);
        continue;
      }
      if (e.mountKind !== undefined) {
        mountPveMountEntity(world, p, e, removedEntityIds);
        continue;
      }

      if (e.pickupKind !== undefined) {
        if (world.pve !== null && (p.team === 'enemies' || p.team === 'neutral')) {
          continue;
        }
        collectStageItem(world, p, e, removedEntityIds);
        if (e.ownerModId !== MAP_OWNER_MOD_ID && e.ownerModId !== ENGINE_OWNER_MOD_ID) {
          events.entityHitEvents.push({
            entityId: e.id,
            entityKind: e.kind,
            ownerModId: e.ownerModId,
            targetType: 'player',
            targetId: p.id,
            x: e.x + nx * e.radius,
            y: e.y + ny * e.radius,
            relSpeed,
          });
        }
        continue;
      }

      if (e.solid) {
        const overlap = p.radius + e.radius - d;
        const sep = Math.min(overlap, SOLID_OVERLAP_MAX_SEPARATION_PER_TICK);
        const sepPlayer = e.static ? sep : sep * 0.65;
        const sepEntity = e.static ? 0 : sep * 0.35;
        p.x = clamp(p.x + nx * sepPlayer, bounds.left, bounds.right);
        if (!belt || !p.grounded) p.y = clamp(p.y + ny * sepPlayer, bounds.top, bounds.bottom);
        if (belt) p.z = clamp(p.z + nz * sepPlayer, belt.minZ, belt.maxZ);
        if (!e.static) {
          e.x = clamp(e.x - nx * sepEntity, bounds.left, bounds.right);
          e.y = clamp(e.y - ny * sepEntity, bounds.top, bounds.bottom);
          if (belt && nz !== 0) e.z = clamp((e.z ?? 0) - nz * sepEntity, belt.minZ, belt.maxZ);
        }

        const rvx = p.vx - e.vx;
        const rvy = p.vy - e.vy;
        const velAlongNormal = rvx * nx + rvy * ny + (belt ? p.vz * nz : 0);
        if (velAlongNormal < 0) {
          const massP = Math.max(0.25, p.radius * p.radius);
          const massE = Math.max(0.25, e.radius * e.radius);
          const invMassP = 1 / massP;
          const invMassE = e.static ? 0 : 1 / massE;
          const zoneBounce = playerBounceMult.get(p.id) ?? 1;
          const restitution = e.bounciness * p.mods.bounciness * zoneBounce;
          const impulse = (-(1 + restitution) * velAlongNormal) / (invMassP + invMassE);

          const nextVelP = clampVector2D(
            p.vx + nx * impulse * invMassP * p.mods.knockbackTakenMult,
            p.vy + ny * impulse * invMassP * p.mods.knockbackTakenMult,
            TERMINAL_SPEED,
          );
          p.vx = nextVelP.x;
          p.vy = nextVelP.y;
          if (belt) p.vz = clamp(p.vz + nz * impulse * invMassP, -TERMINAL_SPEED, TERMINAL_SPEED);
          if (!e.static) {
            const nextVelE = clampVector2D(
              e.vx - nx * impulse * invMassE,
              e.vy - ny * impulse * invMassE,
              TERMINAL_SPEED,
            );
            e.vx = nextVelE.x;
            e.vy = nextVelE.y;
          }
        }
      }

      if (e.ownerModId !== MAP_OWNER_MOD_ID && e.ownerModId !== ENGINE_OWNER_MOD_ID) {
        events.entityHitEvents.push({
          entityId: e.id,
          entityKind: e.kind,
          ownerModId: e.ownerModId,
          targetType: 'player',
          targetId: p.id,
          x: e.x + nx * e.radius,
          y: e.y + ny * e.radius,
          relSpeed,
        });
      }
    }
  }
}
