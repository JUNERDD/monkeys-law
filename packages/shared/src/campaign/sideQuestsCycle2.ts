import { CYCLE2_SIDE_QUESTS_EARLY } from './sideQuestsCycle2Early.js';
import { CYCLE2_SIDE_QUESTS_LATE } from './sideQuestsCycle2Late.js';
import type { CampaignMissionDef } from './types.js';

export { CYCLE2_SIDE_QUEST_SCROLL_STAGES } from './sideQuestsCycle2Scroll.js';

// ---------------------------------------------------------------------------
// 4 Cycle 2 Rift Side Quests (Chronicle II Blind-Spot Operations)
// ---------------------------------------------------------------------------

export const CYCLE2_SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  ...CYCLE2_SIDE_QUESTS_EARLY,
  ...CYCLE2_SIDE_QUESTS_LATE,
] as const;
