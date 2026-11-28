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

export type ShareOrCopyOutcome = 'shared' | 'copied' | 'aborted' | 'fallback';

export interface ShareOrCopyLinkInput {
  readonly url: string;
  readonly title?: string;
  readonly text?: string;
}

export interface ShareOrCopyNavigatorLike {
  readonly maxTouchPoints?: number;
  readonly share?: (data: ShareData) => Promise<void>;
  readonly clipboard?: {
    readonly writeText?: (text: string) => Promise<void>;
    readonly write?: (items: readonly ClipboardItem[]) => Promise<void>;
  };
}

export interface ShareOrCopyEnv {
  readonly navigator?: ShareOrCopyNavigatorLike;
  readonly document?: Document;
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
  readonly isTouchPreferred?: boolean;
}

function isAbortError(err: unknown): boolean {
  return (
    err !== null &&
    typeof err === 'object' &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

export function isCoarsePointerDevice(env?: ShareOrCopyEnv): boolean {
  if (env?.isTouchPreferred !== undefined) {
    return env.isTouchPreferred;
  }
  const mm =
    env?.matchMedia ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia.bind(window)
      : undefined);
  if (mm) {
    if (mm('(pointer: coarse)').matches) return true;
    if (mm('(pointer: fine)').matches) return false;
  }
  const nav =
    env?.navigator ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as ShareOrCopyNavigatorLike)
      : undefined);
  return typeof nav?.maxTouchPoints === 'number' && nav.maxTouchPoints > 0;
}

export function shouldPreferNativeShare(env?: ShareOrCopyEnv): boolean {
  const nav =
    env?.navigator ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as ShareOrCopyNavigatorLike)
      : undefined);
  return isCoarsePointerDevice(env) && typeof nav?.share === 'function';
}

export function canWriteClipboardItemPromise(env?: ShareOrCopyEnv): boolean {
  const nav =
    env?.navigator ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as ShareOrCopyNavigatorLike)
      : undefined);
  return typeof nav?.clipboard?.write === 'function' && typeof ClipboardItem === 'function';
}

export function copyTextWithExecCommand(text: string, doc?: Document): boolean {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (
    !targetDoc ||
    typeof targetDoc.createElement !== 'function' ||
    typeof targetDoc.execCommand !== 'function' ||
    !targetDoc.body
  ) {
    return false;
  }

  const prevActive = targetDoc.activeElement;
  const textarea = targetDoc.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  textarea.style.fontSize = '16px';

  targetDoc.body.appendChild(textarea);
  try {
    if (typeof textarea.focus === 'function') {
      textarea.focus({ preventScroll: true });
    }
    if (typeof textarea.select === 'function') {
      textarea.select();
    }
    if (typeof textarea.setSelectionRange === 'function') {
      textarea.setSelectionRange(0, text.length);
    }
    return Boolean(targetDoc.execCommand('copy'));
  } catch {
    return false;
  } finally {
    if (typeof textarea.remove === 'function') {
      textarea.remove();
    } else if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    if (
      prevActive &&
      prevActive !== textarea &&
      typeof (prevActive as { focus?: unknown }).focus === 'function'
    ) {
      try {
        (prevActive as HTMLElement).focus({ preventScroll: true });
      } catch {
        // Ignore focus restoration errors on detached nodes
      }
    }
  }
}

export async function copyTextWithFallback(text: string, env?: ShareOrCopyEnv): Promise<boolean> {
  const nav =
    env?.navigator ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as ShareOrCopyNavigatorLike)
      : undefined);

  if (typeof nav?.clipboard?.writeText === 'function') {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback on insecure HTTP / restricted WebViews
    }
  }

  return copyTextWithExecCommand(text, env?.document);
}

/**
 * Cross-platform share / copy helper:
 * 1. On coarse-pointer/touch devices with `navigator.share`, invokes native share sheet.
 *    If the user cancels (`AbortError`), returns `'aborted'` immediately WITHOUT touching clipboard.
 * 2. Otherwise falls through `navigator.clipboard.writeText` -> hidden `<textarea>` + `execCommand('copy')`
 *    -> `'fallback'` so UI can prompt manual selection.
 */
export async function shareOrCopyLink(
  input: ShareOrCopyLinkInput,
  env?: ShareOrCopyEnv,
): Promise<ShareOrCopyOutcome> {
  const nav =
    env?.navigator ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as ShareOrCopyNavigatorLike)
      : undefined);

  if (shouldPreferNativeShare(env) && typeof nav?.share === 'function') {
    try {
      const shareData: ShareData = {
        url: input.url,
        ...(input.title ? { title: input.title } : {}),
        ...(input.text ? { text: input.text } : {}),
      };
      await nav.share(shareData);
      return 'shared';
    } catch (err: unknown) {
      if (isAbortError(err)) {
        return 'aborted';
      }
      // Non-abort share error -> gracefully degrade to clipboard fallback
    }
  }

  const copied = await copyTextWithFallback(input.url, env);
  return copied ? 'copied' : 'fallback';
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
      async (text) => {
        const ok = await copyTextWithFallback(text);
        if (!ok) {
          throw new Error('Clipboard copy unavailable');
        }
      },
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
