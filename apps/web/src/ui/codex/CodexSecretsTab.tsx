import { EASTER_EGG_CATALOG } from '@monkeys-law/shared';
import type { EasterEggId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { SecretGlyph } from '../icons/hudEmblems.js';

export interface CodexSecretsTabProps {
  readonly discoveredSecretsSet: ReadonlySet<EasterEggId>;
}

export function CodexSecretsTab({ discoveredSecretsSet }: CodexSecretsTabProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {EASTER_EGG_CATALOG.map((egg) => {
        const discovered = discoveredSecretsSet.has(egg.id);
        const mapLabels = egg.mapIds.map((mid) => messages.maps[mid].name).join(' · ');

        return (
          <article
            key={egg.id}
            className={`rounded-xl border-2 border-[#181412] p-3.5 shadow-[0_3px_0_#12100e] ${
              discovered
                ? 'bg-[#261e0e] ring-1 ring-inset ring-[#f4c430]/60'
                : 'bg-[#121c16] ring-1 ring-inset ring-[#d4a44a]/20'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] shadow-[0_2px_0_#12100e] ${
                    discovered
                      ? 'bg-[#17120a] ring-1 ring-inset ring-[#f4c430]/50'
                      : 'bg-[#0e1712] text-[var(--ink-muted)]'
                  }`}
                >
                  {discovered ? (
                    <SecretGlyph secretId={egg.id} size={24} />
                  ) : (
                    <ArenaIcon name="lock" size={16} />
                  )}
                </span>
                <div className="min-w-0">
                  <h4 className="va-text-sm font-extrabold text-[var(--ink-primary)]">
                    {discovered
                      ? pickBilingualText(egg.name, egg.nameZh, locale)
                      : messages.pve.secretLockedName}
                  </h4>
                  <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    {mapLabels}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-[6px] border-[1.5px] border-[#181412] px-2 py-0.5 text-[10px] font-extrabold shadow-[0_1.5px_0_#12100e] ${
                  discovered
                    ? 'bg-[#3b2c0d] text-[#f4c430]'
                    : 'bg-[#17241c] text-[var(--ink-muted)]'
                }`}
              >
                {discovered ? messages.pve.discoveredBadge : messages.pve.undiscoveredBadge}
              </span>
            </div>

            {discovered ? (
              <div className="mt-2.5 space-y-2 border-t-2 border-[#181412] pt-2.5 text-[12px]">
                <div>
                  <span className="font-bold text-[#f4c430]">{messages.pve.loreLabel}: </span>
                  <span className="text-[var(--ink-primary)]/90">
                    {pickBilingualText(egg.lore, egg.loreZh, locale)}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-[#5ee08d]">{messages.pve.rewardLabel}: </span>
                  <span className="text-[var(--ink-muted)]">
                    {pickBilingualText(egg.rewardSummary, egg.rewardSummaryZh, locale)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-2.5 border-t-2 border-[#181412] pt-2.5 text-[12px]">
                <span className="font-bold text-[var(--tone-info)]">
                  {messages.pve.hintLabel}:{' '}
                </span>
                <span className="text-[var(--ink-muted)]">
                  {pickBilingualText(egg.hint, egg.hintZh, locale)}
                </span>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
