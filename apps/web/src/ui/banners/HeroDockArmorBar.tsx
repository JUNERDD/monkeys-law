import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface HeroDockArmorBarProps {
  readonly playerId: string;
  readonly armorHp: number;
  readonly maxArmorHp: number;
  readonly armorBroken: boolean;
}

/**
 * Riveted cel-inked PvP fighter armor bar inside `HeroDockCard`:
 * - Intact: steel/cyan-gold segmented armor gauge (`ARMOR 64/80` / `护甲 64/80`).
 * - Shattered: pulsing high-contrast crimson fractured bar (`ARMOR BROKEN · KO DANGER`).
 */
function HeroDockArmorBarInner({
  playerId,
  armorHp,
  maxArmorHp,
  armorBroken,
}: HeroDockArmorBarProps): JSX.Element {
  const { messages } = useI18n();
  const safeMax = Number.isFinite(maxArmorHp) && maxArmorHp > 0 ? maxArmorHp : 1;
  const clampedHp = Number.isFinite(armorHp) ? Math.min(safeMax, Math.max(0, armorHp)) : 0;
  const isBroken = armorBroken || clampedHp <= 0;
  const ratio = isBroken ? 0 : Math.min(1, Math.max(0, clampedHp / safeMax));
  const displayHp = isBroken ? 0 : Math.max(1, Math.round(clampedHp));
  const displayPct = isBroken ? 0 : Math.max(1, Math.round(ratio * 100));
  const ariaLabel = messages.phaseBanners.armorAria(displayHp, safeMax, isBroken);

  if (isBroken) {
    return (
      <div
        data-testid={`pvp-armor-bar-${playerId}`}
        data-armor-state="broken"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        aria-valuenow={0}
        aria-label={ariaLabel}
        className="relative z-10 flex h-[16px] w-full animate-pulse items-center justify-center gap-1 overflow-hidden rounded-[5px] border-[2px] border-[#181412] bg-[#450A0A] px-1.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)] ring-1 ring-[#F87171]/80"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[22%] w-[1.5px] -skew-x-24 bg-[#181412]/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-[24%] w-[1.5px] skew-x-24 bg-[#181412]/70"
        />
        <ArenaIcon name="alert" size={10} className="relative z-10 shrink-0 text-[#FDE047]" />
        <span className="va-cel-ink-text-sm relative z-10 truncate text-[8.5px] font-black uppercase leading-none tracking-wide text-[#FFE4E6]">
          {messages.phaseBanners.armorBroken}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid={`pvp-armor-bar-${playerId}`}
      data-armor-state="intact"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
      aria-valuenow={displayHp}
      aria-label={ariaLabel}
      className="relative z-10 h-[16px] w-full overflow-hidden rounded-[5px] border-[2px] border-[#181412] bg-[#0e161b] shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]"
    >
      <div
        className="relative h-full w-full origin-left transition-transform duration-120 ease-out"
        style={{
          transform: `scaleX(${ratio})`,
          background: 'linear-gradient(90deg, #0E7490 0%, #38BDF8 58%, #F4C430 100%)',
        }}
      >
        <div className="h-[2.5px] w-full bg-[#FFFDF5]/45" />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/65"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/75"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/65"
      />
      <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[8.5px] font-black leading-none tracking-wide text-[#FFFDF5]">
        <span className="inline-flex items-center gap-1">
          <ArenaIcon name="shield" size={9} className="shrink-0 text-[#FEF08A]" />
          <span className="va-cel-ink-text-sm tabular-nums">
            {messages.phaseBanners.armorLabel(displayHp, safeMax)}
          </span>
        </span>
        <span className="va-cel-ink-text-sm tabular-nums text-[#E0F2FE]">{displayPct}%</span>
      </div>
    </div>
  );
}

export const HeroDockArmorBar = memo(HeroDockArmorBarInner);
