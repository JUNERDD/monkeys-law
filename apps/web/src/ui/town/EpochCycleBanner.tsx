import { SOVEREIGN_SEAL_IDS } from '@monkeys-law/shared';
import type { CampaignCycle, ConservedEpochState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface EpochCycleBannerProps {
  readonly epochState?: ConservedEpochState | null;
  readonly compact?: boolean;
}

const CYCLE_STYLE: Readonly<
  Record<
    CampaignCycle,
    { readonly badgeBg: string; readonly textColor: string; readonly ring: string }
  >
> = {
  chronicle_1: {
    badgeBg: 'bg-[#2a210a]',
    textColor: 'text-[#fde047]',
    ring: 'ring-[#f4c430]/45',
  },
  chronicle_2: {
    badgeBg: 'bg-[#0c2738]',
    textColor: 'text-[#7dd3fc]',
    ring: 'ring-[#38bdf8]/55',
  },
  convergence_act5: {
    badgeBg: 'bg-[#26123a]',
    textColor: 'text-[#e9d5ff]',
    ring: 'ring-[#a855f7]/60',
  },
};

export function EpochCycleBanner({
  epochState,
  compact = false,
}: EpochCycleBannerProps): JSX.Element {
  const { messages } = useI18n();
  const cycle: CampaignCycle = epochState?.cycle ?? 'chronicle_1';
  const plantedCount = epochState?.plantedSeals.length ?? 0;
  const totalSeals = SOVEREIGN_SEAL_IDS.length;
  const rewindCount = epochState?.rewindCount ?? 0;
  const style = CYCLE_STYLE[cycle];
  const epochText = messages.loreExpansion.epoch;

  return (
    <div
      data-testid="epoch-cycle-banner"
      data-epoch-cycle={cycle}
      title={epochText.dormantSealsNote}
      className={`inline-flex items-center rounded-xl border-2 border-[#181412] bg-[#0e1712]/92 font-black shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ${style.ring} ${
        compact
          ? 'h-8 shrink-0 flex-nowrap gap-1 whitespace-nowrap px-1.5 py-0.5 text-[10px]'
          : 'flex-wrap gap-1.5 px-2.5 py-1 text-[11px]'
      }`}
    >
      <span
        className={`inline-flex items-center gap-1 rounded-md border border-[#181412] px-1.5 py-0.5 ${style.badgeBg} ${style.textColor}`}
      >
        <ArenaIcon name={cycle === 'chronicle_2' ? 'spark' : 'crown'} size={11} />
        <span>{epochText.cycleNames[cycle]}</span>
      </span>

      <span
        data-testid="epoch-dormant-seals-counter"
        className="inline-flex items-center gap-1 rounded-md border border-[#181412] bg-[#161c18] px-1.5 py-0.5 tabular-nums text-[#f4d474]"
      >
        <ArenaIcon name="star" size={10} className="text-[#f4c430]" />
        <span>{epochText.dormantSealsCounter(plantedCount, totalSeals)}</span>
      </span>

      {!compact && rewindCount > 0 && (
        <span className="rounded-md border border-[#181412] bg-[#0c2738] px-1.5 py-0.5 tabular-nums text-[#7dd3fc]">
          {epochText.rewindCountBadge(rewindCount)}
        </span>
      )}

      {!compact && epochState?.chronometerMainspringSnapped && (
        <span className="rounded-md border border-[#181412] bg-[#2a151b] px-1.5 py-0.5 text-[#fda4af]">
          {epochText.mainspringSnappedBadge}
        </span>
      )}
    </div>
  );
}
