import { z } from 'zod';
import type { ForgedPveGear } from './armory.js';

// ---------------------------------------------------------------------------
// Cursed Crossroads AI Bargain Types (12 Comedic Medieval Encounters)
// ---------------------------------------------------------------------------

export const CROSSROADS_ENCOUNTER_IDS = [
  'goblin_blacksmith',
  'tax_duck_knight',
  'cursed_wishing_well',
  'bureaucratic_lich',
  'sentient_catapult',
  'frog_apothecary',
  'roast_chicken_court',
  'mimic_auctioneer',
  'haunted_anvil',
  'bridge_troll_tollbooth',
  'clockwork_oracle',
  'chronicler_campfire',
] as const;

export type CrossroadsEncounterId = (typeof CROSSROADS_ENCOUNTER_IDS)[number];
export const CrossroadsEncounterIdSchema = z.enum(CROSSROADS_ENCOUNTER_IDS);

export const CROSSROADS_WAVE_TWISTS = [
  'none',
  'goblin_ambush',
  'barrel_bonanza',
  'golden_chicken_stampede',
  'mini_boss_brawl',
  'cursed_loot_rain',
  'titan_feast_frenzy',
  'tax_collector_raid',
] as const;

export type CrossroadsWaveTwist = (typeof CROSSROADS_WAVE_TWISTS)[number];
export const CrossroadsWaveTwistSchema = z.enum(CROSSROADS_WAVE_TWISTS);

export interface CrossroadsOutcomeDef {
  readonly summary: string;
  readonly summaryZh: string;
  readonly goldDelta: number;
  readonly potionsDelta?: number;
  readonly tonicsDelta?: number;
  readonly waveTwist: CrossroadsWaveTwist;
  readonly forgedGear?: ForgedPveGear;
}

export interface CrossroadsChoiceDef {
  readonly id: string;
  readonly label: string;
  readonly labelZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly fallbackOutcome: CrossroadsOutcomeDef;
}

export interface CrossroadsEncounterDef {
  readonly id: CrossroadsEncounterId;
  readonly npcName: string;
  readonly npcNameZh: string;
  readonly npcEmoji: string;
  readonly portraitId: string;
  readonly prompt: string;
  readonly promptZh: string;
  readonly wishHint: string;
  readonly wishHintZh: string;
  readonly choices: readonly [CrossroadsChoiceDef, CrossroadsChoiceDef];
  readonly defaultCustomFallbackOutcome: CrossroadsOutcomeDef;
}
