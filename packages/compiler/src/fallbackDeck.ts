import { hash32 } from '@monkeys-law/shared';
import { FALLBACK_CARDS_PRIMARY } from './fallback/cardsPrimary.js';
import { FALLBACK_CARDS_SECONDARY } from './fallback/cardsSecondary.js';
import type { FallbackCard } from './fallback/types.js';

export type { FallbackCard } from './fallback/types.js';

// ---------------------------------------------------------------------------
// 10 Pre-Verified Arena Mega-Stage Comedy Fallback Cards (Zero-Cost Safety Net)
// ---------------------------------------------------------------------------

export const FALLBACK_DECK: readonly FallbackCard[] = [
  ...FALLBACK_CARDS_PRIMARY,
  ...FALLBACK_CARDS_SECONDARY,
];

/**
 * Deterministically picks one of the 10 pre-verified arena fallback cards based on `seedKey`,
 * excluding any already-active fallback card IDs when possible.
 */
export function selectFallbackCard(
  seedKey: string,
  excludeIds?: ReadonlySet<string> | readonly string[],
): FallbackCard {
  const excluded =
    excludeIds === undefined
      ? null
      : excludeIds instanceof Set
        ? excludeIds
        : new Set<string>(excludeIds);

  const candidates =
    excluded && excluded.size > 0
      ? FALLBACK_DECK.filter((card) => !excluded.has(card.id))
      : FALLBACK_DECK;

  const pool = candidates.length > 0 ? candidates : FALLBACK_DECK;
  const index = hash32(seedKey, 'fallback_card') % pool.length;
  return pool[index]!;
}
