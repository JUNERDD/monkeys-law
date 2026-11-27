import { getProviderService } from '@monkeys-law/shared';
import type {
  CredentialIssue,
  ProviderVerifyResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeCatalogError, localizeServerError, useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ServerProviderCardActions } from './ServerProviderCardActions.js';

export interface ServerProviderCardProps {
  readonly conn: ServerProviderConnection;
  readonly isDefault: boolean;
  readonly isBusy: boolean;
  readonly anyCardBusy: boolean;
  readonly isVerifying: boolean;
  readonly isRefreshing: boolean;
  readonly verifyResult: ProviderVerifyResponse | null;
  readonly verifyError: string | null;
  readonly effectiveCredentialIssue: CredentialIssue | undefined;
  readonly isConfirmingDelete: boolean;
  readonly isReconnecting: boolean;
  readonly reconnectKey: string;
  readonly onReconnectKeyChange: (next: string) => void;
  readonly onClearDefault: () => void;
  readonly onSetDefault: (conn: ServerProviderConnection) => void;
  readonly onVerify: (conn: ServerProviderConnection) => void;
  readonly onRefresh: (conn: ServerProviderConnection) => void;
  readonly onEdit: (conn: ServerProviderConnection) => void;
  readonly onDisconnect: (conn: ServerProviderConnection) => void;
  readonly onStartReconnect: (conn: ServerProviderConnection) => void;
  readonly onSubmitReconnect: (conn: ServerProviderConnection) => void;
  readonly onCancelReconnect: () => void;
  readonly onRequestDelete: (connectionId: string) => void;
  readonly onConfirmDelete: (conn: ServerProviderConnection) => void;
  readonly onCancelDelete: () => void;
}

export function ServerProviderCard({
  conn,
  isDefault,
  isBusy,
  anyCardBusy,
  isVerifying,
  isRefreshing,
  verifyResult,
  verifyError,
  effectiveCredentialIssue,
  isConfirmingDelete,
  isReconnecting,
  reconnectKey,
  onReconnectKeyChange,
  onClearDefault,
  onSetDefault,
  onVerify,
  onRefresh,
  onEdit,
  onDisconnect,
  onStartReconnect,
  onSubmitReconnect,
  onCancelReconnect,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: ServerProviderCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const service = getProviderService(conn.serviceId);

  return (
    <div
      className={`rounded-xl border-2 border-[#181412] p-3.5 shadow-[0_3px_0_#12100e] transition-[background-color] duration-150 ${
        isDefault
          ? 'bg-[#213328] ring-2 ring-inset ring-[#f4c430]/75'
          : 'bg-[#121c16] ring-1 ring-inset ring-[#d4a44a]/22'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="va-text-body font-extrabold text-[var(--ink-primary)]">
              {conn.name}
            </span>
            {isDefault && (
              <span className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[var(--accent-primary)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--accent-ink)] shadow-[0_1.5px_0_#12100e]">
                <ArenaIcon name="star" size={11} />
                <span>{messages.providers.activeDefaultBadge}</span>
              </span>
            )}
            <span
              className={`rounded-[6px] border-[1.5px] border-[#181412] px-1.5 py-0.5 text-[11px] font-extrabold shadow-[0_1.5px_0_#12100e] ${
                conn.connected
                  ? 'bg-[#10261a] text-[var(--tone-success)]'
                  : 'bg-[#19241e] text-[var(--ink-muted)]'
              }`}
            >
              {conn.connected
                ? messages.providers.connectedBadge
                : messages.providers.disconnectedBadge}
            </span>
            {conn.authType === 'none' && (
              <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#0f2924] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--tone-info)] shadow-[0_1.5px_0_#12100e]">
                {messages.providers.keylessBadge}
              </span>
            )}
            {effectiveCredentialIssue === 'missing' && (
              <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#2c210b] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--tone-warning)] shadow-[0_1.5px_0_#12100e]">
                {messages.providers.credentialMissingBadge}
              </span>
            )}
            {effectiveCredentialIssue === 'unreadable' && (
              <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#341614] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--tone-danger)] shadow-[0_1.5px_0_#12100e]">
                {messages.providers.credentialUnreadableBadge}
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[var(--ink-muted)]">
            <span>{service ? service.name[locale] : conn.serviceId}</span>
            <span>·</span>
            <span>{messages.providers.protocolNames[conn.protocol]}</span>
            {conn.defaultModel && (
              <>
                <span>·</span>
                <span className="font-mono text-[var(--ink-primary)]">{conn.defaultModel}</span>
              </>
            )}
            {conn.baseUrl && (
              <>
                <span>·</span>
                <span className="max-w-xs truncate font-mono text-[var(--ink-subtle)]">
                  {conn.baseUrl}
                </span>
              </>
            )}
          </div>

          {conn.verifiedModel && (
            <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--tone-success)]">
              <ArenaIcon name="check" size={12} />
              <span>{messages.providers.verifiedBadge(conn.verifiedModel)}</span>
            </div>
          )}

          {conn.catalogError && (
            <div className="mt-1 text-[12px] font-semibold text-[var(--tone-warning)]">
              {localizeCatalogError(conn.catalogError, locale)}
            </div>
          )}
        </div>

        <ServerProviderCardActions
          conn={conn}
          isDefault={isDefault}
          isBusy={isBusy}
          anyCardBusy={anyCardBusy}
          isVerifying={isVerifying}
          isRefreshing={isRefreshing}
          isConfirmingDelete={isConfirmingDelete}
          onClearDefault={onClearDefault}
          onSetDefault={onSetDefault}
          onVerify={onVerify}
          onRefresh={onRefresh}
          onEdit={onEdit}
          onDisconnect={onDisconnect}
          onStartReconnect={onStartReconnect}
          onRequestDelete={onRequestDelete}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
        />
      </div>

      {isReconnecting && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-[#181412] pt-3">
          <input
            type="password"
            value={reconnectKey}
            onChange={(ev) => onReconnectKeyChange(ev.target.value)}
            placeholder={messages.providers.reconnectKeyPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="va-text-sm min-w-0 flex-1 rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3 py-1.5 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/60 focus:border-[#f4c430] focus:outline-none"
          />
          <button
            type="button"
            disabled={isBusy || reconnectKey.trim().length === 0}
            onClick={() => onSubmitReconnect(conn)}
            className="va-btn-brawler-primary va-text-sm cursor-pointer rounded-xl px-3 py-1.5 font-extrabold disabled:opacity-45"
          >
            {messages.providers.reconnectSubmit}
          </button>
          <button
            type="button"
            onClick={onCancelReconnect}
            className="va-hardware-switch va-text-sm cursor-pointer rounded-xl px-2.5 py-1.5 font-bold text-[var(--ink-muted)]"
          >
            {messages.providers.cancel}
          </button>
        </div>
      )}

      {verifyResult && (
        <div
          className={`va-text-sm mt-2.5 flex items-center gap-1.5 rounded-xl border-2 border-[#181412] border-l-4 px-2.5 py-1.5 font-bold shadow-[0_2px_0_#12100e] ${
            verifyResult.ok
              ? 'border-l-[var(--tone-success)] bg-[#10261a] text-[var(--tone-success)]'
              : 'border-l-[var(--tone-danger)] bg-[#2b1313] text-[var(--tone-danger)]'
          }`}
        >
          <ArenaIcon name={verifyResult.ok ? 'check' : 'alert'} size={14} />
          <span>
            {verifyResult.ok
              ? messages.providers.verifyOk(verifyResult.model, verifyResult.latencyMs)
              : localizeServerError(
                  verifyResult.errorCode,
                  verifyResult.message ?? messages.providers.verifyFailed,
                  locale,
                )}
          </span>
        </div>
      )}

      {verifyError && (
        <div className="va-text-sm mt-2.5 rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-2.5 py-1.5 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
          {verifyError}
        </div>
      )}
    </div>
  );
}
