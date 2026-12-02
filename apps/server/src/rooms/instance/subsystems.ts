import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import type {
  LlmStatusSummary,
  SensoryEvent,
  ServerMessage,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { RoomAgentBridge } from '../../agent/roomAgentBridge.js';
import type { CompileQueue } from '../../api/compileQueue.js';
import { isValidEpochProfileId, type EpochStore } from '../../api/epochStore.js';
import type { LlmQuotaManager, RoomLlmKeyVault } from '../../api/llmQuota.js';
import { RoomClientRegistry } from './clientRegistry.js';
import {
  hydrateRoomEpochProfile,
  persistRoomEpochState,
  recordRoomSketchBrawlCompletion,
} from './epochPersistenceBridge.js';
import type { RoomJoinContext } from './joinHandler.js';
import { RoomLlmStatusTracker } from './llmStatus.js';
import type { MessageRouterContext } from './messageRouter.js';
import { PveDirectorCoordinator } from './pveDirectorCoordinator.js';
import type { SideEffectDispatchContext } from './sideEffects.js';
import { RoomScheduler } from './tickLoop.js';
import { WishCompileCoordinator } from './wishCoordinator.js';

export interface RoomSubsystemsInput {
  readonly roomId: string;
  readonly roomCode: string;
  readonly machine: MatchMachine;
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly epochStore?: EpochStore;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly pendingExtraSensoryEvents: SensoryEvent[];
  readonly isDisposed: () => boolean;
  readonly getLastSnapshot: () => ServerSnapshot | null;
  readonly nextModId: (prefix: string) => string;
  readonly trackInFlight: (promise: Promise<void>) => void;
  readonly stepOneTick: () => void;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
  readonly broadcastSnapshotAndRoomState: () => void;
  readonly checkZeroHumanIdleState: () => void;
  readonly log: (message: string) => void;
}

export interface RoomSubsystems {
  readonly clients: RoomClientRegistry;
  readonly scheduler: RoomScheduler;
  readonly llmStatus: RoomLlmStatusTracker;
  readonly wishCoordinator: WishCompileCoordinator;
  readonly pveDirector: PveDirectorCoordinator;
  readonly agentBridge: RoomAgentBridge;
  readonly joinCtx: RoomJoinContext;
  readonly messageCtx: MessageRouterContext;
  readonly sideEffectCtx: SideEffectDispatchContext;
}

/**
 * Instantiates and wires the cohesive runtime collaborators of a single `RoomInstance`.
 */
export function createRoomSubsystems(input: RoomSubsystemsInput): RoomSubsystems {
  const clients = new RoomClientRegistry();
  const scheduler = new RoomScheduler(input.stepOneTick, input.isDisposed);

  const llmStatus = new RoomLlmStatusTracker({
    roomId: input.roomId,
    machine: input.machine,
    quotaManager: input.quotaManager,
    llmKeyVault: input.llmKeyVault,
    getHostIp: () => clients.getHostIp(),
    broadcast: input.broadcast,
    broadcastRoomState: input.broadcastRoomState,
  });

  const sharedHost = {
    roomId: input.roomId,
    roomCode: input.roomCode,
    machine: input.machine,
    quotaManager: input.quotaManager,
    compileQueue: input.compileQueue,
    llmKeyVault: input.llmKeyVault,
    isDisposed: input.isDisposed,
    getHostIp: () => clients.getHostIp(),
    isHostConnected: () =>
      input.machine.isHostConnected() &&
      clients.isConnectedHumanHost(input.machine.getHostPlayerId()),
    nextModId: input.nextModId,
    trackInFlight: input.trackInFlight,
    broadcastUpdatedLlmStatusAfterCompile: () => llmStatus.broadcastAfterCompile(),
    dispatchSideEffects: input.dispatchSideEffects,
    broadcastRoomState: input.broadcastRoomState,
    log: input.log,
  };

  const wishCoordinator = new WishCompileCoordinator(sharedHost);
  const pveDirector = new PveDirectorCoordinator({
    ...sharedHost,
    archiveCurrentMatchRules: () => wishCoordinator.archiveCurrentMatchRules(),
    broadcast: input.broadcast,
    broadcastSnapshotAndRoomState: input.broadcastSnapshotAndRoomState,
  });

  const agentBridge = new RoomAgentBridge({
    roomId: input.roomId,
    roomCode: input.roomCode,
    machine: input.machine,
    clients,
    scheduler,
    compileQueue: input.compileQueue,
    pveDirector,
    isDisposed: input.isDisposed,
    dispatchSideEffects: input.dispatchSideEffects,
    broadcastRoomState: input.broadcastRoomState,
    broadcastSnapshotAndRoomState: input.broadcastSnapshotAndRoomState,
    checkZeroHumanIdleState: input.checkZeroHumanIdleState,
    nowMs: () => Date.now(),
  });

  const getLlmStatusSummary = (): LlmStatusSummary => llmStatus.getSummary();
  const setLastBroadcastLlmMode = (mode: LlmStatusSummary['llmMode']): void =>
    llmStatus.setLastBroadcastMode(mode);

  const joinCtx: RoomJoinContext = {
    roomId: input.roomId,
    roomCode: input.roomCode,
    machine: input.machine,
    clients,
    scheduler,
    agentBridge,
    isDisposed: input.isDisposed,
    getLastSnapshot: input.getLastSnapshot,
    getLlmStatusSummary,
    setLastBroadcastLlmMode,
    dispatchSideEffects: input.dispatchSideEffects,
    broadcast: input.broadcast,
    broadcastRoomState: input.broadcastRoomState,
  };

  let activeEpochProfileKey = input.roomId;

  const bindEpochProfileId = (profileId: string): void => {
    if (!isValidEpochProfileId(profileId)) {
      return;
    }
    activeEpochProfileKey = profileId;
    hydrateRoomEpochProfile(input.machine, input.epochStore, activeEpochProfileKey);
  };

  const persistEpochState = (): void => {
    persistRoomEpochState(input.machine, input.epochStore, activeEpochProfileKey);
  };

  const onMatchAwardsReached = (): void => {
    if (input.machine.getConfig().matchMode === 'sketch_brawl') {
      recordRoomSketchBrawlCompletion(input.machine, input.epochStore, activeEpochProfileKey, {
        alreadyRecordedInMachine: true,
      });
    }
  };

  const messageCtx: MessageRouterContext = {
    roomId: input.roomId,
    machine: input.machine,
    clients,
    compileQueue: input.compileQueue,
    pveDirector,
    wishCoordinator,
    agentBridge,
    pendingExtraSensoryEvents: input.pendingExtraSensoryEvents,
    getLastSnapshot: input.getLastSnapshot,
    getLlmStatusSummary,
    dispatchSideEffects: input.dispatchSideEffects,
    broadcast: input.broadcast,
    broadcastRoomState: input.broadcastRoomState,
    broadcastSnapshotAndRoomState: input.broadcastSnapshotAndRoomState,
    checkZeroHumanIdleState: input.checkZeroHumanIdleState,
    clearMatchRamCounters: (matchId) =>
      input.quotaManager.clearMatchRamCounters(input.roomId, matchId),
    bindEpochProfileId,
    persistEpochState,
  };

  const sideEffectCtx: SideEffectDispatchContext = {
    roomId: input.roomId,
    llmKeyVault: input.llmKeyVault,
    compileQueue: input.compileQueue,
    clients,
    pveDirector,
    wishCoordinator,
    agentBridge,
    getLlmStatusSummary,
    setLastBroadcastLlmMode,
    broadcast: input.broadcast,
    broadcastRoomState: input.broadcastRoomState,
    checkZeroHumanIdleState: input.checkZeroHumanIdleState,
    onMatchAwardsReached,
    persistEpochState,
  };

  return {
    clients,
    scheduler,
    llmStatus,
    wishCoordinator,
    pveDirector,
    agentBridge,
    joinCtx,
    messageCtx,
    sideEffectCtx,
  };
}
