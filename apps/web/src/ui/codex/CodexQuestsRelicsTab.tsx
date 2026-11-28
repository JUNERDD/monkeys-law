import { CAMPAIGN_RELICS, CYCLE2_SIDE_QUEST_IDS, SIDE_QUEST_MISSIONS } from '@monkeys-law/shared';
import type { CampaignRelicId, SideQuestId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { RelicCrestGlyph } from '../icons/hudEmblems.js';
import { CampaignMissionCard } from '../shared/CampaignMissionCard.js';
import { RelicRarityPill } from '../shared/RelicBadge.js';
import { CodexTownsBountiesSection } from './CodexTownsBountiesSection.js';

export interface CodexQuestsRelicsTabProps {
  readonly clearedQuestsSet: ReadonlySet<SideQuestId>;
  readonly activeRelicsSet: ReadonlySet<CampaignRelicId>;
}

const CYCLE2_SQ_SET: ReadonlySet<string> = new Set<string>(CYCLE2_SIDE_QUEST_IDS);

export function CodexQuestsRelicsTab({
  clearedQuestsSet,
  activeRelicsSet,
}: CodexQuestsRelicsTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const cycle1Quests = SIDE_QUEST_MISSIONS.filter((sq) => !CYCLE2_SQ_SET.has(sq.id));
  const cycle2Quests = SIDE_QUEST_MISSIONS.filter((sq) => CYCLE2_SQ_SET.has(sq.id));

  return (
    <div className="mt-4 space-y-5">
      <section>
        <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.pve.sideQuestsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {cycle1Quests.map((sq) => (
            <CampaignMissionCard
              key={sq.id}
              mission={sq}
              cleared={clearedQuestsSet.has(sq.id as SideQuestId)}
              variant="codex"
            />
          ))}
        </div>
        {cycle2Quests.length > 0 && (
          <div className="mt-4">
            <h4 className="va-text-sm font-black text-[#7dd3fc]">
              {messages.loreExpansion.codexLore.cycle2SideQuestsHeading}
            </h4>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {cycle2Quests.map((sq) => (
                <CampaignMissionCard
                  key={sq.id}
                  mission={sq}
                  cleared={clearedQuestsSet.has(sq.id as SideQuestId)}
                  variant="codex"
                />
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="border-t-2 border-[#181412] pt-4">
        <h3 className="va-text-body font-extrabold text-[var(--ink-primary)]">
          {messages.pve.relicsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {CAMPAIGN_RELICS.map((relic) => {
            const isActive = activeRelicsSet.has(relic.id);
            const isLegendary = relic.rarity === 'legendary';
            return (
              <div
                key={relic.id}
                className={`flex items-start gap-2.5 rounded-xl border-2 border-[#181412] p-2.5 shadow-[0_3px_0_#12100e] ${
                  isActive
                    ? 'bg-[#223529] ring-1 ring-inset ring-[var(--accent-bright)]'
                    : isLegendary
                      ? 'bg-[#261d0d] ring-1 ring-inset ring-[#f4c430]/55'
                      : 'bg-[#131d17] ring-1 ring-inset ring-[#d4a44a]/22'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#181412] shadow-[0_2px_0_#12100e] ${
                    isLegendary ? 'bg-[#1b1409]' : 'bg-[#0e1712]'
                  }`}
                >
                  <RelicCrestGlyph relicId={relic.id} size={22} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                      {pickBilingualText(relic.name, relic.nameZh, locale)}
                    </span>
                    <RelicRarityPill
                      isLegendary={isLegendary}
                      highlighted={isActive}
                      highlightedLabel={messages.pve.activeInRunBadge}
                      compact
                    />
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                    {pickBilingualText(relic.description, relic.descriptionZh, locale)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <CodexTownsBountiesSection />
    </div>
  );
}
