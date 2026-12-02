import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface StageCollapseBannerProps {
  readonly collapseActive: boolean;
  readonly collapsePct: number;
  readonly isBeltScrollHud: boolean;
  readonly hasTopBossBar: boolean;
}

/**
 * Cel-inked Stage Collapse / Miasma Warning Pill (or legacy Sudden Death fallback)
 * displayed at the top-center of the arena during active PvP rounds.
 */
export function StageCollapseBanner({
  collapseActive,
  collapsePct,
  isBeltScrollHud,
  hasTopBossBar,
}: StageCollapseBannerProps): JSX.Element {
  const { messages } = useI18n();
  const topClass = isBeltScrollHud ? 'top-[96px]' : hasTopBossBar ? 'top-[130px]' : 'top-[62px]';

  return (
    <div
      data-testid={collapseActive ? 'pvp-collapse-banner' : 'pvp-sudden-death-banner'}
      className={`va-combat-sudden pointer-events-none fixed inset-x-0 z-35 flex justify-center px-4 ${topClass}`}
    >
      <div className="va-crest-plaque-danger flex items-center gap-2.5 rounded-xl px-4 py-1.5">
        <ArenaIcon
          name={collapseActive ? 'alert' : 'bolt'}
          size={16}
          className="animate-pulse text-[#ffd15c]"
        />
        <span className="va-text-sm va-cel-ink-text-sm tabular-nums font-extrabold tracking-wide text-[#ffd15c]">
          {collapseActive
            ? messages.phaseBanners.stageCollapse(collapsePct)
            : messages.phaseBanners.suddenDeath}
        </span>
        <span className="hidden text-[12px] font-bold text-[#ffcccc] sm:inline">
          {collapseActive
            ? messages.phaseBanners.stageCollapseSub
            : messages.phaseBanners.suddenDeathSub}
        </span>
      </div>
    </div>
  );
}
