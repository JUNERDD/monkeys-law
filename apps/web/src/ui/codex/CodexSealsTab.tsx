import { BLIND_SPOT_FLAG_IDS, SOVEREIGN_SEAL_DEFS } from '@monkeys-law/shared';
import type { ConservedEpochState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { EpochCycleBanner } from '../town/EpochCycleBanner.js';

export interface CodexSealsTabProps {
  readonly epochState?: ConservedEpochState;
}

export function CodexSealsTab({ epochState }: CodexSealsTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const plantedSet = new Set(epochState?.plantedSeals ?? []);
  const blindSpotSet = new Set(epochState?.blindSpotFlags ?? []);
  const cycle = epochState?.cycle ?? 'chronicle_1';
  const codexText = messages.loreExpansion.codexLore;

  return (
    <div data-testid="codex-seals-tab" className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#181412] bg-[#11191d] p-3">
        <EpochCycleBanner epochState={epochState ?? null} />
        <p className="text-[11px] font-semibold text-[#bae6fd]">
          {messages.loreExpansion.epoch.cycleSubtitles[cycle]}
        </p>
      </div>

      <section>
        <h3 className="va-text-body font-black text-[var(--ink-primary)]">
          {codexText.sealsSubheading}
        </h3>
        <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
          {messages.loreExpansion.epoch.dormantSealsNote}
        </p>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SOVEREIGN_SEAL_DEFS.map((seal) => {
            const planted = plantedSet.has(seal.id);
            return (
              <article
                key={seal.id}
                data-testid={`codex-seal-${seal.id}`}
                className={`rounded-xl border-2 border-[#181412] p-3 shadow-[0_3px_0_#12100e] ${
                  planted
                    ? 'bg-[#102430] ring-1 ring-inset ring-[#38bdf8]/55'
                    : 'bg-[#131a17] ring-1 ring-inset ring-[#d4a44a]/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="va-text-sm font-black text-[#fffdf5]">
                    {pickBilingualText(seal.name, seal.nameZh, locale)}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded border border-[#181412] px-1.5 py-0.5 text-[10px] font-black ${
                      planted
                        ? 'bg-[#082f49] text-[#7dd3fc]'
                        : 'bg-[#1c2320] text-[var(--ink-muted)]'
                    }`}
                  >
                    <ArenaIcon name={planted ? 'check' : 'lock'} size={10} />
                    <span>{planted ? codexText.plantedBadge : codexText.unplantedBadge}</span>
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
                  {pickBilingualText(seal.description, seal.descriptionZh, locale)}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border-t-2 border-[#181412] pt-3">
        <div className="flex flex-wrap gap-1.5">
          {BLIND_SPOT_FLAG_IDS.map((flagId) => {
            const active = blindSpotSet.has(flagId);
            return (
              <span
                key={flagId}
                className={`inline-flex items-center gap-1 rounded-lg border border-[#181412] px-2 py-1 text-[10.5px] font-bold ${
                  active
                    ? 'bg-[#0c2738] text-[#7dd3fc]'
                    : 'bg-[#151c18] text-[var(--ink-muted)] opacity-70'
                }`}
              >
                <ArenaIcon name={active ? 'check' : 'lock'} size={10} />
                <span>{messages.loreExpansion.crossroadsParadox.blindSpotLabels[flagId]}</span>
              </span>
            );
          })}
        </div>
      </section>
    </div>
  );
}
