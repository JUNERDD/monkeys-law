import {
  MAX_PLAYERS,
  PLAYER_NAME_MAX_LEN,
  getDefaultFighterForSlot,
  getFighterDef,
  isFighterId,
  isPveMatchMode,
  sanitizeText,
} from '@monkeys-law/shared';
import type { FighterId, RoomConfig, RoomPlayerSummary } from '@monkeys-law/shared';
import { findSafeSpawnPoint } from '../sim/maps.js';
import {
  applyFighterIdentity,
  createPlayerState,
  findPlayer,
  getOrCreatePlayerTelemetry,
  type WorldState,
} from '../sim/world.js';
import {
  clampDisconnectGraceForCombat,
  getDisconnectGraceTicksForPhase,
  stepDisconnectGraceTicks,
} from './disconnectGrace.js';
import {
  allocateBotNameForFighter,
  buildRoomPlayerSummaries,
  clearPlayerHeldInputs,
  fillBotsUpTo,
  findLowestJoinOrderConnectedHuman,
  getRoomMembers,
  isRoomMember,
  pickNextPlayerColor,
  promoteQueuedSpectatorsOnWorld,
  syncPveAllyBotsOnWorld,
} from './rosterQueries.js';
import type { AddPlayerOptions, AddPlayerResult, MatchSideEffect } from './types.js';

export {
  getCombatants,
  getRoomMembers,
  getSquadMeta,
  isRoomMember,
  stripNonRoomActors,
} from './rosterQueries.js';

export interface RoomRosterBridge {
  readonly world: WorldState;
  readonly getConfig: () => RoomConfig;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly markRoomStateDirty: () => void;
  readonly onWishPlayerLeft: (playerId: string) => void;
  readonly onPlayerRemovedEvictVote: (playerId: string) => void;
}

export class RoomRosterManager {
  private readonly bridge: RoomRosterBridge;
  private nextJoinedOrder = 1;
  private nextBotCounter = 1;
  private hostPlayerId: string | null = null;
  private readonly reconnectTokens = new Map<string, string>();

  constructor(bridge: RoomRosterBridge) {
    this.bridge = bridge;
  }

  getHostPlayerId(): string | null {
    return this.hostPlayerId;
  }

  isHostConnected(): boolean {
    if (this.hostPlayerId === null) {
      return false;
    }
    const host = findPlayer(this.bridge.world, this.hostPlayerId);
    return host !== undefined && !host.isBot && host.connected;
  }

  clampDisconnectGraceForCombat(): void {
    clampDisconnectGraceForCombat(this.bridge.world);
  }

  isAuthorizedHost(playerId: string): boolean {
    return this.hostPlayerId === null || this.hostPlayerId === playerId;
  }

  /**
   * Authorizes host actions in PvE intermission phases, delegating to the
   * lowest-join-order connected human hero while the host is disconnected in grace.
   */
  isAuthorizedPveActor(playerId: string): boolean {
    if (this.hostPlayerId === null || this.hostPlayerId === playerId) {
      return true;
    }
    const phase = this.bridge.world.phase;
    const isIntermission =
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
    const currentHost = findPlayer(this.bridge.world, this.hostPlayerId);
    if (currentHost && currentHost.connected) {
      return false;
    }
    const fallback = findLowestJoinOrderConnectedHuman(getRoomMembers(this.bridge.world));
    return fallback !== null && fallback.id === playerId;
  }

  getConnectedHumanCount(): number {
    let count = 0;
    for (const p of this.bridge.world.players) {
      if (isRoomMember(p) && !p.isBot && p.connected) {
        count++;
      }
    }
    return count;
  }

  getHumanCount(): number {
    let count = 0;
    for (const p of this.bridge.world.players) {
      if (isRoomMember(p) && !p.isBot) {
        count++;
      }
    }
    return count;
  }

  buildRoomPlayerSummaries(): RoomPlayerSummary[] {
    return buildRoomPlayerSummaries(this.bridge.world);
  }

  setPlayerFighter(playerId: string, fighterId: FighterId): boolean {
    if (this.bridge.world.phase !== 'LOBBY_WARMUP' || !isFighterId(fighterId)) {
      return false;
    }
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) {
      return false;
    }
    if (player.fighterId === fighterId) {
      return true;
    }
    applyFighterIdentity(player, fighterId);
    this.bridge.markRoomStateDirty();
    return true;
  }

  addPlayer(options: AddPlayerOptions): AddPlayerResult {
    const world = this.bridge.world;
    if (findPlayer(world, options.id)) {
      return { ok: false, reason: 'DUPLICATE_ID' };
    }

    const isBot = options.isBot ?? false;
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

    const config = this.bridge.getConfig();
    const lifecycle = isLobby ? 'ALIVE' : 'SPECTATOR_QUEUED';
    const joinedOrder = this.nextJoinedOrder++;
    const color = options.color ?? pickNextPlayerColor(world);
    const shouldBecomeHost = !isBot && this.hostPlayerId === null;
    const slotIndex = getRoomMembers(world).length;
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

    if (shouldBecomeHost) {
      this.hostPlayerId = player.id;
    }
    if (options.reconnectToken) {
      this.reconnectTokens.set(player.id, options.reconnectToken);
    }

    world.players.push(player);
    getOrCreatePlayerTelemetry(world.telemetry, player.id);
    this.bridge.markRoomStateDirty();
    return { ok: true, player };
  }

  disconnectPlayer(playerId: string): boolean {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player || player.isBot || !player.connected) {
      return false;
    }
    player.connected = false;
    player.disconnectGraceTicks = getDisconnectGraceTicksForPhase(this.bridge.world.phase);
    clearPlayerHeldInputs(player);

    if (this.bridge.world.phase === 'WISH_PHASE') {
      this.bridge.onWishPlayerLeft(playerId);
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  reconnectPlayer(playerId: string, reconnectToken?: string): boolean {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player || player.isBot) {
      return false;
    }
    const storedToken = this.reconnectTokens.get(playerId);
    if (storedToken !== undefined && storedToken !== reconnectToken) {
      return false;
    }
    player.connected = true;
    player.disconnectGraceTicks = 0;
    // Reset sequence & edge latches so reconnecting with a fresh InputController (seq=1) never drops inputs!
    player.lastAckSeq = -1;
    clearPlayerHeldInputs(player);
    if (this.hostPlayerId === null) {
      this.hostPlayerId = player.id;
      player.isHost = true;
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  removePlayer(playerId: string, reason: 'disconnect_grace_expired' | 'left' = 'left'): boolean {
    const world = this.bridge.world;
    const idx = world.players.findIndex((p) => p.id === playerId);
    if (idx === -1) {
      return false;
    }
    const removed = world.players[idx];
    if (!removed) {
      return false;
    }
    world.players.splice(idx, 1);
    this.reconnectTokens.delete(playerId);
    this.bridge.onPlayerRemovedEvictVote(playerId);

    if (world.phase === 'WISH_PHASE') {
      this.bridge.onWishPlayerLeft(playerId);
    }

    this.bridge.pendingSideEffects.push({ type: 'PLAYER_REMOVED', playerId, reason });
    if (removed.isHost || this.hostPlayerId === playerId) {
      this.migrateHost(playerId);
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  private migrateHost(previousHostId: string): void {
    const nextHost = findLowestJoinOrderConnectedHuman(this.bridge.world.players);
    for (const p of this.bridge.world.players) {
      p.isHost = nextHost !== null && p.id === nextHost.id;
    }
    this.hostPlayerId = nextHost ? nextHost.id : null;
    this.bridge.pendingSideEffects.push({
      type: 'HOST_MIGRATED',
      previousHostId,
      newHostId: this.hostPlayerId,
    });
  }

  tickDisconnectGrace(): void {
    for (const id of stepDisconnectGraceTicks(this.bridge.world)) {
      this.removePlayer(id, 'disconnect_grace_expired');
    }
  }

  ensureBotsUpTo(targetCount: number): void {
    fillBotsUpTo(
      this.bridge.world,
      targetCount,
      () => `bot_${this.nextBotCounter++}`,
      (opts) => this.addPlayer(opts),
    );
  }

  syncPveAllyBots(): void {
    syncPveAllyBotsOnWorld(this.bridge.world, this.bridge.getConfig(), (desired) =>
      this.ensureBotsUpTo(desired),
    );
  }

  promoteQueuedSpectators(): void {
    promoteQueuedSpectatorsOnWorld(this.bridge.world);
  }
}
