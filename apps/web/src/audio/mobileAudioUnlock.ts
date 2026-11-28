import {
  configureAmbientAudioSession,
  createSiblingAudioBuses,
  teardownSiblingAudioBuses,
  type SiblingAudioBuses,
} from './audioBusHelpers.js';
import type { AudioContextLike, AudioContextStateLike } from './types.js';

export { configureAmbientAudioSession, createSiblingAudioBuses, teardownSiblingAudioBuses };
export type { SiblingAudioBuses };

interface EventTargetLike {
  readonly hidden?: boolean;
  addEventListener(type: string, listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(
    type: string,
    listener: () => void,
    options?: EventListenerOptions | boolean,
  ): void;
}

export interface MobileAudioLifecycleCallbacks {
  readonly onUnlockGesture: () => void;
  readonly onContextRunning: () => void;
  readonly onContextBlocked: (state: 'suspended' | 'interrupted') => void;
  readonly onBackgroundHide: () => void;
  readonly onForegroundResume: () => void;
}

interface PendingResumeState {
  readonly gen: number;
  readonly ctx: AudioContextLike;
  readonly waiters: Set<(running: boolean) => void>;
}

const GESTURE_EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;
const GESTURE_ADD_OPTIONS: AddEventListenerOptions = { capture: true, passive: true };
const GESTURE_REMOVE_OPTIONS: EventListenerOptions = { capture: true };

export function isAudioContextBlockedState(
  state: AudioContextStateLike,
): state is 'suspended' | 'interrupted' {
  return state === 'suspended' || state === 'interrupted';
}

/**
 * Manages re-arming iOS Safari / WeChat audio unlock listeners via `ctx.onstatechange`
 * (never `{ once: true }`), cancellable `ctx.resume()` waits, and page visibility lifecycle.
 */
export class MobileAudioLifecycle {
  private readonly callbacks: MobileAudioLifecycleCallbacks;
  private ctx: AudioContextLike | null = null;
  private pendingResume: PendingResumeState | null = null;
  private resumeGen = 0;
  private unlockListenersArmed = false;
  private pageListenersAttached = false;
  private backgroundPaused = false;
  private disposed = false;

  private readonly handleUnlockGesture = (): void => {
    if (this.disposed) return;
    this.callbacks.onUnlockGesture();
    this.syncContextState();
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed) return;
    if (getDomTarget('document')?.hidden) this.enterBackground();
    else this.leaveBackground();
  };

  private readonly handlePageHide = (): void => {
    if (!this.disposed) this.enterBackground();
  };

  private readonly handlePageShow = (): void => {
    if (!this.disposed && !getDomTarget('document')?.hidden) this.leaveBackground();
  };

  private readonly handleContextStateChange = (): void => {
    if (this.disposed || !this.ctx) return;
    const state = this.ctx.state;
    if (isAudioContextBlockedState(state)) {
      this.resumeGen += 1;
      this.settlePendingResume(false);
      this.armUnlockListeners();
      this.callbacks.onContextBlocked(state);
      return;
    }
    this.disarmUnlockListeners();
    if (state === 'running' && !this.backgroundPaused) {
      this.resumeGen += 1;
      this.settlePendingResume(true);
      this.callbacks.onContextRunning();
    } else if (state === 'closed') {
      this.resumeGen += 1;
      this.settlePendingResume(false);
    }
  };

  constructor(callbacks: MobileAudioLifecycleCallbacks) {
    this.callbacks = callbacks;
  }

  isUnlockArmed = (): boolean => this.unlockListenersArmed;
  isBackgroundPaused = (): boolean => this.backgroundPaused;
  getPendingResumeWaiterCount = (): number => this.pendingResume?.waiters.size ?? 0;

  clearBackgroundPauseIfVisible(): void {
    if (this.backgroundPaused && !getDomTarget('document')?.hidden) this.backgroundPaused = false;
  }

  attachContext(ctx: AudioContextLike): void {
    if (this.disposed) return;
    if (this.ctx && this.ctx !== ctx) {
      this.ctx.onstatechange = null;
      this.resumeGen += 1;
      this.settlePendingResume(false);
    }
    this.ctx = ctx;
    configureAmbientAudioSession();
    this.ensurePageLifecycleListeners();
    ctx.onstatechange = this.handleContextStateChange;
    this.syncContextState();
  }

  ensurePageLifecycleListeners(): void {
    if (this.disposed || this.pageListenersAttached) return;
    const win = getDomTarget('window');
    const doc = getDomTarget('document');
    if (!win && !doc) return;
    this.pageListenersAttached = true;
    doc?.addEventListener('visibilitychange', this.handleVisibilityChange);
    win?.addEventListener('pagehide', this.handlePageHide);
    win?.addEventListener('pageshow', this.handlePageShow);
  }

  resumeContext(ctx: AudioContextLike): Promise<boolean> {
    const isRunning = (): boolean => ctx.state === 'running';
    if (this.disposed || ctx.state === 'closed') return Promise.resolve(false);
    if (isRunning()) return Promise.resolve(!this.backgroundPaused);
    const pending = this.startPendingResume(ctx);
    if (!pending) return Promise.resolve(isRunning() && !this.backgroundPaused);
    return new Promise<boolean>((resolve) => {
      pending.waiters.add(resolve);
    });
  }

  waitForContextRunning(ctx: AudioContextLike, signal?: AbortSignal): Promise<boolean> {
    const isRunning = (): boolean => ctx.state === 'running';
    if (this.disposed || this.backgroundPaused || signal?.aborted || ctx.state === 'closed') {
      return Promise.resolve(false);
    }
    if (isRunning()) return Promise.resolve(true);
    const pending =
      this.pendingResume?.ctx === ctx ? this.pendingResume : this.startPendingResume(ctx);
    if (!pending) return Promise.resolve(isRunning() && !this.backgroundPaused);
    if (!signal) {
      return new Promise<boolean>((resolve) => {
        pending.waiters.add(resolve);
      });
    }
    return new Promise<boolean>((resolve) => {
      const onSettle = (running: boolean) => {
        signal.removeEventListener('abort', onAbort);
        resolve(!signal.aborted && running);
      };
      const onAbort = () => {
        pending.waiters.delete(onSettle);
        resolve(false);
      };
      pending.waiters.add(onSettle);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  private startPendingResume(ctx: AudioContextLike): PendingResumeState | null {
    const isRunning = (): boolean => ctx.state === 'running';
    const waiters =
      this.pendingResume?.ctx === ctx
        ? this.pendingResume.waiters
        : new Set<(running: boolean) => void>();
    if (this.pendingResume && this.pendingResume.ctx !== ctx) this.settlePendingResume(false);
    const gen = ++this.resumeGen;
    const pending: PendingResumeState = { gen, ctx, waiters };
    this.pendingResume = pending;
    try {
      const raw = ctx.resume?.();
      if (!raw || typeof raw.then !== 'function') {
        this.syncContextState();
        this.settlePendingResume(isRunning() && !this.backgroundPaused);
        return null;
      }
      void raw.then(
        () => {
          if (this.disposed || this.ctx !== ctx || this.resumeGen !== gen) return;
          this.syncContextState();
          const running = !this.backgroundPaused && isRunning();
          this.settlePendingResume(running);
          if (running) this.callbacks.onContextRunning();
        },
        () => {
          if (this.disposed || this.ctx !== ctx || this.resumeGen !== gen) return;
          this.syncContextState();
          this.settlePendingResume(false);
        },
      );
      return pending;
    } catch {
      this.settlePendingResume(false);
      return null;
    }
  }

  syncContextState(): void {
    if (this.disposed || !this.ctx) return;
    if (isAudioContextBlockedState(this.ctx.state)) this.armUnlockListeners();
    else this.disarmUnlockListeners();
  }

  dispose(): void {
    this.disposed = true;
    this.backgroundPaused = false;
    this.resumeGen += 1;
    this.settlePendingResume(false);
    this.disarmUnlockListeners();
    if (this.pageListenersAttached) {
      this.pageListenersAttached = false;
      getDomTarget('document')?.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
      const win = getDomTarget('window');
      win?.removeEventListener('pagehide', this.handlePageHide);
      win?.removeEventListener('pageshow', this.handlePageShow);
    }
    if (this.ctx) {
      this.ctx.onstatechange = null;
      this.ctx = null;
    }
  }

  private settlePendingResume(running: boolean): void {
    const pending = this.pendingResume;
    if (!pending) return;
    this.pendingResume = null;
    for (const notify of pending.waiters) notify(running);
    pending.waiters.clear();
  }

  private enterBackground(): void {
    if (this.backgroundPaused) return;
    this.backgroundPaused = true;
    this.resumeGen += 1;
    this.settlePendingResume(false);
    this.callbacks.onBackgroundHide();
    if (this.ctx && this.ctx.state === 'running') {
      try {
        void this.ctx.suspend?.()?.catch(() => {});
      } catch {
        // Ignore suspend errors in headless or unsupported audio contexts
      }
    }
  }

  private leaveBackground(): void {
    if (!this.backgroundPaused) return;
    this.backgroundPaused = false;
    this.callbacks.onForegroundResume();
  }

  private armUnlockListeners(): void {
    if (this.disposed || this.unlockListenersArmed) return;
    const win = getDomTarget('window');
    const doc = getDomTarget('document');
    if (!win && !doc) return;
    this.unlockListenersArmed = true;
    if (win) {
      for (const type of GESTURE_EVENTS) {
        win.addEventListener(type, this.handleUnlockGesture, GESTURE_ADD_OPTIONS);
      }
    }
    doc?.addEventListener('WeixinJSBridgeReady', this.handleUnlockGesture);
  }

  private disarmUnlockListeners(): void {
    if (!this.unlockListenersArmed) return;
    this.unlockListenersArmed = false;
    const win = getDomTarget('window');
    if (win) {
      for (const type of GESTURE_EVENTS) {
        win.removeEventListener(type, this.handleUnlockGesture, GESTURE_REMOVE_OPTIONS);
      }
    }
    getDomTarget('document')?.removeEventListener('WeixinJSBridgeReady', this.handleUnlockGesture);
  }
}

function getDomTarget(kind: 'window' | 'document'): EventTargetLike | null {
  const raw =
    kind === 'window'
      ? typeof window !== 'undefined'
        ? window
        : null
      : typeof document !== 'undefined'
        ? document
        : null;
  if (
    !raw ||
    typeof raw.addEventListener !== 'function' ||
    typeof raw.removeEventListener !== 'function'
  ) {
    return null;
  }
  return raw as unknown as EventTargetLike;
}
