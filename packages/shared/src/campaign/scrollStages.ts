import { PVE_SCROLL_STAGES_PART1 } from './scrollStagesPart1.js';
import { PVE_SCROLL_STAGES_PART2 } from './scrollStagesPart2.js';
import { PVE_SCROLL_STAGES_PART3 } from './scrollStagesPart3.js';
import { PVE_SCROLL_STAGES_PART4 } from './scrollStagesPart4.js';
import { PVE_SCROLL_STAGES_PART5 } from './scrollStagesPart5.js';
import { PVE_SCROLL_STAGES_PART6 } from './scrollStagesPart6.js';
import type { PveScrollStageSpec } from './scrollStageTypes.js';
import { CYCLE2_SIDE_QUEST_SCROLL_STAGES } from './sideQuestsCycle2Scroll.js';
import type { CampaignMissionId, MainChapterId } from './types.js';

export * from './scrollStageTypes.js';
export { CYCLE2_SIDE_QUEST_SCROLL_STAGES } from './sideQuestsCycle2Scroll.js';

// ---------------------------------------------------------------------------
// Unified 20-Chapter 2.5D Belt-Scroll Stage Registry (+ 4 Cycle 2 Rift Quests)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES: readonly PveScrollStageSpec[] = [
  ...PVE_SCROLL_STAGES_PART1,
  ...PVE_SCROLL_STAGES_PART2,
  ...PVE_SCROLL_STAGES_PART3,
  ...PVE_SCROLL_STAGES_PART4,
  ...PVE_SCROLL_STAGES_PART5,
  ...PVE_SCROLL_STAGES_PART6,
];

export const ALL_PVE_SCROLL_STAGES: readonly PveScrollStageSpec[] = [
  ...PVE_SCROLL_STAGES,
  ...CYCLE2_SIDE_QUEST_SCROLL_STAGES,
];

export const PVE_SCROLL_STAGE_BY_MISSION_ID: Readonly<Record<MainChapterId, PveScrollStageSpec>> =
  Object.fromEntries(PVE_SCROLL_STAGES.map((stage) => [stage.missionId, stage])) as Record<
    MainChapterId,
    PveScrollStageSpec
  >;

const ALL_SCROLL_STAGE_BY_ID: Readonly<Partial<Record<CampaignMissionId, PveScrollStageSpec>>> =
  Object.fromEntries(ALL_PVE_SCROLL_STAGES.map((stage) => [stage.missionId, stage]));

export function getPveScrollStage(missionId: MainChapterId): PveScrollStageSpec;
export function getPveScrollStage(missionId: CampaignMissionId): PveScrollStageSpec | undefined;
export function getPveScrollStage(missionId: CampaignMissionId): PveScrollStageSpec | undefined {
  return ALL_SCROLL_STAGE_BY_ID[missionId];
}
