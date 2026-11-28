import {
  ROOM_CPU_BUDGET_MS_PER_TICK,
  hash32,
  isFighterId,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
  type ClientMessage,
  type GamePhase,
  type LlmStatusSummary,
  type RoomConfig,
  type RoomConfigPatch,
  type SensoryEvent,
  type ServerMessage,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import { buildServerSnapshot } from '../sim/snapshot.js';
import { MatchMachine } from '../state/matchMachine.js';
import { CuratedSoloModRuntime } from './curatedModRuntime.js';
import { SoloLoopScheduler } from './soloLoopScheduler.js';
import { routeSoloClientMessage, type SoloRouterHost } from './soloMessageRouter.js';
import { SoloSideEffectCoordinator } from './soloSideEffects.js';

export interface SoloSessionHostOptions {
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly matchSeed?: number;
  readonly initialConfig?: RoomConfigPatch;
  readonly tickMs?: number;
  readonly onServerMessage: (msg: ServerMessage) => void;
  readonly nowMs?: () => number;
}

const SOLO_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};

const ACTIVE_30HZ_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'LOBBY_WARMUP',
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
  'PVE_TOWN',
]);

const MODAL_SNAPSHOT_STRIDE_TICKS = 6;

function normalizeInitialConfig(patch?: RoomConfigPatch): Partial<RoomConfig> | undefined {
  if (!patch) return undefined;
  return {
    ...patch,
    ...(patch.mapId !== undefined ? { mapId: normalizeMapId(patch.mapId) } : {}),
    ...(patch.difficulty !== undefined
      ? { difficulty: normalizeDifficultyLevel(patch.difficulty) }
      : {}),
    ...(patch.campaignMissionId !== undefined
      ? { campaignMissionId: normalizeCampaignMissionId(patch.campaignMissionId) }
      : {}),
  };
}

/**
 * Pure-TypeScript, zero-Node, zero-QuickJS deterministic loopback session host
 * wrapping `MatchMachine` + `CuratedSoloModRuntime` for 0ms-RTT solo PvP & PvE play.
 */
export class SoloSessionHost {
  private readonly roomId: string;
  private readonly roomCode: string;
  private readonly matchSeed: number;
  private readonly defaultTickMs: number | undefined;
  private readonly onServerMessage: (msg: ServerMessage) => void;
  private readonly nowMs: () => number;
  private readonly modRuntime: CuratedSoloModRuntime;
  private readonly machine: MatchMachine;
  private readonly sideEffects: SoloSideEffectCoordinator;
  private readonly scheduler: SoloLoopScheduler;
  private readonly routerHost: SoloRouterHost;
  private readonly pendingExtraSensoryEvents: SensoryEvent[] = [];

  private playerId: string | null = null;
  private reconnectToken: string | null = null;
  private playerSeq = 0;
  private modalSnapshotCounter = 0;
  private loopWanted = false;
  private activeLoopTickMs: number | undefined;
  private clientHidden = false;
  private disposed = false;

  constructor(options: SoloSessionHostOptions) {
    this.roomId = options.roomId ?? 'room_solo';
    this.roomCode = options.roomCode ?? 'SOLO';
    this.matchSeed = options.matchSeed ?? 1337;
    this.defaultTickMs =
      options.tickMs !== undefined && Number.isFinite(options.tickMs) && options.tickMs > 0
        ? options.tickMs
        : undefined;
    this.onServerMessage = options.onServerMessage;
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.modRuntime = new CuratedSoloModRuntime();

    const normalizedConfig = normalizeInitialConfig(options.initialConfig);
    this.machine = new MatchMachine({
      roomId: this.roomId,
      roomCode: this.roomCode,
      matchSeed: this.matchSeed,
      ...(normalizedConfig ? { config: normalizedConfig } : {}),
      modRuntime: this.modRuntime,
      roomCpuBudgetMs: ROOM_CPU_BUDGET_MS_PER_TICK,
      fallbackRuleProvider: (wishEpoch, playerId, index) =>
        this.sideEffects.buildSyncFallbackRule(wishEpoch, playerId, index),
    });

    this.sideEffects = new SoloSideEffectCoordinator(this.roomId, this.machine, (msg) =>
      this.emit(msg),
    );
    this.scheduler = new SoloLoopScheduler(
      () => {
        this.stepTick();
      },
      () => this.disposed,
      () => this.nowMs(),
    );

    this.routerHost = {
      machine: this.machine,
      sideEffects: this.sideEffects,
      pendingExtraSensoryEvents: this.pendingExtraSensoryEvents,
      getPlayerId: () => this.playerId,
      nowMs: () => this.nowMs(),
      emit: (msg) => this.emit(msg),
      emitRoomState: () => this.emitRoomState(),
      emitSnapshotAndRoomState: () => this.emitSnapshotAndRoomState(),
      emitLlmStatus: () => this.emitLlmStatus(),
      handleJoinRoom: (msg) => this.handleJoinRoom(msg),
      handleLeaveRoom: (pid) => this.handleLeaveRoom(pid),
      handleClientVisibility: (hidden) => this.handleClientVisibility(hidden),
    };
  }

  getMachine(): MatchMachine {
    return this.machine;
  }

  handleClientMessage(msg: ClientMessage): void {
    if (this.disposed) return;
    routeSoloClientMessage(this.routerHost, msg);
  }

  stepTick(): ServerSnapshot | null {
    if (this.disposed) return null;

    const tickResult = this.machine.tick();
    const extraEvents =
      this.pendingExtraSensoryEvents.length > 0 ? this.pendingExtraSensoryEvents.splice(0) : [];
    const mergedEvents =
      extraEvents.length > 0
        ? [...tickResult.snapshot.events, ...extraEvents]
        : tickResult.snapshot.events;

    let snapshot: ServerSnapshot =
      extraEvents.length > 0
        ? { ...tickResult.snapshot, events: mergedEvents }
        : tickResult.snapshot;

    const sideEffectOutcome =
      tickResult.sideEffects.length > 0
        ? this.sideEffects.dispatch(tickResult.sideEffects)
        : { roomStateChanged: false, snapshotDirty: false };

    if (sideEffectOutcome.snapshotDirty) {
      const rebuilt = buildServerSnapshot(this.machine.world);
      snapshot = { ...rebuilt, events: mergedEvents };
    }

    const currentPhase = this.machine.getPhase();
    const phaseChanged = tickResult.phaseChanged || currentPhase !== tickResult.previousPhase;
    const roomStateChanged =
      tickResult.roomStateChanged || sideEffectOutcome.roomStateChanged || phaseChanged;

    if (roomStateChanged) {
      this.emitRoomState();
    }

    if (ACTIVE_30HZ_PHASES.has(currentPhase) || this.machine.world.pve?.activeCutscene != null) {
      this.modalSnapshotCounter = 0;
      this.emit({ type: 'SNAPSHOT', snapshot });
    } else {
      this.modalSnapshotCounter += 1;
      const shouldEmitModal =
        phaseChanged ||
        roomStateChanged ||
        snapshot.events.length > 0 ||
        this.modalSnapshotCounter >= MODAL_SNAPSHOT_STRIDE_TICKS;
      if (shouldEmitModal) {
        this.modalSnapshotCounter = 0;
        this.emit({ type: 'SNAPSHOT', snapshot });
      }
    }

    return snapshot;
  }

  startLoop(tickMs?: number): void {
    if (this.disposed) return;
    this.loopWanted = true;
    this.activeLoopTickMs = tickMs ?? this.defaultTickMs;
    if (!this.clientHidden) {
      this.scheduler.start(this.activeLoopTickMs);
    }
  }

  stopLoop(): void {
    this.loopWanted = false;
    this.scheduler.stop();
  }

  isPaused(): boolean {
    return this.clientHidden;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loopWanted = false;
    this.clientHidden = false;
    this.scheduler.stop();
    this.modRuntime.disposeAll();
  }

  private handleClientVisibility(hidden: boolean): void {
    const nextHidden = Boolean(hidden);
    if (this.clientHidden === nextHidden) return;
    this.clientHidden = nextHidden;
    if (nextHidden) {
      this.scheduler.stop();
      return;
    }
    if (this.loopWanted && !this.disposed) {
      this.scheduler.start(this.activeLoopTickMs ?? this.defaultTickMs);
    }
  }

  private emit(msg: ServerMessage): void {
    if (!this.disposed) this.onServerMessage(msg);
  }

  private emitRoomState(): void {
    this.emit({ type: 'ROOM_STATE', state: this.machine.getRoomStatePayload(SOLO_LLM_STATUS) });
  }

  private emitLlmStatus(): void {
    this.emit({ type: 'LLM_STATUS', llmStatus: SOLO_LLM_STATUS });
  }

  private emitSnapshotAndRoomState(): void {
    const fresh = buildServerSnapshot(this.machine.world);
    this.modalSnapshotCounter = 0;
    this.emit({ type: 'SNAPSHOT', snapshot: fresh });
    this.emitRoomState();
  }

  private handleJoinRoom(msg: Extract<ClientMessage, { type: 'JOIN_ROOM' }>): void {
    if (
      msg.reconnectToken &&
      this.playerId !== null &&
      this.reconnectToken === msg.reconnectToken &&
      this.machine.reconnectPlayer(this.playerId, msg.reconnectToken)
    ) {
      this.sideEffects.dispatch(this.machine.drainPendingSideEffects());
      this.startLoop();
      this.emitJoinBootstrap(this.playerId, this.reconnectToken, msg.wireEncoding);
      return;
    }

    if (this.playerId !== null && this.machine.getPhase() === 'LOBBY_WARMUP') {
      this.machine.removePlayer(this.playerId, 'left');
      this.machine.drainPendingSideEffects();
      this.playerId = null;
      this.reconnectToken = null;
    }

    const nextSeq = ++this.playerSeq;
    const playerId = `solo_p_${nextSeq}`;
    const tokenHash = hash32(this.roomId, this.matchSeed, nextSeq, msg.playerName).toString(16);
    const reconnectToken = `solo_tok_${nextSeq}_${tokenHash}`;

    const added = this.machine.addPlayer({
      id: playerId,
      name: msg.playerName,
      reconnectToken,
      ...(msg.fighterId && isFighterId(msg.fighterId) ? { fighterId: msg.fighterId } : {}),
    });

    if (!added.ok || !added.player) {
      this.emit({
        type: 'ERROR',
        code: 'ROOM_FULL',
        message: 'Solo session room is full.',
      });
      return;
    }

    this.playerId = playerId;
    this.reconnectToken = reconnectToken;
    this.startLoop();
    this.emitJoinBootstrap(playerId, reconnectToken, msg.wireEncoding);
  }

  private emitJoinBootstrap(
    playerId: string,
    reconnectToken: string,
    wireEncoding?: 'json' | 'bin_v1',
  ): void {
    this.emit({
      type: 'WELCOME',
      playerId,
      reconnectToken,
      roomCode: this.roomCode,
      roomId: this.roomId,
      isHost: this.machine.getHostPlayerId() === playerId,
      serverTimeMs: this.nowMs(),
      ...(wireEncoding !== undefined ? { wireEncoding } : {}),
    });
    this.emitRoomState();
    this.emitLlmStatus();
    this.emit({ type: 'SNAPSHOT', snapshot: buildServerSnapshot(this.machine.world) });
  }

  private handleLeaveRoom(playerId: string): void {
    this.machine.removePlayer(playerId, 'left');
    this.sideEffects.dispatch(this.machine.drainPendingSideEffects());
    this.playerId = null;
    this.reconnectToken = null;
    this.clientHidden = false;
    this.stopLoop();
    this.emitRoomState();
  }
}
