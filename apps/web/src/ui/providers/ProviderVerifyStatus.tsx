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
          className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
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
          <span className="va-text-sm inline-flex items-center gap-1.5 rounded-lg border-2 border-[#181412] bg-[#10261a] px-2.5 py-1 font-bold tabular-nums text-[var(--tone-success)] shadow-[0_2px_0_#12100e]">
            <ArenaIcon name="check" size={14} className="shrink-0" />
            <span>{messages.providers.verifyOk(result.model, result.latencyMs)}</span>
          </span>
        )}

        {!result && !failureMessage && hint && (
          <span className="va-text-sm text-[var(--ink-muted)]">{hint}</span>
        )}
      </div>

      {failureMessage && (
        <div className="va-text-sm flex items-start gap-2 rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-3 py-2 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
          <ArenaIcon name="alert" size={15} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{failureMessage}</span>
        </div>
      )}
    </div>
  );
}
