import type { CampaignMissionId, MainChapterId, SideQuestId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { useModalEscape } from '../shared/modalStack.js';
import { LobbyCodexButton } from './LobbyCodexButton.js';
import { LobbyMissionCards } from './LobbyMissionCards.js';
import type { LobbyModeGroup } from './lobbyRoomView.js';

export interface LobbyMissionPickerPopoverProps {
  readonly modeGroup: LobbyModeGroup;
  readonly modeOptions: readonly { readonly id: LobbyModeGroup; readonly label: string }[];
  readonly activeMissionId: CampaignMissionId;
  readonly isHost: boolean;
  readonly clearedChaptersSet: ReadonlySet<MainChapterId>;
  readonly clearedQuestsSet: ReadonlySet<SideQuestId>;
  readonly discoveredSecretsCount: number;
  readonly onSelectModeGroup: (group: LobbyModeGroup) => void;
  readonly onSelectMission: (missionId: CampaignMissionId) => void;
  readonly onOpenWorldMap?: () => void;
  readonly onOpenCodex?: () => void;
  readonly onClose: () => void;
}

export function LobbyMissionPickerPopover({
  modeGroup,
  modeOptions,
  activeMissionId,
  isHost,
  clearedChaptersSet,
  clearedQuestsSet,
  discoveredSecretsCount,
  onSelectModeGroup,
  onSelectMission,
  onOpenWorldMap,
  onOpenCodex,
  onClose,
}: LobbyMissionPickerPopoverProps): JSX.Element {
  const { messages } = useI18n();

  useModalEscape(true, 'modal', onClose);

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-35 bg-[#09120c]/50" />
      <section
        aria-label={
          modeGroup === 'pve_side_quest' ? messages.pve.sideQuestsAria : messages.pve.chaptersAria
        }
        className="va-pop-in va-scrollbar pointer-events-auto fixed inset-x-3 bottom-[74px] z-40 mx-auto max-h-[calc(100dvh-140px)] max-w-5xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] p-4 shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {modeOptions.slice(1).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={!isHost}
                onClick={() => onSelectModeGroup(opt.id)}
                className={`va-text-sm cursor-pointer rounded-lg px-3 py-1 font-bold disabled:cursor-default ${
                  modeGroup === opt.id
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {onOpenWorldMap && (
              <button
                type="button"
                data-testid="lobby-open-world-map-btn"
                onClick={onOpenWorldMap}
                className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f4c430]/70 bg-[#2a210a] px-3 py-1 font-extrabold text-[#f4c430] hover:bg-[#3a2d10]"
              >
                <ArenaIcon name="map" size={14} />
                <span>{messages.pve.openWorldMap}</span>
              </button>
            )}
            {onOpenCodex && (
              <LobbyCodexButton
                discoveredSecretsCount={discoveredSecretsCount}
                variant="compact"
                onBeforeOpen={onClose}
                onOpenCodex={onOpenCodex}
              />
            )}
          </div>
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>

        <LobbyMissionCards
          modeGroup={modeGroup}
          activeMissionId={activeMissionId}
          isHost={isHost}
          compact={false}
          clearedChaptersSet={clearedChaptersSet}
          clearedQuestsSet={clearedQuestsSet}
          onSelectMission={onSelectMission}
        />
      </section>
    </>
  );
}
