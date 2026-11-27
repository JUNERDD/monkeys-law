/**
 * Creates a job-scoped AbortController linked to optional BYOK and caller AbortSignals,
 * returning an idempotent cleanup function that removes all registered listeners.
 */
export function createLinkedJobController(
  byokSignal?: AbortSignal,
  callerSignal?: AbortSignal,
): { readonly controller: AbortController; readonly cleanup: () => void } {
  const controller = new AbortController();
  const cleanups: Array<() => void> = [];

  const linkSignal = (external: AbortSignal | undefined, reason: string): void => {
    if (!external) {
      return;
    }
    if (external.aborted) {
      controller.abort(new Error(reason));
      return;
    }
    const listener = (): void => {
      controller.abort(new Error(reason));
    };
    external.addEventListener('abort', listener, { once: true });
    cleanups.push(() => external.removeEventListener('abort', listener));
  };

  linkSignal(byokSignal, 'byok_aborted');
  linkSignal(callerSignal, 'caller_aborted');

  return {
    controller,
    cleanup: () => {
      for (const fn of cleanups) {
        fn();
      }
      cleanups.length = 0;
    },
  };
}
