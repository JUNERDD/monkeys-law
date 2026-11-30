import {
  SOLID_OVERLAP_MAX_SEPARATION_PER_TICK,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
} from '@monkeys-law/shared';
import type { TickPhysicsEvents } from '../combat.js';
import { isBeltGateBetween } from '../pve/beltScroll.js';
import {
  ENGINE_OWNER_MOD_ID,
  MAP_OWNER_MOD_ID,
  getWorldClampBounds,
  type WorldState,
} from '../world.js';

export function stepEntityVsEntityCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  removedEntityIds: Set<string>,
): void {
  const bounds = getWorldClampBounds(world);
  const belt = world.arena.beltPlane;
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
      const dz = belt ? (b.z ?? 0) - (a.z ?? 0) : 0;
      const d = belt ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (d >= minDist || isBeltGateBetween(world, a.x, b.x)) {
        continue;
      }

      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      const nz = d > 1e-4 ? dz / d : 0;
      const overlap = minDist - d;
      const sep = Math.min(overlap, SOLID_OVERLAP_MAX_SEPARATION_PER_TICK);
      const sepA = a.static ? 0 : b.static ? sep : sep * 0.5;
      const sepB = b.static ? 0 : a.static ? sep : sep * 0.5;
      if (sepA > 0) {
        a.x = clamp(a.x - nx * sepA, bounds.left, bounds.right);
        a.y = clamp(a.y - ny * sepA, bounds.top, bounds.bottom);
        if (belt && nz !== 0) a.z = clamp((a.z ?? 0) - nz * sepA, belt.minZ, belt.maxZ);
      }
      if (sepB > 0) {
        b.x = clamp(b.x + nx * sepB, bounds.left, bounds.right);
        b.y = clamp(b.y + ny * sepB, bounds.top, bounds.bottom);
        if (belt && nz !== 0) b.z = clamp((b.z ?? 0) + nz * sepB, belt.minZ, belt.maxZ);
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
