import {
  HITSTOP_HEAVY_MS,
  PROP_STATS,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  type CombatantTeam,
} from '@monkeys-law/shared';
import { applyCombatHit, pushCoalescedShake, type TickPhysicsEvents } from '../combat.js';
import {
  BELT_AOE_Z_TOLERANCE,
  fireCatapultBoulder,
  isWithinZLane,
  onPvePropDamaged,
  onPvePropDestroyed,
  spawnPveLootEntity,
} from '../pve.js';
import { findPlayer, isOwnerHostileToVictim, type PropState, type WorldState } from '../world.js';
import {
  removePropFromArena,
  shatterCastleGate,
  shatterCrate,
  shatterCrystal,
  shatterPillar,
  shatterTreasureChest,
  type PendingDetonation,
} from './propShatter.js';
import {
  circleIntersectsAabb,
  damageDestructiblePlatform,
  materialCrackSfx,
  materialDebrisPreset,
} from './terrainDestruction.js';

/**
 * Processes an iterative queue of barrel detonations (immune to infinite chain recursion
 * via `detonatedIds`), blasting fighters, shattering destructible terrain, and chain-detonating
 * nearby barrels & props!
 */
export function processPropDetonationQueue(
  world: WorldState,
  events: TickPhysicsEvents,
  queue: PendingDetonation[],
  detonatedIds: Set<string>,
): void {
  const stats = PROP_STATS.barrel;

  while (queue.length > 0) {
    const next = queue.shift()!;
    const barrel = next.prop;
    if (detonatedIds.has(barrel.id)) {
      continue;
    }
    detonatedIds.add(barrel.id);
    removePropFromArena(world, barrel.id);

    const attackerId = next.attackerId ?? barrel.lastHitBy;
    const attacker = attackerId ? (findPlayer(world, attackerId) ?? null) : null;
    const attackerTeam = attacker?.team ?? next.attackerTeam ?? barrel.lastHitTeam;
    onPvePropDestroyed(world, barrel, attackerId, attackerTeam);
    if (world.pve?.stageStyle === 'belt_scroll') {
      spawnPveLootEntity(world, 'gold_coin', barrel.x, barrel.y - 8, barrel.z ?? 0);
    }

    const barrelY = barrel.y + (world.arena.beltPlane ? (barrel.z ?? 0) : 0);
    world.events.push(
      { k: 'sfx', id: 'bomb_explode', x: barrel.x, y: barrelY },
      { k: 'sfx', id: 'boom', x: barrel.x, y: barrelY, vol: 0.9 },
      { k: 'fx', preset: 'flame', x: barrel.x, y: barrelY, color: '#F97316', count: 7 },
      { k: 'fx', preset: 'ring', x: barrel.x, y: barrelY, color: '#FACC15', count: 1 },
      { k: 'fx', preset: 'debris_metal', x: barrel.x, y: barrelY, count: 6 },
      { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
    );
    pushCoalescedShake(world, 0.52, 220);

    // 1. Blast nearby alive hostile fighters (zero friendly-fire in PvE, even if igniter left!)
    const blastTargets = world.players.slice();
    for (let i = blastTargets.length - 1; i >= 0; i--) {
      const victim = blastTargets[i];
      if (!victim || victim.lifecycle !== 'ALIVE' || !world.players.includes(victim)) {
        continue;
      }
      if (!isOwnerHostileToVictim(attacker, attackerTeam, victim)) {
        continue;
      }
      if (!isWithinZLane(world, barrel.z, victim.z, BELT_AOE_Z_TOLERANCE)) {
        continue;
      }
      const dx = victim.x - barrel.x;
      const dy = victim.y - barrel.y;
      const d = Math.hypot(dx, dy);
      if (d > stats.blastRadius + victim.radius) {
        continue;
      }
      const nx = d > 1e-4 ? dx / d : victim.x >= barrel.x ? 1 : -1;
      const ny = d > 1e-4 ? Math.min(-0.38, dy / d) : -0.9;
      const falloff = 1 - clamp(d / (stats.blastRadius + victim.radius), 0, 1) * 0.35;
      applyCombatHit(world, events, {
        attacker,
        ...(attackerTeam !== undefined ? { attackerTeam } : {}),
        victim,
        damage: stats.blastDamage * falloff,
        baseKb: stats.blastKb * 0.65 * falloff,
        kbScaling: 460 * falloff,
        dirX: nx,
        dirY: ny,
        attackKind: 'barrel_explode',
        isRemoteHazard: true,
      });
    }

    // 2. Damage / shatter nearby destructible platforms
    for (let pi = 0; pi < world.arena.platforms.length; pi++) {
      const plat = world.arena.platforms[pi];
      if (!plat || plat.state === 'broken') {
        continue;
      }
      if (!plat.destructible && plat.kind !== 'crumbling') {
        continue;
      }
      if (
        !circleIntersectsAabb(barrel.x, barrel.y, stats.blastRadius, plat.x, plat.y, plat.w, plat.h)
      ) {
        continue;
      }
      const closestX = clamp(barrel.x, plat.x - plat.w * 0.5, plat.x + plat.w * 0.5);
      const closestY = clamp(barrel.y, plat.y - plat.h * 0.5, plat.y + plat.h * 0.5);
      const dist = Math.hypot(barrel.x - closestX, barrel.y - closestY);
      const falloff = 1 - clamp(dist / stats.blastRadius, 0, 1) * 0.35;
      damageDestructiblePlatform(world, plat, Math.round(48 * falloff), closestX, closestY);
    }

    // 3. Chain-detonate nearby barrels & damage other nearby props
    const snapshotProps = world.arena.props.slice();
    for (let i = 0; i < snapshotProps.length; i++) {
      const other = snapshotProps[i];
      if (
        !other ||
        detonatedIds.has(other.id) ||
        !isWithinZLane(world, barrel.z, other.z, BELT_AOE_Z_TOLERANCE)
      ) {
        continue;
      }
      if (
        !circleIntersectsAabb(
          barrel.x,
          barrel.y,
          stats.blastRadius,
          other.x,
          other.y,
          other.w,
          other.h,
        )
      ) {
        continue;
      }
      const dx = other.x - barrel.x;
      const dy = other.y - barrel.y;
      const d = Math.hypot(dx, dy);
      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? Math.min(-0.35, dy / d) : -0.8;
      const falloff = 1 - clamp(d / stats.blastRadius, 0, 1) * 0.35;

      damageProp(
        world,
        other,
        Math.round(36 * falloff),
        nx * 420 * falloff,
        ny * 420 * falloff,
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
  }
}

export interface DamagePropOptions {
  readonly fromExplosion?: boolean;
  readonly detonationQueue?: PendingDetonation[];
  readonly detonatedIds?: Set<string>;
  readonly attackerTeam?: CombatantTeam;
}

/**
 * Applies damage & knockback velocity to a destructible stage prop (`crate`, `barrel`, `pillar`, `crystal`).
 * Returns `true` if the prop was shattered or detonated on this hit.
 */
export function damageProp(
  world: WorldState,
  prop: PropState,
  damage: number,
  knockVx: number,
  knockVy: number,
  attackerId: string | null,
  events: TickPhysicsEvents,
  options: DamagePropOptions = {},
): boolean {
  if (damage <= 0) {
    return false;
  }

  const localQueue = options.detonationQueue ?? [];
  const localDetonated = options.detonatedIds ?? new Set<string>();
  const ownsQueue = options.detonationQueue === undefined;

  if (localDetonated.has(prop.id)) {
    return false;
  }

  const liveAttacker = attackerId ? findPlayer(world, attackerId) : undefined;
  const resolvedAttackerTeam = liveAttacker?.team ?? options.attackerTeam;

  // PvE enemies cannot purge their own corrupted objective crystals; only heroes can interact with Easter egg shrines!
  if (prop.corrupted && resolvedAttackerTeam === 'enemies') {
    return false;
  }
  if (world.pve !== null && prop.anchorId?.startsWith('egg_')) {
    if (resolvedAttackerTeam !== 'heroes') {
      return false;
    }
  }

  if (attackerId) {
    prop.lastHitBy = attackerId;
  }
  if (resolvedAttackerTeam !== undefined) {
    prop.lastHitTeam = resolvedAttackerTeam;
  }

  // Hero hitting a friendly siege catapult launches an explosive boulder down-lane!
  if (prop.kind === 'catapult' && resolvedAttackerTeam === 'heroes' && !options.fromExplosion) {
    fireCatapultBoulder(world, prop, attackerId, resolvedAttackerTeam);
    return false;
  }

  // Apply knockback velocity to movable props (barrels, crates, crystals, chests — static structures stay anchored)
  const isAnchored =
    prop.kind === 'pillar' || prop.kind === 'castle_gate' || prop.kind === 'catapult';
  if (!isAnchored && (knockVx !== 0 || knockVy !== 0)) {
    const nextVel = clampVector2D(prop.vx + knockVx, prop.vy + knockVy, TERMINAL_SPEED);
    prop.vx = nextVel.x;
    prop.vy = nextVel.y;
    if (prop.vy < -20 || Math.abs(prop.vx) > 40) {
      prop.grounded = false;
      prop.standingPlatformId = null;
    }
  }

  let effectiveDamage = damage;
  if (prop.kind === 'castle_gate' && liveAttacker) {
    if (liveAttacker.titanTicks > 0) {
      // TITAN MODE smashes castle gates in 2 heavy hits!
      effectiveDamage = Math.max(effectiveDamage, Math.ceil(prop.maxHp * 0.55));
    } else if (liveAttacker.mountKind === 'ram_beetle') {
      effectiveDamage = Math.round(effectiveDamage * 2.2);
    }
  }
  prop.hp = Math.max(0, prop.hp - effectiveDamage);

  // Barrel special rules: explosion OR lethal hit -> immediate detonation; non-lethal -> ignite fuse!
  if (prop.kind === 'barrel') {
    if (options.fromExplosion || prop.hp <= 0) {
      const detTeam = resolvedAttackerTeam ?? prop.lastHitTeam;
      localQueue.push({
        prop,
        attackerId,
        ...(detTeam !== undefined ? { attackerTeam: detTeam } : {}),
      });
      if (ownsQueue) {
        processPropDetonationQueue(world, events, localQueue, localDetonated);
      }
      return true;
    }
    const wasIgnited = prop.state === 'ignited';
    prop.state = 'ignited';
    if (!wasIgnited || prop.fuseTicks <= 0) {
      prop.fuseTicks = PROP_STATS.barrel.fuseTicks;
    }
    const propY = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
    world.events.push(
      { k: 'sfx', id: 'barrel_ignite', x: prop.x, y: propY },
      { k: 'fx', preset: 'flame', x: prop.x, y: propY - prop.h * 0.4, color: '#F97316', count: 3 },
    );
    onPvePropDamaged(world, prop, attackerId, resolvedAttackerTeam);
    return false;
  }

  // Crate / Treasure Chest / Castle Gate / Pillar / Catapult / Crystal shatter on 0 HP
  if (prop.hp <= 0) {
    if (prop.kind === 'crate') {
      shatterCrate(world, prop, attackerId, resolvedAttackerTeam);
    } else if (prop.kind === 'treasure_chest') {
      shatterTreasureChest(world, prop, attackerId, resolvedAttackerTeam);
    } else if (prop.kind === 'castle_gate') {
      shatterCastleGate(world, prop, attackerId, resolvedAttackerTeam);
    } else if (prop.kind === 'pillar' || prop.kind === 'catapult') {
      shatterPillar(world, prop, attackerId, resolvedAttackerTeam);
    } else {
      shatterCrystal(world, prop, attackerId, events, resolvedAttackerTeam);
    }
    return true;
  }

  // Non-lethal crack threshold
  const crackRatio = prop.kind === 'crate' ? 0.5 : 0.55;
  if (prop.hp <= prop.maxHp * crackRatio && prop.state === 'intact') {
    prop.state = 'cracked';
  }
  const mat = PROP_STATS[prop.kind].material;
  const propY = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: materialCrackSfx(mat), x: prop.x, y: propY, vol: 0.75 },
    { k: 'fx', preset: materialDebrisPreset(mat), x: prop.x, y: propY, count: 3 },
  );
  onPvePropDamaged(world, prop, attackerId, resolvedAttackerTeam);
  return false;
}
