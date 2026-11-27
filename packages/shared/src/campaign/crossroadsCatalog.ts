import { CROSSROADS_PART1 } from './crossroadsPart1.js';
import { CROSSROADS_PART2 } from './crossroadsPart2.js';
import { CROSSROADS_PART3 } from './crossroadsPart3.js';
import type { CrossroadsEncounterDef, CrossroadsEncounterId } from './crossroadsTypes.js';

export * from './crossroadsTypes.js';

// ---------------------------------------------------------------------------
// Unified 12 Cursed Crossroads Encounters Registry
// ---------------------------------------------------------------------------

export const PVE_CROSSROADS_ENCOUNTERS: readonly CrossroadsEncounterDef[] = [
  ...CROSSROADS_PART1,
  ...CROSSROADS_PART2,
  ...CROSSROADS_PART3,
];

export const PVE_CROSSROADS_BY_ID: Readonly<Record<CrossroadsEncounterId, CrossroadsEncounterDef>> =
  Object.fromEntries(PVE_CROSSROADS_ENCOUNTERS.map((e) => [e.id, e])) as Record<
    CrossroadsEncounterId,
    CrossroadsEncounterDef
  >;

export function getCrossroadsEncounter(id: CrossroadsEncounterId): CrossroadsEncounterDef {
  return PVE_CROSSROADS_BY_ID[id];
}
