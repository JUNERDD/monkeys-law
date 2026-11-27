import { useCallback, useEffect, useState } from 'react';

const CLIPBOARD_RESET_TIMER_KEY = 'clipboard_copied_reset';

/** Tracks component-scoped `setTimeout` handles and disposal state to prevent post-unmount leaks. */
export class TimeoutRegistry {
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly keyed = new Map<string, ReturnType<typeof setTimeout>>();
  private disposed = false;

  get isDisposed(): boolean {
    return this.disposed;
  }

  get pendingCount(): number {
    return this.timers.size;
  }

  schedule(fn: () => void, delayMs: number): ReturnType<typeof setTimeout> | null {
    if (this.disposed) return null;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.disposed) fn();
    }, delayMs);
    this.timers.add(timer);
    return timer;
  }

  clearKey(key: string): void {
    const existing = this.keyed.get(key);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.timers.delete(existing);
      this.keyed.delete(key);
    }
  }

  scheduleReplacing(
    key: string,
    fn: () => void,
    delayMs: number,
  ): ReturnType<typeof setTimeout> | null {
    this.clearKey(key);
    if (this.disposed) return null;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (this.keyed.get(key) === timer) this.keyed.delete(key);
      if (!this.disposed) fn();
    }, delayMs);
    this.timers.add(timer);
    this.keyed.set(key, timer);
    return timer;
  }

  reset(): void {
    this.disposed = false;
  }

  dispose(): void {
    this.disposed = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.keyed.clear();
  }
}

/** StrictMode-safe lazy component `TimeoutRegistry` that resets on mount and disposes on unmount. */
export function useTimeoutRegistry(): TimeoutRegistry {
  const [registry] = useState(() => new TimeoutRegistry());

  useEffect(() => {
    registry.reset();
    return () => registry.dispose();
  }, [registry]);

  return registry;
}

export interface InviteCopyController {
  readonly copy: (text: string, delayMs?: number) => Promise<void>;
  readonly dispose: () => void;
  readonly hasPendingTimer: () => boolean;
}

/**
 * Concurrency-safe clipboard copy controller using generation fencing and a replacing timer so
 * overlapping `writeText` promises never leak timers or clobber a newer `copied = true` state.
 */
export function createInviteCopyController(
  setCopied: (copied: boolean) => void,
  writeText: (text: string) => Promise<void>,
  resetDelayMs = 1800,
  registry: TimeoutRegistry = new TimeoutRegistry(),
): InviteCopyController {
  let generation = 0;

  return {
    async copy(text: string, delayMs = resetDelayMs): Promise<void> {
      if (registry.isDisposed) return;
      const callGeneration = ++generation;
      registry.clearKey(CLIPBOARD_RESET_TIMER_KEY);
      try {
        await writeText(text);
        if (registry.isDisposed || callGeneration !== generation) return;
        setCopied(true);
        registry.scheduleReplacing(
          CLIPBOARD_RESET_TIMER_KEY,
          () => {
            if (callGeneration === generation) setCopied(false);
          },
          delayMs,
        );
      } catch {
        if (!registry.isDisposed && callGeneration === generation) setCopied(false);
      }
    },
    dispose() {
      generation += 1;
      registry.dispose();
    },
    hasPendingTimer() {
      return registry.pendingCount > 0;
    },
  };
}

export interface UseClipboardCopyResult {
  readonly copied: boolean;
  readonly copy: (text: string, delayMs?: number) => Promise<void>;
  readonly timers: TimeoutRegistry;
}

export function useClipboardCopy(defaultResetDelayMs = 1800): UseClipboardCopyResult {
  const [copied, setCopied] = useState(false);
  const timers = useTimeoutRegistry();
  const [controller] = useState(() =>
    createInviteCopyController(
      setCopied,
      (text) => navigator.clipboard.writeText(text),
      defaultResetDelayMs,
      timers,
    ),
  );

  const copy = useCallback(
    (text: string, delayMs?: number) => controller.copy(text, delayMs),
    [controller],
  );

  return { copied, copy, timers };
}
