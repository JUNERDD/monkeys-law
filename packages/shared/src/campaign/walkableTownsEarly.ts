import type { WalkableTownStageDef } from './walkableTownTypes.js';
import { TOWN_FROSTHEARTH_STAGE } from './walkableTowns/frosthearth.js';
import { TOWN_OAKHAVEN_STAGE } from './walkableTowns/oakhaven.js';
import { TOWN_SUNSPIRE_OASIS_STAGE } from './walkableTowns/sunspireOasis.js';

export const WALKABLE_TOWNS_EARLY: readonly WalkableTownStageDef[] = [
  TOWN_OAKHAVEN_STAGE,
  TOWN_FROSTHEARTH_STAGE,
  TOWN_SUNSPIRE_OASIS_STAGE,
] as const;
