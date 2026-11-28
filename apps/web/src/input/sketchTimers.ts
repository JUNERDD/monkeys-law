import { clamp } from '@monkeys-law/shared';

/** Coalesces high-frequency pointermove draft updates to at most one sync per animation frame. */
export class SketchDraftRafBatcher {
  private readonly onFlush: () => void;
  private dirty = false;
  private rafId: number | null = null;
  private win: Window | null = null;

  constructor(onFlush: () => void) {
    this.onFlush = onFlush;
  }

  setWindow(win: Window | null): void {
    this.win = win;
  }

  schedule(): void {
    this.dirty = true;
    if (this.rafId !== null) return;
    if (this.win && typeof this.win.requestAnimationFrame === 'function') {
      this.rafId = this.win.requestAnimationFrame(this.handleRaf);
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      this.rafId = requestAnimationFrame(this.handleRaf);
      return;
    }
    this.dirty = false;
    this.onFlush();
  }

  flushNow(): void {
    const wasDirty = this.dirty;
    this.cancel();
    if (wasDirty) this.onFlush();
  }

  cancel(): void {
    this.dirty = false;
    if (this.rafId === null) return;
    const id = this.rafId;
    this.rafId = null;
    if (this.win && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(id);
    } else if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    }
  }

  private readonly handleRaf = (): void => {
    this.rafId = null;
    if (!this.dirty) return;
    this.dirty = false;
    this.onFlush();
  };
}

/** Tracks the multi-stroke composition deadline so aborted/<8px 2nd attempts resume or commit cleanly. */
export class SecondStrokeWindowTimer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private deadlineMs = 0;
  private windowMs = 420;

  constructor(private readonly onExpire: () => void) {}

  isArmed(): boolean {
    return this.timer !== null;
  }

  getWindowMs(): number {
    return this.windowMs;
  }

  getRemainingMs(nowMs = Date.now()): number {
    return this.timer !== null ? Math.max(0, this.deadlineMs - nowMs) : 0;
  }

  getTimeLeftRatio(nowMs = Date.now()): number {
    return this.timer !== null && this.windowMs > 0
      ? clamp((this.deadlineMs - nowMs) / this.windowMs, 0, 1)
      : 0;
  }

  start(windowMs: number): void {
    this.windowMs = windowMs;
    this.deadlineMs = Date.now() + windowMs;
    this.arm(windowMs);
  }

  pause(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  resume(): boolean {
    const remainingMs = this.deadlineMs - Date.now();
    if (remainingMs > 0) {
      this.arm(remainingMs);
      return true;
    }
    this.clear();
    return false;
  }

  clear(): void {
    this.pause();
    this.deadlineMs = 0;
  }

  private arm(delayMs: number): void {
    this.pause();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.deadlineMs = 0;
      this.onExpire();
    }, delayMs);
  }
}

/** Lightweight subscriber hub for touch freehand state changes and 30Hz hitstun/KO interrupts. */
export class TouchSketchEventBus {
  private readonly stateListeners = new Set<(freehandActive: boolean) => void>();
  private readonly interruptListeners = new Set<() => void>();

  subscribeState(listener: (freehandActive: boolean) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  subscribeInterrupt(listener: () => void): () => void {
    this.interruptListeners.add(listener);
    return () => {
      this.interruptListeners.delete(listener);
    };
  }

  emitState(freehandActive: boolean): void {
    for (const listener of this.stateListeners) {
      listener(freehandActive);
    }
  }

  emitInterrupt(): void {
    for (const listener of this.interruptListeners) {
      listener();
    }
  }
}
