import {
  MAX_PLAYERS,
  MIN_COMBATANTS,
  PLAYER_COLORS,
  PLAYER_NAME_MAX_LEN,
  clamp,
  getDefaultFighterForSlot,
  sanitizeText,
} from '@monkeys-law/shared';
import type { FighterId, RoomConfig, RoomPlayerSummary } from '@monkeys-law/shared';
import { getActiveHeroPlayers } from '../sim/pve.js';
import {
  clearPlayerInputState,
  findPlayer,
  type PlayerState,
  type WorldState,
} from '../sim/world.js';
import type { AddPlayerOptions, AddPlayerResult } from './types.js';

const BOT_NAME_BY_FIGHTER: Readonly<Record<FighterId, string>> = {
  bramble: 'BrambleBot',
  voltbean: 'VoltBot',
  aubergoliath: 'GoliathBot',
  peachy: 'PeachyBot',
  zestlock: 'ZestBot',
  gilded: 'GildedBot',
  aeris_playable: 'AerisBot',
  glitch_playable: 'Patch09Bot',
  solenne_playable: 'SolenneBot',
  vesper_playable: 'VesperaBot',
};

export function isRoomMember(p: PlayerState): boolean {
  return p.team !== 'enemies' && p.team !== 'neutral' && p.enemyKind === undefined;
}

export function getRoomMembers(world: WorldState): PlayerState[] {
  return world.players.filter((p) => isRoomMember(p));
}

export function getCombatants(world: WorldState): PlayerState[] {
  return getRoomMembers(world).filter((p) => p.lifecycle !== 'SPECTATOR_QUEUED');
}

export function getSquadMeta(world: WorldState): {
  readonly squadNames: readonly string[];
  readonly squadFighters: readonly FighterId[];
} {
  const heroes = getActiveHeroPlayers(world);
  const roster = heroes.length > 0 ? heroes : getRoomMembers(world);
  return {
    squadNames: roster.map((h) => h.name),
    squadFighters: roster.map((h) => h.fighterId),
  };
}

export function stripNonRoomActors(world: WorldState): void {
  for (let i = world.players.length - 1; i >= 0; i--) {
    const p = world.players[i];
    if (p && !isRoomMember(p)) {
      world.players.splice(i, 1);
      world.telemetry.byPlayer.delete(p.id);
    }
  }
}

export function findLowestJoinOrderConnectedHuman(
  players: readonly PlayerState[],
): PlayerState | null {
  let candidate: PlayerState | null = null;
  for (const p of players) {
    if (p.isBot || !p.connected) {
      continue;
    }
    if (!candidate || p.joinedOrder < candidate.joinedOrder) {
      candidate = p;
    }
  }
  return candidate;
}

export function clearPlayerHeldInputs(player: PlayerState): void {
  clearPlayerInputState(player);
}

export function pickNextPlayerColor(world: WorldState): string {
  const members = getRoomMembers(world);
  const used = new Set(members.map((p) => p.color));
  for (const color of PLAYER_COLORS) {
    if (!used.has(color)) {
      return color;
    }
  }
  return PLAYER_COLORS[members.length % PLAYER_COLORS.length] ?? '#FF595E';
}

export function allocateBotNameForFighter(world: WorldState, fighterId: FighterId): string {
  const base = BOT_NAME_BY_FIGHTER[fighterId];
  const used = new Set(world.players.map((p) => p.name));
  if (!used.has(base)) {
    return base;
  }
  let suffix = 2;
  while (used.has(`${base} ${suffix}`)) {
    suffix += 1;
  }
  return sanitizeText(`${base} ${suffix}`, PLAYER_NAME_MAX_LEN);
}

export function allocateNextCombatantSlotLabel(world: WorldState): string {
  const members = getRoomMembers(world);
  const used = new Set<string>();
  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    if (m) {
      used.add(m.agent?.slotLabel ?? `P${i + 1}`);
    }
  }
  for (let slot = 1; slot <= MAX_PLAYERS; slot++) {
    const label = `P${slot}`;
    if (!used.has(label)) {
      return label;
    }
  }
  return `P${MAX_PLAYERS}`;
}

/**
 * Authorizes hero-side PvE actions. Enforces hero-combatant membership FIRST
 * (before checking `hostPlayerId === playerId`), so non-combatant `pve_dm` and
 * pure `spectator` seats NEVER pass. During `LOBBY_WARMUP` and PvE intermissions,
 * when the host is a pure spectator, `pve_dm`, or disconnected in grace, delegates
 * to the lowest-join-order connected non-bot hero (including online external Agent heroes).
 */
export function isAuthorizedPveActorOnWorld(
  world: WorldState,
  hostPlayerId: string | null,
  playerId: string,
): boolean {
  const actor = findPlayer(world, playerId);
  if (
    !actor ||
    !isRoomMember(actor) ||
    actor.isBot ||
    !actor.connected ||
    actor.team !== 'heroes'
  ) {
    return false;
  }
  if (hostPlayerId === playerId) {
    return true;
  }
  if (actor.lifecycle === 'SPECTATOR_QUEUED') {
    return false;
  }
  if (hostPlayerId === null) {
    return true;
  }
  const phase = world.phase;
  const isIntermission =
    phase === 'LOBBY_WARMUP' ||
    phase === 'WORLD_MAP' ||
    phase === 'PVE_TOWN' ||
    phase === 'PVE_CROSSROADS' ||
    phase === 'STORY_BRIEFING' ||
    phase === 'CHAPTER_COMPLETE' ||
    phase === 'CAMPAIGN_DEFEAT' ||
    phase === 'CAMPAIGN_VICTORY';
  if (!isIntermission) {
    return false;
  }
  const currentHost = findPlayer(world, hostPlayerId);
  if (
    currentHost &&
    isRoomMember(currentHost) &&
    currentHost.connected &&
    currentHost.team === 'heroes'
  ) {
    return false;
  }
  const activeHeroes = getCombatants(world).filter((p) => p.team === 'heroes');
  const fallback = findLowestJoinOrderConnectedHuman(activeHeroes);
  return fallback !== null && fallback.id === playerId;
}

export function buildRoomPlayerSummaries(world: WorldState): RoomPlayerSummary[] {
  return getRoomMembers(world)
    .slice(0, MAX_PLAYERS)
    .map((p, idx) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      fighterId: p.fighterId,
      isBot: p.isBot,
      isHost: p.isHost,
      connected: p.connected,
      score: Math.max(0, Math.trunc(p.score)),
      lifecycle: p.lifecycle,
      participantRole: 'combatant' as const,
      isAgent: p.isAgent,
      slotLabel: p.agent?.slotLabel ?? `P${idx + 1}`,
      ...(p.agent
        ? {
            controlMode: p.agent.controlMode,
            currentStance: p.agent.directive.stance,
          }
        : {}),
    }));
}

export function fillBotsUpTo(
  world: WorldState,
  targetCount: number,
  nextBotId: () => string,
  addBot: (options: AddPlayerOptions) => AddPlayerResult,
): void {
  const desired = clamp(targetCount, MIN_COMBATANTS, MAX_PLAYERS);
  while (getCombatants(world).length < desired && getRoomMembers(world).length < MAX_PLAYERS) {
    const slotIndex = getRoomMembers(world).length;
    const fighterId = getDefaultFighterForSlot(slotIndex);
    const name = allocateBotNameForFighter(world, fighterId);
    const res = addBot({ id: nextBotId(), name, fighterId, isBot: true });
    if (!res.ok || !res.player) {
      break;
    }
    res.player.lifecycle = 'ALIVE';
  }
}

export function syncPveAllyBotsOnWorld(
  world: WorldState,
  config: RoomConfig,
  ensureBots: (desired: number) => void,
): void {
  if (!config.autoFillBots) {
    for (let i = world.players.length - 1; i >= 0; i--) {
      if (world.players[i]?.isBot) {
        world.players.splice(i, 1);
      }
    }
    return;
  }

  const desired = clamp(config.botFillCount, MIN_COMBATANTS, MAX_PLAYERS);
  while (getCombatants(world).length > desired) {
    let trimmed = false;
    for (let i = world.players.length - 1; i >= 0; i--) {
      const p = world.players[i];
      if (p && isRoomMember(p) && p.isBot) {
        world.players.splice(i, 1);
        trimmed = true;
        break;
      }
    }
    if (!trimmed) {
      break;
    }
  }
  ensureBots(desired);
}

export function promoteQueuedSpectatorsOnWorld(world: WorldState): void {
  for (const p of getRoomMembers(world)) {
    if (p.lifecycle !== 'SPECTATOR_QUEUED' || !p.connected) {
      continue;
    }
    if (getCombatants(world).length < MAX_PLAYERS) {
      p.lifecycle = 'ALIVE';
    } else {
      const botIdx = world.players.findIndex(
        (other) => isRoomMember(other) && other.isBot && other.lifecycle !== 'SPECTATOR_QUEUED',
      );
      if (botIdx !== -1) {
        world.players.splice(botIdx, 1);
        p.lifecycle = 'ALIVE';
      }
    }
  }
}
