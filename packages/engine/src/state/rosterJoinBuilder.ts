import {
  MAX_PLAYERS,
  PLAYER_NAME_MAX_LEN,
  getDefaultFighterForSlot,
  getFighterDef,
  isFighterId,
  isPveMatchMode,
  sanitizeText,
} from '@monkeys-law/shared';
import type { FighterId, RoomConfig } from '@monkeys-law/shared';
import { findSafeSpawnPoint } from '../sim/maps.js';
import { createPlayerState, type PlayerState, type WorldState } from '../sim/world.js';
import {
  allocateBotNameForFighter,
  allocateNextCombatantSlotLabel,
  getRoomMembers,
  isRoomMember,
  pickNextPlayerColor,
} from './rosterQueries.js';
import type { AddPlayerOptions } from './types.js';

export interface JoinedCombatantDraft {
  readonly ok: true;
  readonly player: PlayerState;
  readonly shouldBecomeHost: boolean;
}

/**
 * Validates room capacity (evicting a fill bot in lobby when a non-bot arrives),
 * computes deterministic spawn coordinates and slot labels, and builds the new
 * combatant `PlayerState`.
 */
export function buildJoinedCombatantPlayer(
  world: WorldState,
  config: RoomConfig,
  options: AddPlayerOptions,
  joinedOrder: number,
  hasCurrentHost: boolean,
): JoinedCombatantDraft | { readonly ok: false; readonly reason: 'ROOM_FULL' } {
  const isBot = options.isBot ?? false;
  const isAgent = !isBot && (options.isAgent ?? false);
  const isLobby = world.phase === 'LOBBY_WARMUP';

  if (getRoomMembers(world).length >= MAX_PLAYERS) {
    if (!isBot && isLobby) {
      const botIdx = world.players.findIndex((p) => isRoomMember(p) && p.isBot);
      if (botIdx !== -1) {
        world.players.splice(botIdx, 1);
      } else {
        return { ok: false, reason: 'ROOM_FULL' };
      }
    } else {
      return { ok: false, reason: 'ROOM_FULL' };
    }
  }

  const lifecycle = isLobby ? 'ALIVE' : 'SPECTATOR_QUEUED';
  const color = options.color ?? pickNextPlayerColor(world);
  const shouldBecomeHost = !isBot && !hasCurrentHost;
  const slotIndex = getRoomMembers(world).length;
  const slotLabel =
    isAgent || options.agentControlMode !== undefined
      ? allocateNextCombatantSlotLabel(world)
      : undefined;
  const fighterId: FighterId =
    options.fighterId && isFighterId(options.fighterId)
      ? options.fighterId
      : getDefaultFighterForSlot(slotIndex);
  const fighterDef = getFighterDef(fighterId);
  const spawn = findSafeSpawnPoint(world, slotIndex, MAX_PLAYERS, fighterDef.radius, 0);

  const player = createPlayerState({
    id: options.id,
    name:
      sanitizeText(options.name, PLAYER_NAME_MAX_LEN) ||
      (isBot ? allocateBotNameForFighter(world, fighterId) : 'Player'),
    color,
    fighterId,
    isBot,
    isAgent,
    ...(options.agentControlMode !== undefined
      ? { agentControlMode: options.agentControlMode }
      : {}),
    ...(options.graceExempt !== undefined ? { graceExempt: options.graceExempt } : {}),
    ...(slotLabel !== undefined ? { slotLabel } : {}),
    updatedAtTick: world.matchTick,
    isHost: shouldBecomeHost,
    connected: true,
    joinedOrder,
    lifecycle,
    stocks: config.stocks,
    team: isPveMatchMode(config.matchMode) ? 'heroes' : 'ffa',
    role: isPveMatchMode(config.matchMode) && isBot ? 'ally' : 'hero',
    x: isLobby ? spawn.x : 0,
    y: isLobby ? spawn.y : 0,
  });

  if (isLobby && spawn.platformId !== null) {
    player.grounded = true;
    player.standingPlatformId = spawn.platformId;
    player.facing = spawn.x > 0 ? -1 : 1;
    player.aimX = player.facing;
  }

  return { ok: true, player, shouldBecomeHost };
}

export function countRoomCombatants(
  world: WorldState,
  predicate: (p: PlayerState) => boolean,
): number {
  let count = 0;
  for (const p of world.players) {
    if (isRoomMember(p) && predicate(p)) {
      count += 1;
    }
  }
  return count;
}
