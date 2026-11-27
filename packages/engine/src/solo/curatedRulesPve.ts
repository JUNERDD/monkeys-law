import { CURATED_SOLO_PVE_BOSS_EARLY } from './curatedRulesPveEarly.js';
import { CURATED_SOLO_PVE_BOSS_LATE } from './curatedRulesPveLate.js';
import type { CuratedSoloRuleDefinition } from './types.js';

/**
 * 4 deterministic, pure-TypeScript curated PvE Boss Mutators.
 * Zero eval, zero QuickJS, strictly Monkey's Law original lore.
 */
export const CURATED_SOLO_PVE_BOSS_RULES: readonly CuratedSoloRuleDefinition[] = [
  ...CURATED_SOLO_PVE_BOSS_EARLY,
  ...CURATED_SOLO_PVE_BOSS_LATE,
];
