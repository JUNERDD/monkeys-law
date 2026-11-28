import { hash32, type EnemyArchetypeId } from '@monkeys-law/shared';
import { CURATED_SOLO_PVE_BOSS_RULES } from './curatedRulesPve.js';
import { CURATED_SOLO_PVP_RULES } from './curatedRulesPvp.js';
import { parseNativeSoloRuleId, type CuratedSoloRuleDefinition } from './types.js';

export const CURATED_SOLO_ALL_RULES: readonly CuratedSoloRuleDefinition[] = [
  ...CURATED_SOLO_PVP_RULES,
  ...CURATED_SOLO_PVE_BOSS_RULES,
];

const CURATED_RULE_BY_ID: ReadonlyMap<string, CuratedSoloRuleDefinition> = new Map(
  CURATED_SOLO_ALL_RULES.map((def) => [def.id, def]),
);

export function getCuratedSoloRule(ruleId: string): CuratedSoloRuleDefinition | undefined {
  return CURATED_RULE_BY_ID.get(ruleId);
}

export function resolveCuratedRuleDefinition(
  modId: string,
  code: string,
): CuratedSoloRuleDefinition | undefined {
  const markerId = parseNativeSoloRuleId(code);
  if (markerId) {
    const fromMarker = CURATED_RULE_BY_ID.get(markerId);
    if (fromMarker) return fromMarker;
  }
  const exact = CURATED_RULE_BY_ID.get(modId);
  if (exact) return exact;
  return CURATED_RULE_BY_ID.get(modId.replace(/_\d+$/, ''));
}

/**
 * Deterministically chooses a curated PvP rule, favoring keyword matches against
 * `wishText` while avoiding already-used rule IDs when alternatives exist.
 */
export function selectCuratedPvpRule(
  seedKey: string,
  wishText?: string,
  excludeRuleIds?: ReadonlySet<string> | readonly string[],
): CuratedSoloRuleDefinition {
  const excluded =
    excludeRuleIds === undefined
      ? null
      : excludeRuleIds instanceof Set
        ? excludeRuleIds
        : new Set<string>(excludeRuleIds);

  const nonExcluded =
    excluded && excluded.size > 0
      ? CURATED_SOLO_PVP_RULES.filter((r) => !excluded.has(r.id))
      : CURATED_SOLO_PVP_RULES;
  const basePool = nonExcluded.length > 0 ? nonExcluded : CURATED_SOLO_PVP_RULES;

  const normalizedWish = wishText?.trim().toLowerCase() ?? '';
  if (normalizedWish.length > 0) {
    const keywordMatches = basePool.filter((rule) =>
      rule.keywords.some((kw) => normalizedWish.includes(kw.toLowerCase())),
    );
    if (keywordMatches.length > 0) {
      return keywordMatches[
        hash32(seedKey, normalizedWish, 'solo_pvp_kw') % keywordMatches.length
      ]!;
    }
  }

  return basePool[hash32(seedKey, 'solo_pvp_rule') % basePool.length]!;
}

/**
 * Deterministically chooses a curated PvE Boss Mutator, preferring boss affinities
 * and avoiding already-active mutators when alternatives exist.
 */
export function selectCuratedBossMutator(
  bossId: EnemyArchetypeId | string,
  seedKey: string,
  excludeRuleIds?: ReadonlySet<string> | readonly string[],
): CuratedSoloRuleDefinition {
  const excluded =
    excludeRuleIds === undefined
      ? null
      : excludeRuleIds instanceof Set
        ? excludeRuleIds
        : new Set<string>(excludeRuleIds);

  const nonExcluded =
    excluded && excluded.size > 0
      ? CURATED_SOLO_PVE_BOSS_RULES.filter((r) => !excluded.has(r.id))
      : CURATED_SOLO_PVE_BOSS_RULES;
  const affinityPool = nonExcluded.filter((r) =>
    r.bossAffinities?.includes(bossId as EnemyArchetypeId),
  );
  const pool =
    affinityPool.length > 0
      ? affinityPool
      : nonExcluded.length > 0
        ? nonExcluded
        : CURATED_SOLO_PVE_BOSS_RULES;

  return pool[hash32(bossId, seedKey, 'solo_boss_mut') % pool.length]!;
}
