import {
  DT,
  ROOM_CPU_BUDGET_MS_PER_TICK,
  ROUND_END_KO_BEAT_SEC,
  isPveMatchMode,
} from '@monkeys-law/shared';
import type {
  ModHookEventMap,
  ModHookName,
  ModRuntimePort,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { stepBots } from './bots.js';
import type { BreakerTripEvent, CircuitBreaker } from './circuitBreaker.js';
import {
  createEmptyTickPhysicsEvents,
  sanitizeAllStoredInputs,
  stepEndgameShrink,
  stepFallAndKo,
  stepPhysics,
  type TickPhysicsEvents,
} from './physics.js';
import { stepPveSimulation } from './pve.js';
import { stepSketchBots } from './sketch.js';
import type { ResourceQuotaTracker } from './quotaTracker.js';
import { buildServerSnapshot, buildWorldView } from './snapshot.js';
import { dispatchSingleModHook, type ModHookExecutionRecord } from './step/modHookDispatch.js';
import {
  assertWorldFinite,
  expireTimedModifiers,
  isRoundContender,
  recomputeAllModifiers,
  type ActiveModSlotInfo,
  type WorldState,
} from './world.js';

export { dispatchSingleModHook, type ModHookExecutionRecord } from './step/modHookDispatch.js';

export interface StepOptions {
  readonly modRuntime?: ModRuntimePort;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  /** Room-wide sandbox CPU budget per tick in ms (default `6.0`). */
  readonly roomCpuBudgetMs?: number;
  /** Optional synthetic events injected into Mod hooks on this tick (e.g., for dryRunVerifier). */
  readonly injectedHookEvents?: Partial<TickPhysicsEvents>;
  /** Override whether `onRoundStart` fires on this tick (defaults to `phase === 'ROUND_ACTIVE' && roundTick === 0`). */
  readonly runRoundStart?: boolean;
  /** Optional flag to skip `onTick` on the `onRoundStart` tick (default `false`). */
  readonly skipOnTickOnRoundStart?: boolean;
  /** Optional callback invoked immediately when a mod trips the circuit breaker. */
  readonly onBreakerTripped?: (event: BreakerTripEvent) => void;
}

export interface StepCoreResult {
  readonly physicsEvents: TickPhysicsEvents;
  readonly modExecutions: readonly ModHookExecutionRecord[];
  readonly totalModCpuMs: number;
  readonly roomBudgetExceeded: boolean;
  readonly breakerTrips: readonly BreakerTripEvent[];
  readonly roundShouldEnd: boolean;
  readonly snapshotRoundTick: number;
}

export interface StepResult {
  readonly snapshot: ServerSnapshot;
  readonly physicsEvents: TickPhysicsEvents;
  readonly modExecutions: readonly ModHookExecutionRecord[];
  readonly totalModCpuMs: number;
  readonly roomBudgetExceeded: boolean;
  readonly breakerTrips: readonly BreakerTripEvent[];
  readonly roundShouldEnd: boolean;
}

function mergePhysicsEvents(
  base: TickPhysicsEvents,
  injected?: Partial<TickPhysicsEvents>,
): TickPhysicsEvents {
  if (!injected) {
    return base;
  }
  return {
    dashEvents: [...base.dashEvents, ...(injected.dashEvents ?? [])],
    abilityEvents: [...base.abilityEvents, ...(injected.abilityEvents ?? [])],
    collideEvents: [...base.collideEvents, ...(injected.collideEvents ?? [])],
    entityHitEvents: [...base.entityHitEvents, ...(injected.entityHitEvents ?? [])],
    outEvents: [...base.outEvents, ...(injected.outEvents ?? [])],
    playerHitEvents: [...base.playerHitEvents, ...(injected.playerHitEvents ?? [])],
    blastPulses: [...base.blastPulses, ...(injected.blastPulses ?? [])],
  };
}

function runTickModHooks(
  world: WorldState,
  physicsEvents: TickPhysicsEvents,
  options: StepOptions,
): {
  readonly modExecutions: ModHookExecutionRecord[];
  readonly breakerTrips: BreakerTripEvent[];
  readonly totalModCpuMs: number;
  readonly roomBudgetExceeded: boolean;
} {
  const modExecutions: ModHookExecutionRecord[] = [];
  const breakerTrips: BreakerTripEvent[] = [];
  let totalModCpuMs = 0;
  let roomBudgetExceeded = false;

  const modRuntime = options.modRuntime;
  if (world.phase !== 'ROUND_ACTIVE' || !modRuntime || world.activeModSlots.length === 0) {
    return { modExecutions, breakerTrips, totalModCpuMs, roomBudgetExceeded };
  }

  const runnableSlots: ActiveModSlotInfo[] = [];
  for (let i = 0; i < world.activeModSlots.length; i++) {
    const slot = world.activeModSlots[i];
    if (
      slot &&
      slot.status !== 'DISABLED_BY_BREAKER' &&
      slot.status !== 'EVICTED' &&
      !options.circuitBreaker.isTripped(slot.modId)
    ) {
      runnableSlots.push(slot);
    }
  }

  if (runnableSlots.length === 0) {
    return { modExecutions, breakerTrips, totalModCpuMs, roomBudgetExceeded };
  }
  if (runnableSlots.length > 1) {
    runnableSlots.sort((a, b) => a.slotIndex - b.slotIndex);
  }

  const roomBudget = options.roomCpuBudgetMs ?? ROOM_CPU_BUDGET_MS_PER_TICK;
  const mergedEvents = mergePhysicsEvents(physicsEvents, options.injectedHookEvents);
  let cachedWorldJson: string | null = null;
  const getWorldJson = (): string => {
    if (cachedWorldJson === null) {
      cachedWorldJson = JSON.stringify(buildWorldView(world));
    }
    return cachedWorldJson;
  };
  const executedModIds = new Set<string>();

  const dispatchToAllSlots = <H extends ModHookName>(hook: H, event: ModHookEventMap[H]): void => {
    for (let sIdx = 0; sIdx < runnableSlots.length; sIdx++) {
      const slot = runnableSlots[sIdx];
      if (!slot) {
        continue;
      }
      if (hook === 'onRoundStart' && slot.roundStartFired === true) {
        continue;
      }
      if (
        slot.status === 'DISABLED_BY_BREAKER' ||
        slot.status === 'EVICTED' ||
        options.circuitBreaker.isTripped(slot.modId)
      ) {
        continue;
      }
      if (modRuntime.hasHook && !modRuntime.hasHook(slot.modId, hook)) {
        if (hook === 'onRoundStart') {
          slot.roundStartFired = true;
        }
        continue;
      }
      if (totalModCpuMs >= roomBudget) {
        roomBudgetExceeded = true;
        return;
      }

      const res = dispatchSingleModHook(hook, event, {
        world,
        slot,
        modRuntime,
        quotaTracker: options.quotaTracker,
        circuitBreaker: options.circuitBreaker,
        worldJson: getWorldJson(),
        ...(options.onBreakerTripped ? { onBreakerTripped: options.onBreakerTripped } : {}),
      });
      if (!res.executed) {
        continue;
      }
      totalModCpuMs += res.cpuMs;
      executedModIds.add(slot.modId);
      if (res.record) {
        modExecutions.push(res.record);
      }
      if (res.tripEvent) {
        breakerTrips.push(res.tripEvent);
      }
    }
  };

  const dispatchEventList = <H extends ModHookName>(
    hook: H,
    events: readonly ModHookEventMap[H][],
  ): void => {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev) {
        dispatchToAllSlots(hook, ev);
      }
    }
  };

  const shouldRunRoundStart = options.runRoundStart ?? world.roundTick === 0;
  if (shouldRunRoundStart) {
    dispatchToAllSlots('onRoundStart', undefined);
  }
  dispatchEventList('onPlayerDash', mergedEvents.dashEvents);
  dispatchEventList('onPlayerAbility', mergedEvents.abilityEvents);
  dispatchEventList('onPlayerHit', mergedEvents.playerHitEvents);
  dispatchEventList('onPlayerCollide', mergedEvents.collideEvents);
  dispatchEventList('onEntityHit', mergedEvents.entityHitEvents);
  dispatchEventList('onPlayerOut', mergedEvents.outEvents);
  if (!(shouldRunRoundStart && options.skipOnTickOnRoundStart)) {
    dispatchToAllSlots('onTick', undefined);
  }

  for (const slot of runnableSlots) {
    if (executedModIds.has(slot.modId) && !options.circuitBreaker.isTripped(slot.modId)) {
      options.circuitBreaker.finishModTick(slot.modId, world.matchTick);
      slot.status = options.circuitBreaker.toModStatus(slot.modId);
    }
  }

  return { modExecutions, breakerTrips, totalModCpuMs, roomBudgetExceeded };
}

function evaluatePvpRoundEnd(world: WorldState, wasSuddenDeath: boolean): boolean {
  if (world.phase !== 'ROUND_ACTIVE' || isPveMatchMode(world.matchMode) || world.pve !== null) {
    return false;
  }

  let contendersCount = 0;
  for (let i = 0; i < world.players.length; i++) {
    const candidate = world.players[i];
    if (candidate && isRoundContender(candidate)) {
      contendersCount++;
    }
  }

  if (wasSuddenDeath && world.phaseTimeLeftSec <= 0) {
    return true;
  }
  if (!world.arena.suddenDeath && world.phaseTimeLeftSec <= 0 && contendersCount <= 1) {
    return true;
  }
  if (contendersCount <= 1) {
    if (world.koBeatTimer === null) {
      world.koBeatTimer = ROUND_END_KO_BEAT_SEC;
    } else {
      const nextKoBeat = world.koBeatTimer - DT;
      world.koBeatTimer = nextKoBeat <= 1e-6 ? 0 : nextKoBeat;
      if (world.koBeatTimer <= 0) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Executes the core 30Hz deterministic platform-fighter simulation tick without packing a `ServerSnapshot`.
 * Used by `MatchMachine.tick()` so snapshot assembly runs strictly once after phase transitions.
 */
export function stepSimulationCore(world: WorldState, options: StepOptions): StepCoreResult {
  world.events.length = 0;
  world.matchTick += 1;

  sanitizeAllStoredInputs(world);
  stepBots(world);
  stepSketchBots(world);

  const wasSuddenDeath = world.arena.suddenDeath;
  const preStepEvents = createEmptyTickPhysicsEvents();
  if (world.phase !== 'LOBBY_WARMUP') {
    const nextPhaseTime = world.phaseTimeLeftSec - DT;
    world.phaseTimeLeftSec = nextPhaseTime <= 1e-6 ? 0 : nextPhaseTime;
  }
  if (expireTimedModifiers(world)) {
    recomputeAllModifiers(world);
  }
  stepEndgameShrink(world, preStepEvents);

  let physicsEvents = preStepEvents;
  if (world.phase === 'LOBBY_WARMUP' || world.phase === 'ROUND_ACTIVE') {
    const stepEvs = stepPhysics(world);
    stepFallAndKo(world, stepEvs);
    if (world.phase === 'ROUND_ACTIVE' && world.pve !== null) {
      stepPveSimulation(world, stepEvs);
    }
    physicsEvents =
      preStepEvents.outEvents.length > 0
        ? {
            ...stepEvs,
            outEvents: [...preStepEvents.outEvents, ...stepEvs.outEvents],
          }
        : stepEvs;
  }

  const { modExecutions, breakerTrips, totalModCpuMs, roomBudgetExceeded } = runTickModHooks(
    world,
    physicsEvents,
    options,
  );

  assertWorldFinite(world);

  const roundShouldEnd = evaluatePvpRoundEnd(world, wasSuddenDeath);
  const snapshotRoundTick = world.roundTick;

  if (world.phase === 'ROUND_ACTIVE') {
    world.roundTick += 1;
  }

  return {
    physicsEvents,
    modExecutions,
    totalModCpuMs,
    roomBudgetExceeded,
    breakerTrips,
    roundShouldEnd,
    snapshotRoundTick,
  };
}

/**
 * Executes the exact 8-step 30Hz deterministic platform-fighter simulation tick.
 */
export function stepSimulation(world: WorldState, options: StepOptions): StepResult {
  const core = stepSimulationCore(world, options);
  const snapshot = buildServerSnapshot(world, { roundTickOverride: core.snapshotRoundTick });

  return {
    snapshot,
    physicsEvents: core.physicsEvents,
    modExecutions: core.modExecutions,
    totalModCpuMs: core.totalModCpuMs,
    roomBudgetExceeded: core.roomBudgetExceeded,
    breakerTrips: core.breakerTrips,
    roundShouldEnd: core.roundShouldEnd,
  };
}
