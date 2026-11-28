import { z } from 'zod';
import type { ForgedPveGear } from './armory.js';
import {
  BlindSpotFlagIdSchema,
  SovereignSealIdSchema,
  type BlindSpotFlagId,
  type SovereignSealId,
} from './epochTypes.js';

// ---------------------------------------------------------------------------
// Cursed Crossroads AI Bargain Types (12 Encounters, 2-3 Paradox Choices)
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

export const CROSSROADS_CHOICE_TONES = ['slapstick', 'paradox_insight'] as const;
export type CrossroadsChoiceTone = (typeof CROSSROADS_CHOICE_TONES)[number];
export const CrossroadsChoiceToneSchema = z.enum(CROSSROADS_CHOICE_TONES);

export const CrossroadsChoiceDefSchema = z
  .object({
    id: z.string().min(1).max(48),
    label: z.string().min(1).max(80),
    labelZh: z.string().min(1).max(80),
    description: z.string().min(1).max(160),
    descriptionZh: z.string().min(1).max(160),
    tone: CrossroadsChoiceToneSchema.default('slapstick'),
    requiresCycle2Insight: BlindSpotFlagIdSchema.optional(),
    grantsSealId: SovereignSealIdSchema.optional(),
    grantsBlindSpotFlag: BlindSpotFlagIdSchema.optional(),
  })
  .strict();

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
  readonly tone?: CrossroadsChoiceTone;
  readonly requiresCycle2Insight?: BlindSpotFlagId;
  readonly grantsSealId?: SovereignSealId;
  readonly grantsBlindSpotFlag?: BlindSpotFlagId;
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
  readonly choices:
    | readonly [CrossroadsChoiceDef, CrossroadsChoiceDef]
    | readonly [CrossroadsChoiceDef, CrossroadsChoiceDef, CrossroadsChoiceDef];
  readonly defaultCustomFallbackOutcome: CrossroadsOutcomeDef;
}
