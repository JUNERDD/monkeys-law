import { BACKGROUND_PURGE_DELAY_MS } from './vramEnvironment.js';

export interface VisibilityDocumentLike {
  readonly hidden?: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export interface BackgroundPurgeOptions {
  readonly doc?: VisibilityDocumentLike | null;
  readonly delayMs?: number;
  readonly nowMs?: () => number;
  readonly onPurge?: () => void;
}

/**
 * Installs a `visibilitychange` listener that triggers `purgeCaches()` after the page remains
 * hidden for at least `delayMs` (default 15s), handling both live background timers and OS-frozen
 * timers on foreground resume with clean symmetric teardown.
 */
export function createBackgroundVisibilityPurge(
  purgeCaches: () => void,
  options: BackgroundPurgeOptions = {},
): () => void {
  const targetDoc =
    options.doc !== undefined
      ? options.doc
      : typeof document !== 'undefined' &&
          typeof document.addEventListener === 'function' &&
          typeof document.removeEventListener === 'function'
        ? (document as unknown as VisibilityDocumentLike)
        : null;
  if (!targetDoc) return () => {};

  const delayMs = Math.max(0, options.delayMs ?? BACKGROUND_PURGE_DELAY_MS);
  const nowMs = options.nowMs ?? (() => Date.now());
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hiddenAtMs: number | null = null;
  let purgedForHide = false;
  let disposed = false;

  const cancelTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runPurge = (): void => {
    if (disposed || purgedForHide) return;
    purgedForHide = true;
    purgeCaches();
    options.onPurge?.();
  };

  const onVisibilityChange = (): void => {
    if (disposed) return;
    if (targetDoc.hidden === true) {
      if (hiddenAtMs === null) {
        hiddenAtMs = nowMs();
        purgedForHide = false;
        cancelTimer();
        timer = setTimeout(() => {
          timer = null;
          runPurge();
        }, delayMs);
      }
      return;
    }
    cancelTimer();
    if (!purgedForHide && hiddenAtMs !== null && nowMs() - hiddenAtMs >= delayMs) {
      runPurge();
    }
    hiddenAtMs = null;
    purgedForHide = false;
  };

  targetDoc.addEventListener('visibilitychange', onVisibilityChange);
  if (targetDoc.hidden === true) onVisibilityChange();

  return () => {
    if (disposed) return;
    disposed = true;
    cancelTimer();
    hiddenAtMs = null;
    purgedForHide = false;
    targetDoc.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
