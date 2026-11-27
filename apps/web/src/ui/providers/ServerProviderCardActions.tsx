import type { ServerProviderConnection } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface ServerProviderCardActionsProps {
  readonly conn: ServerProviderConnection;
  readonly isDefault: boolean;
  readonly isBusy: boolean;
  readonly anyCardBusy: boolean;
  readonly isVerifying: boolean;
  readonly isRefreshing: boolean;
  readonly isConfirmingDelete: boolean;
  readonly onClearDefault: () => void;
  readonly onSetDefault: (conn: ServerProviderConnection) => void;
  readonly onVerify: (conn: ServerProviderConnection) => void;
  readonly onRefresh: (conn: ServerProviderConnection) => void;
  readonly onEdit: (conn: ServerProviderConnection) => void;
  readonly onDisconnect: (conn: ServerProviderConnection) => void;
  readonly onStartReconnect: (conn: ServerProviderConnection) => void;
  readonly onRequestDelete: (connectionId: string) => void;
  readonly onConfirmDelete: (conn: ServerProviderConnection) => void;
  readonly onCancelDelete: () => void;
}

export function ServerProviderCardActions({
  conn,
  isDefault,
  isBusy,
  anyCardBusy,
  isVerifying,
  isRefreshing,
  isConfirmingDelete,
  onClearDefault,
  onSetDefault,
  onVerify,
  onRefresh,
  onEdit,
  onDisconnect,
  onStartReconnect,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: ServerProviderCardActionsProps): JSX.Element {
  const { messages } = useI18n();
  const canSetDefault = conn.connected && conn.defaultModel.trim().length > 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isDefault ? (
        <button
          type="button"
          disabled={anyCardBusy}
          onClick={onClearDefault}
          className="va-text-sm cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2.5 py-1 font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-bright)] disabled:opacity-45"
        >
          {messages.providers.clearDefault}
        </button>
      ) : (
        <button
          type="button"
          disabled={isBusy || !canSetDefault}
          title={!canSetDefault ? messages.providers.defaultModelRequired : undefined}
          onClick={() => onSetDefault(conn)}
          className="va-text-sm inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1 font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-bright)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name="star" size={13} className="text-[var(--tone-warning)]" />
          <span>{messages.providers.setDefault}</span>
        </button>
      )}

      {conn.connected && (
        <>
          <button
            type="button"
            disabled={isBusy || isVerifying}
            onClick={() => onVerify(conn)}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 font-semibold text-[var(--ink-primary)] hover:border-[var(--tone-success)] disabled:opacity-45"
          >
            <ArenaIcon
              name={isVerifying ? 'refresh' : 'bolt'}
              size={13}
              className={
                isVerifying ? 'animate-spin text-[var(--tone-info)]' : 'text-[var(--tone-success)]'
              }
            />
            <span>
              {isVerifying ? messages.providers.verifyingButton : messages.providers.verifyButton}
            </span>
          </button>

          <button
            type="button"
            disabled={isBusy || isRefreshing}
            onClick={() => onRefresh(conn)}
            title={messages.providers.refreshModels}
            aria-label={messages.providers.refreshModels}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--tone-info)] hover:border-[var(--border-strong)] disabled:opacity-45"
          >
            <ArenaIcon
              name="refresh"
              size={13}
              className={isRefreshing ? 'animate-spin' : undefined}
            />
          </button>
        </>
      )}

      <button
        type="button"
        disabled={isBusy}
        onClick={() => onEdit(conn)}
        className="va-text-sm inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] disabled:opacity-45"
      >
        <ArenaIcon name="edit" size={13} />
        <span>{messages.providers.edit}</span>
      </button>

      {conn.connected ? (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDisconnect(conn)}
          className="va-text-sm inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2.5 py-1 font-semibold text-[var(--ink-muted)] hover:border-[var(--tone-warning)] hover:text-[var(--tone-warning)] disabled:opacity-45"
        >
          <ArenaIcon name="plug" size={13} />
          <span>{messages.providers.disconnect}</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onStartReconnect(conn)}
          className="va-text-sm inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--tone-success)]/50 bg-[var(--surface-panel)] px-2.5 py-1 font-semibold text-[var(--tone-success)] hover:border-[var(--tone-success)] disabled:opacity-45"
        >
          <ArenaIcon name="plug" size={13} />
          <span>{messages.providers.connect}</span>
        </button>
      )}

      {isConfirmingDelete ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onConfirmDelete(conn)}
            className="va-text-sm cursor-pointer rounded-lg border border-[var(--tone-danger)] bg-[var(--surface-danger-bg)] px-2.5 py-1 font-bold text-[var(--tone-danger)] disabled:opacity-45"
          >
            {messages.providers.confirmDelete}
          </button>
          <button
            type="button"
            onClick={onCancelDelete}
            className="va-text-sm cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-1 font-semibold text-[var(--ink-muted)]"
          >
            {messages.providers.cancel}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onRequestDelete(conn.connectionId)}
          aria-label={messages.providers.delete}
          title={messages.providers.delete}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-muted)] hover:border-[var(--tone-danger)] hover:text-[var(--tone-danger)] disabled:opacity-45"
        >
          <ArenaIcon name="trash" size={13} />
        </button>
      )}
    </div>
  );
}
