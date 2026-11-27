import type { FairnessMode, ModCategory, WishSlotState } from '@monkeys-law/shared';
import { DEFAULT_LOCALE, getMessages } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';

export interface CategoryMeta {
  readonly accentHex: string;
  readonly bandHex: string;
  readonly inkOnPanelClass: string;
  readonly inkOnCardClass: string;
  readonly railClass: string;
}

export const CATEGORY_META: Readonly<Record<ModCategory, CategoryMeta>> = {
  physics: {
    accentHex: '#4fd6c4',
    bandHex: '#0f6b66',
    inkOnPanelClass: 'text-[#4fd6c4]',
    inkOnCardClass: 'text-[#0f6b66]',
    railClass: 'bg-[#4fd6c4]',
  },
  hazard: {
    accentHex: '#ff8c8c',
    bandHex: '#b91c2e',
    inkOnPanelClass: 'text-[#ff8c8c]',
    inkOnCardClass: 'text-[#b91c2e]',
    railClass: 'bg-[#ff8c8c]',
  },
  chaos: {
    accentHex: '#d19eff',
    bandHex: '#6d28d9',
    inkOnPanelClass: 'text-[#d19eff]',
    inkOnCardClass: 'text-[#6d28d9]',
    railClass: 'bg-[#d19eff]',
  },
  power: {
    accentHex: '#ffd15c',
    bandHex: '#a64b00',
    inkOnPanelClass: 'text-[#ffd15c]',
    inkOnCardClass: 'text-[#a64b00]',
    railClass: 'bg-[#ffd15c]',
  },
  karma: {
    accentHex: '#5ee08d',
    bandHex: '#116b45',
    inkOnPanelClass: 'text-[#5ee08d]',
    inkOnCardClass: 'text-[#116b45]',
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
