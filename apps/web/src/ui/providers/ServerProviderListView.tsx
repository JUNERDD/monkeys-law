import type {
  ProviderListResponse,
  ProviderVerifyResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeCredentialBackendDetail, useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ServerProviderCard } from './ServerProviderCard.js';
import type { ProbedIssueEntry } from './serverProviderHelpers.js';

export interface ServerProviderListViewProps {
  readonly listData: ProviderListResponse | null;
  readonly loadingList: boolean;
  readonly listError: string | null;
  readonly listConflict: boolean;
  readonly busyCardId: string | null;
  readonly confirmDeleteId: string | null;
  readonly reconnectingId: string | null;
  readonly reconnectKey: string;
  readonly cardVerifyResults: Readonly<Record<string, ProviderVerifyResponse>>;
  readonly cardVerifyErrors: Readonly<Record<string, string>>;
  readonly verifyingCardId: string | null;
  readonly refreshingCardId: string | null;
  readonly probedIssues: Readonly<Record<string, ProbedIssueEntry>>;
  readonly onReload: (options?: { readonly resetStatusProbes?: boolean }) => void;
  readonly onOpenCatalog: () => void;
  readonly onEditConnection: (conn: ServerProviderConnection) => void;
  readonly onClearDefault: () => void;
  readonly onSetDefault: (conn: ServerProviderConnection) => void;
  readonly onVerify: (conn: ServerProviderConnection) => void;
  readonly onRefresh: (conn: ServerProviderConnection) => void;
  readonly onDisconnect: (conn: ServerProviderConnection) => void;
  readonly onStartReconnect: (conn: ServerProviderConnection) => void;
  readonly onSubmitReconnect: (conn: ServerProviderConnection) => void;
  readonly onCancelReconnect: () => void;
  readonly onReconnectKeyChange: (next: string) => void;
  readonly onRequestDelete: (connectionId: string) => void;
  readonly onConfirmDelete: (conn: ServerProviderConnection) => void;
  readonly onCancelDelete: () => void;
}

export function ServerProviderListView({
  listData,
  loadingList,
  listError,
  listConflict,
  busyCardId,
  confirmDeleteId,
  reconnectingId,
  reconnectKey,
  cardVerifyResults,
  cardVerifyErrors,
  verifyingCardId,
  refreshingCardId,
  probedIssues,
  onReload,
  onOpenCatalog,
  onEditConnection,
  onClearDefault,
  onSetDefault,
  onVerify,
  onRefresh,
  onDisconnect,
  onStartReconnect,
  onSubmitReconnect,
  onCancelReconnect,
  onReconnectKeyChange,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: ServerProviderListViewProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-3">
        <div className="min-w-0 space-y-1">
          {listData?.credentialBackend && (
            <div
              className="va-text-sm flex flex-wrap items-center gap-2"
              title={localizeCredentialBackendDetail(
                listData.credentialBackend.detail,
                listData.credentialBackend.backend,
                locale,
              )}
            >
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--ink-primary)]">
                <ArenaIcon
                  name="shield"
                  size={14}
                  className={
                    listData.credentialBackend.available
                      ? 'text-[var(--tone-success)]'
                      : 'text-[var(--tone-warning)]'
                  }
                />
                <span>{messages.providers.credentialBackendLabel}:</span>
              </span>
              <span className="text-[var(--ink-muted)]">
                {messages.providers.credentialBackends[listData.credentialBackend.backend]}
              </span>
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${
                  listData.credentialBackend.persistent
                    ? 'border-[var(--tone-success)]/45 text-[var(--tone-success)]'
                    : 'border-[var(--tone-warning)]/45 text-[var(--tone-warning)]'
                }`}
              >
                {listData.credentialBackend.persistent
                  ? messages.providers.persistentBadge
                  : messages.providers.ephemeralBadge}
              </span>
            </div>
          )}

          {listData && (
            <div className="text-[12px] text-[var(--ink-muted)]">
              {listData.envFallbackActive && listData.envFallbackProvider
                ? messages.providers.envFallbackActive(
                    messages.providers.protocolNames[listData.envFallbackProvider],
                    listData.envFallbackModel,
                  )
                : messages.providers.envFallbackInactive}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={loadingList}
            onClick={() => onReload({ resetStatusProbes: true })}
            aria-label={messages.providers.reload}
            title={messages.providers.reload}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--accent-bright)] hover:text-[var(--ink-primary)] disabled:opacity-45"
          >
            <ArenaIcon
              name="refresh"
              size={15}
              className={loadingList ? 'animate-spin' : undefined}
            />
          </button>
          <button
            type="button"
            onClick={onOpenCatalog}
            className="va-text-sm inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[background-color] duration-150 hover:bg-[var(--accent-hover)]"
          >
            <ArenaIcon name="plus" size={15} />
            <span>{messages.providers.addProvider}</span>
          </button>
        </div>
      </div>

      {listConflict && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--tone-warning)]/60 bg-[var(--surface-tint)] p-3">
          <span className="va-text-sm font-semibold text-[var(--tone-warning)]">
            {messages.providers.conflictBannerBody}
          </span>
          <button
            type="button"
            onClick={() => onReload()}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--tone-warning)]/60 bg-[var(--surface-elevated)] px-2.5 py-1 font-bold text-[var(--tone-warning)]"
          >
            <ArenaIcon name="refresh" size={13} />
            <span>{messages.providers.reloadLatest}</span>
          </button>
        </div>
      )}

      {listError && (
        <div className="va-text-sm border-l-2 border-[var(--tone-danger)] bg-[var(--surface-tint)] px-3 py-2 font-semibold text-[var(--tone-danger)]">
          {listError}
        </div>
      )}

      {!listData || listData.connections.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-input)] px-5 py-8 text-center">
          <ArenaIcon name="server" size={28} className="mx-auto text-[var(--ink-muted)]" />
          <div className="va-text-body mt-2.5 font-bold text-[var(--ink-primary)]">
            {messages.providers.noSavedConnections}
          </div>
          <p className="va-text-sm mx-auto mt-1 max-w-md text-[var(--ink-muted)]">
            {messages.providers.noSavedConnectionsHint}
          </p>
          <button
            type="button"
            onClick={onOpenCatalog}
            className="va-text-sm mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] hover:bg-[var(--accent-hover)]"
          >
            <ArenaIcon name="plus" size={15} />
            <span>{messages.providers.addProvider}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {listData.connections.map((conn) => {
            const probed = probedIssues[conn.connectionId];
            const effectiveCredentialIssue =
              conn.credentialIssue ??
              (probed?.revision === conn.revision ? probed.issue : undefined);

            return (
              <ServerProviderCard
                key={conn.connectionId}
                conn={conn}
                isDefault={listData.defaultConnectionId === conn.connectionId}
                isBusy={busyCardId === conn.connectionId}
                anyCardBusy={busyCardId !== null}
                isVerifying={verifyingCardId === conn.connectionId}
                isRefreshing={refreshingCardId === conn.connectionId}
                verifyResult={cardVerifyResults[conn.connectionId] ?? null}
                verifyError={cardVerifyErrors[conn.connectionId] ?? null}
                effectiveCredentialIssue={effectiveCredentialIssue}
                isConfirmingDelete={confirmDeleteId === conn.connectionId}
                isReconnecting={reconnectingId === conn.connectionId}
                reconnectKey={reconnectKey}
                onReconnectKeyChange={onReconnectKeyChange}
                onClearDefault={onClearDefault}
                onSetDefault={onSetDefault}
                onVerify={onVerify}
                onRefresh={onRefresh}
                onEdit={onEditConnection}
                onDisconnect={onDisconnect}
                onStartReconnect={onStartReconnect}
                onSubmitReconnect={onSubmitReconnect}
                onCancelReconnect={onCancelReconnect}
                onRequestDelete={onRequestDelete}
                onConfirmDelete={onConfirmDelete}
                onCancelDelete={onCancelDelete}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
