import type { FairnessMode, ModCategory, WishSlotState } from '@monkeys-law/shared';
import { DEFAULT_LOCALE, getMessages } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';

export interface CategoryMeta {
  readonly accentHex: string;
  readonly bandHex: string;
  readonly enamelFrom: string;
  readonly enamelTo: string;
  readonly sealGlow: string;
  readonly inkOnPanelClass: string;
  readonly inkOnCardClass: string;
  readonly railClass: string;
}

export const CATEGORY_META: Readonly<Record<ModCategory, CategoryMeta>> = {
  physics: {
    accentHex: '#4fd6c4',
    bandHex: '#0f6b66',
    enamelFrom: '#178c85',
    enamelTo: '#0b4a46',
    sealGlow: 'rgba(79, 214, 196, 0.34)',
    inkOnPanelClass: 'text-[#4fd6c4]',
    inkOnCardClass: 'text-[#5ee8d6]',
    railClass: 'bg-[#4fd6c4]',
  },
  hazard: {
    accentHex: '#ff8c8c',
    bandHex: '#b91c2e',
    enamelFrom: '#cf2a3e',
    enamelTo: '#73111d',
    sealGlow: 'rgba(255, 110, 96, 0.36)',
    inkOnPanelClass: 'text-[#ff8c8c]',
    inkOnCardClass: 'text-[#ff9c9c]',
    railClass: 'bg-[#ff8c8c]',
  },
  chaos: {
    accentHex: '#d19eff',
    bandHex: '#6d28d9',
    enamelFrom: '#833cf2',
    enamelTo: '#45188f',
    sealGlow: 'rgba(196, 140, 255, 0.36)',
    inkOnPanelClass: 'text-[#d19eff]',
    inkOnCardClass: 'text-[#d9b2ff]',
    railClass: 'bg-[#d19eff]',
  },
  power: {
    accentHex: '#ffd15c',
    bandHex: '#a64b00',
    enamelFrom: '#d16a10',
    enamelTo: '#6b2e04',
    sealGlow: 'rgba(255, 209, 92, 0.38)',
    inkOnPanelClass: 'text-[#ffd15c]',
    inkOnCardClass: 'text-[#ffd972]',
    railClass: 'bg-[#ffd15c]',
  },
  karma: {
    accentHex: '#5ee08d',
    bandHex: '#116b45',
    enamelFrom: '#1a8a59',
    enamelTo: '#0b442b',
    sealGlow: 'rgba(94, 224, 141, 0.34)',
    inkOnPanelClass: 'text-[#5ee08d]',
    inkOnCardClass: 'text-[#70eb9c]',
    railClass: 'bg-[#5ee08d]',
  },
};

export function getCategoryLabel(category: ModCategory, locale: Locale = DEFAULT_LOCALE): string {
  return getMessages(locale).categories[category];
}

export function formatFairnessLabel(mode: FairnessMode, locale: Locale = DEFAULT_LOCALE): string {
  return getMessages(locale).fairness[mode];
}

export function formatWishSlotStatus(
  status: WishSlotState,
  locale: Locale = DEFAULT_LOCALE,
): {
  readonly label: string;
  readonly toneClass: string;
} {
  const label = getMessages(locale).wishSlotStatus[status];
  switch (status) {
    case 'pending':
      return { label, toneClass: 'text-[var(--ink-muted)]' };
    case 'compiling':
      return { label, toneClass: 'text-[var(--cat-chaos)]' };
    case 'ready':
      return { label, toneClass: 'text-[var(--tone-success)]' };
    case 'skipped':
      return { label, toneClass: 'text-[var(--ink-subtle)]' };
  }
}
