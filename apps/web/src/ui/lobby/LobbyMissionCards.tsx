import { MAIN_CAMPAIGN_CHAPTERS, SIDE_QUEST_MISSIONS } from '@monkeys-law/shared';
import type { CampaignMissionId, MainChapterId, SideQuestId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { LobbyModeGroup } from '../LobbyOverlay.js';
import { CampaignMissionCard } from '../shared/CampaignMissionCard.js';

export interface LobbyMissionCardsProps {
  readonly modeGroup: LobbyModeGroup;
  readonly activeMissionId: CampaignMissionId;
  readonly isHost: boolean;
  readonly compact: boolean;
  readonly columns?: 'single' | 'two' | 'auto';
  readonly clearedChaptersSet: ReadonlySet<MainChapterId>;
  readonly clearedQuestsSet: ReadonlySet<SideQuestId>;
  readonly onSelectMission: (missionId: CampaignMissionId) => void;
}

export function LobbyMissionCards({
  modeGroup,
  activeMissionId,
  isHost,
  compact,
  columns,
  clearedChaptersSet,
  clearedQuestsSet,
  onSelectMission,
}: LobbyMissionCardsProps): JSX.Element {
  const { messages } = useI18n();
  const resolvedColumns = columns ?? (compact ? 'single' : 'auto');
  const sideQuestGridClass =
    resolvedColumns === 'single' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2';
  const chapterGridClass =
    resolvedColumns === 'single'
      ? 'grid-cols-1'
      : resolvedColumns === 'two'
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  if (modeGroup === 'pve_side_quest') {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.pve.sideQuestsHeading}
          </h3>
          <span className="va-text-sm font-semibold text-[#d8b4fe]">
            {messages.pve.guaranteedRelicBadge}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label={messages.pve.sideQuestsAria}
          className={`grid gap-2.5 ${sideQuestGridClass}`}
        >
          {SIDE_QUEST_MISSIONS.map((sq) => (
            <CampaignMissionCard
              key={sq.id}
              mission={sq}
              variant="picker"
              selected={sq.id === activeMissionId && modeGroup === 'pve_side_quest'}
              cleared={clearedQuestsSet.has(sq.id as SideQuestId)}
              disabled={!isHost}
              onSelect={onSelectMission}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.pve.chaptersHeading}
        </h3>
        <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#2a210c] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f4c430] shadow-[0_1.5px_0_#12100e]">
          {messages.pve.campaignEstimateBadge}
        </span>
      </div>
      <div
        role="radiogroup"
        aria-label={messages.pve.chaptersAria}
        className={`grid gap-2.5 ${chapterGridClass}`}
      >
        {MAIN_CAMPAIGN_CHAPTERS.map((ch) => (
          <CampaignMissionCard
            key={ch.id}
            mission={ch}
            variant="picker"
            selected={ch.id === activeMissionId && modeGroup === 'pve_campaign'}
            cleared={clearedChaptersSet.has(ch.id as MainChapterId)}
            disabled={!isHost}
            onSelect={onSelectMission}
          />
        ))}
      </div>
    </div>
  );
}
