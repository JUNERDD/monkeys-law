import type { CompanionId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { CompanionGlyph } from '../icons/hudEmblems.js';

export { PveHeroPortrait, type PveHeroPortraitProps } from './PveHeroPortrait.js';

export type HeroMedallionKind = 'titan' | 'tonic' | 'potion' | 'companion' | 'weapon' | 'empty';

export function PortraitCornerFiligree(): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className="pointer-events-none absolute -inset-[5px] z-10 h-[58px] w-[58px] overflow-visible"
    >
      <path
        d="M46 6 C53 4, 59 7, 58 14 C57 19, 53 20, 52 16"
        fill="none"
        stroke="#181412"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M46 6 C53 4, 59 7, 58 14 C57 19, 53 20, 52 16"
        fill="none"
        stroke="#C89B54"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M57 44 C60 51, 56 58, 48 57 C44 56, 43 53, 46 51"
        fill="none"
        stroke="#181412"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M57 44 C60 51, 56 58, 48 57 C44 56, 43 53, 46 51"
        fill="none"
        stroke="#A97B3E"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="32" cy="5.5" r="2.1" fill="#D4A44A" stroke="#181412" strokeWidth="1.4" />
      <circle cx="56.5" cy="30" r="1.9" fill="#B5833F" stroke="#181412" strokeWidth="1.4" />
    </svg>
  );
}

export interface ActiveItemMedallionProps {
  readonly kind: HeroMedallionKind;
  readonly accentColor: string;
  readonly count?: number;
  readonly companionId?: CompanionId | null;
  readonly companionEmoji?: string | null;
  readonly label: string;
}

function MedallionInnerArt({
  kind,
  companionId,
  companionEmoji,
}: {
  readonly kind: HeroMedallionKind;
  readonly companionId?: CompanionId | null;
  readonly companionEmoji?: string | null;
}): JSX.Element {
  if (kind === 'titan' || kind === 'tonic') {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-[22px] w-[22px]">
        <rect
          x="11"
          y="3.5"
          width="6"
          height="3.2"
          rx="1"
          fill="#D4A44A"
          stroke="#181412"
          strokeWidth="1.6"
        />
        <path
          d="M11 6.8 H17 V10.5 L22.5 18.8 Q23.8 22.8 19.6 23.8 H8.4 Q4.2 22.8 5.5 18.8 L11 10.5 Z"
          fill="#F59E0B"
          stroke="#181412"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M7.8 18.2 L10.6 14 H17.4 L20.2 18.2 Q21 21.4 18.2 22 H9.8 Q7 21.4 7.8 18.2 Z"
          fill={kind === 'titan' ? '#EF4444' : '#EA580C'}
        />
        <circle cx="12.2" cy="17.8" r="1.4" fill="#FEF08A" />
        <circle cx="16.2" cy="19.2" r="1.1" fill="#FFFDF5" />
        <path
          d="M10.2 12.2 L8.2 15.8"
          stroke="#FFFDF5"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>
    );
  }

  if (kind === 'potion') {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-[21px] w-[21px]">
        <rect
          x="11.5"
          y="3.5"
          width="5"
          height="3.2"
          rx="1"
          fill="#C89B54"
          stroke="#181412"
          strokeWidth="1.6"
        />
        <rect
          x="11"
          y="6.2"
          width="6"
          height="3.5"
          fill="#E5E7EB"
          stroke="#181412"
          strokeWidth="1.6"
        />
        <circle cx="14" cy="16.8" r="7.4" fill="#E53935" stroke="#181412" strokeWidth="1.9" />
        <path d="M8.4 15.2 A6 6 0 0 1 19.6 15.2 Z" fill="#FF8A80" fillOpacity="0.6" />
        <ellipse
          cx="11.2"
          cy="14.5"
          rx="2.1"
          ry="1.2"
          transform="rotate(-32 11.2 14.5)"
          fill="#FFFDF5"
          fillOpacity="0.88"
        />
      </svg>
    );
  }

  if (kind === 'companion') {
    return (
      <CompanionGlyph
        companionId={companionId ?? null}
        fallbackEmoji={companionEmoji ?? null}
        size={17}
        className="h-[17px] w-[17px]"
      />
    );
  }

  if (kind === 'weapon') {
    return (
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-[20px] w-[20px]">
        <path
          d="M7 21 L19 9 L21.5 6.5 L19 9 L20.5 11.5 L8.5 22.5 Z"
          fill="#E2E8F0"
          stroke="#181412"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M17.5 7.5 L22 6 L20.5 10.5 Z"
          fill="#FFFDF5"
          stroke="#181412"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M7.5 15.5 L12.5 20.5" stroke="#D4A44A" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M7.5 15.5 L12.5 20.5" stroke="#181412" strokeWidth="1" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      data-testid="pve-empty-medallion-slot"
      viewBox="0 0 20 20"
      className="h-[14px] w-[14px]"
    >
      <polygon
        points="10,2.5 17.5,10 10,17.5 2.5,10"
        fill="none"
        stroke="#BFA88B"
        strokeWidth="1.8"
        strokeDasharray="2.5 2"
        strokeLinejoin="round"
        strokeOpacity="0.72"
      />
      <circle cx="10" cy="10" r="1.6" fill="#BFA88B" fillOpacity="0.65" />
    </svg>
  );
}

export function ActiveItemMedallion({
  kind,
  accentColor,
  count = 0,
  companionId = null,
  companionEmoji = null,
  label,
}: ActiveItemMedallionProps): JSX.Element {
  return (
    <div
      data-testid="pve-hero-medallion"
      title={label}
      aria-label={label}
      className={`absolute -bottom-2 -left-2 z-20 flex h-[30px] w-[30px] items-center justify-center rounded-full border-[2.5px] border-[#181412] shadow-[0_2.5px_0_#141110] ${
        kind === 'titan' ? 'animate-pulse' : ''
      }`}
      style={{ backgroundColor: accentColor }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 38 38"
        className="pointer-events-none absolute -inset-[4px] h-[38px] w-[38px] overflow-visible"
      >
        <path
          d="M5 29 C1 33, 5 37, 10 34 M33 29 C37 33, 33 37, 28 34"
          fill="none"
          stroke="#181412"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M5 29 C1 33, 5 37, 10 34 M33 29 C37 33, 33 37, 28 34"
          fill="none"
          stroke="#9E733B"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </svg>
      <div className="relative z-10 flex h-[22px] w-[22px] items-center justify-center rounded-full border-[2px] border-[#181412] bg-[#261E19]">
        <MedallionInnerArt kind={kind} companionId={companionId} companionEmoji={companionEmoji} />
      </div>
      {count > 1 && (
        <span className="absolute -bottom-1 -right-1 z-20 flex h-[14px] min-w-[14px] items-center justify-center rounded-full border-[1.5px] border-[#181412] bg-[#FFD54F] px-0.5 text-[8.5px] font-black leading-none tabular-nums text-[#181412]">
          {count}
        </span>
      )}
    </div>
  );
}

export function GoldCoinPouchIcon(): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 21" className="h-[15px] w-[15px] shrink-0">
      <path
        d="M6.5 8.1 C3.5 10.5, 3.2 17.1, 7.2 18.8 L12.8 18.8 C16.8 17.1, 16.5 10.5, 13.5 8.1 Z"
        fill="#141110"
      />
      <path
        d="M7 3.5 L8.8 6 L11.2 6 L13 3.5 L11.5 2.5 L8.5 2.5 Z"
        fill="#E5A024"
        stroke="#181412"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 6.8 C3.5 9.2, 3.2 15.8, 7.2 17.5 L12.8 17.5 C16.8 15.8, 16.5 9.2, 13.5 6.8 Z"
        fill="#FFD54F"
        stroke="#181412"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M7.2 6.6 L12.8 6.6" stroke="#B45309" strokeWidth="1.6" strokeLinecap="round" />
      <text
        x="10"
        y="14.7"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="900"
        fill="#7C2D12"
        fontFamily="var(--font-display)"
      >
        G
      </text>
    </svg>
  );
}
