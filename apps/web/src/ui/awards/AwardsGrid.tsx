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
    <section className="mt-5 border-t border-[var(--border-hairline)] pt-4">
      <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
        {messages.matchAwards.partyAwards}
      </h3>
      <div className="mt-3 grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
        {awards.map((award) => {
          const localizedAward = localizeAward(award, locale);
          return (
            <div
              key={`${award.id}-${award.winnerPlayerId}`}
              className="flex items-start gap-3 border-l-2 border-[var(--tone-warning)] py-1 pl-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-tint)] text-[var(--tone-warning)]">
                <AwardGlyph awardId={award.id} size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="va-text-sm font-bold text-[var(--tone-warning)]">
                  {localizedAward.title}
                </div>
                <div className="va-text-body truncate font-bold text-[var(--ink-primary)]">
                  {award.winnerName}
                </div>
                <div className="va-text-sm text-[var(--ink-muted)]">
                  {localizedAward.subtitle} ·{' '}
                  <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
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
