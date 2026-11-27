import { DEFAULT_LOCALE, EN_MESSAGES, getMessages } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';

export const WISH_IDEAS: readonly string[] = EN_MESSAGES.wishModal.ideas;

export function getWishIdeas(locale: Locale = DEFAULT_LOCALE): readonly string[] {
  return getMessages(locale).wishModal.ideas;
}

export function pickRandomWishIdeaIndices(
  count = 3,
  excludeIndices: readonly number[] = [],
  totalCount: number = WISH_IDEAS.length,
): number[] {
  const excludeSet = new Set(excludeIndices);
  const allIndices = Array.from({ length: totalCount }, (_, i) => i);
  const pool = allIndices.filter((idx) => !excludeSet.has(idx));
  const source = pool.length >= count ? [...pool] : [...allIndices];
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = source[i];
    const swap = source[j];
    if (tmp !== undefined && swap !== undefined) {
      source[i] = swap;
      source[j] = tmp;
    }
  }
  return source.slice(0, count);
}

export function pickRandomWishIdeas(
  count = 3,
  exclude: readonly string[] = [],
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  const ideas = getWishIdeas(locale);
  const excludeSet = new Set(exclude);
  const pool = ideas.filter((idea) => !excludeSet.has(idea));
  const source = pool.length >= count ? [...pool] : [...ideas];
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = source[i];
    const swap = source[j];
    if (tmp !== undefined && swap !== undefined) {
      source[i] = swap;
      source[j] = tmp;
    }
  }
  return source.slice(0, count);
}
