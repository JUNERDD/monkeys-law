import type { ProviderAccessResponse } from '@monkeys-law/shared';
import { useEffect, useState } from 'react';
import type { FormEvent, JSX, RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import { fetchProviderAccess } from '../../transport/providerApi.js';
import { ArenaIcon } from '../icons.js';
import { formatProviderApiError } from './serverProviderHelpers.js';

export interface ServerProviderUnlockGateProps {
  readonly requiresToken: boolean;
  readonly externalError: string | null;
  readonly mountedRef: RefObject<boolean>;
  readonly onClearExternalError: () => void;
  readonly onUnlocked: (token: string, nextAccess: ProviderAccessResponse) => void;
}

export function ServerProviderUnlockGate({
  requiresToken,
  externalError,
  mountedRef,
  onClearExternalError,
  onUnlocked,
}: ServerProviderUnlockGateProps): JSX.Element {
  const { locale, messages } = useI18n();
  const [tokenDraft, setTokenDraft] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      setTokenDraft('');
    };
  }, []);

  if (!requiresToken) {
    return (
      <div className="va-text-sm rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-3.5 py-3 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
        {messages.providers.accessDenied}
      </div>
    );
  }

  const displayedError = localError ?? externalError;

  const handleUnlockSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    const trimmed = tokenDraft.trim();
    if (!trimmed) {
      return;
    }
    setTokenDraft('');
    setLocalError(null);
    onClearExternalError();
    setUnlocking(true);
    try {
      const nextAccess = await fetchProviderAccess({ adminToken: trimmed });
      if (!mountedRef.current) {
        return;
      }
      if (nextAccess.canManage) {
        onUnlocked(trimmed, nextAccess);
      } else {
        setLocalError(messages.providers.invalidAdminToken);
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setLocalError(formatProviderApiError(err, messages.providers.invalidAdminToken, locale));
      }
    } finally {
      if (mountedRef.current) {
        setUnlocking(false);
      }
    }
  };

  return (
    <form onSubmit={handleUnlockSubmit} className="space-y-4" autoComplete="off">
      <div className="rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-info)] bg-[#0f2622] py-2.5 pl-3.5 pr-3 shadow-[0_2.5px_0_#12100e]">
        <div className="va-text-sm flex items-center gap-1.5 font-extrabold text-[var(--tone-info)]">
          <ArenaIcon name="shield" size={15} />
          <span>{messages.providers.ramOnlyTokenNote}</span>
        </div>
      </div>

      <div>
        <label
          htmlFor="provider-admin-token"
          className="va-text-sm block font-bold text-[var(--ink-primary)]"
        >
          {messages.providers.adminTokenLabel}
        </label>
        <input
          id="provider-admin-token"
          type="password"
          value={tokenDraft}
          onChange={(ev) => setTokenDraft(ev.target.value)}
          placeholder={messages.providers.adminTokenPlaceholder}
          autoComplete="off"
          spellCheck={false}
          required
          className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/60 focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55"
        />
      </div>

      {displayedError && (
        <div className="va-text-sm rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-3 py-2 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
          {displayedError}
        </div>
      )}

      <div className="flex justify-end border-t-2 border-[#181412] pt-4">
        <button
          type="submit"
          disabled={unlocking || tokenDraft.trim().length === 0}
          className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name="lock" size={15} />
          <span>
            {unlocking ? messages.providers.unlockingButton : messages.providers.unlockButton}
          </span>
        </button>
      </div>
    </form>
  );
}
