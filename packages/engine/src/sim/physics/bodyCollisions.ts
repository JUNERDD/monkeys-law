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
      if (world.arena.beltPlane && a.team === 'heroes' && b.team === 'heroes') continue;
      if (!isWithinZLane(world, a.z, b.z, BELT_MELEE_Z_TOLERANCE)) {
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (d >= minDist) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const overlap = minDist - d;
      const sep = Math.min(overlap * 0.45, SOLID_OVERLAP_MAX_SEPARATION_PER_TICK);
      // Primarily push apart horizontally in side-view so fighters don't boost each other vertically randomly
      a.x = clamp(a.x - nx * sep, bounds.left, bounds.right);
      b.x = clamp(b.x + nx * sep, bounds.left, bounds.right);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const relSpeed = Math.hypot(rvx, rvy);
      const velAlongNormal = rvx * nx + rvy * ny;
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
        e.phase === 'telegraph' ||
        !isWithinZLane(world, p.z, e.z, BELT_MELEE_Z_TOLERANCE)
      ) {
        continue;
      }
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy);
      const isPickupOrMount =
        e.pickupKind !== undefined || e.lootKind !== undefined || e.mountKind !== undefined;
      const reach = isPickupOrMount
        ? Math.max(p.radius + e.radius, STAGE_ITEM_PICKUP_RADIUS)
        : p.radius + e.radius;
      if (d >= reach) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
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
        p.y = clamp(p.y + ny * sepPlayer, bounds.top, bounds.bottom);
        if (!e.static) {
          e.x = clamp(e.x - nx * sepEntity, bounds.left, bounds.right);
          e.y = clamp(e.y - ny * sepEntity, bounds.top, bounds.bottom);
        }

        const rvx = p.vx - e.vx;
        const rvy = p.vy - e.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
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

export function stepEntityVsEntityCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  removedEntityIds: Set<string>,
): void {
  const bounds = getWorldClampBounds(world);
  for (let i = 0; i < world.entities.length; i++) {
    const a = world.entities[i];
    if (!a || !a.solid || removedEntityIds.has(a.id)) {
      continue;
    }
    for (let j = i + 1; j < world.entities.length; j++) {
      const b = world.entities[j];
      if (!b || !b.solid || removedEntityIds.has(b.id)) {
        continue;
      }
      if (a.static && b.static) {
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (d >= minDist) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const overlap = minDist - d;
      const sep = Math.min(overlap, SOLID_OVERLAP_MAX_SEPARATION_PER_TICK);
      const sepA = a.static ? 0 : b.static ? sep : sep * 0.5;
      const sepB = b.static ? 0 : a.static ? sep : sep * 0.5;
      if (sepA > 0) {
        a.x = clamp(a.x - nx * sepA, bounds.left, bounds.right);
        a.y = clamp(a.y - ny * sepA, bounds.top, bounds.bottom);
      }
      if (sepB > 0) {
        b.x = clamp(b.x + nx * sepB, bounds.left, bounds.right);
        b.y = clamp(b.y + ny * sepB, bounds.top, bounds.bottom);
      }

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const relSpeed = Math.hypot(rvx, rvy);
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal < 0) {
        const invMassA = a.static ? 0 : 1 / Math.max(0.25, a.radius * a.radius);
        const invMassB = b.static ? 0 : 1 / Math.max(0.25, b.radius * b.radius);
        const invSum = invMassA + invMassB;
        if (invSum > 0) {
          const restitution = Math.min(a.bounciness, b.bounciness);
          const impulse = (-(1 + restitution) * velAlongNormal) / invSum;
          if (!a.static) {
            const nextA = clampVector2D(
              a.vx - nx * impulse * invMassA,
              a.vy - ny * impulse * invMassA,
              TERMINAL_SPEED,
            );
            a.vx = nextA.x;
            a.vy = nextA.y;
          }
          if (!b.static) {
            const nextB = clampVector2D(
              b.vx + nx * impulse * invMassB,
              b.vy + ny * impulse * invMassB,
              TERMINAL_SPEED,
            );
            b.vx = nextB.x;
            b.vy = nextB.y;
          }
        }
      }

      if (
        a.ownerModId !== MAP_OWNER_MOD_ID &&
        a.ownerModId !== ENGINE_OWNER_MOD_ID &&
        b.ownerModId !== MAP_OWNER_MOD_ID &&
        b.ownerModId !== ENGINE_OWNER_MOD_ID
      ) {
        events.entityHitEvents.push({
          entityId: a.id,
          entityKind: a.kind,
          ownerModId: a.ownerModId,
          targetType: 'entity',
          targetId: b.id,
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          relSpeed,
        });
      }
    }
  }
}
