import { useEffect } from 'react';

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface WakeLockNavigatorLike {
  readonly wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockDocumentLike {
  readonly visibilityState: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface WakeLockEnv {
  readonly navigator?: WakeLockNavigatorLike | null;
  readonly document?: WakeLockDocumentLike | null;
  readonly onStateChange?: (state: 'acquired' | 'released' | 'ignored') => void;
}

export interface WakeLockController {
  readonly start: () => void;
  readonly dispose: () => void;
  readonly isHeld: () => boolean;
}

/**
 * Creates a leak-safe Screen Wake Lock controller:
 * - Requests `navigator.wakeLock.request('screen')` inside `try/catch` (silently ignoring `NotAllowedError`).
 * - Guards async acquisition with a `cancelled` boolean + monotonic generation so if unmount or
 *   document hide occurs while `request('screen')` is pending, the resolved sentinel calls
 *   `release()` immediately instead of leaking.
 * - Re-acquires automatically when `visibilitychange` returns to `'visible'`.
 */
export function createWakeLockController(env?: WakeLockEnv): WakeLockController {
  const nav =
    env && 'navigator' in env
      ? env.navigator
      : typeof navigator !== 'undefined'
        ? (navigator as unknown as WakeLockNavigatorLike)
        : null;
  const doc =
    env && 'document' in env
      ? env.document
      : typeof document !== 'undefined'
        ? (document as unknown as WakeLockDocumentLike)
        : null;

  let cancelled = false;
  let started = false;
  let generation = 0;
  let sentinel: WakeLockSentinelLike | null = null;

  const handleSentinelRelease = () => {
    sentinel = null;
    env?.onStateChange?.('released');
  };

  const releaseCurrent = () => {
    const current = sentinel;
    sentinel = null;
    if (!current) {
      return;
    }
    try {
      current.removeEventListener?.('release', handleSentinelRelease);
    } catch {
      // Ignore cleanup listener errors on already-released sentinels
    }
    try {
      void Promise.resolve(current.release()).catch(() => {});
    } catch {
      // Ignore synchronous release errors
    }
    env?.onStateChange?.('released');
  };

  const acquire = () => {
    if (cancelled || !started) {
      return;
    }
    if (doc && doc.visibilityState !== 'visible') {
      return;
    }
    const wakeLockApi = nav?.wakeLock;
    if (!wakeLockApi || typeof wakeLockApi.request !== 'function') {
      return;
    }
    if (sentinel && !sentinel.released) {
      return;
    }

    const attemptGen = ++generation;
    let pending: Promise<WakeLockSentinelLike>;
    try {
      pending = wakeLockApi.request('screen');
    } catch {
      env?.onStateChange?.('ignored');
      return;
    }

    void pending
      .then((acquired) => {
        const hiddenNow = doc !== null && doc !== undefined && doc.visibilityState !== 'visible';
        if (cancelled || !started || hiddenNow || attemptGen !== generation) {
          try {
            void Promise.resolve(acquired.release()).catch(() => {});
          } catch {
            // Ignore release errors on stale sentinel
          }
          return;
        }
        sentinel = acquired;
        try {
          acquired.addEventListener?.('release', handleSentinelRelease);
        } catch {
          // Ignore optional event listener failures
        }
        env?.onStateChange?.('acquired');
      })
      .catch(() => {
        // Silently ignore NotAllowedError, low-battery rejections, or permissions-policy blocks
        env?.onStateChange?.('ignored');
      });
  };

  const handleVisibilityChange = () => {
    if (cancelled || !started) {
      return;
    }
    if (doc?.visibilityState === 'visible') {
      acquire();
    } else {
      generation += 1;
      releaseCurrent();
    }
  };

  return {
    start() {
      if (cancelled || started) {
        return;
      }
      started = true;
      doc?.addEventListener('visibilitychange', handleVisibilityChange);
      acquire();
    },
    dispose() {
      cancelled = true;
      started = false;
      generation += 1;
      doc?.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseCurrent();
    },
    isHeld() {
      return sentinel !== null && !sentinel.released;
    },
  };
}

/**
 * Keeps the screen awake while `active` (in-room match sessions), re-acquiring on visibility
 * return and immediately releasing any stale sentinel resolved after unmount or hide.
 */
export function useWakeLock(active: boolean, env?: WakeLockEnv): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const controller = createWakeLockController(env);
    controller.start();
    return () => {
      controller.dispose();
    };
  }, [active, env]);
}
