import { gameMenuScope } from '../shared/gameKeyboard.js';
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
    <div
      className="va-dialog-scrim z-45"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={gameMenuScope}
        role="dialog"
        aria-modal="true"
        aria-label={
          modeGroup === 'pve_side_quest' ? messages.pve.sideQuestsAria : messages.pve.chaptersAria
        }
        className="va-pop-in va-brawler-plaque va-scrollbar pointer-events-auto max-h-full w-full max-w-5xl overflow-y-auto overscroll-contain rounded-2xl p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#181412] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {modeOptions
              .filter((opt) => opt.id === 'pve_campaign' || opt.id === 'pve_side_quest')
              .map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSelectModeGroup(opt.id)}
                  className={`va-text-sm cursor-pointer rounded-lg px-3 py-1 font-extrabold disabled:cursor-default ${
                    modeGroup === opt.id
                      ? 'border-2 border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e]'
                      : 'va-hardware-switch text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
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
                className="va-btn-brawler-gold va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 font-extrabold"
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
            className="va-hardware-switch inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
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
    </div>
  );
}
