import { disconnectAudioNode } from './audioBufferLoader.js';
import type {
  AudioContextFactory,
  AudioContextLike,
  AudioContextStateLike,
  GainNodeLike,
} from './types.js';

export interface SiblingAudioBuses {
  readonly ctx: AudioContextLike;
  readonly sfxGain: GainNodeLike;
  readonly bgmGain: GainNodeLike;
  readonly voiceGain: GainNodeLike;
}

interface AudioSessionNavigatorLike {
  readonly audioSession?: {
    type: string;
  };
}

interface UnlockEventTargetLike {
  addEventListener(type: string, listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(
    type: string,
    listener: () => void,
    options?: EventListenerOptions | boolean,
  ): void;
}

interface DocumentLifecycleTargetLike extends UnlockEventTargetLike {
  readonly hidden?: boolean;
}

export interface MobileAudioLifecycleCallbacks {
  readonly onUnlockGesture: () => void;
  readonly onContextRunning: () => void;
  readonly onContextBlocked: (state: 'suspended' | 'interrupted') => void;
  readonly onBackgroundHide: () => void;
  readonly onForegroundResume: () => void;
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
 * Creates an `AudioContext` wired with three sibling `GainNode` buses (`sfxGain`, `bgmGain`,
 * `voiceGain`) connected directly to `ctx.destination` so BGM and voice never suffer double
 * attenuation underneath `sfxGain` (`volume * 0.55`).
 */
export function createSiblingAudioBuses(
  createAudioContext: AudioContextFactory,
): SiblingAudioBuses | null {
  let created: AudioContextLike | null = null;
  let sfxGain: GainNodeLike | null = null;
  let bgmGain: GainNodeLike | null = null;
  let voiceGain: GainNodeLike | null = null;
  try {
    created = createAudioContext();
    if (!created) return null;
    sfxGain = created.createGain();
    bgmGain = created.createGain();
    voiceGain = created.createGain();
    sfxGain.connect(created.destination);
    bgmGain.connect(created.destination);
    voiceGain.connect(created.destination);
    return { ctx: created, sfxGain, bgmGain, voiceGain };
  } catch {
    disconnectAudioNode(sfxGain);
    disconnectAudioNode(bgmGain);
    disconnectAudioNode(voiceGain);
    try {
      void created?.close?.()?.catch(() => {});
    } catch {
      // Ignore close errors on partially initialized AudioContext
    }
    return null;
  }
}

export function teardownSiblingAudioBuses(buses: SiblingAudioBuses | null): void {
  if (!buses) return;
  disconnectAudioNode(buses.sfxGain);
  disconnectAudioNode(buses.bgmGain);
  disconnectAudioNode(buses.voiceGain);
  try {
    void buses.ctx.close?.()?.catch(() => {});
  } catch {
    // Ignore AudioContext close errors during teardown
  }
}

/**
 * Safely configures Safari's `navigator.audioSession.type = 'ambient'` so playback respects the
 * iOS hardware mute switch without throwing on non-Safari browsers or read-only environments.
 */
export function configureAmbientAudioSession(
  nav: AudioSessionNavigatorLike | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as AudioSessionNavigatorLike)
    : undefined,
): boolean {
  try {
    const session = nav?.audioSession;
    if (session && typeof session === 'object') {
      session.type = 'ambient';
      return true;
    }
  } catch {
    // Ignore unsupported or read-only navigator.audioSession implementations
  }
  return false;
}

/**
 * Manages re-arming iOS Safari / WeChat audio unlock listeners via `ctx.onstatechange`
 * (never `{ once: true }`) and page visibility / `pagehide` background suspend-resume.
 */
export class MobileAudioLifecycle {
  private readonly callbacks: MobileAudioLifecycleCallbacks;
  private ctx: AudioContextLike | null = null;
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
    if (getDocumentTarget()?.hidden) this.enterBackground();
    else this.leaveBackground();
  };

  private readonly handlePageHide = (): void => {
    if (!this.disposed) this.enterBackground();
  };

  private readonly handlePageShow = (): void => {
    if (!this.disposed && !getDocumentTarget()?.hidden) this.leaveBackground();
  };

  private readonly handleContextStateChange = (): void => {
    if (this.disposed || !this.ctx) return;
    const state = this.ctx.state;
    if (isAudioContextBlockedState(state)) {
      this.armUnlockListeners();
      this.callbacks.onContextBlocked(state);
      return;
    }
    this.disarmUnlockListeners();
    if (state === 'running' && !this.backgroundPaused) this.callbacks.onContextRunning();
  };

  constructor(callbacks: MobileAudioLifecycleCallbacks) {
    this.callbacks = callbacks;
  }

  isUnlockArmed(): boolean {
    return this.unlockListenersArmed;
  }

  isBackgroundPaused(): boolean {
    return this.backgroundPaused;
  }

  clearBackgroundPauseIfVisible(): void {
    if (this.backgroundPaused && !getDocumentTarget()?.hidden) this.backgroundPaused = false;
  }

  attachContext(ctx: AudioContextLike): void {
    if (this.disposed) return;
    if (this.ctx && this.ctx !== ctx) this.ctx.onstatechange = null;
    this.ctx = ctx;
    configureAmbientAudioSession();
    this.ensurePageLifecycleListeners();
    ctx.onstatechange = this.handleContextStateChange;
    this.syncContextState();
  }

  ensurePageLifecycleListeners(): void {
    if (this.disposed || this.pageListenersAttached) return;
    const win = getWindowTarget();
    const doc = getDocumentTarget();
    if (!win && !doc) return;
    this.pageListenersAttached = true;
    doc?.addEventListener('visibilitychange', this.handleVisibilityChange);
    win?.addEventListener('pagehide', this.handlePageHide);
    win?.addEventListener('pageshow', this.handlePageShow);
  }

  resumeContext(ctx: AudioContextLike): void {
    try {
      const p = ctx.resume?.();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            if (this.disposed || this.ctx !== ctx) return;
            this.syncContextState();
            if (!this.backgroundPaused && ctx.state === 'running') {
              this.callbacks.onContextRunning();
            }
          })
          .catch(() => {});
      }
    } catch {
      // Ignore synchronous resume errors on unsupported audio contexts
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
    this.disarmUnlockListeners();
    if (this.pageListenersAttached) {
      this.pageListenersAttached = false;
      getDocumentTarget()?.removeEventListener('visibilitychange', this.handleVisibilityChange);
      const win = getWindowTarget();
      win?.removeEventListener('pagehide', this.handlePageHide);
      win?.removeEventListener('pageshow', this.handlePageShow);
    }
    if (this.ctx) {
      this.ctx.onstatechange = null;
      this.ctx = null;
    }
  }

  private enterBackground(): void {
    if (this.backgroundPaused) return;
    this.backgroundPaused = true;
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
    const win = getWindowTarget();
    const doc = getDocumentTarget();
    if (!win && !doc) return;
    this.unlockListenersArmed = true;
    if (win) {
      for (const eventType of GESTURE_EVENTS) {
        win.addEventListener(eventType, this.handleUnlockGesture, GESTURE_ADD_OPTIONS);
      }
    }
    doc?.addEventListener('WeixinJSBridgeReady', this.handleUnlockGesture);
  }

  private disarmUnlockListeners(): void {
    if (!this.unlockListenersArmed) return;
    this.unlockListenersArmed = false;
    const win = getWindowTarget();
    if (win) {
      for (const eventType of GESTURE_EVENTS) {
        win.removeEventListener(eventType, this.handleUnlockGesture, GESTURE_REMOVE_OPTIONS);
      }
    }
    getDocumentTarget()?.removeEventListener('WeixinJSBridgeReady', this.handleUnlockGesture);
  }
}

function getWindowTarget(): UnlockEventTargetLike | null {
  if (
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function' ||
    typeof window.removeEventListener !== 'function'
  ) {
    return null;
  }
  return window as unknown as UnlockEventTargetLike;
}

function getDocumentTarget(): DocumentLifecycleTargetLike | null {
  if (
    typeof document === 'undefined' ||
    typeof document.addEventListener !== 'function' ||
    typeof document.removeEventListener !== 'function'
  ) {
    return null;
  }
  return document as unknown as DocumentLifecycleTargetLike;
}
