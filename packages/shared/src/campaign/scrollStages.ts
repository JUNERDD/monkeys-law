import { PVE_SCROLL_STAGES_PART1 } from './scrollStagesPart1.js';
import { PVE_SCROLL_STAGES_PART2 } from './scrollStagesPart2.js';
import { PVE_SCROLL_STAGES_PART3 } from './scrollStagesPart3.js';
import type { PveScrollStageSpec } from './scrollStageTypes.js';
import type { MainChapterId } from './types.js';

export * from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// Unified 12-Chapter 2.5D Belt-Scroll Stage Registry
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES: readonly PveScrollStageSpec[] = [
  ...PVE_SCROLL_STAGES_PART1,
  ...PVE_SCROLL_STAGES_PART2,
  ...PVE_SCROLL_STAGES_PART3,
];

export const PVE_SCROLL_STAGE_BY_MISSION_ID: Readonly<Record<MainChapterId, PveScrollStageSpec>> =
  Object.fromEntries(PVE_SCROLL_STAGES.map((stage) => [stage.missionId, stage])) as Record<
    MainChapterId,
    PveScrollStageSpec
  >;

export function getPveScrollStage(missionId: MainChapterId): PveScrollStageSpec {
  return PVE_SCROLL_STAGE_BY_MISSION_ID[missionId];
}
