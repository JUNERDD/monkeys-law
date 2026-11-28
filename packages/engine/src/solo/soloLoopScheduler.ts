import { MAX_CATCHUP_STEPS, TICK_MS } from '@monkeys-law/shared';

interface GlobalTimerHost {
  readonly setTimeout?: (cb: () => void, ms: number) => unknown;
  readonly clearTimeout?: (handle: unknown) => void;
}

function getTimerHost(): GlobalTimerHost {
  return globalThis as unknown as GlobalTimerHost;
}

/**
 * Runtime-neutral fixed-timestep loop scheduler (zero Node/DOM type dependencies;
 * works identically in browser Web Workers, main threads, and Node test runners).
 */
export class SoloLoopScheduler {
  private readonly onStep: () => void;
  private readonly isDisposed: () => boolean;
  private readonly nowMs: () => number;

  private running = false;
  private generation = 0;
  private timer: unknown = null;
  private stepMs = TICK_MS;
  private lastMs = 0;
  private accumulatorMs = 0;

  constructor(onStep: () => void, isDisposed: () => boolean, nowMs: () => number) {
    this.onStep = onStep;
    this.isDisposed = isDisposed;
    this.nowMs = nowMs;
  }

  isRunning(): boolean {
    return this.running;
  }

  resetTiming(): void {
    this.lastMs = this.nowMs();
    this.accumulatorMs = 0;
  }

  start(tickMs?: number): void {
    if (this.isDisposed() || this.running) return;
    this.stepMs = tickMs !== undefined && Number.isFinite(tickMs) && tickMs > 0 ? tickMs : TICK_MS;
    this.running = true;
    this.generation += 1;
    this.lastMs = this.nowMs();
    this.accumulatorMs = 0;
    this.scheduleNext(this.generation);
  }

  stop(): void {
    this.running = false;
    this.generation += 1;
    this.lastMs = 0;
    this.accumulatorMs = 0;
    if (this.timer !== null) {
      getTimerHost().clearTimeout?.(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(gen: number): void {
    if (!this.running || this.isDisposed() || this.generation !== gen) return;
    const timers = getTimerHost();
    if (typeof timers.setTimeout !== 'function') return;
    if (this.timer !== null) {
      timers.clearTimeout?.(this.timer);
      this.timer = null;
    }
    const remainingMs = Math.max(0, this.stepMs - this.accumulatorMs);
    const waitMs = Math.max(1, Math.ceil(remainingMs));
    this.timer = timers.setTimeout(() => {
      if (this.generation !== gen) return;
      this.timer = null;
      this.onWake(gen, waitMs);
    }, waitMs);
  }

  private onWake(gen: number, expectedWaitMs: number): void {
    if (!this.running || this.isDisposed() || this.generation !== gen) return;
    const now = this.nowMs();
    const deltaMs = now - this.lastMs;
    this.lastMs = now;

    if (deltaMs > 0) {
      this.accumulatorMs += deltaMs;
    } else if (deltaMs === 0) {
      this.accumulatorMs += expectedWaitMs;
    } else {
      this.accumulatorMs += this.stepMs;
    }

    let steps = 0;
    while (
      this.accumulatorMs >= this.stepMs &&
      steps < MAX_CATCHUP_STEPS &&
      this.running &&
      !this.isDisposed() &&
      this.generation === gen
    ) {
      this.accumulatorMs -= this.stepMs;
      steps += 1;
      this.onStep();
    }

    if (!this.running || this.isDisposed() || this.generation !== gen) return;
    if (this.accumulatorMs >= this.stepMs) {
      this.accumulatorMs = 0;
    }
    this.scheduleNext(gen);
  }
}
