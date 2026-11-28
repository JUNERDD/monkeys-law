import { PVE_SCROLL_STAGES_PART6_EARLY } from './scrollStagesPart6Early.js';
import { PVE_SCROLL_STAGES_PART6_LATE } from './scrollStagesPart6Late.js';
import type { PveScrollStageSpec } from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Specs — Part 6 (Act V Chapters 17–20)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES_PART6: readonly PveScrollStageSpec[] = [
  ...PVE_SCROLL_STAGES_PART6_EARLY,
  ...PVE_SCROLL_STAGES_PART6_LATE,
] as const;
