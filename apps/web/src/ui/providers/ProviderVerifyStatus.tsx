import type { ProviderVerifyResponse } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeServerError, useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface ProviderVerifyStatusProps {
  readonly onVerify: () => Promise<void>;
  readonly verifying: boolean;
  readonly result: ProviderVerifyResponse | null;
  readonly error: string | null;
  readonly disabled?: boolean;
  readonly hint?: string;
}

export function ProviderVerifyStatus({
  onVerify,
  verifying,
  result,
  error,
  disabled = false,
  hint,
}: ProviderVerifyStatusProps): JSX.Element {
  const { locale, messages } = useI18n();

  const failureMessage =
    error ??
    (result && !result.ok
      ? localizeServerError(
          result.errorCode,
          result.message ?? messages.providers.verifyFailed,
          locale,
        )
      : null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={disabled || verifying}
          onClick={(ev) => {
            ev.currentTarget.blur();
            void onVerify();
          }}
          className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-1.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color,opacity] duration-150 hover:border-[var(--tone-success)] hover:bg-[var(--surface-panel)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon
            name={verifying ? 'refresh' : 'bolt'}
            size={14}
            className={
              verifying ? 'animate-spin text-[var(--tone-info)]' : 'text-[var(--tone-success)]'
            }
          />
          <span>
            {verifying ? messages.providers.verifyingButton : messages.providers.verifyButton}
          </span>
        </button>

        {result?.ok && (
          <span className="va-text-sm inline-flex items-center gap-1.5 rounded-lg border border-[var(--tone-success)]/45 bg-[var(--surface-tint)] px-2.5 py-1 font-semibold tabular-nums text-[var(--tone-success)]">
            <ArenaIcon name="check" size={14} className="shrink-0" />
            <span>{messages.providers.verifyOk(result.model, result.latencyMs)}</span>
          </span>
        )}

        {!result && !failureMessage && hint && (
          <span className="va-text-sm text-[var(--ink-muted)]">{hint}</span>
        )}
      </div>

      {failureMessage && (
        <div className="va-text-sm flex items-start gap-2 border-l-2 border-[var(--tone-danger)] bg-[var(--surface-tint)] px-3 py-2 font-semibold text-[var(--tone-danger)]">
          <ArenaIcon name="alert" size={15} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{failureMessage}</span>
        </div>
      )}
    </div>
  );
}
