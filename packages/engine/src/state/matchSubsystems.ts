import {
  DEFAULT_DIFFICULTY,
  canonicalizePveRoomConfig,
  isPveMatchMode,
  isSketchBrawlMode,
  quantize,
  toDeckPreview,
} from '@monkeys-law/shared';
import type {
  LlmStatusSummary,
  MatchAward,
  ModRuntimePort,
  RoomConfig,
  RoomConfigPatch,
  RoomStatePayload,
  RuleDeckSnapshot,
  SensoryEvent,
} from '@monkeys-law/shared';
import type { CircuitBreaker } from '../sim/circuitBreaker.js';
import { populateMapLayout } from '../sim/maps.js';
import type { ResourceQuotaTracker } from '../sim/quotaTracker.js';
import { buildPackedPveState } from '../sim/snapshot.js';
import { stepSimulationCore } from '../sim/step.js';
import { createWorld, type WorldState } from '../sim/world.js';
import {
  buildUpdatedRoomConfig,
  syncWorldToConfig,
  type SyncWorldConfigOptions,
} from './configSync.js';
import {
  advanceMatchPhase,
  assemblePostTickSnapshot,
  type MatchLifecycleContext,
} from './matchLifecycle.js';
import { PveDirector } from './pveDirector.js';
import { RoomRosterManager } from './roomRoster.js';
import { RuleSlotManager } from './ruleSlotManager.js';
import type { MatchMachineOptions, MatchSideEffect, MatchTickResult } from './types.js';
import { WishFlowManager } from './wishFlowManager.js';

export interface MatchSubsystems {
  readonly rules: RuleSlotManager;
  readonly roster: RoomRosterManager;
  readonly wishFlow: WishFlowManager;
  readonly pve: PveDirector;
}

export interface CreateMatchSubsystemsOptions {
  readonly world: WorldState;
  readonly modRuntime: ModRuntimePort | undefined;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly fallbackRuleProvider: MatchMachineOptions['fallbackRuleProvider'];
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly getConfig: () => RoomConfig;
  readonly applyConfigAndSyncWorld: (
    nextConfig: RoomConfig,
    options?: SyncWorldConfigOptions,
  ) => void;
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: MatchAward[] | undefined) => void;
}

export function createInitialMatchWorld(
  matchId: string,
  matchSeed: number,
  config: RoomConfig,
): WorldState {
  const world = createWorld({
    matchId,
    matchSeed,
    totalRounds: config.totalRounds,
    roundStocks: config.stocks,
    phase: 'LOBBY_WARMUP',
    round: 0,
    phaseTimeLeftSec: 0,
    mapId: config.mapId,
    difficulty: config.difficulty ?? DEFAULT_DIFFICULTY,
    matchMode: config.matchMode,
  });
  populateMapLayout(world);
  return world;
}

export function createMatchSubsystems(opts: CreateMatchSubsystemsOptions): MatchSubsystems {
  const rules = new RuleSlotManager({
    world: opts.world,
    modRuntime: opts.modRuntime,
    quotaTracker: opts.quotaTracker,
    circuitBreaker: opts.circuitBreaker,
    pendingSideEffects: opts.pendingSideEffects,
    pendingSensoryEvents: opts.pendingSensoryEvents,
    markRoomStateDirty: opts.markRoomStateDirty,
  });

  let wishFlowRef: WishFlowManager | null = null;
  let pveRef: PveDirector | null = null;

  const roster = new RoomRosterManager({
    world: opts.world,
    getConfig: opts.getConfig,
    pendingSideEffects: opts.pendingSideEffects,
    markRoomStateDirty: opts.markRoomStateDirty,
    onWishPlayerLeft: (id) => wishFlowRef?.skipUnsubmittedWishSlot(id),
    onPlayerRemovedEvictVote: (id) => rules.clearPlayerEvictVote(id),
  });

  const wishFlow = new WishFlowManager({
    world: opts.world,
    getConfig: opts.getConfig,
    modRuntime: opts.modRuntime,
    quotaTracker: opts.quotaTracker,
    roster,
    rules,
    fallbackRuleProvider: opts.fallbackRuleProvider,
    pendingSideEffects: opts.pendingSideEffects,
    pendingSensoryEvents: opts.pendingSensoryEvents,
    markRoomStateDirty: opts.markRoomStateDirty,
    setAwards: opts.setAwards,
    onPveRoundActive: () => pveRef?.onRoundActiveStart(),
    onSketchBrawlCompleted: () => void pveRef?.recordSketchBrawlCompletion(),
  });
  wishFlowRef = wishFlow;

  const pve = new PveDirector({
    world: opts.world,
    getConfig: opts.getConfig,
    applyConfigAndSyncWorld: opts.applyConfigAndSyncWorld,
    roster,
    rules,
    pendingSideEffects: opts.pendingSideEffects,
    pendingSensoryEvents: opts.pendingSensoryEvents,
    markRoomStateDirty: opts.markRoomStateDirty,
    setAwards: opts.setAwards,
    setLastCountdownSecond: (sec) => wishFlow.setLastCountdownSecond(sec),
  });
  pveRef = pve;

  return { rules, roster, wishFlow, pve };
}

export interface CreateMatchLifecycleOptions extends CreateMatchSubsystemsOptions {
  readonly loadDeck: MatchLifecycleContext['loadDeck'];
  readonly nextMatchSequence: MatchLifecycleContext['nextMatchSequence'];
}

export function createMatchWiring(opts: CreateMatchLifecycleOptions): {
  readonly subsystems: MatchSubsystems;
  readonly lifecycleCtx: MatchLifecycleContext;
} {
  const subsystems = createMatchSubsystems(opts);
  const lifecycleCtx: MatchLifecycleContext = {
    world: opts.world,
    getConfig: opts.getConfig,
    applyConfigAndSyncWorld: opts.applyConfigAndSyncWorld,
    loadDeck: opts.loadDeck,
    nextMatchSequence: opts.nextMatchSequence,
    ...subsystems,
    pendingSideEffects: opts.pendingSideEffects,
    pendingSensoryEvents: opts.pendingSensoryEvents,
    markRoomStateDirty: opts.markRoomStateDirty,
    setAwards: opts.setAwards,
  };
  return { subsystems, lifecycleCtx };
}

export function buildMatchRoomStatePayload(
  roomId: string,
  roomCode: string,
  world: WorldState,
  config: RoomConfig,
  subsystems: MatchSubsystems,
  awards: readonly MatchAward[] | undefined,
  llmStatus: LlmStatusSummary,
): RoomStatePayload {
  const originalDeck = subsystems.rules.getOriginalDeck();
  const lastSummary = subsystems.wishFlow.getLastRoundSummary();
  const pveState = isPveMatchMode(config.matchMode)
    ? buildPackedPveState(world, subsystems.pve.getLobbyPveFallback(), { includeMapGraph: true })
    : undefined;

  return {
    roomCode,
    roomId,
    matchId: world.matchId,
    phase: world.phase,
    phaseTimeLeftSec: Math.max(0, quantize(world.phaseTimeLeftSec, 10)),
    round: world.round,
    totalRounds: world.totalRounds,
    hostPlayerId: subsystems.roster.getHostPlayerId(),
    config: { ...config },
    players: subsystems.roster.buildRoomPlayerSummaries(),
    activeRules: subsystems.rules.getActiveRules(),
    wishSlots: subsystems.wishFlow.getWishSlotStatuses(),
    llmStatus,
    ...(lastSummary !== undefined ? { lastRoundSummary: lastSummary } : {}),
    ...(awards !== undefined ? { awards: [...awards] } : {}),
    loadedDeck: originalDeck ? toDeckPreview(originalDeck) : null,
    ...(pveState !== undefined ? { pveState } : {}),
    ...(isSketchBrawlMode(world.matchMode) ? { sketches: [...world.sketches] } : {}),
  };
}

export interface RunMatchTickContext {
  readonly world: WorldState;
  readonly modRuntime: ModRuntimePort | undefined;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly roomCpuBudgetMs: number | undefined;
  readonly subsystems: MatchSubsystems;
  readonly lifecycleCtx: MatchLifecycleContext;
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly resetDirtyRoomState: () => void;
  readonly isRoomStateDirty: () => boolean;
  readonly pushSideEffect: (effect: MatchSideEffect) => void;
  readonly drainSideEffects: () => MatchSideEffect[];
  readonly onAutoReplay: () => void;
}

export function runMatchMachineTick(ctx: RunMatchTickContext): MatchTickResult {
  const { world } = ctx;
  const previousPhase = world.phase;
  ctx.resetDirtyRoomState();
  ctx.subsystems.roster.tickDisconnectGrace();

  const introSecBefore = world.phase === 'ROUND_INTRO' ? Math.ceil(world.phaseTimeLeftSec) : 0;

  const core = stepSimulationCore(world, {
    ...(ctx.modRuntime ? { modRuntime: ctx.modRuntime } : {}),
    quotaTracker: ctx.quotaTracker,
    circuitBreaker: ctx.circuitBreaker,
    ...(ctx.roomCpuBudgetMs !== undefined ? { roomCpuBudgetMs: ctx.roomCpuBudgetMs } : {}),
    onBreakerTripped: (event) => ctx.subsystems.rules.handleBreakerTripped(event),
  });

  ctx.subsystems.wishFlow.trackRoundIntroCountdown(introSecBefore);
  advanceMatchPhase(ctx.lifecycleCtx, core.roundShouldEnd, ctx.onAutoReplay);

  if (world.pendingDefinedSketches.length > 0) {
    const queued = world.pendingDefinedSketches.splice(0);
    for (const item of queued) {
      ctx.pushSideEffect({
        type: 'SKETCH_DEFINED',
        sketch: item.sketch,
        ...(item.peelX !== undefined ? { peelX: item.peelX } : {}),
        ...(item.peelY !== undefined ? { peelY: item.peelY } : {}),
      });
    }
  }

  const phaseChanged = world.phase !== previousPhase;
  if (phaseChanged) {
    ctx.subsystems.roster.clampDisconnectGraceForCombat();
  }
  const dirty = ctx.isRoomStateDirty();
  const snapshot = assemblePostTickSnapshot(
    world,
    core.snapshotRoundTick,
    ctx.pendingSensoryEvents,
    phaseChanged,
    dirty,
  );

  return {
    snapshot,
    step: {
      snapshot,
      physicsEvents: core.physicsEvents,
      modExecutions: core.modExecutions,
      totalModCpuMs: core.totalModCpuMs,
      roomBudgetExceeded: core.roomBudgetExceeded,
      breakerTrips: core.breakerTrips,
      roundShouldEnd: core.roundShouldEnd,
    },
    phaseChanged,
    previousPhase,
    currentPhase: world.phase,
    roomStateChanged: dirty || phaseChanged,
    sideEffects: ctx.drainSideEffects(),
  };
}

export function applyMatchConfigSync(
  world: WorldState,
  currentConfig: RoomConfig,
  nextConfig: RoomConfig,
  options: SyncWorldConfigOptions = {},
): RoomConfig {
  const prevMapId = options.prevMapId ?? currentConfig.mapId;
  const canonical = canonicalizePveRoomConfig(nextConfig, options.patch);
  syncWorldToConfig(world, canonical, { ...options, prevMapId });
  return canonical;
}

export function applyMatchLobbyConfigPatch(
  ctx: MatchLifecycleContext,
  currentConfig: RoomConfig,
  patch: RoomConfigPatch,
): { readonly config: RoomConfig; readonly changed: boolean } {
  if (ctx.world.phase !== 'LOBBY_WARMUP') {
    return { config: currentConfig, changed: false };
  }
  const prevMapId = currentConfig.mapId;
  const wasSketchMode =
    isSketchBrawlMode(currentConfig.matchMode) || isSketchBrawlMode(ctx.world.matchMode);
  const next = buildUpdatedRoomConfig(currentConfig, patch, ctx.rules.getOriginalDeck() !== null);
  const canonical = applyMatchConfigSync(ctx.world, currentConfig, next, {
    patch,
    prevMapId,
    rebuildLobbyMap: true,
    syncLobbyMembers: true,
  });
  if (canonical.mapId !== prevMapId || (wasSketchMode && !isSketchBrawlMode(canonical.matchMode))) {
    ctx.pendingSensoryEvents.length = 0;
  }
  return { config: canonical, changed: true };
}

export function applyMatchDeckSnapshot(
  ctx: MatchLifecycleContext,
  currentConfig: RoomConfig,
  snapshot: RuleDeckSnapshot,
  options?: { readonly pureDeckReplay?: boolean },
): RoomConfig {
  ctx.pendingSensoryEvents.length = 0;
  const pureReplay = options?.pureDeckReplay ?? currentConfig.pureDeckReplay;
  const nextMode = pureReplay ? 'pure_deck_replay' : 'deck';
  ctx.rules.loadDeckRules(snapshot);
  return applyMatchConfigSync(
    ctx.world,
    currentConfig,
    { ...currentConfig, deckId: snapshot.deckId, pureDeckReplay: pureReplay, matchMode: nextMode },
    {
      patch: { matchMode: nextMode, deckId: snapshot.deckId, pureDeckReplay: pureReplay },
      syncLobbyMembers: ctx.world.phase === 'LOBBY_WARMUP',
    },
  );
}
