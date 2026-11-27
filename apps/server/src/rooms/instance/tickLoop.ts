import { MAX_CATCHUP_STEPS } from '@monkeys-law/shared';
import { STEP_NS } from './types.js';

export { MAX_CATCHUP_STEPS };

export interface RoomSchedulerOptions {
  readonly maxCatchupSteps?: number;
  readonly nowNs?: () => bigint;
}

/**
 * 30Hz fixed-timestep loop (`process.hrtime.bigint()`, bounded catchup with
 * step-time compensation and anti-spiral clamping) paired with the room's
 * single idle-eviction timer.
 */
export class RoomScheduler {
  private readonly onTickStep: () => void;
  private readonly isDisposed: () => boolean;
  private readonly maxCatchupSteps: number;
  private readonly nowNs: () => bigint;

  private loopTimer: ReturnType<typeof setTimeout> | null = null;
  private loopRunning = false;
  private loopGeneration = 0;
  private lastLoopNs = 0n;
  private accumulatorNs = 0n;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(onTickStep: () => void, isDisposed: () => boolean, options?: RoomSchedulerOptions) {
    this.onTickStep = onTickStep;
    this.isDisposed = isDisposed;
    this.maxCatchupSteps = Math.max(1, Math.trunc(options?.maxCatchupSteps ?? MAX_CATCHUP_STEPS));
    this.nowNs = options?.nowNs ?? (() => process.hrtime.bigint());
  }

  isLoopRunning(): boolean {
    return this.loopRunning;
  }

  startLoop(): void {
    if (this.isDisposed() || this.loopRunning) {
      return;
    }
    this.loopRunning = true;
    this.loopGeneration += 1;
    this.lastLoopNs = this.nowNs();
    this.accumulatorNs = 0n;
    this.scheduleNextTick(this.loopGeneration);
  }

  stopLoop(): void {
    this.loopRunning = false;
    this.loopGeneration += 1;
    if (this.loopTimer !== null) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private scheduleNextTick(generation: number): void {
    if (!this.loopRunning || this.isDisposed() || this.loopGeneration !== generation) {
      return;
    }
    if (this.loopTimer !== null) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    const elapsedSinceLastNs = this.nowNs() - this.lastLoopNs;
    const effectiveAccumNs =
      this.accumulatorNs + (elapsedSinceLastNs > 0n ? elapsedSinceLastNs : 0n);
    const remainingNs = STEP_NS > effectiveAccumNs ? STEP_NS - effectiveAccumNs : 0n;
    // Ceiling to whole ms avoids waking 0.3ms early and burning an extra 1ms timer hop
    const waitMs =
      remainingNs === 0n
        ? 1
        : Math.max(1, Math.min(34, Number((remainingNs + 999_999n) / 1_000_000n)));
    this.loopTimer = setTimeout(() => {
      if (this.loopGeneration !== generation) {
        return;
      }
      this.loopTimer = null;
      this.onLoopWake(generation);
    }, waitMs);
  }

  private onLoopWake(generation: number): void {
    if (!this.loopRunning || this.isDisposed() || this.loopGeneration !== generation) {
      return;
    }
    const nowNs = this.nowNs();
    const deltaNs = nowNs - this.lastLoopNs;
    this.lastLoopNs = nowNs;

    if (deltaNs > 0n) {
      this.accumulatorNs += deltaNs;
    }

    // Bounded fixed-timestep catchup: absorbs brief OS timer spikes (up to
    // maxCatchupSteps) while clamping severe stalls so the loop never spirals.
    let steps = 0;
    while (
      this.accumulatorNs >= STEP_NS &&
      steps < this.maxCatchupSteps &&
      this.loopRunning &&
      !this.isDisposed() &&
      this.loopGeneration === generation
    ) {
      this.accumulatorNs -= STEP_NS;
      steps += 1;
      this.onTickStep();
    }

    // If onTickStep() synchronously stopped or restarted the loop, abort this
    // stale wake so it never mutates the new generation or schedules a duplicate timer.
    if (!this.loopRunning || this.isDisposed() || this.loopGeneration !== generation) {
      return;
    }

    if (this.accumulatorNs >= STEP_NS) {
      this.accumulatorNs = 0n;
    }

    this.scheduleNextTick(generation);
  }

  scheduleIdleEviction(delayMs: number, onExpire: () => void): void {
    if (this.isDisposed() || this.idleTimer !== null) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.isDisposed()) {
        onExpire();
      }
    }, delayMs);
  }

  cancelIdleEviction(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  stopAll(): void {
    this.cancelIdleEviction();
    this.stopLoop();
  }
}
