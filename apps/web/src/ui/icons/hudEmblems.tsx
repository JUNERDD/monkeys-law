import type {
  ArenaEventKind,
  CampaignRelicId,
  CompanionId,
  EasterEggId,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { ArenaIcon } from './ArenaIcon.js';
import type { ArenaIconName } from './ArenaIcon.js';

const INK = '#181412';

function renderSpec(spec: string, key: number): JSX.Element {
  const [kind, color, a = '', b = ''] = spec.split('|');
  if (kind === 'c') {
    const [cx, cy, r, sw] = a.split(' ');
    return (
      <circle key={key} cx={cx} cy={cy} r={r} fill={color} stroke={INK} strokeWidth={sw ?? '1.6'} />
    );
  }
  if (kind === 'r') {
    const [x, y, w, h, rx, sw] = a.split(' ');
    return (
      <rect
        key={key}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={rx ?? '1'}
        fill={color}
        stroke={INK}
        strokeWidth={sw ?? '1.7'}
      />
    );
  }
  if (kind === 'l') {
    return (
      <path
        key={key}
        d={b}
        fill="none"
        stroke={color}
        strokeWidth={a || '1.8'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  return (
    <path
      key={key}
      d={b || a}
      fill={color}
      stroke={INK}
      strokeWidth={b ? a : '1.9'}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

function CelSvg({
  spec,
  size,
  className,
}: {
  readonly spec: string;
  readonly size: number;
  readonly className?: string;
}): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {spec.split(';').map((item, i) => renderSpec(item, i))}
    </svg>
  );
}

const EMOJI_TO_COMPANION_ID: Readonly<Record<string, CompanionId>> = {
  '🐦': 'pippin_jay',
  '🦡': 'iron_badger',
  '🦋': 'fang_moth',
  '🦊': 'glint_fox',
  '🐱': 'frost_lynx',
  '🐶': 'truffle_pup',
  '⚡': 'spark_owl',
  '🐾': 'golden_paw',
};

export function resolveCompanionIdFromEmoji(emoji: string | null | undefined): CompanionId | null {
  return emoji ? (EMOJI_TO_COMPANION_ID[emoji] ?? null) : null;
}

const COMPANION_SPECS: Readonly<Record<CompanionId, string>> = {
  pippin_jay:
    'p|#0284C7|M5 17C5 10.5 9 6 14.5 6C17.5 6 19.5 7.6 20 10L23 11.4L19.8 13.5C19 17.5 15.5 20 10.5 20H5.5Z;p|#7DD3FC|1.4|M10 13.5C12.5 11.5 15.5 11.8 17.2 14.2C14.8 16.4 11.8 16.5 10 13.5Z;p|#FDE047|1.4|M19.5 10L23.2 11.4L19.5 13Z;c|#181412|15.8 9.6 1.3 0',
  iron_badger:
    'c|#475569|6.5 7.5 2.5;c|#475569|17.5 7.5 2.5;p|#64748B|M5 12C5 7.8 8 5.5 12 5.5C16 5.5 19 7.8 19 12C19 16.8 16 19.5 12 19.5C8 19.5 5 16.8 5 12Z;p|#F8FAFC|1.3|M9.5 5.8H14.5L13.5 14.5H10.5Z;l|#F97316|2.1|M7.5 10.8L10 11.8M16.5 10.8L14 11.8;c|#181412|12 16.1 1.6 0',
  fang_moth:
    'p|#7C3AED|M12 12C8.5 6.5 3.5 6 3 10.5C2.5 14.2 6.5 15.8 10 14.5C7 16.5 7 20 10.5 19.5L12 15.5Z;p|#7C3AED|M12 12C15.5 6.5 20.5 6 21 10.5C21.5 14.2 17.5 15.8 14 14.5C17 16.5 17 20 13.5 19.5L12 15.5Z;c|#E879F9|7 11 1.5 1.2;c|#E879F9|17 11 1.5 1.2;r|#312E81|10 8 4 10 2;l|#F5D0FE|1.5|M10.5 8L8.5 5M13.5 8L15.5 5',
  glint_fox:
    'p|#D97706|M5.5 11L6.5 4L11 8.2Z;p|#D97706|M18.5 11L17.5 4L13 8.2Z;p|#F59E0B|M4.5 12.2C4.5 8.5 8 7 12 7C16 7 19.5 8.5 19.5 12.2L12 20Z;p|#FEF3C7|0|M6.8 13.6L12 19.2L17.2 13.6L12 15.2Z;c|#181412|9.2 12 1.15 0;c|#181412|14.8 12 1.15 0;c|#181412|12 17.8 1.35 0',
  frost_lynx:
    'p|#0284C7|M5.5 11.5L6 4.2L10.8 8Z;p|#0284C7|M18.5 11.5L18 4.2L13.2 8Z;p|#38BDF8|M5 12.5C5 8.6 8.2 6.8 12 6.8C15.8 6.8 19 8.6 19 12.5C19 16.8 15.8 19.5 12 19.5C8.2 19.5 5 16.8 5 12.5Z;p|#E0F2FE|1.2|M12 8.5L13.6 11L12 13.2L10.4 11Z;c|#181412|9 13 1.1 0;c|#181412|15 13 1.1 0',
  truffle_pup:
    'r|#E11D48|3 8.2 4.4 8.6 2.2;r|#E11D48|16.6 8.2 4.4 8.6 2.2;c|#FB7185|12 12.5 6.5 2;r|#FEF08A|8.6 13 6.8 4.8 2.4 1.4;c|#181412|9.4 11.2 1.15 0;c|#181412|14.6 11.2 1.15 0;c|#181412|12 14.3 1.35 0',
  spark_owl:
    'p|#4F46E5|M5.5 13.2C5.5 8.2 8.2 5.5 12 5.5C15.8 5.5 18.5 8.2 18.5 13.2C18.5 17.5 15.6 20 12 20C8.4 20 5.5 17.5 5.5 13.2Z;l|#FDE047|2.2|M6.5 7L12 10L17.5 7;c|#38BDF8|9.3 12.2 2.1 1.4;c|#38BDF8|14.7 12.2 2.1 1.4;c|#181412|9.3 12.2 0.85 0;c|#181412|14.7 12.2 0.85 0;p|#FACC15|1.3|M12 13.4L13.6 15.8H10.4Z',
  golden_paw:
    'c|#FDE047|6.5 9.2 2.1;c|#FDE047|10.2 6.4 2.1;c|#FDE047|14.4 6.6 2.1;c|#FDE047|17.8 9.6 2;p|#F59E0B|M7 16C7 12.8 9.2 10.8 12 10.8C14.8 10.8 17 12.8 17 16C17 18.2 15.3 19.6 13.1 19.6H10.9C8.7 19.6 7 18.2 7 16Z;c|#FEF08A|12 15.6 2.1 0',
};

export function CompanionGlyph({
  companionId,
  fallbackEmoji,
  size = 18,
  className,
}: {
  readonly companionId?: CompanionId | null;
  readonly fallbackEmoji?: string | null;
  readonly size?: number;
  readonly className?: string;
}): JSX.Element {
  const resolved = companionId ?? resolveCompanionIdFromEmoji(fallbackEmoji) ?? 'golden_paw';
  return (
    <CelSvg spec={COMPANION_SPECS[resolved]} size={size} {...(className ? { className } : {})} />
  );
}

const SECRET_SPECS: Readonly<Record<EasterEggId, string>> = {
  easter_golden_paw:
    'r|#D4A44A|4 18 16 3.2 1;p|#F59E0B|M7.5 18V12.5C7.5 10.2 9.4 8.6 12 8.6C14.6 8.6 16.5 10.2 16.5 12.5V18Z;c|#FDE047|7.2 7.2 1.8;c|#FDE047|12 5.2 1.9;c|#FDE047|16.8 7.2 1.8',
  easter_arcade_ghost:
    'p|#38BDF8|M5 19.5V11C5 6.8 8 4 12 4C16 4 19 6.8 19 11V19.5L16.3 17.2L14 19.5L12 17.2L10 19.5L7.7 17.2Z;r|#FFFDF5|8.2 9.5 3 3.2 0.6 1.3;r|#FFFDF5|12.8 9.5 3 3.2 0.6 1.3;c|#181412|10 11.2 0.75 0;c|#181412|14.6 11.2 0.75 0',
  easter_referee_tearoom:
    'p|#10B981|M5 10.5H16.5V14.5C16.5 17.5 14 19.5 10.8 19.5C7.6 19.5 5 17.5 5 14.5Z;l|#D4A44A|2|M16.5 11.5H18.5C19.8 11.5 20.5 12.4 20.5 13.5C20.5 14.6 19.8 15.5 18.5 15.5H16.5;l|#FEF08A|1.7|M8.5 7.5C8.5 5.8 10 5.8 10 4.2M12.8 7.5C12.8 5.8 14.3 5.8 14.3 4.2',
  easter_mercy_courier:
    'p|#FB7185|M12 7.5C9.5 6.2 5.5 7.6 5.5 12.2C5.5 16.5 9.2 19.8 12 20.5C14.8 19.8 18.5 16.5 18.5 12.2C18.5 7.6 14.5 6.2 12 7.5Z;p|#34D399|1.6|M12 7.5C12.8 4.8 15.2 3.8 17.8 4.4C17 6.8 14.6 8 12 7.5Z;c|#FDE68A|9.2 11.4 1.5 0',
  easter_oracle_prophecy:
    'p|#1E3A5F|M12 3L18.5 8.5L16.5 19.5H7.5L5.5 8.5Z;c|#38BDF8|12 11.2 3.4 1.7;p|#FEF08A|0|M12 8.4L12.9 10.3L14.8 11.2L12.9 12.1L12 14L11.1 12.1L9.2 11.2L11.1 10.3Z',
  easter_true_ending:
    'p|#FACC15|M4 17.5L5.5 8L9.8 11.5L12 5.5L14.2 11.5L18.5 8L20 17.5Z;r|#D97706|4.5 17.2 15 3 1;c|#EF4444|12 13.5 1.5 1.1;c|#38BDF8|8 14.2 1.1 1;c|#34D399|16 14.2 1.1 1',
};

export function SecretGlyph({
  secretId,
  size = 22,
  className,
}: {
  readonly secretId: EasterEggId;
  readonly size?: number;
  readonly className?: string;
}): JSX.Element {
  return <CelSvg spec={SECRET_SPECS[secretId]} size={size} {...(className ? { className } : {})} />;
}

const RELIC_SPECS: Readonly<Record<CampaignRelicId, string>> = {
  relic_titan_heart:
    'p|#EF4444|M12 20.2C12 20.2 4.5 15.2 4.5 9.8C4.5 6.8 6.8 4.8 9.2 4.8C10.7 4.8 11.5 5.6 12 6.6C12.5 5.6 13.3 4.8 14.8 4.8C17.2 4.8 19.5 6.8 19.5 9.8C19.5 15.2 12 20.2 12 20.2Z',
  relic_vamp_fang:
    'p|#F8FAFC|M6.5 5.5H17.5L15 14.5L13.2 9.5H10.8L9 14.5Z;p|#E11D48|1.6|M12 13.5C12 13.5 15 16.5 15 18.2C15 19.8 13.7 21 12 21C10.3 21 9 19.8 9 18.2C9 16.5 12 13.5 12 13.5Z',
  relic_volt_tempo: 'p|#38BDF8|M13.5 3L5.5 13H11.5L10.5 21L18.5 11H12.5Z',
  relic_iron_guard:
    'p|#94A3B8|M12 3.5L5.5 6.2V12.4C5.5 16.4 8.2 19.4 12 20.8C15.8 19.4 18.5 16.4 18.5 12.4V6.2Z;l|#F4C430|2|M12 6.5V17.5M8.2 11.2H15.8',
  relic_crit_edge:
    'p|#F59E0B|M5 19L17.5 6.5L19.5 4.5L17.5 9.5L7 20Z;p|#FDE047|M19 19L6.5 6.5L4.5 4.5L6.5 9.5L17 20Z',
  relic_sky_feather:
    'p|#38BDF8|M19 4.5C13 5 8 9 6.5 15.5L4.5 19.5L8.5 17.5C14.8 16 18.8 11 19 4.5Z',
  relic_item_smith:
    'p|#D97706|M6.5 17.5L14 10C13.6 8 14.5 5.8 16.6 5.2L15.4 7.8L17.2 9.4L19.5 8C19.2 10.4 17.2 11.6 15.2 11.2L7.8 18.8Z;c|#FEF08A|7.2 18 1.4 1.2',
  relic_revive_spark:
    'p|#FB7185|M12 3.2C14.8 6.8 18 9.2 18 13.8C18 17.5 15.3 20.5 12 20.5C8.7 20.5 6 17.5 6 13.8C6 11.2 7.4 9 9.2 7.2C9.4 9.2 10.5 10.5 11.8 11C11 8.4 11.1 5.6 12 3.2Z',
  relic_canopy_grace:
    'p|#10B981|M5.5 18.5C6.2 10.8 11.2 6.2 19 5.5C18.4 13.2 13.8 18.2 5.5 18.5Z;l|#D1FAE5|1.7|M6.5 17.5L15.5 9',
  relic_molten_edge: 'p|#EA580C|M5.5 19.5L17 4.5L19.5 7L9.5 19.5Z;l|#FEF08A|1.8|M9.5 15.5L16.5 7.5',
  relic_paw_blessing:
    'c|#C084FC|7 9 1.9;c|#FDE047|12 6.5 2;c|#C084FC|17 9 1.9;p|#A855F7|M7.5 16C7.5 13 9.5 11.2 12 11.2C14.5 11.2 16.5 13 16.5 16C16.5 18.2 14.8 19.5 12 19.5C9.2 19.5 7.5 18.2 7.5 16Z',
  relic_astral_aegis:
    'p|#FACC15|M12 3.5L5.5 6.5V12.5C5.5 16.5 8.2 19.5 12 20.8C15.8 19.5 18.5 16.5 18.5 12.5V6.5Z;p|#FFFDF5|1.3|M12 7.5L13.4 10.5L16.5 11L14.2 13.1L14.8 16.2L12 14.6L9.2 16.2L9.8 13.1L7.5 11L10.6 10.5Z',
  relic_sunspire_compass:
    'c|#78350F|12 12 8.8 2;p|#F59E0B|1.4|M12 4.5L14.4 10.6L12 12L9.6 10.6Z;p|#FEF08A|1.4|M12 19.5L14.4 13.4L12 12L9.6 13.4Z;c|#FFFBEB|12 12 1.8 1.2',
  relic_brass_chronometer:
    'r|#F4C430|9.5 2.5 5 2.8 1;c|#14B8A6|12 13.5 7.8 2;c|#0F172A|12 13.5 5.4 1.3;l|#FEF08A|1.8|M12 9.8V13.5L15 15.2',
};

export function RelicCrestGlyph({
  relicId,
  size = 20,
  className,
}: {
  readonly relicId: CampaignRelicId;
  readonly size?: number;
  readonly className?: string;
}): JSX.Element {
  return <CelSvg spec={RELIC_SPECS[relicId]} size={size} {...(className ? { className } : {})} />;
}

export type StatPillGlyphKind = 'gold' | 'potion' | 'tonic' | 'weapon' | 'paw';

const STAT_SPECS: Readonly<Record<StatPillGlyphKind, string>> = {
  gold: 'c|#FACC15|12 12 8.5 2;c|#F59E0B|12 12 5 1.4;l|#FEF9C3|1.8|M12 9V15',
  potion: 'r|#D4A44A|9.5 3.5 5 3.5 1;c|#EF4444|12 14.8 6.2 2;c|#FFFDF5|9.8 13 1.3 0',
  tonic:
    'r|#D4A44A|9.5 3.5 5 3.2 1;p|#F97316|M9.5 6.8H14.5V10L19.5 17.5Q20.5 20.8 17 21.5H7Q3.5 20.8 4.5 17.5L9.5 10Z;c|#FEF08A|11.5 16.8 1.4 0',
  weapon: 'p|#E2E8F0|M6 18L17 7L19.5 4.5L17.5 9.5L8.5 19.5Z;l|#F4C430|2.6|M6.5 13.5L11.5 18.5',
  paw: COMPANION_SPECS.golden_paw,
};

export function StatPillGlyph({
  kind,
  size = 14,
  className,
}: {
  readonly kind: StatPillGlyphKind;
  readonly size?: number;
  readonly className?: string;
}): JSX.Element {
  return <CelSvg spec={STAT_SPECS[kind]} size={size} {...(className ? { className } : {})} />;
}

const TOAST_EMOJI_TO_ICON: Readonly<Record<string, readonly [ArenaIconName, string]>> = {
  '💥': ['bolt', 'text-[#ff6e4a]'],
  '➡️': ['dash', 'text-[#f4c430]'],
  '🐒': ['paw', 'text-[#f4c430]'],
  '🐾': ['paw', 'text-[#f4c430]'],
  '⚔️': ['sword', 'text-[#ffd15c]'],
  '🛡️': ['shield', 'text-[#5ee08d]'],
  '✨': ['spark', 'text-[#d19eff]'],
  '👑': ['crown', 'text-[#f4c430]'],
  '🔥': ['flame', 'text-[#ff853d]'],
  '⚡': ['bolt', 'text-[#ffd15c]'],
  '🌟': ['star', 'text-[#fef08a]'],
  '⭐': ['star', 'text-[#f4c430]'],
  '🌋': ['flame', 'text-[#fb923c]'],
  '🔮': ['spark', 'text-[#7dd3fc]'],
  '☄️': ['flame', 'text-[#ff6e4a]'],
  '📦': ['anvil', 'text-[#5ee08d]'],
  '🌪️': ['dash', 'text-[#54d6b4]'],
  '👾': ['bot', 'text-[#38bdf8]'],
  '🍵': ['potion', 'text-[#5ee08d]'],
  '🍑': ['spark', 'text-[#fda4af]'],
};

const ARENA_EVENT_FALLBACK_ICON: Readonly<Record<ArenaEventKind, ArenaIconName>> = {
  meteor_shower: 'flame',
  lightning_storm: 'bolt',
  supply_airlift: 'anvil',
  hurricane_gale: 'dash',
  magma_geyser: 'flame',
  overdrive_surge: 'spark',
};

export function ToastGlyph({
  icon,
  fallbackIcon,
  fallbackClassName,
  size = 15,
}: {
  readonly icon?: string;
  readonly fallbackIcon: ArenaIconName;
  readonly fallbackClassName: string;
  readonly size?: number;
}): JSX.Element {
  const mapped = icon ? TOAST_EMOJI_TO_ICON[icon.trim()] : undefined;
  return (
    <ArenaIcon
      name={mapped ? mapped[0] : fallbackIcon}
      size={size}
      className={`shrink-0 ${mapped ? mapped[1] : fallbackClassName}`}
    />
  );
}

export function ArenaEventFallbackGlyph({
  kind,
  color,
  size = 20,
}: {
  readonly kind: ArenaEventKind;
  readonly color: string;
  readonly size?: number;
}): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="flex h-full w-full items-center justify-center bg-[#121915]"
      style={{ color }}
    >
      <ArenaIcon name={ARENA_EVENT_FALLBACK_ICON[kind]} size={size} />
    </span>
  );
}
