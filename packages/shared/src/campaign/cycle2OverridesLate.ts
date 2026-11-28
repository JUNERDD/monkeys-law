import { CYCLE2_OVERRIDES_ACT3 } from './cycle2OverridesAct3.js';
import { CYCLE2_OVERRIDES_ACT4 } from './cycle2OverridesAct4.js';
import type { CampaignMissionCycle2Override } from './types.js';

// ---------------------------------------------------------------------------
// Cycle 2 (Chronicle II: T_-3d -> Day 0 T_shatter) Mission Overrides — Ch 9–16
// ---------------------------------------------------------------------------

export const CYCLE2_OVERRIDES_LATE = {
  ...CYCLE2_OVERRIDES_ACT3,
  ...CYCLE2_OVERRIDES_ACT4,
} as const satisfies Record<string, CampaignMissionCycle2Override>;
