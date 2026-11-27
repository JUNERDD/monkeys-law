import { sanitizeFinite } from '@monkeys-law/shared';
import type { ModHookEventMap, ModHookName, ModRuntimePort } from '@monkeys-law/shared';
import type { BreakerTripEvent, CircuitBreaker } from '../circuitBreaker.js';
import { applyModCommands, type CommandApplyReport } from '../commandApplier.js';
import type { ResourceQuotaTracker } from '../quotaTracker.js';
import {
  getOrCreatePlayerTelemetry,
  isTelemetryTrackedActorId,
  type ActiveModSlotInfo,
  type WorldState,
} from '../world.js';

export interface ModHookExecutionRecord {
  readonly modId: string;
  readonly hook: ModHookName;
  readonly ok: boolean;
  readonly cpuMs: number;
  readonly timedOut: boolean;
  readonly errorCode?: string;
  readonly errorMessage?: string;
  readonly commands: CommandApplyReport;
}

export interface SingleModHookDispatchOptions {
  readonly world: WorldState;
  readonly slot: ActiveModSlotInfo;
  readonly modRuntime: ModRuntimePort;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly worldJson: string;
  readonly onBreakerTripped?: (event: BreakerTripEvent) => void;
  /**
   * When true, calls `circuitBreaker.finishModTick` immediately if the hook did not trip
   * (used for one-shot mid-round boss mutator `onRoundStart` outside the multi-hook tick loop).
   */
  readonly finalizeModTick?: boolean;
  /**
   * When false, skips crediting `slot.authorId` `modEffectsTriggered` telemetry (default `true`).
   */
  readonly recordAuthorTelemetry?: boolean;
}

export interface SingleModHookDispatchResult {
  readonly executed: boolean;
  readonly cpuMs: number;
  readonly record?: ModHookExecutionRecord;
  readonly tripEvent?: BreakerTripEvent;
}

const EMPTY_COMMAND_REPORT: CommandApplyReport = {
  total: 0,
  applied: 0,
  rejected: 0,
  rateLimited: 0,
  quotaCapped: 0,
  invalidViolations: 0,
  observedEffects: 0,
};

/**
 * Shared single-slot mod hook executor used by both `stepSimulation` and mid-round
 * boss-mutator `onRoundStart` installation so command application, telemetry, and
 * circuit-breaker recording have one single source of truth.
 */
export function dispatchSingleModHook<H extends ModHookName>(
  hook: H,
  event: ModHookEventMap[H],
  options: SingleModHookDispatchOptions,
): SingleModHookDispatchResult {
  const { world, slot, modRuntime, quotaTracker, circuitBreaker, worldJson } = options;

  if (hook === 'onRoundStart' && slot.roundStartFired === true) {
    return { executed: false, cpuMs: 0 };
  }
  if (
    slot.status === 'DISABLED_BY_BREAKER' ||
    slot.status === 'EVICTED' ||
    circuitBreaker.isTripped(slot.modId)
  ) {
    return { executed: false, cpuMs: 0 };
  }
  if (modRuntime.hasHook && !modRuntime.hasHook(slot.modId, hook)) {
    if (hook === 'onRoundStart') {
      slot.roundStartFired = true;
    }
    return { executed: false, cpuMs: 0 };
  }

  if (hook === 'onRoundStart') {
    slot.roundStartFired = true;
  }

  const execResult = modRuntime.dispatchHook(slot.modId, hook, worldJson, event);
  const cpuMs = Math.max(0, sanitizeFinite(execResult.cpuMs, 0));

  let cmdReport = EMPTY_COMMAND_REPORT;
  if (execResult.ok && execResult.commands.length > 0) {
    cmdReport = applyModCommands(world, slot.modId, execResult.commands, quotaTracker);
    if (
      options.recordAuthorTelemetry !== false &&
      cmdReport.observedEffects > 0 &&
      slot.authorId &&
      isTelemetryTrackedActorId(world, slot.authorId)
    ) {
      getOrCreatePlayerTelemetry(world.telemetry, slot.authorId).modEffectsTriggered +=
        cmdReport.observedEffects;
    }
  }

  const record: ModHookExecutionRecord = {
    modId: slot.modId,
    hook,
    ok: execResult.ok,
    cpuMs,
    timedOut: execResult.timedOut,
    ...(execResult.error?.code ? { errorCode: execResult.error.code } : {}),
    ...(execResult.error?.message ? { errorMessage: execResult.error.message } : {}),
    commands: cmdReport,
  };

  const tripReason = circuitBreaker.recordExecution(
    slot.modId,
    world.matchTick,
    execResult,
    cmdReport.invalidViolations,
    false,
  );

  if (tripReason !== null) {
    const tripEvent = circuitBreaker.executeTrip(
      world,
      slot.modId,
      tripReason,
      quotaTracker,
      modRuntime,
      slot.title,
      slot.titleZh,
    );
    options.onBreakerTripped?.(tripEvent);
    return { executed: true, cpuMs, record, tripEvent };
  }

  if (options.finalizeModTick) {
    circuitBreaker.finishModTick(slot.modId, world.matchTick);
  }
  slot.status = circuitBreaker.toModStatus(slot.modId);
  return { executed: true, cpuMs, record };
}
