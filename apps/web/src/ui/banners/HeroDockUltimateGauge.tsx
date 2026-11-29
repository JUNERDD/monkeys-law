import type { JSX } from 'react';

interface HeroDockUltimateGaugeProps {
  readonly pct: number;
  readonly ready: boolean;
  readonly local: boolean;
  readonly pve: boolean;
  readonly label: string;
}

export function HeroDockUltimateGauge({
  pct,
  ready,
  local,
  pve,
  label,
}: HeroDockUltimateGaugeProps): JSX.Element {
  return (
    <div className="relative z-10 w-full">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label}
        className={`relative h-[18px] w-full rounded-[6px] border-[2px] border-[#181412] bg-[#110e0c] ${
          pve
            ? 'shadow-[inset_0_2px_0_#090806]'
            : 'overflow-hidden shadow-[inset_0_2px_3px_rgba(0,0,0,0.75)]'
        } ${ready ? 'ring-1 ring-[#FEF08A]/75' : ''}`}
      >
        {pve ? (
          <div
            aria-hidden="true"
            className="relative h-full rounded-[3px]"
            style={{ width: `${pct}%`, backgroundColor: ready ? '#EA580C' : '#7C2D12' }}
          >
            <span
              className={`absolute inset-y-0 left-[28%] right-[18%] ${ready ? 'bg-[#F4C430]' : 'bg-[#D97706]'}`}
            />
            <span
              className={`absolute inset-y-0 right-0 w-[18%] rounded-r-[3px] ${ready ? 'bg-[#FEF08A]' : 'bg-[#F4C430]'}`}
            />
            <span className="absolute inset-x-0 top-0 h-[2px] rounded-t-[3px] bg-[#FFFBEB]/45" />
          </div>
        ) : (
          <div
            className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
            style={{
              transform: `scaleX(${pct / 100})`,
              background: ready
                ? 'linear-gradient(90deg, #EA580C 0%, #F4C430 48%, #FEF08A 100%)'
                : 'linear-gradient(90deg, #7C2D12 0%, #D97706 60%, #F4C430 100%)',
            }}
          >
            <div className="va-ult-bar-sheen absolute inset-0" />
            <div className="h-[3px] w-full bg-[#FFFBEB]/45" />
          </div>
        )}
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
        <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9.5px] font-black leading-none tracking-wide">
          {ready && local ? (
            <span className="w-full text-center text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.6)]">
              <span aria-hidden="true" className={pve ? 'va-hero-dock-ready-star' : undefined}>
                ★
              </span>{' '}
              {label}
            </span>
          ) : (
            <>
              <span
                className={
                  ready
                    ? 'text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.5)]'
                    : 'va-cel-ink-text-sm text-[#FFFDF5]'
                }
              >
                {ready ? `★ ${label}` : label}
              </span>
              {ready && (
                <span className="tabular-nums text-[#181412] [text-shadow:0_1px_0_rgba(255,253,245,0.5)]">
                  100%
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
