import { hash32, type EnemyArchetypeId } from '@monkeys-law/shared';
import { BOSS_FALLBACK_MUTATORS_AIR_MAGIC } from './bossFallback/cardsCounterAirMagic.js';
import { BOSS_FALLBACK_MUTATORS_RUSH_SLAPSTICK } from './bossFallback/cardsCounterRushSlapstick.js';
import { BOSS_FALLBACK_MUTATORS_EARLY } from './bossFallback/cardsEarly.js';
import { BOSS_FALLBACK_MUTATORS_EXPANSION_BOSSES } from './bossFallback/cardsExpansionBosses.js';
import { BOSS_FALLBACK_MUTATORS_LATE } from './bossFallback/cardsLate.js';
import type { BossFallbackMutator, BossMutatorCounterStyle } from './bossFallback/types.js';

export {
  inferBossCounterStyle,
  type BossFallbackMutator,
  type BossMutatorCounterStyle,
  type BossMutatorFlavor,
} from './bossFallback/types.js';

// ---------------------------------------------------------------------------
// 22 Pre-Verified Bilingual Telemetry-Tagged PvE Boss Chaos Mutator Cards
// (Zero-Cost Deterministic Safety Net — Every Card Passes staticGate + PvE DryRun)
// ---------------------------------------------------------------------------

export const BOSS_FALLBACK_MUTATORS: readonly BossFallbackMutator[] = [
  ...BOSS_FALLBACK_MUTATORS_EARLY,
  ...BOSS_FALLBACK_MUTATORS_LATE,
  ...BOSS_FALLBACK_MUTATORS_AIR_MAGIC,
  ...BOSS_FALLBACK_MUTATORS_RUSH_SLAPSTICK,
  ...BOSS_FALLBACK_MUTATORS_EXPANSION_BOSSES,
];

/**
 * Deterministically selects a pre-verified Boss Chaos Mutator fallback card.
 * Priority:
 * 1. Matches both `bossId` affinity and `preferredCounterStyle` (and not excluded)
 * 2. Matches `bossId` affinity (and not excluded)
 * 3. Matches `preferredCounterStyle` (and not excluded)
 * 4. Any non-excluded card, then full deck.
 */
export function selectBossFallbackMutator(
  bossId: EnemyArchetypeId | string,
  seed: string | number,
  excludeIds?: ReadonlySet<string> | readonly string[],
  preferredCounterStyle?: BossMutatorCounterStyle,
): BossFallbackMutator {
  const excluded =
    excludeIds === undefined
      ? null
      : excludeIds instanceof Set
        ? excludeIds
        : new Set<string>(excludeIds);

  const nonExcluded =
    excluded && excluded.size > 0
      ? BOSS_FALLBACK_MUTATORS.filter((card) => !excluded.has(card.id))
      : BOSS_FALLBACK_MUTATORS;

  const affinityPool = nonExcluded.filter((card) =>
    card.bossAffinities.includes(bossId as EnemyArchetypeId),
  );
  const styleAffinityPool = preferredCounterStyle
    ? affinityPool.filter((card) => card.counterStyle === preferredCounterStyle)
    : [];
  const styleOnlyPool = preferredCounterStyle
    ? nonExcluded.filter((card) => card.counterStyle === preferredCounterStyle)
    : [];

  const pool =
    styleAffinityPool.length > 0
      ? styleAffinityPool
      : affinityPool.length > 0
        ? affinityPool
        : styleOnlyPool.length > 0
          ? styleOnlyPool
          : nonExcluded.length > 0
            ? nonExcluded
            : BOSS_FALLBACK_MUTATORS;

  const index =
    hash32(`${bossId}:${preferredCounterStyle ?? 'any'}:${String(seed)}`, 'boss_fallback_mutator') %
    pool.length;
  return pool[index]!;
}
