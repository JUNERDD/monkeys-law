import type { ExpandedPveTownId, WalkableTownStageDef } from './walkableTownTypes.js';
import { WALKABLE_TOWNS_EARLY } from './walkableTownsEarly.js';
import { WALKABLE_TOWNS_LATE } from './walkableTownsLate.js';

export { WALKABLE_TOWNS_EARLY } from './walkableTownsEarly.js';
export { WALKABLE_TOWNS_LATE } from './walkableTownsLate.js';

// ---------------------------------------------------------------------------
// Unified 6 Walkable Sanctuary Town Stage Registry
// ---------------------------------------------------------------------------

export const WALKABLE_TOWN_STAGES: readonly WalkableTownStageDef[] = [
  ...WALKABLE_TOWNS_EARLY,
  ...WALKABLE_TOWNS_LATE,
];

export const WALKABLE_TOWN_BY_ID: Readonly<Record<ExpandedPveTownId, WalkableTownStageDef>> =
  Object.fromEntries(WALKABLE_TOWN_STAGES.map((town) => [town.townId, town])) as Record<
    ExpandedPveTownId,
    WalkableTownStageDef
  >;

export function getWalkableTownStage(townId: ExpandedPveTownId): WalkableTownStageDef {
  return WALKABLE_TOWN_BY_ID[townId];
}
