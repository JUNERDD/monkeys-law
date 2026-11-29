import type { FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { PveHeroFaceArt } from './PveCoreHeroFaceArt.js';

export function HeroDockPortrait({
  fighterId,
  name,
  color,
  downed,
}: {
  readonly fighterId: FighterId;
  readonly name: string;
  readonly color: string;
  readonly downed: boolean;
}): JSX.Element {
  const accent = downed ? '#839387' : color;
  return (
    <svg role="img" aria-label={name} viewBox="0 0 48 48" className="h-[44px] w-[44px]">
      <circle cx="24" cy="24" r="22.5" fill="#1C3125" stroke={accent} strokeWidth="3" />
      <PveHeroFaceArt fighterId={fighterId} accentColor={accent} eliminated={downed} />
    </svg>
  );
}

export interface StockShieldTokenProps {
  readonly alive: boolean;
  readonly accentColor: string;
}

/**
 * Hand-inked cel-vector heraldic shield token replacing plain CSS stock dots on PvP fighter plaques.
 */
export function StockShieldToken({ alive, accentColor }: StockShieldTokenProps): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 18"
      className="h-[15px] w-[13px] shrink-0 transition-transform duration-150"
    >
      <path
        d="M8 1.4 L14.2 3.8 V8.8 C14.2 12.6 11.4 15.3 8 16.8 C4.6 15.3 1.8 12.6 1.8 8.8 V3.8 Z"
        fill={alive ? accentColor : '#151c17'}
        stroke="#181412"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {alive ? (
        <>
          <path
            d="M8 2.8 L12.7 4.6 V8.6 C12.7 10.6 11.3 12.4 8 14.4 V2.8 Z"
            fill="#181412"
            fillOpacity="0.18"
          />
          <path d="M3.5 4.9 L7.5 3.3 V6.8 L3.5 8.1 Z" fill="#FFFDF5" fillOpacity="0.45" />
          <circle cx="8" cy="8.2" r="1.45" fill="#FEF08A" stroke="#181412" strokeWidth="1" />
        </>
      ) : (
        <path
          d="M5.4 6.5 L10.6 11.7 M10.6 6.5 L5.4 11.7"
          stroke="#47594e"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export interface PlaqueCornerRivetsProps {
  readonly gilded?: boolean;
  readonly flat?: boolean;
}

/**
 * Forged brass/iron corner rivets for PvP brawler plaques and heraldic HUD banners.
 */
export function PlaqueCornerRivets({
  gilded = false,
  flat = false,
}: PlaqueCornerRivetsProps): JSX.Element {
  const fill = gilded ? '#F4C430' : '#B8924C';
  const hi = gilded ? '#FFFBEB' : '#FDE68A';
  const pos = [
    'left-1.5 top-1.5',
    'right-1.5 top-1.5',
    'left-1.5 bottom-1.5',
    'right-1.5 bottom-1.5',
  ] as const;

  return (
    <>
      {pos.map((cls) => (
        <span
          key={cls}
          aria-hidden="true"
          className={`pointer-events-none absolute ${cls} z-10 h-[5px] w-[5px] rounded-full border border-[#181412]`}
          style={
            flat
              ? { backgroundColor: fill, boxShadow: `inset 1px 1px 0 ${hi}` }
              : { background: `radial-gradient(circle at 32% 32%, ${hi} 0%, ${fill} 70%)` }
          }
        />
      ))}
    </>
  );
}

export interface ComboStarburstTagProps {
  readonly label: string;
  readonly count?: number;
}

/**
 * Unclipped hand-inked comic starburst combo tag perched above the top-right edge of a fighter plaque.
 */
export function ComboStarburstTag({ label, count }: ComboStarburstTagProps): JSX.Element {
  return (
    <div
      className={`relative inline-flex items-center gap-1 rounded-[7px] border-[2.5px] border-[#181412] px-2 py-0.5 ${
        count === undefined
          ? 'rotate-[3deg] -skew-x-6 bg-gradient-to-b from-[#FF6B2B] via-[#DC3515] to-[#A61B0C] shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#FEF08A]/55'
          : 'bg-[#DC3515] shadow-[0_3px_0_#12100e,inset_0_1px_0_#FF8A46,inset_0_-2px_0_#A61B0C]'
      }`}
    >
      <svg
        key={count}
        aria-hidden="true"
        viewBox="0 0 12 12"
        className={`h-2.5 w-2.5 shrink-0 ${count !== undefined ? 'va-hero-dock-star overflow-visible' : ''}`}
      >
        <path
          d="M6 0.6 L7.6 4.4 L11.4 6 L7.6 7.6 L6 11.4 L4.4 7.6 L0.6 6 L4.4 4.4 Z"
          fill="#FEF08A"
          stroke="#181412"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="va-cel-ink-text-sm whitespace-nowrap text-[10.5px] font-black uppercase leading-none tracking-wide text-[#FEF08A]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {label}
      </span>
    </div>
  );
}

/**
 * Compact forged crossed-swords heraldic emblem for the top-left Battle Crest standings plaque.
 */
export function CrossedSwordsEmblem(): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 22 22" className="h-[17px] w-[17px] shrink-0">
      <path
        d="M4.2 17.8 L7.5 14.5 M17.8 17.8 L14.5 14.5"
        stroke="#C89B54"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M6.5 13 L16.8 3.2 L18.5 3.6 L18 5.4 L8.4 14.9 Z"
        fill="#E8EFEA"
        stroke="#181412"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 13 L5.2 3.2 L3.5 3.6 L4 5.4 L13.6 14.9 Z"
        fill="#FFFDF5"
        stroke="#181412"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M5.4 11.4 L9.8 15.8 M16.6 11.4 L12.2 15.8"
        stroke="#F4C430"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="11" cy="9.2" r="2" fill="#F4C430" stroke="#181412" strokeWidth="1.3" />
    </svg>
  );
}

export interface WaxSealNotchIconProps {
  readonly sealed?: boolean;
  readonly fillColor?: string;
}

/**
 * Engraved wax-seal indentation for empty TopRuleBar tarot sockets and sealed active rule cards.
 */
export function WaxSealNotchIcon({
  sealed = false,
  fillColor = '#D43B18',
}: WaxSealNotchIconProps): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 14 14" className="h-3 w-3 shrink-0">
      <circle
        cx="7"
        cy="7"
        r="5.2"
        fill={sealed ? fillColor : '#1f1a14'}
        stroke={sealed ? '#181412' : '#7a633b'}
        strokeWidth={sealed ? '1.6' : '1.2'}
        strokeDasharray={sealed ? undefined : '2.2 1.6'}
      />
      <circle
        cx="7"
        cy="7"
        r="2"
        fill={sealed ? '#FEF08A' : '#8f7447'}
        fillOpacity={sealed ? 0.9 : 0.45}
      />
    </svg>
  );
}
