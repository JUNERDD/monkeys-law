import crypto from 'node:crypto';
import { MatchMachine, buildServerSnapshot, type MatchSideEffect } from '@monkeys-law/engine';
import { createQuickJsModRuntime, type QuickJsModRuntime } from '@monkeys-law/sandbox';
import {
  IDLE_ROOM_GC_SEC,
  ROOM_CPU_BUDGET_MS_PER_TICK,
  isPveMatchMode,
  type ClientMessage,
  type HostLlmConfigRequest,
  type LlmStatusSummary,
  type RuleDeckEntry,
  type SensoryEvent,
  type ServerMessage,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { CompileQueue } from '../api/compileQueue.js';
import { RoomLlmKeyVault, type LlmQuotaManager } from '../api/llmQuota.js';
import {
  MODAL_PHASE_SNAPSHOT_STRIDE,
  isFullRateSnapshotPhase,
} from './instance/clientStreamPacer.js';
import { executeRoomJoin, type RoomJoinParams } from './instance/joinHandler.js';
import { routeRoomClientMessage } from './instance/messageRouter.js';
import { dispatchRoomSideEffects } from './instance/sideEffects.js';
import { createRoomSubsystems, type RoomSubsystems } from './instance/subsystems.js';
import {
  DEFAULT_UNJOINED_GC_MS,
  buildInitialRoomConfigPatch,
  type RoomInstanceOptions,
} from './instance/types.js';

export { isFullRateSnapshotPhase } from './instance/clientStreamPacer.js';
export type { RoomInstanceOptions } from './instance/types.js';

// ---------------------------------------------------------------------------
// RoomInstance — Authoritative 30Hz Room Runtime + BYOK Vault + WS Fan-Out
// ---------------------------------------------------------------------------

export class RoomInstance {
  readonly roomId: string;
  readonly roomCode: string;
  readonly createdAtMs: number;
  readonly creatorIp: string | null;
  readonly machine: MatchMachine;
  readonly llmKeyVault: RoomLlmKeyVault;

  private readonly quotaManager: LlmQuotaManager;
  private readonly compileQueue: CompileQueue;
  private readonly modRuntime: QuickJsModRuntime;
  private readonly idleGcMs: number;
  private readonly unjoinedGcMs: number;
  private readonly onIdleEvict: ((roomId: string) => void) | undefined;
  private readonly subsystems: RoomSubsystems;
  private readonly pendingExtraSensoryEvents: SensoryEvent[] = [];
  private readonly inFlightCompiles = new Set<Promise<void>>();

  private modIdSeq = 0;
  private lastSnapshot: ServerSnapshot | null = null;
  private disposed = false;

  private constructor(options: RoomInstanceOptions) {
    this.roomId = options.roomId;
    this.roomCode = options.roomCode;
    this.createdAtMs = Date.now();
    this.creatorIp = options.creatorIp ?? null;
    this.quotaManager = options.quotaManager;
    this.compileQueue = options.compileQueue;
    this.modRuntime = options.modRuntime;
    this.idleGcMs = Math.max(25, Math.trunc(options.idleGcMs ?? IDLE_ROOM_GC_SEC * 1000));
    this.unjoinedGcMs = Math.max(25, Math.trunc(options.unjoinedGcMs ?? DEFAULT_UNJOINED_GC_MS));
    this.onIdleEvict = options.onIdleEvict;
    this.llmKeyVault = new RoomLlmKeyVault();

    const initialConfig = buildInitialRoomConfigPatch(options);

    // PvE canonicalization is delegated strictly to MatchMachine -> canonicalizePveRoomConfig
    this.machine = new MatchMachine({
      roomId: options.roomId,
      roomCode: options.roomCode,
      matchSeed: options.matchSeed ?? crypto.randomInt(1, 0x7fffffff),
      ...(Object.keys(initialConfig).length > 0 ? { config: initialConfig } : {}),
      modRuntime: this.modRuntime,
      roomCpuBudgetMs: ROOM_CPU_BUDGET_MS_PER_TICK,
      fallbackRuleProvider: (wishEpoch, playerId, index) =>
        this.subsystems.wishCoordinator.buildSyncFallbackRule(wishEpoch, playerId, index),
    });

    this.subsystems = createRoomSubsystems({
      roomId: this.roomId,
      roomCode: this.roomCode,
      machine: this.machine,
      quotaManager: this.quotaManager,
      compileQueue: this.compileQueue,
      llmKeyVault: this.llmKeyVault,
      pendingExtraSensoryEvents: this.pendingExtraSensoryEvents,
      isDisposed: () => this.disposed,
      getLastSnapshot: () => this.lastSnapshot,
      nextModId: (prefix) => `${prefix}_${++this.modIdSeq}`,
      trackInFlight: (promise) => this.trackInFlightCompile(promise),
      stepOneTick: () => {
        this.stepOneTick();
      },
      dispatchSideEffects: (effects) => this.handleSideEffects(effects),
      broadcast: (message) => this.broadcast(message),
      broadcastRoomState: () => this.broadcastRoomState(),
      broadcastSnapshotAndRoomState: () => this.broadcastSnapshotAndRoomState(),
      checkZeroHumanIdleState: () => this.checkZeroHumanIdleState(),
      log: (message) => options.logger?.(message),
    });

    if (options.initialDeck) {
      if (isPveMatchMode(this.machine.getConfig().matchMode)) {
        throw new Error('Cannot load an initial deck into a PvE room.');
      }
      this.machine.loadDeck(options.initialDeck);
      this.subsystems.wishCoordinator.archiveCurrentMatchRules();
    }

    this.scheduleIdleEviction(this.unjoinedGcMs);
  }

  static async create(
    options: Omit<RoomInstanceOptions, 'modRuntime'> & { readonly modRuntime?: QuickJsModRuntime },
  ): Promise<RoomInstance> {
    if (
      options.initialDeck &&
      options.matchMode !== undefined &&
      isPveMatchMode(options.matchMode)
    ) {
      throw new Error('Cannot load an initial deck into a PvE room.');
    }
    const modRuntime = options.modRuntime ?? (await createQuickJsModRuntime());
    return new RoomInstance({ ...options, modRuntime });
  }

  isDisposed(): boolean {
    return this.disposed;
  }
  isLoopRunning(): boolean {
    return this.subsystems.scheduler.isLoopRunning();
  }
  isPendingUnjoined(): boolean {
    return (
      !this.disposed && !this.subsystems.clients.hasHadHuman() && this.machine.getHumanCount() === 0
    );
  }
  getHostIp(): string | null {
    return this.subsystems.clients.getHostIp();
  }
  getConnectedClientCount(): number {
    return this.subsystems.clients.getConnectedClientCount();
  }
  getLlmStatusSummary(): LlmStatusSummary {
    return this.subsystems.llmStatus.getSummary();
  }
  getRuleDeckEntriesForMatch(matchId: string): RuleDeckEntry[] | null {
    return this.subsystems.wishCoordinator.getRuleDeckEntriesForMatch(matchId);
  }

  async waitForInFlightCompiles(): Promise<void> {
    while (this.inFlightCompiles.size > 0) {
      await Promise.allSettled(Array.from(this.inFlightCompiles));
    }
  }

  verifyHostBearerToken(bearerToken: string): boolean {
    return (
      !this.disposed &&
      this.subsystems.clients.verifyHostBearerToken(this.machine.getHostPlayerId(), bearerToken)
    );
  }

  setHostLlmConfig(config: HostLlmConfigRequest): LlmStatusSummary {
    if (this.disposed) {
      throw new Error('Room has been disposed');
    }
    return this.subsystems.llmStatus.setHostLlmConfig(config);
  }

  deleteHostLlmConfig(): LlmStatusSummary {
    if (this.disposed) {
      throw new Error('Room has been disposed');
    }
    return this.subsystems.llmStatus.deleteHostLlmConfig();
  }

  handleJoin(
    socket: WebSocket,
    params: RoomJoinParams,
  ): { readonly ok: boolean; readonly playerId?: string } {
    return executeRoomJoin(this.subsystems.joinCtx, socket, params);
  }

  handleClientMessage(socket: WebSocket, msg: ClientMessage): void {
    if (!this.disposed) {
      routeRoomClientMessage(this.subsystems.messageCtx, socket, msg);
    }
  }

  handleSocketDisconnect(socket: WebSocket): void {
    const playerId = this.subsystems.clients.disconnectSocket(socket);
    if (!playerId || this.disposed) {
      return;
    }
    this.machine.disconnectPlayer(playerId);
    this.handleSideEffects(this.machine.drainPendingSideEffects());
    this.broadcastRoomState();
    if (this.machine.getConnectedHumanCount() === 0) {
      this.scheduleIdleEviction(this.idleGcMs);
    }
    this.checkZeroHumanIdleState();
  }

  startLoop(): void {
    this.subsystems.scheduler.startLoop();
  }
  stopLoop(): void {
    this.subsystems.scheduler.stopLoop();
  }

  stepOneTick(): ServerSnapshot | null {
    if (this.disposed) {
      return null;
    }
    const tickResult = this.machine.tick();
    const snapshot: ServerSnapshot =
      this.pendingExtraSensoryEvents.length > 0
        ? {
            ...tickResult.snapshot,
            events: [
              ...tickResult.snapshot.events,
              ...this.pendingExtraSensoryEvents.splice(0, this.pendingExtraSensoryEvents.length),
            ],
          }
        : tickResult.snapshot;

    this.lastSnapshot = snapshot;
    if (tickResult.sideEffects.length > 0) {
      this.handleSideEffects(tickResult.sideEffects);
    }
    if (tickResult.roomStateChanged) {
      this.broadcastRoomState();
    }
    if (
      isFullRateSnapshotPhase(snapshot.phase) ||
      tickResult.phaseChanged ||
      tickResult.roomStateChanged ||
      snapshot.events.length > 0 ||
      snapshot.tick % MODAL_PHASE_SNAPSHOT_STRIDE === 0
    ) {
      this.broadcast({ type: 'SNAPSHOT', snapshot });
    }
    return snapshot;
  }

  stepTicks(count: number): void {
    const steps = Math.max(0, Math.trunc(count));
    for (let i = 0; i < steps && !this.disposed; i++) {
      this.stepOneTick();
    }
  }

  dispose(reason = 'room_disposed'): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.subsystems.scheduler.stopAll();
    this.compileQueue.abortRoomJobs(this.roomId, reason);
    this.subsystems.pveDirector.dispose(reason);
    this.llmKeyVault.wipe(reason);
    this.subsystems.clients.closeAndClearAll(reason);
    this.modRuntime.disposeAll();
    this.quotaManager.clearRoomRamCounters(this.roomId);
  }

  broadcastLlmStatus(notice?: string): void {
    if (!this.disposed) {
      this.subsystems.llmStatus.publishStatusAndRoomState(notice);
    }
  }

  broadcastRoomState(): void {
    if (!this.disposed) {
      this.broadcast({
        type: 'ROOM_STATE',
        state: this.machine.getRoomStatePayload(this.subsystems.llmStatus.getSummary()),
      });
    }
  }

  broadcast(message: ServerMessage): void {
    this.subsystems.clients.broadcast(message, this.disposed);
  }

  private broadcastSnapshotAndRoomState(): void {
    const freshSnapshot = buildServerSnapshot(this.machine.world);
    this.lastSnapshot = freshSnapshot;
    this.broadcast({ type: 'SNAPSHOT', snapshot: freshSnapshot });
    this.broadcastRoomState();
  }

  private handleSideEffects(sideEffects: readonly MatchSideEffect[]): void {
    dispatchRoomSideEffects(this.subsystems.sideEffectCtx, sideEffects);
  }

  private trackInFlightCompile(jobPromise: Promise<void>): void {
    this.inFlightCompiles.add(jobPromise);
    void jobPromise.finally(() => {
      this.inFlightCompiles.delete(jobPromise);
    });
  }

  private checkZeroHumanIdleState(): void {
    if (this.disposed || this.machine.getHumanCount() !== 0) {
      return;
    }
    this.compileQueue.abortRoomJobs(this.roomId, 'zero_humans');
    this.subsystems.pveDirector.abortJobs('zero_humans');
    this.subsystems.pveDirector.rotateHostSession('zero_humans');
    this.llmKeyVault.wipe('zero_humans');
    this.subsystems.clients.setHostIp(null);
    this.stopLoop();
    this.scheduleIdleEviction(
      this.subsystems.clients.hasHadHuman() ? this.idleGcMs : this.unjoinedGcMs,
    );
  }

  private scheduleIdleEviction(delayMs: number): void {
    this.subsystems.scheduler.scheduleIdleEviction(delayMs, () => {
      if (this.machine.getConnectedHumanCount() === 0) {
        this.dispose('idle_evicted');
        this.onIdleEvict?.(this.roomId);
      }
    });
  }
}
