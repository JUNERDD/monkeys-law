import { PVE_STAT_KEYS } from '@monkeys-law/shared';
import type { HeroPveProgress, PveStatKey } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';

export interface HeroStatsPanelProps {
  readonly heroProgress: HeroPveProgress;
  readonly partyGold: number;
  readonly canAllocate: boolean;
  readonly onAllocateStat: (stat: PveStatKey) => void;
  readonly onOpenArmory?: () => void;
}

const STAT_META: Readonly<
  Record<
    PveStatKey,
    { readonly color: string; readonly bgClass: string; readonly icon: ArenaIconName }
  >
> = {
  str: { color: '#EF4444', bgClass: 'from-[#991B1B] to-[#EF4444]', icon: 'sword' },
  mag: { color: '#38BDF8', bgClass: 'from-[#0369A1] to-[#38BDF8]', icon: 'spark' },
  def: { color: '#22C55E', bgClass: 'from-[#15803D] to-[#22C55E]', icon: 'shield' },
  agi: { color: '#FACC15', bgClass: 'from-[#B45309] to-[#FACC15]', icon: 'bolt' },
};

const MAX_STAT_VALUE = 30;
const MAX_DISPLAY_STAT = 30;

function HeroStatsPanelInner({
  heroProgress,
  partyGold,
  canAllocate,
  onAllocateStat,
  onOpenArmory,
}: HeroStatsPanelProps): JSX.Element {
  const { messages } = useI18n();
  const xpRatio = Math.min(1, Math.max(0, heroProgress.xp / Math.max(1, heroProgress.xpToNext)));

  const statLabels: Readonly<Record<PveStatKey, { readonly name: string; readonly desc: string }>> =
    {
      str: { name: messages.pve.statStr, desc: messages.pve.statStrDesc },
      mag: { name: messages.pve.statMag, desc: messages.pve.statMagDesc },
      def: { name: messages.pve.statDef, desc: messages.pve.statDefDesc },
      agi: { name: messages.pve.statAgi, desc: messages.pve.statAgiDesc },
    };

  return (
    <section
      aria-label={messages.pve.heroStatsTitle}
      className="flex flex-col gap-2 rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)]/98 p-3 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-lg border-[1.5px] border-[#181412] bg-[#2a210a] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#f4c430]">
            {messages.pve.levelShort(heroProgress.level)}
          </span>
          <span className="va-text-sm font-extrabold text-[var(--ink-primary)]">
            {messages.pve.heroStatsTitle}
          </span>
          {heroProgress.statPoints > 0 && (
            <span className="shrink-0 animate-pulse rounded-full border border-[#181412] bg-[#0d2b1a] px-2 py-0.5 text-[10px] font-extrabold text-[#5ee08d]">
              {messages.pve.statPointsAvailable(heroProgress.statPoints)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tabular-nums">
          <span
            title={messages.pve.partyGoldLabel}
            className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-[#181412] bg-[#2a210a] px-2 py-0.5 text-[#f4c430]"
          >
            <ArenaIcon name="coin" size={12} className="shrink-0 text-[#f4c430]" />
            <span>{partyGold}G</span>
          </span>
          <span
            title={messages.pve.potionName}
            className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-[#181412] bg-[#2a1017] px-2 py-0.5 text-[#fda4af]"
          >
            <ArenaIcon name="potion" size={12} className="shrink-0 text-[#fb7185]" />
            <span>{messages.pve.pocketCount(heroProgress.potions, 5)}</span>
          </span>
          <span
            title={messages.pve.tonicName}
            className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-[#181412] bg-[#2a190c] px-2 py-0.5 text-[#fdba74]"
          >
            <ArenaIcon name="tonic" size={12} className="shrink-0 text-[#fb923c]" />
            <span>{messages.pve.pocketCount(heroProgress.tonics, 5)}</span>
          </span>
        </div>
      </div>

      {/* Compact XP Bar */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-extrabold text-[var(--ink-muted)]">XP</span>
        <div className="h-2 flex-1 overflow-hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#0e1a13]">
          <div
            className="h-full origin-left bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-transform duration-200"
            style={{ transform: `scaleX(${xpRatio})` }}
          />
        </div>
        <span className="shrink-0 text-[10px] font-bold tabular-nums text-[var(--ink-muted)]">
          {heroProgress.xp} / {heroProgress.xpToNext}
        </span>
      </div>

      {/* 4 Hero RPG Stat Bars */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {PVE_STAT_KEYS.map((statKey) => {
          const val = heroProgress.stats[statKey];
          const meta = STAT_META[statKey];
          const label = statLabels[statKey];
          const rawRatio = Math.min(1, Math.max(0, val / MAX_DISPLAY_STAT));
          const displayFillRatio = val > 0 ? Math.max(0.14, rawRatio) : 0;
          const plusEnabled = canAllocate && heroProgress.statPoints > 0 && val < MAX_STAT_VALUE;

          return (
            <div
              key={statKey}
              title={label.desc}
              className="flex flex-col gap-1 rounded-xl border-2 border-[#181412] bg-[var(--surface-input)]/95 px-2 py-1.5 shadow-[0_2px_0_#12100e]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[11px] font-extrabold text-[var(--ink-primary)]">
                  <ArenaIcon name={meta.icon} size={12} className="shrink-0" />
                  <span>{label.name}</span>
                </span>
                <div className="flex items-center gap-1">
                  <span
                    style={{ color: meta.color }}
                    className="text-[12px] font-extrabold tabular-nums"
                  >
                    {val}
                  </span>
                  <button
                    type="button"
                    data-testid={`alloc-stat-${statKey}`}
                    disabled={!plusEnabled}
                    aria-label={`+1 ${label.name}`}
                    onClick={() => onAllocateStat(statKey)}
                    className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md border border-[#181412] bg-[#123622] text-[#5ee08d] transition-[transform,background-color] duration-150 hover:bg-[#1a4d30] active:scale-95 disabled:cursor-default disabled:bg-[var(--surface-elevated)] disabled:text-[var(--ink-muted)] disabled:opacity-45"
                  >
                    <ArenaIcon name="plus" size={11} />
                  </button>
                </div>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#09120c]">
                <div
                  className={`relative h-full origin-left bg-gradient-to-r ${meta.bgClass} transition-transform duration-200 ${
                    val > 0 ? 'min-w-[10px]' : ''
                  }`}
                  style={{ transform: `scaleX(${displayFillRatio})` }}
                >
                  <div className="h-[2px] w-full bg-white/35" />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/65"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/70"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/65"
                />
              </div>
              <div className="truncate text-[9px] font-semibold text-[var(--ink-muted)]">
                {label.desc}
              </div>
            </div>
          );
        })}
      </div>

      {onOpenArmory && (
        <div className="flex justify-end">
          <button
            type="button"
            data-testid="open-armory-btn"
            onClick={onOpenArmory}
            className="va-btn-brawler-gold va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1 font-extrabold"
          >
            <ArenaIcon name="anvil" size={13} className="shrink-0" />
            <span>{messages.pve.armoryButton}</span>
          </button>
        </div>
      )}
    </section>
  );
}

export const HeroStatsPanel = memo(HeroStatsPanelInner);
