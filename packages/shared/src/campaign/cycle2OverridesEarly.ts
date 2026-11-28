import { CYCLE2_OVERRIDES_ACT1 } from './cycle2OverridesAct1.js';
import { CYCLE2_OVERRIDES_ACT2 } from './cycle2OverridesAct2.js';
import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-7d -> T_-4d) Mission Overrides — Chapters 1–8
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_EARLY = {
  ...CYCLE2_OVERRIDES_ACT1,
  ...CYCLE2_OVERRIDES_ACT2,
} as const satisfies Record<string, CampaignMissionCycle2Override>;
