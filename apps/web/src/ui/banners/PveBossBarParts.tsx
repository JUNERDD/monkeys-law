import type { JSX } from 'react';
import { ArtImage } from '../primitives.js';

export interface AngryBossMedallionProps {
  readonly enraged: boolean;
  readonly portraitSrc?: string;
  readonly bossName?: string;
  readonly accentColor?: string;
}

function FallbackAngryBossFace({ enraged }: { readonly enraged: boolean }): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 44 44" className="h-[40px] w-[40px]">
      <circle cx="22" cy="22" r="17" fill="#FBBF24" stroke="#181412" strokeWidth="2.6" />
      <path d="M9 17 A15 15 0 0 1 35 17" fill="#FEF08A" fillOpacity="0.45" />
      {/* The two separate brows have no corners. Round joins keep their draw bounds inside the circular frame. */}
      <path
        d="M10.5 14 L20 19.2 M33.5 14 L24 19.2"
        stroke="#181412"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse
        cx="15.5"
        cy="21"
        rx="3.1"
        ry="2.4"
        fill="#FFFDF5"
        stroke="#181412"
        strokeWidth="1.8"
      />
      <ellipse
        cx="28.5"
        cy="21"
        rx="3.1"
        ry="2.4"
        fill="#FFFDF5"
        stroke="#181412"
        strokeWidth="1.8"
      />
      <circle cx="16.2" cy="21.2" r="1.4" fill={enraged ? '#DC2626' : '#181412'} />
      <circle cx="27.8" cy="21.2" r="1.4" fill={enraged ? '#DC2626' : '#181412'} />
      <path
        d="M13 30.5 Q22 25.5 31 30.5 Q22 34.5 13 30.5 Z"
        fill="#FFFDF5"
        stroke="#181412"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 28.5 L17.5 32.1 M22 27.9 L22 32.5 M26.5 28.5 L26.5 32.1"
        stroke="#181412"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function AngryBossMedallion({
  enraged,
  portraitSrc,
  bossName = '',
  accentColor = '#D97706',
}: AngryBossMedallionProps): JSX.Element {
  return (
    <div
      data-testid="pve-boss-medallion"
      className={`relative z-20 flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#181412] shadow-[0_4px_0_#141110,0_8px_18px_rgba(0,0,0,0.55)] ${
        enraged ? 'animate-pulse ring-2 ring-[#FB923C]' : 'ring-1 ring-[#D4A44A]/70'
      }`}
      style={{
        background: enraged
          ? 'radial-gradient(circle at 38% 30%, #FDE04755 0%, #7C2D12 62%, #1C0A09 100%)'
          : `radial-gradient(circle at 38% 30%, ${accentColor}66 0%, #241914 64%, #140D0B 100%)`,
      }}
    >
      {/* Ornate dark wrought-iron filigree scrolls around the medallion */}
      <svg
        aria-hidden="true"
        viewBox="0 0 76 76"
        className="pointer-events-none absolute -inset-[11px] h-[76px] w-[76px] overflow-visible"
      >
        <path
          d="M27 11 C31 3, 45 3, 49 11 M38 6 L38 1"
          fill="none"
          stroke="#181412"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M27 11 C31 3, 45 3, 49 11"
          fill="none"
          stroke="#B5833F"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M11 26 C3 29, 3 47, 11 50 M16 60 C10 66, 20 72, 27 65 M60 60 C66 66, 56 72, 49 65"
          fill="none"
          stroke="#181412"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M11 26 C3 29, 3 47, 11 50 M16 60 C10 66, 20 72, 27 65 M60 60 C66 66, 56 72, 49 65"
          fill="none"
          stroke="#9E733B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Actual Boss Portrait framed inside the wrought-iron cel medallion */}
      <div className="relative z-10 h-[44px] w-[44px] overflow-hidden rounded-full border-2 border-[#181412]">
        {portraitSrc ? (
          <ArtImage
            src={portraitSrc}
            alt={bossName}
            aspectClassName="h-full w-full"
            fallback={
              <div className="flex h-full w-full items-center justify-center">
                <FallbackAngryBossFace enraged={enraged} />
              </div>
            }
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <FallbackAngryBossFace enraged={enraged} />
          </div>
        )}
      </div>
    </div>
  );
}

export function BossBarRightFiligree(): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 36"
      className="pointer-events-none -ml-1 h-[34px] w-[24px] shrink-0 overflow-visible"
    >
      <path
        d="M2 18 C12 18, 18 11, 14 6 C11 3, 7 6, 9 10 M2 18 C14 18, 22 24, 17 30 C14 33, 9 30, 11 26 M10 18 L24 18"
        fill="none"
        stroke="#181412"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M2 18 C12 18, 18 11, 14 6 C11 3, 7 6, 9 10 M2 18 C14 18, 22 24, 17 30 C14 33, 9 30, 11 26 M10 18 L24 18"
        fill="none"
        stroke="#C89B54"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
