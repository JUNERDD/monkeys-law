import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';

export interface HeroChalkMeterProps {
  readonly playerId: string;
  readonly chalkPct: number;
  readonly isLocal: boolean;
  readonly inputMode?: InputMode;
}

function HeroChalkMeterInner({
  playerId,
  chalkPct,
  isLocal,
  inputMode,
}: HeroChalkMeterProps): JSX.Element {
  const { messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  const clampedPct = Number.isFinite(chalkPct)
    ? Math.min(100, Math.max(0, Math.round(chalkPct)))
    : 0;

  const drawHint =
    activeInputMode === 'touch'
      ? messages.mobile.sketchHoldWheelHint
      : activeInputMode === 'gamepad'
        ? messages.mobile.chalkDrawHintGamepad
        : messages.phaseBanners.chalkDrawHint;

  return (
    <div
      data-testid={`pvp-chalk-meter-${playerId}`}
      data-input-mode={activeInputMode}
      className="relative z-10 w-full space-y-0.5"
    >
      <div className="relative h-[14px] w-full overflow-hidden rounded-[5px] border-[1.5px] border-[#181412] bg-[#0c1519] shadow-[inset_0_1px_2px_rgba(0,0,0,0.75)]">
        <div
          className="h-full w-full origin-left transition-transform duration-100 ease-out"
          style={{
            transform: `scaleX(${clampedPct / 100})`,
            background: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 55%, #E0F2FE 100%)',
          }}
        />
        <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[8.5px] font-black leading-none tracking-wide text-[#FFFDF5]">
          <span className="va-cel-ink-text-sm">{messages.phaseBanners.chalkShort}</span>
          <span className="va-cel-ink-text-sm tabular-nums">{clampedPct}/100</span>
        </div>
      </div>
      {isLocal && (
        <div className="truncate text-center text-[8.5px] font-extrabold tracking-tight text-[#BAE6FD]">
          {drawHint}
        </div>
      )}
    </div>
  );
}

export const HeroChalkMeter = memo(HeroChalkMeterInner);
