import { CAMPAIGN_RELICS, SIDE_QUEST_MISSIONS } from '@monkeys-law/shared';
import type { CampaignRelicId, SideQuestId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { CampaignMissionCard } from '../shared/CampaignMissionCard.js';
import { RelicRarityPill } from '../shared/RelicBadge.js';

export interface CodexQuestsRelicsTabProps {
  readonly clearedQuestsSet: ReadonlySet<SideQuestId>;
  readonly activeRelicsSet: ReadonlySet<CampaignRelicId>;
}

export function CodexQuestsRelicsTab({
  clearedQuestsSet,
  activeRelicsSet,
}: CodexQuestsRelicsTabProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div className="mt-4 space-y-5">
      <section>
        <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.pve.sideQuestsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SIDE_QUEST_MISSIONS.map((sq) => (
            <CampaignMissionCard
              key={sq.id}
              mission={sq}
              cleared={clearedQuestsSet.has(sq.id as SideQuestId)}
              variant="codex"
            />
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--border-hairline)] pt-4">
        <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.pve.relicsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CAMPAIGN_RELICS.map((relic) => {
            const isActive = activeRelicsSet.has(relic.id);
            const isLegendary = relic.rarity === 'legendary';
            return (
              <div
                key={relic.id}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                  isActive
                    ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] ring-1 ring-[var(--accent-bright)]'
                    : isLegendary
                      ? 'border-[#f4c430]/40 bg-[#231b0b]/55'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-input)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-stage)] text-lg leading-none"
                >
                  {relic.iconEmoji}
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
    </div>
  );
}
