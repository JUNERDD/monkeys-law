import { isFighterId } from '@monkeys-law/shared';
import type {
  FighterId,
  RoomConfig,
  RoomPlayerSummary,
  RoomSeatSummary,
} from '@monkeys-law/shared';
import {
  applyFighterIdentity,
  findPlayer,
  getOrCreatePlayerTelemetry,
  type WorldState,
} from '../sim/world.js';
import type { AddSeatOptions, AddSeatResult, NonCombatantSeat } from './agentStateTypes.js';
import {
  clampDisconnectGraceForCombat,
  getDisconnectGraceTicksForPhase,
  stepDisconnectGraceTicks,
} from './disconnectGrace.js';
import { buildJoinedCombatantPlayer, countRoomCombatants } from './rosterJoinBuilder.js';
import {
  buildRoomPlayerSummaries,
  clearPlayerHeldInputs,
  fillBotsUpTo,
  findLowestJoinOrderConnectedHuman,
  getRoomMembers,
  isAuthorizedPveActorOnWorld,
  promoteQueuedSpectatorsOnWorld,
  syncPveAllyBotsOnWorld,
} from './rosterQueries.js';
import { SeatRegistry } from './seatRegistry.js';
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
  private readonly seatRegistry = new SeatRegistry();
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
    if (this.hostPlayerId === null) return false;
    const host = findPlayer(this.bridge.world, this.hostPlayerId);
    if (host) return !host.isBot && host.connected;
    const seat = this.seatRegistry.get(this.hostPlayerId);
    return seat !== undefined && seat.connected;
  }

  clampDisconnectGraceForCombat(): void {
    clampDisconnectGraceForCombat(this.bridge.world);
    this.seatRegistry.clampDisconnectGraceForCombat(this.bridge.world.phase);
  }

  isAuthorizedHost(playerId: string): boolean {
    return this.hostPlayerId === null || this.hostPlayerId === playerId;
  }

  isAuthorizedPveActor(playerId: string): boolean {
    return isAuthorizedPveActorOnWorld(this.bridge.world, this.hostPlayerId, playerId);
  }

  getConnectedCombatantHumanCount(): number {
    return countRoomCombatants(this.bridge.world, (p) => !p.isBot && !p.isAgent && p.connected);
  }

  getConnectedSpectatorCount(): number {
    return this.seatRegistry.getConnectedSpectatorCount();
  }

  getConnectedAgentCount(): number {
    return (
      this.seatRegistry.getConnectedAgentSeatCount() +
      countRoomCombatants(this.bridge.world, (p) => !p.isBot && p.isAgent && p.connected)
    );
  }

  getActiveParticipantCount(): number {
    return (
      this.seatRegistry.getConnectedSeatCount() +
      countRoomCombatants(this.bridge.world, (p) => !p.isBot && p.connected)
    );
  }

  hasAutonomousPveParticipants(): boolean {
    return (
      this.seatRegistry.hasConnectedDmSeat() ||
      countRoomCombatants(this.bridge.world, (p) => !p.isBot && p.isAgent && p.connected) > 0
    );
  }

  getConnectedHumanCount(): number {
    return this.getConnectedCombatantHumanCount() + this.seatRegistry.getConnectedHumanSeatCount();
  }

  getHumanCount(): number {
    return (
      this.seatRegistry.getHumanSeatCount() +
      countRoomCombatants(this.bridge.world, (p) => !p.isBot && !p.isAgent)
    );
  }

  buildRoomPlayerSummaries(): RoomPlayerSummary[] {
    return buildRoomPlayerSummaries(this.bridge.world);
  }

  buildSpectatorSummaries(): RoomSeatSummary[] {
    return this.seatRegistry.buildSpectatorSummaries();
  }

  buildDmSeatSummary(): RoomSeatSummary | null {
    return this.seatRegistry.buildDmSeatSummary();
  }

  getSeat(seatId: string): NonCombatantSeat | undefined {
    return this.seatRegistry.get(seatId);
  }

  setPlayerFighter(playerId: string, fighterId: FighterId): boolean {
    if (this.bridge.world.phase !== 'LOBBY_WARMUP' || !isFighterId(fighterId)) return false;
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) return false;
    if (player.fighterId === fighterId) return true;
    applyFighterIdentity(player, fighterId);
    this.bridge.markRoomStateDirty();
    return true;
  }

  addSeat(options: AddSeatOptions): AddSeatResult {
    if (findPlayer(this.bridge.world, options.id)) {
      return { ok: false, reason: 'DUPLICATE_ID' };
    }
    const joinedOrder = this.nextJoinedOrder++;
    const res = this.seatRegistry.addSeat(
      options,
      this.bridge.getConfig(),
      joinedOrder,
      this.hostPlayerId === null,
    );
    if (!res.ok) return res;
    if (res.seat.isHost) {
      this.hostPlayerId = res.seat.id;
    }
    this.bridge.markRoomStateDirty();
    return res;
  }

  disconnectSeat(seatId: string): boolean {
    if (!this.seatRegistry.disconnectSeat(seatId, this.bridge.world.phase)) return false;
    this.bridge.markRoomStateDirty();
    return true;
  }

  reconnectSeat(seatId: string, reconnectToken?: string): boolean {
    const seat = this.seatRegistry.reconnectSeat(seatId, reconnectToken);
    if (!seat) return false;
    if (this.hostPlayerId === null && seat.role === 'spectator') {
      this.hostPlayerId = seat.id;
      seat.isHost = true;
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  removeSeat(seatId: string, reason: 'disconnect_grace_expired' | 'left' = 'left'): boolean {
    const removed = this.seatRegistry.removeSeat(seatId);
    if (!removed) return false;
    this.bridge.pendingSideEffects.push({ type: 'PLAYER_REMOVED', playerId: seatId, reason });
    if (removed.isHost || this.hostPlayerId === seatId) {
      this.migrateHost(seatId);
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  evictDmSeat(): boolean {
    const removed = this.seatRegistry.evictDmSeat();
    if (!removed) return false;
    this.bridge.pendingSideEffects.push({
      type: 'PLAYER_REMOVED',
      playerId: removed.id,
      reason: 'left',
    });
    this.bridge.markRoomStateDirty();
    return true;
  }

  addPlayer(options: AddPlayerOptions): AddPlayerResult {
    const world = this.bridge.world;
    if (findPlayer(world, options.id) || this.seatRegistry.has(options.id)) {
      return { ok: false, reason: 'DUPLICATE_ID' };
    }

    const built = buildJoinedCombatantPlayer(
      world,
      this.bridge.getConfig(),
      options,
      this.nextJoinedOrder++,
      this.hostPlayerId !== null,
    );
    if (!built.ok) {
      return built;
    }

    if (built.shouldBecomeHost) {
      this.hostPlayerId = built.player.id;
      this.seatRegistry.syncHostFlags(this.hostPlayerId);
    }
    if (options.reconnectToken) {
      this.reconnectTokens.set(built.player.id, options.reconnectToken);
    }

    world.players.push(built.player);
    getOrCreatePlayerTelemetry(world.telemetry, built.player.id);
    this.bridge.markRoomStateDirty();
    return { ok: true, player: built.player };
  }

  disconnectPlayer(playerId: string): boolean {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) return this.disconnectSeat(playerId);
    if (player.isBot || !player.connected) return false;
    player.connected = false;
    player.disconnectGraceTicks = player.agent?.graceExempt
      ? 0
      : getDisconnectGraceTicksForPhase(this.bridge.world.phase);
    clearPlayerHeldInputs(player);

    if (this.bridge.world.phase === 'WISH_PHASE') {
      this.bridge.onWishPlayerLeft(playerId);
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  reconnectPlayer(playerId: string, reconnectToken?: string): boolean {
    const player = findPlayer(this.bridge.world, playerId);
    if (!player) return this.reconnectSeat(playerId, reconnectToken);
    if (player.isBot) return false;
    const storedToken = this.reconnectTokens.get(playerId);
    if (storedToken !== undefined && storedToken !== reconnectToken) return false;
    player.connected = true;
    player.disconnectGraceTicks = 0;
    player.lastAckSeq = -1;
    clearPlayerHeldInputs(player);
    if (this.hostPlayerId === null) {
      this.hostPlayerId = player.id;
      player.isHost = true;
      this.seatRegistry.syncHostFlags(this.hostPlayerId);
    }
    this.bridge.markRoomStateDirty();
    return true;
  }

  removePlayer(playerId: string, reason: 'disconnect_grace_expired' | 'left' = 'left'): boolean {
    const world = this.bridge.world;
    const idx = world.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return this.removeSeat(playerId, reason);
    const removed = world.players[idx];
    if (!removed) return false;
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
    const nextCombatant = findLowestJoinOrderConnectedHuman(getRoomMembers(this.bridge.world));
    const nextSpectator = nextCombatant
      ? null
      : this.seatRegistry.findLowestJoinOrderConnectedSpectator();
    const nextHostId = nextCombatant?.id ?? nextSpectator?.id ?? null;
    for (const p of this.bridge.world.players) {
      p.isHost = nextHostId !== null && p.id === nextHostId;
    }
    this.seatRegistry.syncHostFlags(nextHostId);
    this.hostPlayerId = nextHostId;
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
    for (const id of this.seatRegistry.stepDisconnectGraceTicks(this.bridge.world.phase)) {
      this.removeSeat(id, 'disconnect_grace_expired');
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
