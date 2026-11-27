import type { JSX } from 'react';

const CORNER_TRANSFORMS = [
  { key: 'tl', pos: 'left-0 top-0', transform: undefined },
  { key: 'tr', pos: 'right-0 top-0', transform: 'scale(-1, 1)' },
  { key: 'bl', pos: 'left-0 bottom-0', transform: 'scale(1, -1)' },
  { key: 'br', pos: 'right-0 bottom-0', transform: 'scale(-1, -1)' },
] as const;

/**
 * Four hand-inked brass war-table corner brackets framing the 16:9 illustrated overworld canvas.
 */
export function OverworldCornerBrackets(): JSX.Element {
  return (
    <>
      {CORNER_TRANSFORMS.map(({ key, pos, transform }) => (
        <svg
          key={key}
          aria-hidden="true"
          viewBox="0 0 44 44"
          className={`pointer-events-none absolute ${pos} z-10 h-10 w-10 sm:h-11 sm:w-11`}
          style={transform ? { transform } : undefined}
        >
          <path
            d="M2 2 H38 L32 8.5 H11.5 L8.5 11.5 V32 L2 38 Z"
            fill="#C9963B"
            stroke="#181412"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M4.2 4.2 H33.5 L30.2 7.2 H10.2 L7.2 10.2 V30.2 L4.2 33.5 Z"
            fill="#F4C430"
            fillOpacity="0.65"
          />
          <path
            d="M12 12 L20 20 M16 12 L12 16"
            stroke="#181412"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="8" cy="8" r="2.3" fill="#FFFBEB" stroke="#181412" strokeWidth="1.4" />
          <circle cx="26" cy="5.4" r="1.4" fill="#FEF08A" stroke="#181412" strokeWidth="1.1" />
          <circle cx="5.4" cy="26" r="1.4" fill="#FEF08A" stroke="#181412" strokeWidth="1.1" />
        </svg>
      ))}
    </>
  );
}

/**
 * Hand-inked brass compass rose medallion for the Top-Left Royal Heraldic Campaign Ribbon.
 */
export function OverworldCompassMedallion(): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-[28px] w-[28px] shrink-0">
      <circle cx="16" cy="16" r="14" fill="#2A2010" stroke="#181412" strokeWidth="2.4" />
      <circle cx="16" cy="16" r="11.2" fill="#18130B" stroke="#D4A44A" strokeWidth="1.6" />
      <path
        d="M16 4.8 L18.4 13.6 L27.2 16 L18.4 18.4 L16 27.2 L13.6 18.4 L4.8 16 L13.6 13.6 Z"
        fill="#D4A44A"
        stroke="#181412"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M16 5.8 L17.9 14.1 L16 16 L14.1 14.1 Z"
        fill="#EF4444"
        stroke="#181412"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M16 26.2 L17.9 17.9 L16 16 L14.1 17.9 Z"
        fill="#FEF08A"
        stroke="#181412"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="2.3" fill="#FFFBEB" stroke="#181412" strokeWidth="1.3" />
    </svg>
  );
}

/**
 * Hand-inked brass swallowtail end-cap SVG with baked hard-ink offset lip for a seamless ribbon join.
 */
export function RibbonSwallowtailCap(): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 46"
      className="pointer-events-none -ml-[3px] -mb-[4px] h-[46px] w-[20px] shrink-0 self-start"
    >
      {/* Solid #12100e 4px bottom lip matching .va-overworld-ribbon shadow */}
      <path d="M0 5.5 H17.5 L10 25 L17.5 44.5 H0 Z" fill="#12100e" />
      {/* Forged ribbon fill matching gradient midpoint */}
      <path d="M0 1.25 H17.5 L10 21 L17.5 40.75 H0 Z" fill="#1e1812" />
      <path d="M0 1.25 H17.5 L13.2 12.5 H0 Z" fill="#2d251b" fillOpacity="0.82" />
      {/* Inner gilded brass highlight along top, notch, and bottom */}
      <path
        d="M0 4.2 H13.8 L7.6 21 L13.8 37.8 H0"
        fill="none"
        stroke="#D4A44A"
        strokeWidth="1.4"
        strokeOpacity="0.58"
      />
      {/* Warm-ink outer contour (open on x=0 so it joins seamlessly with the plaque) */}
      <path
        d="M0 1.25 H17.5 L10 21 L17.5 40.75 H0"
        fill="none"
        stroke="#181412"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface HeroLevelShieldCrestProps {
  readonly label: string;
}

/**
 * Ornamental hexagonal brass shield crest for the Hero LV badge in HeroStatsPanel.
 */
export function HeroLevelShieldCrest({ label }: HeroLevelShieldCrestProps): JSX.Element {
  return (
    <div className="relative flex h-[23px] min-w-[52px] shrink-0 items-center justify-center px-2">
      <svg
        aria-hidden="true"
        viewBox="0 0 58 26"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d="M7 1.8 H51 L56 13 L51 24.2 H7 L2 13 Z"
          fill="#34260D"
          stroke="#181412"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 4 H49.5 L53.4 13 L49.5 22 H8.5 L4.6 13 Z"
          fill="none"
          stroke="#F4C430"
          strokeWidth="1.3"
          strokeOpacity="0.86"
        />
      </svg>
      <span
        className="va-cel-ink-text-sm relative z-10 text-[10.5px] font-black leading-none tracking-wide tabular-nums text-[#FEF08A]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {label}
      </span>
    </div>
  );
}

export interface OverworldWaxSealPipProps {
  readonly fill: string;
}

/**
 * Miniature hand-inked wax seal emblem for the Expedition Scroll node-kind ribbon.
 */
export function OverworldWaxSealPip({ fill }: OverworldWaxSealPipProps): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 14 14" className="h-[11px] w-[11px] shrink-0">
      <circle cx="7" cy="7" r="5.4" fill={fill} stroke="#181412" strokeWidth="1.7" />
      <circle cx="7" cy="7" r="2.2" fill="#FEF08A" stroke="#181412" strokeWidth="0.9" />
    </svg>
  );
}

/**
 * Faceted emerald-gold SP gem icon for unspent hero attribute points.
 */
export function OverworldSpGemIcon(): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 14 14" className="h-[11px] w-[11px] shrink-0">
      <path
        d="M7 1.2 L12.2 5.4 L10.2 12.6 H3.8 L1.8 5.4 Z"
        fill="#34D399"
        stroke="#181412"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M7 2.4 L10.2 5.4 L7 8.4 L3.8 5.4 Z" fill="#D1FAE5" fillOpacity="0.72" />
    </svg>
  );
}
