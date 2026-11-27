import type { LlmStatusSummary } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { LlmStatusBadge } from '../LlmStatusBadge.js';

export interface LobbyAiRefereeSectionProps {
  readonly llmStatus: LlmStatusSummary;
  readonly isHost: boolean;
  readonly canManageServerProviders: boolean;
  readonly onOpenByok: () => void;
  readonly onOpenServerProviders?: () => void;
}

export function LobbyAiRefereeSection({
  llmStatus,
  isHost,
  canManageServerProviders,
  onOpenByok,
  onOpenServerProviders,
}: LobbyAiRefereeSectionProps): JSX.Element {
  const { messages } = useI18n();

  const statusDescription =
    llmStatus.llmMode === 'byok'
      ? messages.settings.aiModeByokDesc
      : llmStatus.llmMode === 'platform_free'
        ? messages.settings.aiModePlatformDesc
        : messages.settings.aiModeFallbackDesc;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LlmStatusBadge llmStatus={llmStatus} />
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
            {messages.settings.aiStatusCardLabel}
          </span>
        </div>
        <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">{statusDescription}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-5 sm:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/65 p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArenaIcon name="key" size={16} className="shrink-0 text-[var(--tone-warning)]" />
                <h4 className="va-text-body font-bold text-[var(--ink-primary)]">
                  {messages.settings.byokCardTitle}
                </h4>
              </div>
              {!isHost && (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                  {messages.lobby.hostPicks}
                </span>
              )}
            </div>
            <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">
              {messages.settings.byokCardDesc}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-hairline)]">
            {isHost ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.currentTarget.blur();
                  onOpenByok();
                }}
                className="va-text-sm inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-4 py-2.5 font-bold text-[var(--ink-primary)] transition-[background-color,border-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)]"
              >
                <ArenaIcon name="key" size={15} className="shrink-0 text-[var(--tone-warning)]" />
                <span>
                  {llmStatus.hasHostKey
                    ? messages.llmBadge.manageKey
                    : messages.llmBadge.configureKey}
                </span>
              </button>
            ) : (
              <p className="text-[12px] font-medium text-[var(--ink-subtle)]">
                {messages.lobby.hostPicks}
              </p>
            )}
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/65 p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <ArenaIcon name="server" size={16} className="shrink-0 text-[var(--tone-info)]" />
              <h4 className="va-text-body font-bold text-[var(--ink-primary)]">
                {messages.settings.serverProvidersCardTitle}
              </h4>
            </div>
            <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">
              {messages.settings.serverProvidersCardDesc}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--border-hairline)]">
            {canManageServerProviders && onOpenServerProviders ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.currentTarget.blur();
                  onOpenServerProviders();
                }}
                className="va-text-sm inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-4 py-2.5 font-bold text-[var(--ink-primary)] transition-[background-color,border-color] duration-150 hover:border-[var(--tone-info)] hover:bg-[var(--surface-elevated)]"
              >
                <ArenaIcon name="server" size={15} className="shrink-0 text-[var(--tone-info)]" />
                <span>{messages.llmBadge.serverProviders}</span>
              </button>
            ) : (
              <p className="text-[12px] font-medium text-[var(--ink-subtle)]">
                {messages.settings.serverProvidersRestrictedNote}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
