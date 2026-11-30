import {
  TERMINAL_SPEED,
  WALL_SLAM_BASE_DAMAGE,
  WALL_SLAM_DESTRUCT_SPEED,
  clamp,
  clampVector2D,
} from '@monkeys-law/shared';
import type { TickPhysicsEvents } from '../combat.js';
import { BELT_MELEE_Z_TOLERANCE, isWithinZLane } from '../pve/beltScroll.js';
import {
  findPlayer,
  getWorldClampBounds,
  isOwnerHostileToVictim,
  type WorldState,
} from '../world.js';
import { stepEntityVsTerrainAndProps } from './entityDestruction.js';
import { flushBlastPulses } from './meleeAndExplosions.js';
import { damageProp, processPropDetonationQueue } from './propDamage.js';
import { stepPropKinematicsAndHazards } from './propKinematics.js';
import { stepPropRespawner } from './propRespawner.js';
import type { PendingDetonation } from './propShatter.js';

function stepPlayerVsPropCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  detonationQueue: PendingDetonation[],
  detonatedIds: Set<string>,
): void {
  const bounds = getWorldClampBounds(world);
  // Snapshot players because shattering a crystal prop via wall-slam can synchronously splice
  // defeated PvE enemies out of `world.players` (`finalizePveEnemyDefeat`).
  const playersSnap = world.players.slice();
  for (let pi = 0; pi < playersSnap.length; pi++) {
    const p = playersSnap[pi];
    if (!p || p.lifecycle !== 'ALIVE' || !world.players.includes(p)) {
      continue;
    }
    const speed = Math.hypot(p.vx, p.vy);
    for (let j = world.arena.props.length - 1; j >= 0; j--) {
      if (p.lifecycle !== 'ALIVE' || !world.players.includes(p)) {
        break;
      }
      const prop = world.arena.props[j];
      if (!prop || detonatedIds.has(prop.id)) {
        continue;
      }
      // Chapter gates already resolve against their full road footprint in locomotion.
      if (prop.kind === 'castle_gate' && world.pve?.stageStyle === 'belt_scroll') continue;
      if (!isWithinZLane(world, p.z, prop.z, BELT_MELEE_Z_TOLERANCE)) {
        continue;
      }
      const left = prop.x - prop.w * 0.5;
      const right = prop.x + prop.w * 0.5;
      const top = prop.y - prop.h * 0.5;
      const bottom = prop.y + prop.h * 0.5;
      // The belt pillar cap is resolved together with the other vertical supports.
      if (world.arena.beltPlane && prop.kind === 'pillar' && p.y <= top) continue;
      const closestX = clamp(p.x, left, right);
      const closestY = clamp(p.y, top, bottom);
      const dx = p.x - closestX;
      const dy = p.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq >= p.radius * p.radius) {
        continue;
      }

      // High-speed launched fighter wall-slamming a prop (>= WALL_SLAM_DESTRUCT_SPEED)
      if (p.hitstunTicks > 0 && speed >= WALL_SLAM_DESTRUCT_SPEED) {
        const slamDamage = Math.round(WALL_SLAM_BASE_DAMAGE * (speed / WALL_SLAM_DESTRUCT_SPEED));
        const slamAttackerTeam = p.lastHitBy ? p.lastHitTeam : p.team;
        const broken = damageProp(
          world,
          prop,
          slamDamage,
          p.vx * 0.65,
          Math.min(-160, p.vy * 0.45),
          p.lastHitBy ?? p.id,
          events,
          {
            detonationQueue,
            detonatedIds,
            ...(slamAttackerTeam !== undefined ? { attackerTeam: slamAttackerTeam } : {}),
          },
        );
        // If shattering this prop killed/spliced `p`, stop interacting with remaining props immediately
        if (p.lifecycle !== 'ALIVE' || !world.players.includes(p)) {
          break;
        }
        if (broken) {
          // Smashed right through the prop — retain 72% momentum!
          p.vx *= 0.72;
          p.vy *= 0.72;
          continue;
        }
      }

      // Solid cover resolution for Pillars & Castle Gates (blocks movement & rebounds launched fighters)
      if (prop.kind === 'pillar' || prop.kind === 'castle_gate') {
        const dist = Math.sqrt(distSq);
        const inside = dist < 1e-4;
        const nx = inside ? (p.x < prop.x ? -1 : 1) : dx / dist;
        const ny = inside ? 0 : dy / dist;
        const overlap = inside
          ? p.radius + Math.min(Math.abs(p.x - left), Math.abs(right - p.x))
          : p.radius - dist;
        p.x = clamp(p.x + nx * Math.min(overlap, p.radius * 1.5), bounds.left, bounds.right);
        p.y = clamp(p.y + ny * Math.min(overlap, p.radius * 1.5), bounds.top, bounds.bottom);

        if (ny < -0.6 && p.vy >= 0) {
          p.y = top - p.radius;
          p.vy = 0;
          p.grounded = true;
        } else {
          const velInto = p.vx * nx + p.vy * ny;
          if (velInto < 0) {
            const bounce = p.hitstunTicks > 0 ? 0.68 * p.mods.bounciness : 0.05;
            const nextV = clampVector2D(
              p.vx - (1 + bounce) * velInto * nx,
              p.vy - (1 + bounce) * velInto * ny,
              TERMINAL_SPEED,
            );
            p.vx = nextV.x;
            p.vy = nextV.y;
            if (p.hitstunTicks > 0 && -velInto > 240) {
              world.events.push(
                { k: 'sfx', id: 'bonk', x: closestX, y: closestY, pitch: 0.9 },
                { k: 'fx', preset: 'sparks', x: closestX, y: closestY, count: 3 },
              );
            }
          }
        }
      } else if (
        prop.kind === 'barrel' &&
        prop.state === 'ignited' &&
        Math.hypot(prop.vx, prop.vy) > 180
      ) {
        // Flying ignited barrel slamming into a hostile opponent detonates on contact!
        const igniter = prop.lastHitBy ? (findPlayer(world, prop.lastHitBy) ?? null) : null;
        if (prop.lastHitBy !== p.id && isOwnerHostileToVictim(igniter, prop.lastHitTeam, p)) {
          detonationQueue.push({
            prop,
            attackerId: prop.lastHitBy,
            ...(prop.lastHitTeam !== undefined ? { attackerTeam: prop.lastHitTeam } : {}),
          });
        }
      } else if (
        Math.abs(p.vx) > 60 &&
        prop.kind !== 'catapult' &&
        prop.kind !== 'treasure_chest'
      ) {
        // Gentle horizontal nudge when running past crates/barrels
        prop.vx = clamp(prop.vx + p.vx * 0.14, -260, 260);
      }
    }
  }
}

/**
 * Steps all interactive stage props (gravity, platform collisions, ignited barrel fuses,
 * player-vs-prop solid/wall-slam collisions, projectile-vs-prop/platform hits, solid Mod entity
 * impacts, lava/blast-zone cleanup, and periodic prop respawning).
 */
export function stepPropsAndCollisions(
  world: WorldState,
  events: TickPhysicsEvents,
  removedEntityIds: Set<string>,
): void {
  const detonationQueue: PendingDetonation[] = [];
  const detonatedIds = new Set<string>();

  // 1. Step prop kinematics, platform support, ignited fuses & lava/blast-zone culling
  stepPropKinematicsAndHazards(world, detonationQueue, detonatedIds);

  // 2. Player vs Prop collisions (solid Pillar cover + high-speed wall-slam destruction + barrel impact)
  stepPlayerVsPropCollisions(world, events, detonationQueue, detonatedIds);

  // 3. Projectiles, Beams/Columns & Solid Mod Entities vs Destructible Platforms & Stage Props
  stepEntityVsTerrainAndProps(world, events, removedEntityIds, detonationQueue, detonatedIds);

  // 4. Flush any bomb blasts triggered above & resolve all chained barrel detonations
  flushBlastPulses(world, events);
  if (detonationQueue.length > 0) {
    processPropDetonationQueue(world, events, detonationQueue, detonatedIds);
  }

  // 5. Periodic prop respawner onto intact stage anchors
  stepPropRespawner(world);
}
