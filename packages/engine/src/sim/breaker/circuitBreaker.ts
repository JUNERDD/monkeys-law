import {
  BREAKER_CONSECUTIVE_ERRORS,
  BREAKER_EXTREME_STALL_MS,
  BREAKER_INVALID_CMDS_IN_WINDOW,
  BREAKER_TIMEOUTS_IN_WINDOW,
  BREAKER_WINDOW_TICKS,
  MOD_CPU_HARD_MS,
} from '@monkeys-law/shared';
import type { ModRuntimePort, ModStatus, SandboxExecResult } from '@monkeys-law/shared';
import type { ResourceQuotaTracker } from '../quotaTracker.js';
import type { WorldState } from '../world.js';
import {
  buildBreakerTripSensoryEvents,
  createBreakerRecord,
  type BreakerState,
  type BreakerTripEvent,
  type BreakerTripReason,
  type InternalModBreakerRecord,
  type ModBreakerSnapshot,
} from './types.js';

/**
 * Single Source of Truth for the engine-side circuit breaker:
 * `ACTIVE -> DEGRADED -> TRIPPED_DISABLED` over monotonic `matchTick` 20-tick sliding windows.
 *
 * Trip conditions:
 * (a) 3 consecutive runtime errors (`!result.ok`, reset to 0 on a clean tick)
 * (b) 3 CPU timeouts (`> 2.0 ms` or `timedOut`) in 20-tick sliding window, OR single stall `> 15 ms`
 * (c) `> 50` invalid/NaN/unauthorized commands in 20-tick sliding window
 *     (benign entity/zone quota caps and token-bucket rate-limit drops NEVER increment this counter).
 */
export class CircuitBreaker {
  private readonly records = new Map<string, InternalModBreakerRecord>();

  private getOrCreate(modId: string): InternalModBreakerRecord {
    let rec = this.records.get(modId);
    if (!rec) {
      rec = createBreakerRecord();
      this.records.set(modId, rec);
    }
    return rec;
  }

  private pruneWindow(rec: InternalModBreakerRecord, matchTick: number): void {
    let tWrite = 0;
    for (let i = 0; i < rec.timeoutTicks.length; i++) {
      const tick = rec.timeoutTicks[i];
      if (tick !== undefined && matchTick - tick < BREAKER_WINDOW_TICKS) {
        rec.timeoutTicks[tWrite++] = tick;
      }
    }
    rec.timeoutTicks.length = tWrite;

    let vWrite = 0;
    for (let i = 0; i < rec.violationEvents.length; i++) {
      const ev = rec.violationEvents[i];
      if (ev && matchTick - ev.matchTick < BREAKER_WINDOW_TICKS) {
        rec.violationEvents[vWrite++] = ev;
      }
    }
    rec.violationEvents.length = vWrite;
  }

  private countViolations(rec: InternalModBreakerRecord): number {
    let sum = 0;
    for (let i = 0; i < rec.violationEvents.length; i++) {
      sum += rec.violationEvents[i]?.count ?? 0;
    }
    return sum;
  }

  private updateNonTrippedState(rec: InternalModBreakerRecord): void {
    if (rec.state === 'TRIPPED_DISABLED') {
      return;
    }
    if (rec.consecutiveErrors > 0 || rec.timeoutTicks.length > 0 || this.countViolations(rec) > 0) {
      rec.state = 'DEGRADED';
    } else {
      rec.state = 'ACTIVE';
    }
  }

  getState(modId: string): BreakerState {
    return this.records.get(modId)?.state ?? 'ACTIVE';
  }

  toModStatus(modId: string): ModStatus {
    const state = this.getState(modId);
    if (state === 'TRIPPED_DISABLED') {
      return 'DISABLED_BY_BREAKER';
    }
    return state;
  }

  getSnapshot(modId: string, matchTick?: number): ModBreakerSnapshot {
    const rec = this.records.get(modId);
    if (!rec) {
      return {
        modId,
        state: 'ACTIVE',
        consecutiveErrors: 0,
        timeoutsInWindow: 0,
        violationsInWindow: 0,
        tripReason: null,
      };
    }
    if (matchTick !== undefined) {
      this.pruneWindow(rec, matchTick);
    }
    return {
      modId,
      state: rec.state,
      consecutiveErrors: rec.consecutiveErrors,
      timeoutsInWindow: rec.timeoutTicks.length,
      violationsInWindow: this.countViolations(rec),
      tripReason: rec.tripReason,
    };
  }

  isTripped(modId: string): boolean {
    return this.records.get(modId)?.state === 'TRIPPED_DISABLED';
  }

  removeMod(modId: string): void {
    this.records.delete(modId);
  }

  clearAll(): void {
    this.records.clear();
  }

  /**
   * Records a single sandbox hook execution and any invalid/NaN/unauthorized command violations.
   * Returns a `BreakerTripReason` if this execution crosses a trip threshold, else `null`.
   */
  recordExecution(
    modId: string,
    matchTick: number,
    execResult: Pick<
      SandboxExecResult,
      'ok' | 'cpuMs' | 'timedOut' | 'oom' | 'batchTooLarge' | 'storeTooLarge' | 'error'
    >,
    invalidCommandViolations = 0,
    isEndOfTick = true,
  ): BreakerTripReason | null {
    const rec = this.getOrCreate(modId);
    if (rec.state === 'TRIPPED_DISABLED') {
      return null;
    }

    if (rec.currentTick !== matchTick) {
      rec.currentTick = matchTick;
      rec.ranThisTick = false;
      rec.hadErrorThisTick = false;
    }
    rec.ranThisTick = true;

    this.pruneWindow(rec, matchTick);

    const cpuMs = Number.isFinite(execResult.cpuMs) ? execResult.cpuMs : 0;

    if (cpuMs > BREAKER_EXTREME_STALL_MS) {
      rec.state = 'TRIPPED_DISABLED';
      rec.tripReason = 'EXTREME_STALL';
      return 'EXTREME_STALL';
    }

    if (execResult.timedOut || cpuMs > MOD_CPU_HARD_MS) {
      if (rec.lastTimeoutTick !== matchTick) {
        rec.lastTimeoutTick = matchTick;
        rec.timeoutTicks.push(matchTick);
      }
      if (rec.timeoutTicks.length >= BREAKER_TIMEOUTS_IN_WINDOW) {
        rec.state = 'TRIPPED_DISABLED';
        rec.tripReason = 'CPU_TIMEOUTS';
        return 'CPU_TIMEOUTS';
      }
    }

    const isRuntimeError =
      !execResult.ok ||
      execResult.oom ||
      execResult.batchTooLarge ||
      execResult.storeTooLarge ||
      execResult.error !== undefined;

    if (isRuntimeError) {
      if (!rec.hadErrorThisTick) {
        rec.hadErrorThisTick = true;
        rec.consecutiveErrors += 1;
      }
      if (rec.consecutiveErrors >= BREAKER_CONSECUTIVE_ERRORS) {
        rec.state = 'TRIPPED_DISABLED';
        rec.tripReason = 'CONSECUTIVE_ERRORS';
        return 'CONSECUTIVE_ERRORS';
      }
    } else if (isEndOfTick && !rec.hadErrorThisTick) {
      rec.consecutiveErrors = 0;
    }

    if (invalidCommandViolations > 0) {
      rec.violationEvents.push({ matchTick, count: invalidCommandViolations });
      if (this.countViolations(rec) > BREAKER_INVALID_CMDS_IN_WINDOW) {
        rec.state = 'TRIPPED_DISABLED';
        rec.tripReason = 'INVALID_COMMANDS';
        return 'INVALID_COMMANDS';
      }
    }

    this.updateNonTrippedState(rec);
    return null;
  }

  /**
   * Finalizes per-tick consecutive error tracking for a mod after all of its hooks
   * for `matchTick` have completed.
   */
  finishModTick(modId: string, matchTick: number): void {
    const rec = this.records.get(modId);
    if (!rec || rec.state === 'TRIPPED_DISABLED') {
      return;
    }
    if (rec.currentTick === matchTick && rec.ranThisTick && !rec.hadErrorThisTick) {
      rec.consecutiveErrors = 0;
    }
    this.pruneWindow(rec, matchTick);
    this.updateNonTrippedState(rec);
  }

  /**
   * Executes the atomic breaker trip action: marks disabled, unloads mod,
   * cleans up all resources + modifiers, and emits `zap` + `confetti` + referee announce.
   */
  executeTrip(
    world: WorldState,
    modId: string,
    reason: BreakerTripReason,
    quotaTracker: ResourceQuotaTracker,
    modRuntime?: ModRuntimePort,
    ruleTitle?: string,
    ruleTitleZh?: string,
  ): BreakerTripEvent {
    const rec = this.getOrCreate(modId);
    rec.state = 'TRIPPED_DISABLED';
    rec.tripReason = reason;

    let displayTitle = ruleTitle;
    let displayTitleZh = ruleTitleZh;
    for (const slot of world.activeModSlots) {
      if (slot.modId === modId) {
        slot.status = 'DISABLED_BY_BREAKER';
        if (!displayTitle && slot.title) {
          displayTitle = slot.title;
        }
        if (!displayTitleZh && slot.titleZh) {
          displayTitleZh = slot.titleZh;
        }
      }
    }

    if (modRuntime) {
      try {
        modRuntime.unloadMod(modId);
      } catch {
        // Defensive: never let runtime teardown throw into the 30Hz simulation loop
      }
    }

    const { removedEntities, removedZones } = quotaTracker.cleanupModResources(world, modId);
    const { detail, events } = buildBreakerTripSensoryEvents(
      modId,
      reason,
      displayTitle,
      displayTitleZh,
    );
    world.events.push(...events);

    return {
      modId,
      reason,
      matchTick: world.matchTick,
      detail,
      removedEntities,
      removedZones,
    };
  }
}
