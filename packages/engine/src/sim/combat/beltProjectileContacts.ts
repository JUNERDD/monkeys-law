import { getBeltGateCenterX, getBeltGateEdgeX } from '@monkeys-law/shared';
import { damageProp } from '../destruction/propDamage.js';
import { BELT_MELEE_Z_TOLERANCE, isBeltGateBetween, isWithinZLane } from '../pve/beltScroll.js';
import {
  isOwnerHostileToVictim,
  type EntityState,
  type PlayerState,
  type PropState,
  type WorldState,
} from '../world.js';
import type { TickPhysicsEvents } from './combatTypes.js';
import { detonateBombEntity } from './explosivesAndBeams.js';

interface GateContact {
  readonly prop: PropState;
  readonly time: number;
  readonly edge: number;
  readonly direction: -1 | 1;
}

export function findBeltProjectileGateContact(
  world: WorldState,
  ent: EntityState,
): GateContact | null {
  const belt = world.arena.beltPlane;
  const start = ent.motionStartX;
  if (!belt || world.pve?.stageStyle !== 'belt_scroll' || start === undefined || ent.x === start)
    return null;
  const dx = ent.x - start;
  const direction = dx < 0 ? -1 : 1;
  const side = dx < 0 ? 1 : -1;
  const z = ent.z ?? 0;
  let bestTime = Infinity;
  let bestEdge = 0;
  let best: PropState | null = null;
  for (const prop of world.arena.props) {
    if (prop.kind !== 'castle_gate' || prop.hp <= 0) continue;
    if ((getBeltGateCenterX(prop, belt.minZ, z) - start) * direction < 0) continue;
    const edge = getBeltGateEdgeX(prop, belt.minZ, z, side) + side * ent.radius;
    const time = Math.max(0, (edge - start) / dx);
    if (time <= 1 && time < bestTime) {
      best = prop;
      bestTime = time;
      bestEdge = edge;
    }
  }
  return best ? { prop: best, time: bestTime, edge: bestEdge, direction } : null;
}

/** First intersection of the center's travel segment with an expanded circular hurtbox. */
export function beltProjectileTargetTime(ent: EntityState, target: PlayerState): number {
  const x0 = ent.motionStartX ?? ent.x;
  const y0 = ent.motionStartY ?? ent.y;
  const dx = ent.x - x0;
  const dy = ent.y - y0;
  const ox = target.x - x0;
  const oy = target.y - y0;
  const radius = ent.radius + target.radius;
  const distanceOutside = ox * ox + oy * oy - radius * radius;
  if (distanceOutside <= 0) return 0;
  const travelSquared = dx * dx + dy * dy;
  const approach = ox * dx + oy * dy;
  if (travelSquared === 0 || approach <= 0) return Infinity;
  const discriminant = approach * approach - travelSquared * distanceOutside;
  if (discriminant < 0) return Infinity;
  const time = (approach - Math.sqrt(discriminant)) / travelSquared;
  return time <= 1 ? time : Infinity;
}

export function findFirstBeltProjectileTarget(
  world: WorldState,
  ent: EntityState,
  owner: PlayerState | null,
  targets: readonly PlayerState[],
  before: number,
): { readonly target: PlayerState; readonly time: number } | null {
  let first: PlayerState | null = null;
  let bestTime = before;
  for (const target of targets) {
    if (
      target.lifecycle !== 'ALIVE' ||
      (ent.ownerPlayerId === target.id && !ent.reflected) ||
      !isOwnerHostileToVictim(owner, ent.ownerTeam, target) ||
      !isWithinZLane(world, ent.z, target.z, BELT_MELEE_Z_TOLERANCE)
    )
      continue;
    const time = beltProjectileTargetTime(ent, target);
    if (
      time >= bestTime ||
      isBeltGateBetween(world, { x: ent.motionStartX ?? ent.x, z: ent.z }, target)
    )
      continue;
    first = target;
    bestTime = time;
  }
  return first ? { target: first, time: bestTime } : null;
}

export function placeBeltProjectileAtContact(ent: EntityState, time: number): void {
  const startX = ent.motionStartX ?? ent.x;
  const startY = ent.motionStartY ?? ent.y;
  ent.x = startX + time * (ent.x - startX);
  ent.y = startY + time * (ent.y - startY);
}

export function isImpactBomb(kind: EntityState['projectileKind']): boolean {
  return (
    kind === 'thrown_bomb' ||
    kind === 'citrus_mortar' ||
    kind === 'arena_meteor' ||
    kind === 'catapult_boulder' ||
    kind === 'goblin_bomb'
  );
}

export function resolveBeltProjectileGateContact(
  world: WorldState,
  ent: EntityState,
  contact: GateContact,
  events: TickPhysicsEvents,
  removedIds: Set<string>,
): void {
  placeBeltProjectileAtContact(ent, contact.time);
  // Keep the splash/bounce outside even when the projectile started inside the wall.
  ent.x = contact.edge;
  if (isImpactBomb(ent.projectileKind)) {
    detonateBombEntity(world, ent, events, removedIds);
    return;
  }
  damageProp(
    world,
    contact.prop,
    Math.max(8, ent.damage ?? 10),
    0,
    0,
    ent.ownerPlayerId ?? null,
    events,
    ent.ownerTeam !== undefined ? { attackerTeam: ent.ownerTeam } : undefined,
  );
  if (ent.projectileKind === 'boomerang') {
    ent.returning = true;
    ent.outboundTimer = 0;
    ent.vx = -contact.direction * Math.abs(ent.vx);
  } else {
    removedIds.add(ent.id);
  }
}
