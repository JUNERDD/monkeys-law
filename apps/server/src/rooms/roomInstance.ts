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
import type { RoomAgentBridge } from '../agent/roomAgentBridge.js';
import type { CompileQueue } from '../api/compileQueue.js';
import { RoomLlmKeyVault, type LlmQuotaManager } from '../api/llmQuota.js';
import { executeRoomJoin, type RoomJoinParams } from './instance/joinHandler.js';
import {
  executeRoomTick,
  handleRoomSocketDisconnect,
  runZeroHumanIdleCheck,
  type RoomTickLifecycleHost,
} from './instance/lifecycleHelpers.js';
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
      ...(options.epochStore ? { epochStore: options.epochStore } : {}),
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
      !this.disposed &&
      !this.subsystems.clients.hasHadHuman() &&
      !this.subsystems.agentBridge.hasEverHadAgent() &&
      this.machine.getHumanCount() === 0 &&
      this.subsystems.agentBridge.getActiveSessionCount() === 0
    );
  }
  getAgentBridge(): RoomAgentBridge {
    return this.subsystems.agentBridge;
  }
  getHostIp(): string | null {
    return this.subsystems.clients.getHostIp();
  }
  isHostConnected(): boolean {
    return (
      this.machine.isHostConnected() &&
      this.subsystems.clients.isConnectedHumanHost(this.machine.getHostPlayerId())
    );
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
    handleRoomSocketDisconnect(this.lifecycleHost(), socket, () => this.checkZeroHumanIdleState());
  }

  startLoop(): void {
    this.subsystems.scheduler.startLoop();
  }
  stopLoop(): void {
    this.subsystems.scheduler.stopLoop();
  }

  stepOneTick(): ServerSnapshot | null {
    return executeRoomTick(this.lifecycleHost());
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
    this.subsystems.agentBridge.dispose(reason);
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
    runZeroHumanIdleCheck(this.lifecycleHost());
  }

  private lifecycleHost(): RoomTickLifecycleHost {
    return {
      roomId: this.roomId,
      machine: this.machine,
      llmKeyVault: this.llmKeyVault,
      compileQueue: this.compileQueue,
      subsystems: this.subsystems,
      pendingExtraSensoryEvents: this.pendingExtraSensoryEvents,
      idleGcMs: this.idleGcMs,
      unjoinedGcMs: this.unjoinedGcMs,
      isDisposed: () => this.disposed,
      setLastSnapshot: (snapshot) => {
        this.lastSnapshot = snapshot;
      },
      handleSideEffects: (effects) => this.handleSideEffects(effects),
      broadcast: (message) => this.broadcast(message),
      broadcastRoomState: () => this.broadcastRoomState(),
      stopLoop: () => this.stopLoop(),
      scheduleIdleEviction: (delayMs) => this.scheduleIdleEviction(delayMs),
    };
  }

  private scheduleIdleEviction(delayMs: number): void {
    this.subsystems.scheduler.scheduleIdleEviction(delayMs, () => {
      if (
        this.machine.getConnectedHumanCount() === 0 &&
        this.subsystems.agentBridge.getActiveSessionCount() === 0
      ) {
        this.dispose('idle_evicted');
        this.onIdleEvict?.(this.roomId);
      }
    });
  }
}
