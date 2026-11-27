import { WORLD_COORD_MAX, WORLD_COORD_MIN } from '@monkeys-law/shared';
import type { BlastZone, CombatantTeam } from '@monkeys-law/shared';
import type { PlayerState } from './playerTypes.js';
import type { WorldState } from './worldTypes.js';

/**
 * Returns per-map world coordinate clamp bounds, bounded safely within global
 * `[WORLD_COORD_MIN, WORLD_COORD_MAX]`.
 */
export function getWorldClampBounds(world: WorldState): BlastZone {
  const wb = world.arena.worldBounds;
  return {
    left: Math.max(WORLD_COORD_MIN, wb.left),
    right: Math.min(WORLD_COORD_MAX, wb.right),
    top: Math.max(WORLD_COORD_MIN, wb.top),
    bottom: Math.min(WORLD_COORD_MAX, wb.bottom),
  };
}

/**
 * Canonical hostility predicate enforced across all melee, projectile, bomb,
 * crystal, barrel, zone, ultimate, counter, and bot AI sites (zero friendly-fire in PvE).
 */
export function areHostileCombatants(
  attacker: Pick<PlayerState, 'id' | 'team' | 'role'> | null | undefined,
  victim: Pick<PlayerState, 'id' | 'team' | 'role'> | null | undefined,
): boolean {
  if (!victim) return false;
  if (!attacker) {
    // Environmental hazards (lava, meteors, lightning, geysers):
    // neutral courier is immune to environmental hazards so mercy egg is fair!
    return victim.team !== 'neutral';
  }
  if (attacker.id === victim.id) return false;
  if (attacker.team === 'ffa' || victim.team === 'ffa') return true;
  if (victim.team === 'neutral') {
    // Only heroes can accidentally strike the Wandering Peach Courier (breaking mercy)
    return attacker.team === 'heroes';
  }
  if (attacker.team === 'neutral') return false;
  return attacker.team !== victim.team;
}

/**
 * Team-only hostility check used when an entity/zone/barrel's original owner has been
 * spliced out of `world.players` (disconnected hero or defeated enemy), preventing
 * orphaned projectiles/traps/zones from falling back to `owner === null` friendly-fire.
 */
export function areTeamsHostile(
  attackerTeam: CombatantTeam | null | undefined,
  victim: Pick<PlayerState, 'team'> | null | undefined,
): boolean {
  if (!victim) return false;
  if (!attackerTeam) {
    return victim.team !== 'neutral';
  }
  if (attackerTeam === 'ffa' || victim.team === 'ffa') return true;
  if (victim.team === 'neutral') {
    return attackerTeam === 'heroes';
  }
  if (attackerTeam === 'neutral') return false;
  return attackerTeam !== victim.team;
}

/**
 * Resolves hostility for an entity/zone/prop owner: prefers live `owner` actor when present,
 * otherwise preserves immutable `ownerTeam` recorded at spawn/ignition time.
 */
export function isOwnerHostileToVictim(
  owner: Pick<PlayerState, 'id' | 'team' | 'role'> | null | undefined,
  ownerTeam: CombatantTeam | undefined,
  victim: Pick<PlayerState, 'id' | 'team' | 'role'> | null | undefined,
): boolean {
  if (owner) {
    return areHostileCombatants(owner, victim);
  }
  if (ownerTeam !== undefined) {
    return areTeamsHostile(ownerTeam, victim);
  }
  return areHostileCombatants(null, victim);
}

/**
 * Returns `true` for PvE squad combatants (human heroes + co-op AI ally bots),
 * excluding enemies, neutral couriers, and befriended `peach_courier` stage NPCs.
 */
export function isPveSquadHero(p: Pick<PlayerState, 'team' | 'role' | 'enemyKind'>): boolean {
  return (
    p.team === 'heroes' && p.enemyKind === undefined && (p.role === 'hero' || p.role === 'ally')
  );
}

/**
 * Returns whether a player is still a live contender in the current round
 * (either currently on-stage ALIVE/FALLING, or temporarily off-stage with remaining stocks > 0).
 */
export function isRoundContender(player: PlayerState): boolean {
  if (player.lifecycle === 'SPECTATOR_QUEUED') {
    return false;
  }
  if (player.lifecycle === 'ALIVE') {
    return true;
  }
  if (player.lifecycle === 'FALLING') {
    // A FALLING (mid-Star-KO) fighter on their final stock is already doomed once animation ends.
    return player.stocks > 1;
  }
  return player.stocks > 0 && player.respawnTimer > 0;
}
