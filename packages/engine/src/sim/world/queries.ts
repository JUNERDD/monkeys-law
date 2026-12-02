import { clamp, type CombatantStyleTelemetry } from '@monkeys-law/shared';
import type { PlatformState, PlayerState, PropState } from './playerTypes.js';
import type { MatchTelemetry, PlayerTelemetryStats, WorldState } from './worldTypes.js';

type StagePoint = { readonly x: number; readonly y: number; readonly z?: number };

export function stageDistance(world: WorldState, a: StagePoint, b: StagePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, world.arena.beltPlane ? (a.z ?? 0) - (b.z ?? 0) : 0);
}

export function createMatchTelemetry(): MatchTelemetry {
  return { byPlayer: new Map() };
}

/**
 * Returns true only for room members (humans, PvP bots, PvE squad heroes/allies)
 * whose match telemetry is surfaced in end-of-match awards, excluding disposable
 * PvE enemy/neutral wave actors so `telemetry.byPlayer` stays strictly bounded.
 */
export function isTelemetryTrackedActor(player: PlayerState): boolean {
  return player.team !== 'enemies' && player.team !== 'neutral' && player.enemyKind === undefined;
}

/**
 * Returns true only when `actorId` resolves to a currently tracked room member
 * (excluding disposable PvE enemies/couriers, boss mutator IDs, or despawned actors).
 */
export function isTelemetryTrackedActorId(world: WorldState, actorId: string): boolean {
  const actor = findPlayer(world, actorId);
  return actor !== undefined && isTelemetryTrackedActor(actor);
}

export function getOrCreatePlayerTelemetry(
  telemetry: MatchTelemetry,
  playerId: string,
): PlayerTelemetryStats {
  let stats = telemetry.byPlayer.get(playerId);
  if (!stats) {
    stats = {
      falls: 0,
      dashes: 0,
      dashHits: 0,
      slapHits: 0,
      kos: 0,
      damageDealt: 0,
      wishesSubmitted: 0,
      modEffectsTriggered: 0,
      edgeTicks: 0,
      bossDamageDealt: 0,
      teammateRevives: 0,
      secretsDiscovered: 0,
      aliveTicks: 0,
      aerialTicks: 0,
      offensiveActionTicks: 0,
      itemPickups: 0,
    };
    telemetry.byPlayer.set(playerId, stats);
  }
  return stats;
}

/**
 * Pure deterministic converter computing normalized zero-free-text
 * `CombatantStyleTelemetry` from accumulated per-actor match counters.
 */
export function computeCombatantStyleTelemetry(
  stats?: PlayerTelemetryStats,
): CombatantStyleTelemetry {
  if (!stats) {
    return { aerialRate: 0, aggressionScore: 0, itemPickups: 0, kosDealt: 0 };
  }
  const denom = Math.max(1, stats.aliveTicks);
  const aerialRate = clamp(stats.aerialTicks / denom, 0, 1);
  const aggressionScore = clamp(stats.offensiveActionTicks / denom, 0, 1);
  return {
    aerialRate: Math.round(aerialRate * 1000) / 1000,
    aggressionScore: Math.round(aggressionScore * 1000) / 1000,
    itemPickups: Math.max(0, Math.trunc(stats.itemPickups)),
    kosDealt: Math.max(0, Math.trunc(stats.kos)),
  };
}

export function findPlayer(world: WorldState, playerId: string): PlayerState | undefined {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && p.id === playerId) {
      return p;
    }
  }
  return undefined;
}

export function findPlatform(world: WorldState, platformId: string): PlatformState | undefined {
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (plat && plat.id === platformId) {
      return plat;
    }
  }
  return undefined;
}

export function findProp(world: WorldState, propId: string): PropState | undefined {
  for (let i = 0; i < world.arena.props.length; i++) {
    const prop = world.arena.props[i];
    if (prop && prop.id === propId) {
      return prop;
    }
  }
  return undefined;
}

export function findPropIndex(world: WorldState, propId: string): number {
  for (let i = 0; i < world.arena.props.length; i++) {
    if (world.arena.props[i]?.id === propId) {
      return i;
    }
  }
  return -1;
}

export function findEntityIndex(world: WorldState, entityId: string): number {
  for (let i = 0; i < world.entities.length; i++) {
    if (world.entities[i]?.id === entityId) {
      return i;
    }
  }
  return -1;
}

export function findZoneIndex(world: WorldState, zoneId: string): number {
  for (let i = 0; i < world.zones.length; i++) {
    if (world.zones[i]?.id === zoneId) {
      return i;
    }
  }
  return -1;
}
