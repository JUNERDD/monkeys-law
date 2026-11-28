import { PVE_SCROLL_STAGES_PART1 } from './scrollStagesPart1.js';
import { PVE_SCROLL_STAGES_PART2 } from './scrollStagesPart2.js';
import { PVE_SCROLL_STAGES_PART3 } from './scrollStagesPart3.js';
import { PVE_SCROLL_STAGES_PART4 } from './scrollStagesPart4.js';
import { PVE_SCROLL_STAGES_PART5 } from './scrollStagesPart5.js';
import type { PveScrollStageSpec } from './scrollStageTypes.js';
import type { MainChapterId } from './types.js';

export * from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// Unified 16-Chapter 2.5D Belt-Scroll Stage Registry (5–7 Zones Each)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES: readonly PveScrollStageSpec[] = [
  ...PVE_SCROLL_STAGES_PART1,
  ...PVE_SCROLL_STAGES_PART2,
  ...PVE_SCROLL_STAGES_PART3,
  ...PVE_SCROLL_STAGES_PART4,
  ...PVE_SCROLL_STAGES_PART5,
];

export const PVE_SCROLL_STAGE_BY_MISSION_ID: Readonly<Record<MainChapterId, PveScrollStageSpec>> =
  Object.fromEntries(PVE_SCROLL_STAGES.map((stage) => [stage.missionId, stage])) as Record<
    MainChapterId,
    PveScrollStageSpec
  >;

export function getPveScrollStage(missionId: MainChapterId): PveScrollStageSpec {
  return PVE_SCROLL_STAGE_BY_MISSION_ID[missionId];
}
