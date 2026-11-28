import { ACT5_CHAPTER_IDS, MAIN_CAMPAIGN_CHAPTERS } from '@monkeys-law/shared';
import type { ConservedEpochState, MainChapterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { CampaignMissionCard } from '../shared/CampaignMissionCard.js';

export interface CodexChaptersTabProps {
  readonly clearedChaptersSet: ReadonlySet<MainChapterId>;
  readonly epochState?: ConservedEpochState;
}

const ACT5_ID_SET: ReadonlySet<string> = new Set<string>(ACT5_CHAPTER_IDS);

export function CodexChaptersTab({
  clearedChaptersSet,
  epochState,
}: CodexChaptersTabProps): JSX.Element {
  const { messages } = useI18n();
  const coreChapters = MAIN_CAMPAIGN_CHAPTERS.filter((ch) => !ACT5_ID_SET.has(ch.id));
  const act5Chapters = MAIN_CAMPAIGN_CHAPTERS.filter((ch) => ACT5_ID_SET.has(ch.id));
  const act5Open =
    epochState?.cycle === 'convergence_act5' ||
    act5Chapters.some((ch) => clearedChaptersSet.has(ch.id as MainChapterId));

  return (
    <div className="mt-4 space-y-5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {coreChapters.map((ch) => (
          <CampaignMissionCard
            key={ch.id}
            mission={ch}
            cleared={clearedChaptersSet.has(ch.id as MainChapterId)}
            variant="codex"
          />
        ))}
      </div>

      <section data-testid="codex-act5-section" className="border-t-2 border-[#181412] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="va-text-body font-black text-[#e9d5ff]">
            {messages.loreExpansion.codexLore.act5GroupHeading}
          </h3>
          <span
            className={`inline-flex items-center gap-1 rounded-full border border-[#181412] px-2.5 py-0.5 text-[10.5px] font-black ${
              act5Open ? 'bg-[#26123a] text-[#fde047]' : 'bg-[#1a1f24] text-[var(--ink-muted)]'
            }`}
          >
            <ArenaIcon name={act5Open ? 'spark' : 'lock'} size={11} />
            <span>
              {act5Open
                ? messages.loreExpansion.epoch.act5UnlockedBadge
                : messages.loreExpansion.epoch.act5LockedBadge}
            </span>
          </span>
        </div>
        {!act5Open && (
          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
            {messages.loreExpansion.codexLore.act5LockedHint}
          </p>
        )}
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {act5Chapters.map((ch) => (
            <div key={ch.id} className={!act5Open ? 'opacity-80' : ''}>
              <CampaignMissionCard
                mission={ch}
                cleared={clearedChaptersSet.has(ch.id as MainChapterId)}
                variant="codex"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
