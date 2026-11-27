import {
  DAMAGE_PCT_MIN,
  MAX_ENTITIES_PER_ROOM,
  PROP_STATS,
  clamp,
  pickWeightedWeaponKind,
  type CombatantTeam,
  type MapPickupKind,
} from '@monkeys-law/shared';
import { applyCombatHit, pushCoalescedShake, type TickPhysicsEvents } from '../combat.js';
import { createStageItemEntity } from '../maps.js';
import { dropChestLoot, onPvePropDestroyed, spawnPveLootEntity } from '../pve.js';
import {
  MAP_OWNER_MOD_ID,
  findPlayer,
  isOwnerHostileToVictim,
  isPveSquadHero,
  type PropState,
  type WorldState,
} from '../world.js';

export interface PendingDetonation {
  readonly prop: PropState;
  readonly attackerId: string | null;
  readonly attackerTeam?: CombatantTeam;
}

export function removePropFromArena(world: WorldState, propId: string): boolean {
  for (let i = world.arena.props.length - 1; i >= 0; i--) {
    if (world.arena.props[i]?.id === propId) {
      world.arena.props.splice(i, 1);
      return true;
    }
  }
  return false;
}

export function shatterCrate(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  removePropFromArena(world, prop.id);
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'wood_shatter', x: prop.x, y: py },
    { k: 'fx', preset: 'debris_wood', x: prop.x, y: py, count: 6 },
  );

  // Guaranteed stage item pickup spawn on crate destruction (subject only to hard room entity cap)
  if (world.pve?.stageStyle === 'belt_scroll') {
    const lootKind = world.pveRng() < 0.3 ? 'food_apple' : 'gold_coin';
    spawnPveLootEntity(world, lootKind, prop.x, prop.y - 6, prop.z ?? 0);
  } else if (world.entities.length < MAX_ENTITIES_PER_ROOM) {
    const kind: MapPickupKind = pickWeightedWeaponKind(world.mapRng());
    const item = createStageItemEntity(world, kind, prop.x, prop.y - 6, MAP_OWNER_MOD_ID);
    item.vy = -180;
    world.entities.push(item);
    world.events.push({
      k: 'fx',
      preset: 'stars',
      x: item.x,
      y: item.y,
      color: item.color,
      count: 4,
    });
  }
  onPvePropDestroyed(world, prop, attackerId, attackerTeam ?? prop.lastHitTeam);
}

export function shatterTreasureChest(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  removePropFromArena(world, prop.id);
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'chest_smash_open', x: prop.x, y: py },
    { k: 'fx', preset: 'debris_wood', x: prop.x, y: py, count: 6 },
    { k: 'fx', preset: 'loot_fountain', x: prop.x, y: py - 10, color: '#FACC15', count: 7 },
  );
  pushCoalescedShake(world, 0.28, 130);
  dropChestLoot(world, prop);
  onPvePropDestroyed(world, prop, attackerId, attackerTeam ?? prop.lastHitTeam);
}

export function shatterCastleGate(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  removePropFromArena(world, prop.id);
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'stone_shatter', x: prop.x, y: py },
    { k: 'fx', preset: 'debris_stone', x: prop.x, y: py, count: 7 },
    { k: 'fx', preset: 'debris_wood', x: prop.x, y: py, count: 6 },
    {
      k: 'float',
      text: 'GATE BREACHED!',
      textZh: '城门轰碎！',
      x: prop.x,
      y: py - prop.h * 0.4,
      color: '#F59E0B',
    },
  );
  pushCoalescedShake(world, 0.5, 220);
  onPvePropDestroyed(world, prop, attackerId, attackerTeam ?? prop.lastHitTeam);
}

export function shatterPillar(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  attackerTeam?: CombatantTeam,
): void {
  removePropFromArena(world, prop.id);
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);
  world.events.push(
    { k: 'sfx', id: 'stone_shatter', x: prop.x, y: py },
    { k: 'fx', preset: 'debris_stone', x: prop.x, y: py, count: 7 },
    { k: 'fx', preset: 'smoke', x: prop.x, y: py, count: 3 },
  );
  pushCoalescedShake(world, 0.32, 140);
  onPvePropDestroyed(world, prop, attackerId, attackerTeam ?? prop.lastHitTeam);
}

export function shatterCrystal(
  world: WorldState,
  prop: PropState,
  attackerId: string | null,
  events: TickPhysicsEvents,
  attackerTeam?: CombatantTeam,
): void {
  removePropFromArena(world, prop.id);
  const stats = PROP_STATS.crystal;
  const breaker = attackerId ? (findPlayer(world, attackerId) ?? null) : null;
  const py = prop.y + (world.arena.beltPlane ? (prop.z ?? 0) : 0);

  world.events.push(
    { k: 'sfx', id: 'crystal_shatter', x: prop.x, y: py },
    { k: 'fx', preset: 'debris_glass', x: prop.x, y: py, color: stats.color, count: 7 },
    { k: 'fx', preset: 'star_burst', x: prop.x, y: py, color: stats.color, count: 5 },
    { k: 'fx', preset: 'lightning', x: prop.x, y: py, color: '#38BDF8', count: 4 },
  );
  pushCoalescedShake(world, 0.26, 120);

  // Heal the breaker (and nearby co-op hero teammates in PvE!)
  if (breaker && breaker.lifecycle === 'ALIVE') {
    const healMult = world.pve && isPveSquadHero(breaker) ? world.pve.relicBonuses.healingMult : 1;
    const healPct = Math.round(stats.healPct * healMult);
    if (breaker.team === 'heroes') {
      for (let i = 0; i < world.players.length; i++) {
        const ally = world.players[i];
        if (!ally || ally.lifecycle !== 'ALIVE' || ally.team !== 'heroes') {
          continue;
        }
        const inPulse =
          ally.id === breaker.id ||
          Math.hypot(ally.x - prop.x, ally.y - prop.y) <= stats.pulseRadius + ally.radius;
        if (!inPulse) {
          continue;
        }
        ally.damagePct = Math.max(DAMAGE_PCT_MIN, ally.damagePct - healPct);
        const ay = ally.y + (world.arena.beltPlane ? ally.z : 0);
        world.events.push(
          { k: 'fx', preset: 'hearts', x: ally.x, y: ay, color: '#34D399', count: 4 },
          {
            k: 'float',
            text: `-${healPct}% CRYSTAL!`,
            textZh: `-${healPct}% 水晶回复！`,
            x: ally.x,
            y: ay - ally.radius - 14,
            color: '#22D3EE',
          },
        );
      }
    } else {
      breaker.damagePct = Math.max(DAMAGE_PCT_MIN, breaker.damagePct - healPct);
      const by = breaker.y + (world.arena.beltPlane ? breaker.z : 0);
      world.events.push(
        { k: 'fx', preset: 'hearts', x: breaker.x, y: by, color: '#34D399', count: 5 },
        {
          k: 'float',
          text: `-${healPct}% CRYSTAL!`,
          textZh: `-${healPct}% 水晶回复！`,
          x: breaker.x,
          y: by - breaker.radius - 14,
          color: '#22D3EE',
        },
      );
    }
  }

  // Emit radial knockback pulse pushing nearby hostile opponents away (zero friendly-fire!)
  const breakerTeam = breaker?.team ?? attackerTeam ?? prop.lastHitTeam;
  const victims = world.players.slice();
  for (let i = victims.length - 1; i >= 0; i--) {
    const victim = victims[i];
    if (!victim || victim.lifecycle !== 'ALIVE' || !world.players.includes(victim)) {
      continue;
    }
    if (!isOwnerHostileToVictim(breaker, breakerTeam, victim)) {
      continue;
    }
    const dx = victim.x - prop.x;
    const dy = victim.y - prop.y;
    const d = Math.hypot(dx, dy);
    if (d > stats.pulseRadius + victim.radius) {
      continue;
    }
    const nx = d > 1e-4 ? dx / d : victim.x >= prop.x ? 1 : -1;
    const ny = d > 1e-4 ? Math.min(-0.35, dy / d) : -0.85;
    const falloff = 1 - clamp(d / (stats.pulseRadius + victim.radius), 0, 1) * 0.35;
    applyCombatHit(world, events, {
      attacker: breaker,
      ...(breakerTeam !== undefined ? { attackerTeam: breakerTeam } : {}),
      victim,
      damage: 6 * falloff,
      baseKb: stats.pulseKb * 0.72 * falloff,
      kbScaling: 320 * falloff,
      dirX: nx,
      dirY: ny,
      attackKind: 'crystal_shatter',
      isRemoteHazard: true,
    });
  }

  onPvePropDestroyed(world, prop, attackerId, breakerTeam);
}
