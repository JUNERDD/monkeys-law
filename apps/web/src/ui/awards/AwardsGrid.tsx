import type { MatchAward } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeAward, useI18n } from '../../i18n/index.js';
import { AwardGlyph } from '../icons.js';

export interface AwardsGridProps {
  readonly awards: readonly MatchAward[];
}

export function AwardsGrid({ awards }: AwardsGridProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  if (awards.length === 0) {
    return null;
  }

  return (
    <section className="mt-5 border-t border-[#d4a44a]/25 pt-4">
      <h3 className="va-text-body font-extrabold text-[#fff8e6]">
        {messages.matchAwards.partyAwards}
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {awards.map((award) => {
          const localizedAward = localizeAward(award, locale);
          return (
            <div
              key={`${award.id}-${award.winnerPlayerId}`}
              className="va-modal-rivets flex items-center gap-3 rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#272017] to-[#16120d] p-3 shadow-[0_3.5px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/38"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#181412] bg-gradient-to-b from-[#594014] to-[#2a1d09] text-[#fde68a] shadow-[0_2.5px_0_#0d0a08] ring-1 ring-inset ring-[#f4c430]/60">
                <AwardGlyph awardId={award.id} size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="va-text-sm font-extrabold text-[#ffd15c]">
                  {localizedAward.title}
                </div>
                <div className="va-text-body truncate font-extrabold text-[#fff8e6]">
                  {award.winnerName}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#cbb996]">
                  <span>{localizedAward.subtitle}</span>
                  <span className="va-stamped-tag inline-flex rounded-[5px] px-1.5 py-0.5 text-[11px] tabular-nums font-bold text-[#fde68a]">
                    {localizedAward.statLabel}: {award.statValue}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
