import type { WalkableTownStageDef } from './walkableTownTypes.js';
import { TOWN_BRASS_ANCHORAGE_STAGE } from './walkableTowns/brassAnchorage.js';
import { TOWN_CINDER_UNDERCITY_STAGE } from './walkableTowns/cinderUndercity.js';
import { TOWN_STARLIGHT_CLOISTER_STAGE } from './walkableTowns/starlightCloister.js';

export const WALKABLE_TOWNS_LATE: readonly WalkableTownStageDef[] = [
  TOWN_CINDER_UNDERCITY_STAGE,
  TOWN_BRASS_ANCHORAGE_STAGE,
  TOWN_STARLIGHT_CLOISTER_STAGE,
] as const;
