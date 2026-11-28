import { PVE_STAT_KEYS } from '@monkeys-law/shared';
import type { HeroPveProgress, PveStatKey } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';
import { HeroLevelShieldCrest, OverworldSpGemIcon } from './WorldMapArtwork.js';

export interface HeroStatsPanelProps {
  readonly heroProgress: HeroPveProgress;
  readonly partyGold?: number;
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
  str: { color: '#FF6B6B', bgClass: 'from-[#B91C1C] to-[#F87171]', icon: 'sword' },
  mag: { color: '#5CE1FF', bgClass: 'from-[#0284C7] to-[#38BDF8]', icon: 'spark' },
  def: { color: '#4ADE80', bgClass: 'from-[#15803D] to-[#4ADE80]', icon: 'shield' },
  agi: { color: '#FACC15', bgClass: 'from-[#B45309] to-[#FDE047]', icon: 'bolt' },
};

const MAX_STAT_VALUE = 30;
const MAX_DISPLAY_STAT = 30;

function HeroStatsPanelInner({
  heroProgress,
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
      data-testid="pve-hero-stats-panel"
      aria-label={messages.pve.heroStatsTitle}
      className="va-overworld-hero-plaque pointer-events-auto relative flex w-full flex-col gap-[5px] rounded-[14px] px-2.5 py-[6px] md:w-[368px]"
    >
      <PlaqueCornerRivets gilded={heroProgress.statPoints > 0} />

      {/* Top Strip: Ornamental Shield LV Crest + Bevelled Forged XP Bar + Unspent SP Gem */}
      <div className="relative z-10 flex items-center gap-1.5">
        <HeroLevelShieldCrest label={messages.pve.levelShort(heroProgress.level)} />

        <div
          title={`XP ${heroProgress.xp} / ${heroProgress.xpToNext}`}
          className="relative h-[17px] min-w-0 flex-1 overflow-hidden rounded-[6px] border-[2px] border-[#181412] bg-[#110e0c] shadow-[inset_0_2px_3px_rgba(0,0,0,0.75)]"
        >
          <div
            className="relative h-full w-full origin-left bg-gradient-to-r from-[#B45309] via-[#F59E0B] to-[#FDE047] transition-transform duration-200"
            style={{ transform: `scaleX(${xpRatio})` }}
          >
            <div className="va-ult-bar-sheen absolute inset-0" />
            <div className="h-[2.5px] w-full bg-[#FFFBEB]/45" />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/55"
          />
          <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9.5px] font-black leading-none tabular-nums">
            <span className="va-cel-ink-text-sm tracking-wider text-[#FDE68A]">XP</span>
            <span className="va-cel-ink-text-sm text-[#FFFDF5]">
              {heroProgress.xp}/{heroProgress.xpToNext}
            </span>
          </div>
        </div>

        {heroProgress.statPoints > 0 && (
          <span
            data-testid="hero-stat-points-badge"
            className="inline-flex shrink-0 items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-gradient-to-b from-[#166534] to-[#0c3a1f] px-1.5 py-[2.5px] text-[9.5px] font-black leading-none text-[#FEF08A] shadow-[0_2px_0_#12100e] ring-1 ring-inset ring-[#F4C430]/75"
          >
            <OverworldSpGemIcon />
            <span className="va-cel-ink-text-sm">
              {messages.pve.statPointsAvailable(heroProgress.statPoints)}
            </span>
          </span>
        )}
      </div>

      {/* Bottom Strip: 4 Tactile Attribute Rune Tiles (STR / MAG / DEF / AGI) with >=40px tap targets */}
      <div className="relative z-10 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {PVE_STAT_KEYS.map((statKey) => {
          const val = heroProgress.stats[statKey];
          const meta = STAT_META[statKey];
          const label = statLabels[statKey];
          const rawRatio = Math.min(1, Math.max(0, val / MAX_DISPLAY_STAT));
          const displayFillRatio = val > 0 ? Math.max(0.18, rawRatio) : 0;
          const plusEnabled = canAllocate && heroProgress.statPoints > 0 && val < MAX_STAT_VALUE;

          return (
            <div
              key={statKey}
              title={`${label.name} — ${label.desc}`}
              className="va-stat-rune-tile flex flex-col gap-[3px] rounded-[9px] px-1.5 py-[4px]"
            >
              <div className="flex items-center gap-1">
                <span style={{ color: meta.color }} className="shrink-0">
                  <ArenaIcon name={meta.icon} size={11} />
                </span>
                <span className="truncate text-[9.5px] font-black uppercase tracking-[0.03em] text-[#E6F0EA]">
                  {label.name}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span
                  style={{ color: meta.color, fontFamily: 'var(--font-display)' }}
                  className="va-cel-ink-text-sm text-[15px] font-black leading-none tabular-nums"
                >
                  {val}
                </span>
                <button
                  type="button"
                  data-testid={`alloc-stat-${statKey}`}
                  disabled={!plusEnabled}
                  aria-label={`+1 ${label.name}`}
                  title={`+1 ${label.name} (${label.desc})`}
                  onClick={() => onAllocateStat(statKey)}
                  className="va-stat-plus-stud inline-flex min-h-10 min-w-10 h-10 w-10 cursor-pointer items-center justify-center rounded-lg disabled:cursor-default"
                >
                  <ArenaIcon name="plus" size={14} />
                </button>
              </div>

              <div className="relative h-[7px] w-full overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[#080e0a]">
                <div
                  className={`relative h-full w-full origin-left bg-gradient-to-r ${meta.bgClass} transition-transform duration-200 ${
                    val > 0 ? 'min-w-[10px]' : ''
                  }`}
                  style={{ transform: `scaleX(${displayFillRatio})` }}
                >
                  <div className="h-[2px] w-full bg-white/45" />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/70"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/75"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/70"
                />
              </div>
            </div>
          );
        })}
      </div>

      {onOpenArmory && (
        <div className="relative z-10 flex justify-end pt-0.5">
          <button
            type="button"
            data-testid="open-armory-btn"
            onClick={onOpenArmory}
            className="va-btn-brawler-gold inline-flex min-h-10 h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[12px] font-black"
          >
            <ArenaIcon name="anvil" size={12} className="shrink-0" />
            <span>{messages.pve.armoryButton}</span>
          </button>
        </div>
      )}
    </section>
  );
}

export const HeroStatsPanel = memo(HeroStatsPanelInner);
