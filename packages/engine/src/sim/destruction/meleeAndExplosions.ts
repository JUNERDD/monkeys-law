import { clamp, getBeltGateEdgeX, type CombatantTeam } from '@monkeys-law/shared';
import { getActiveAttackHitbox, type TickPhysicsEvents } from '../combat.js';
import {
  BELT_AOE_Z_TOLERANCE,
  BELT_MELEE_Z_TOLERANCE,
  isBeltGateBetween,
  isWithinZLane,
} from '../pve/beltScroll.js';
import type { WorldState } from '../world.js';
import { damageProp, processPropDetonationQueue } from './propDamage.js';
import type { PendingDetonation } from './propShatter.js';
import { circleIntersectsAabb, damageDestructiblePlatform } from './terrainDestruction.js';

/**
 * Applies a radial blast (from bombs, Quake Slam, or Mod `applyRadialForce`) to all
 * intersecting destructible platforms and stage props.
 */
export function applyExplosionToTerrainAndProps(
  world: WorldState,
  cx: number,
  cy: number,
  radius: number,
  baseDamage: number,
  knockStrength: number,
  attackerId: string | null,
  events: TickPhysicsEvents,
  attackerTeam?: CombatantTeam,
  cz?: number,
): void {
  if (radius <= 0 || baseDamage <= 0) {
    return;
  }

  const queue: PendingDetonation[] = [];
  const detonatedIds = new Set<string>();

  for (let pi = 0; pi < world.arena.platforms.length; pi++) {
    const plat = world.arena.platforms[pi];
    if (!plat || plat.state === 'broken' || (!plat.destructible && plat.kind !== 'crumbling')) {
      continue;
    }
    if (!circleIntersectsAabb(cx, cy, radius, plat.x, plat.y, plat.w, plat.h)) {
      continue;
    }
    const closestX = clamp(cx, plat.x - plat.w * 0.5, plat.x + plat.w * 0.5);
    const closestY = clamp(cy, plat.y - plat.h * 0.5, plat.y + plat.h * 0.5);
    const dist = Math.hypot(cx - closestX, cy - closestY);
    const falloff = 1 - clamp(dist / radius, 0, 1) * 0.4;
    damageDestructiblePlatform(world, plat, Math.round(baseDamage * falloff), closestX, closestY);
  }

  const road = world.pve?.stageStyle === 'belt_scroll' ? world.arena.beltPlane : undefined;
  const snapshotProps = world.arena.props.slice();
  for (let i = 0; i < snapshotProps.length; i++) {
    const prop = snapshotProps[i];
    if (!prop || detonatedIds.has(prop.id)) {
      continue;
    }
    let propX = prop.x;
    let propWidth = prop.w;
    let propZ = prop.z;
    if (prop.kind === 'castle_gate' && road) {
      propZ = cz ?? prop.z ?? 0;
      const left = getBeltGateEdgeX(prop, road.minZ, propZ, -1);
      const right = getBeltGateEdgeX(prop, road.minZ, propZ, 1);
      propX = (left + right) * 0.5;
      propWidth = right - left;
    } else if (cz !== undefined && !isWithinZLane(world, cz, prop.z, BELT_AOE_Z_TOLERANCE)) {
      continue;
    }
    if (
      !circleIntersectsAabb(cx, cy, radius, propX, prop.y, propWidth, prop.h) ||
      isBeltGateBetween(world, { x: cx, z: cz ?? propZ }, { x: propX, z: propZ })
    ) {
      continue;
    }
    const dx = propX - cx;
    const dy = prop.y - cy;
    const d = Math.hypot(dx, dy);
    const nx = d > 1e-4 ? dx / d : 1;
    const ny = d > 1e-4 ? Math.min(-0.35, dy / d) : -0.8;
    const falloff = 1 - clamp(d / radius, 0, 1) * 0.35;
    damageProp(
      world,
      prop,
      Math.round(baseDamage * falloff),
      nx * knockStrength * falloff,
      ny * knockStrength * falloff,
      attackerId,
      events,
      {
        fromExplosion: true,
        detonationQueue: queue,
        detonatedIds,
        ...(attackerTeam !== undefined ? { attackerTeam } : {}),
      },
    );
  }

  if (queue.length > 0) {
    processPropDetonationQueue(world, events, queue, detonatedIds);
  }
}

/**
 * Checks all active melee/special attack hitboxes against destructible platforms
 * and interactive stage props (hitting each target cleanly once per swing via `attackHitTargets`).
 */
export function resolveMeleeDestruction(world: WorldState, events: TickPhysicsEvents): void {
  const queue: PendingDetonation[] = [];
  const detonatedIds = new Set<string>();

  const actors = world.players.slice();
  for (let i = 0; i < actors.length; i++) {
    const attacker = actors[i];
    if (!attacker || attacker.lifecycle !== 'ALIVE' || !world.players.includes(attacker)) {
      continue;
    }
    const hitbox = getActiveAttackHitbox(attacker);
    if (!hitbox) {
      continue;
    }

    const rad = (hitbox.angleDeg * Math.PI) / 180;
    const dirX = attacker.facing * Math.cos(rad);
    const dirY = Math.sin(rad);
    const terrainMult = hitbox.breaksTerrain ? 1.55 : 1;
    const swingDamage = Math.max(
      6,
      hitbox.damage * hitbox.chargeDamageMult * attacker.mods.damageDealtMult * terrainMult,
    );
    const swingKb = clamp(
      (hitbox.baseKb + 180) * hitbox.chargeLaunchMult * attacker.mods.damageDealtMult,
      240,
      920,
    );

    // 1. Destructible platforms (`breakable_floor`, `breakable_wall`, `crumbling`)
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (!plat || plat.state === 'broken' || (!plat.destructible && plat.kind !== 'crumbling')) {
        continue;
      }
      const hitKey = `plat:${plat.id}`;
      if (attacker.attackHitTargets.has(hitKey)) {
        continue;
      }
      if (
        !circleIntersectsAabb(hitbox.cx, hitbox.cy, hitbox.radius, plat.x, plat.y, plat.w, plat.h)
      ) {
        continue;
      }
      attacker.attackHitTargets.add(hitKey);
      const closestX = clamp(hitbox.cx, plat.x - plat.w * 0.5, plat.x + plat.w * 0.5);
      const closestY = clamp(hitbox.cy, plat.y - plat.h * 0.5, plat.y + plat.h * 0.5);
      damageDestructiblePlatform(world, plat, swingDamage, closestX, closestY);
    }

    // 2. Interactive stage props (`crate`, `barrel`, `pillar`, `crystal`)
    for (let pi = world.arena.props.length - 1; pi >= 0; pi--) {
      if (attacker.lifecycle !== 'ALIVE' || !world.players.includes(attacker)) {
        break;
      }
      const prop = world.arena.props[pi];
      if (!prop || detonatedIds.has(prop.id)) {
        continue;
      }
      if (!isWithinZLane(world, attacker.z, prop.z, BELT_MELEE_Z_TOLERANCE)) {
        continue;
      }
      const hitKey = `prop:${prop.id}`;
      if (attacker.attackHitTargets.has(hitKey)) {
        continue;
      }
      if (
        !circleIntersectsAabb(hitbox.cx, hitbox.cy, hitbox.radius, prop.x, prop.y, prop.w, prop.h)
      ) {
        continue;
      }
      attacker.attackHitTargets.add(hitKey);
      const knockVx = dirX * swingKb;
      const knockVy = Math.min(-150, dirY * swingKb);
      damageProp(world, prop, swingDamage, knockVx, knockVy, attacker.id, events, {
        detonationQueue: queue,
        detonatedIds,
      });
    }
  }

  if (queue.length > 0) {
    processPropDetonationQueue(world, events, queue, detonatedIds);
  }
}

/**
 * Applies any combat blast pulses queued during the tick (`quake_slam`, `thrown_bomb`)
 * onto destructible platforms and interactive stage props.
 */
export function flushBlastPulses(world: WorldState, events: TickPhysicsEvents): void {
  if (events.blastPulses.length === 0) {
    return;
  }
  const pulses = events.blastPulses.splice(0, events.blastPulses.length);
  for (let i = 0; i < pulses.length; i++) {
    const pulse = pulses[i];
    if (!pulse) {
      continue;
    }
    applyExplosionToTerrainAndProps(
      world,
      pulse.x,
      pulse.y,
      pulse.radius,
      pulse.damage,
      pulse.kb,
      pulse.attackerId,
      events,
      pulse.attackerTeam,
      pulse.z,
    );
  }
}
