import type { LlmStatusSummary } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { LlmStatusBadge } from '../LlmStatusBadge.js';

export interface LobbyAiRefereeSectionProps {
  readonly llmStatus: LlmStatusSummary;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly canManageServerProviders: boolean;
  readonly onOpenByok: () => void;
  readonly onOpenServerProviders?: () => void;
}

export function LobbyAiRefereeSection({
  llmStatus,
  isHost,
  isLocalSolo = false,
  canManageServerProviders,
  onOpenByok,
  onOpenServerProviders,
}: LobbyAiRefereeSectionProps): JSX.Element {
  const { messages } = useI18n();

  if (isLocalSolo) {
    return (
      <p className="va-text-body font-semibold text-[var(--ink-muted)]">
        {messages.settings.aiModeLocalDesc}
      </p>
    );
  }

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
          <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-muted)] shadow-[0_1.5px_0_#12100e]">
            {messages.settings.aiStatusCardLabel}
          </span>
        </div>
        <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">{statusDescription}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t-2 border-[#181412] pt-5 sm:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border-2 border-[#181412] bg-[#121c16] p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/22 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArenaIcon name="key" size={16} className="shrink-0 text-[var(--tone-warning)]" />
                <h4 className="va-text-body font-extrabold text-[var(--ink-primary)]">
                  {messages.settings.byokCardTitle}
                </h4>
              </div>
              {!isHost && (
                <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#0e1712] px-2 py-0.5 text-[11px] font-extrabold text-[var(--ink-muted)] shadow-[0_1.5px_0_#12100e]">
                  {messages.lobby.hostPicks}
                </span>
              )}
            </div>
            <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">
              {messages.settings.byokCardDesc}
            </p>
          </div>

          <div className="mt-4 border-t-2 border-[#181412] pt-3">
            {isHost ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.currentTarget.blur();
                  onOpenByok();
                }}
                className="va-hardware-switch va-text-sm inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-extrabold"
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

        <section className="flex flex-col justify-between rounded-xl border-2 border-[#181412] bg-[#121c16] p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/22 sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <ArenaIcon name="server" size={16} className="shrink-0 text-[var(--tone-info)]" />
              <h4 className="va-text-body font-extrabold text-[var(--ink-primary)]">
                {messages.settings.serverProvidersCardTitle}
              </h4>
            </div>
            <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">
              {messages.settings.serverProvidersCardDesc}
            </p>
          </div>

          <div className="mt-4 border-t-2 border-[#181412] pt-3">
            {canManageServerProviders && onOpenServerProviders ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.currentTarget.blur();
                  onOpenServerProviders();
                }}
                className="va-hardware-switch va-text-sm inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-extrabold"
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
