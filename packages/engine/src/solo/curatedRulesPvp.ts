import { CURATED_SOLO_PVP_RULES_PRIMARY } from './curatedRulesPvpPrimary.js';
import { CURATED_SOLO_PVP_RULES_SECONDARY } from './curatedRulesPvpSecondary.js';
import type { CuratedSoloRuleDefinition } from './types.js';

/**
 * 8 deterministic, pure-TypeScript curated Monkey's Paw PvP rules.
 * Zero eval, zero QuickJS, strictly Monkey's Law original lore.
 */
export const CURATED_SOLO_PVP_RULES: readonly CuratedSoloRuleDefinition[] = [
  ...CURATED_SOLO_PVP_RULES_PRIMARY,
  ...CURATED_SOLO_PVP_RULES_SECONDARY,
];
