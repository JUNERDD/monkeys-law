import { z } from 'zod';
import type { MapId } from '../maps/types.js';
import type { SideQuestId } from './types.js';

// ---------------------------------------------------------------------------
// Campaign Relic & Easter Egg Type Contracts
// ---------------------------------------------------------------------------

export const STANDARD_RELIC_IDS = [
  'relic_titan_heart',
  'relic_vamp_fang',
  'relic_volt_tempo',
  'relic_iron_guard',
  'relic_crit_edge',
  'relic_sky_feather',
  'relic_item_smith',
  'relic_revive_spark',
] as const;
export type StandardRelicId = (typeof STANDARD_RELIC_IDS)[number];

export const LEGENDARY_RELIC_IDS = [
  'relic_canopy_grace',
  'relic_molten_edge',
  'relic_paw_blessing',
  'relic_astral_aegis',
  'relic_sunspire_compass',
  'relic_brass_chronometer',
] as const;
export type LegendaryRelicId = (typeof LEGENDARY_RELIC_IDS)[number];

export const CAMPAIGN_RELIC_IDS = [...STANDARD_RELIC_IDS, ...LEGENDARY_RELIC_IDS] as const;
export type CampaignRelicId = (typeof CAMPAIGN_RELIC_IDS)[number];
export const CampaignRelicIdSchema = z.enum(CAMPAIGN_RELIC_IDS);

export interface CampaignRelicModifiers {
  readonly extraStocks?: number;
  readonly healOnKoPct?: number;
  readonly speedMult?: number;
  readonly ultChargeMult?: number;
  readonly knockbackTakenMult?: number;
  readonly shieldRegenMult?: number;
  readonly damageDealtMult?: number;
  readonly weaponAndSmashDamageMult?: number;
  readonly jumpMult?: number;
  readonly upSpecialCooldownMult?: number;
  readonly weaponBonusUses?: number;
  readonly reviveTimeMult?: number;
  readonly reviveDamageReductionPct?: number;
  readonly healingMult?: number;
}

export interface CampaignRelicDef {
  readonly id: CampaignRelicId;
  readonly rarity: 'standard' | 'legendary';
  readonly iconEmoji: string;
  readonly accentHex: string;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly sourceSideQuestId?: SideQuestId;
  readonly modifiers: CampaignRelicModifiers;
}

export interface SquadRelicBonuses {
  readonly extraStocks: number;
  readonly healOnKoPct: number;
  readonly speedMult: number;
  readonly ultChargeMult: number;
  readonly knockbackTakenMult: number;
  readonly shieldRegenMult: number;
  readonly damageDealtMult: number;
  readonly weaponAndSmashDamageMult: number;
  readonly jumpMult: number;
  readonly upSpecialCooldownMult: number;
  readonly weaponBonusUses: number;
  readonly reviveTimeMult: number;
  readonly reviveDamageReductionPct: number;
  readonly healingMult: number;
}

export const EASTER_EGG_IDS = [
  'easter_golden_paw',
  'easter_arcade_ghost',
  'easter_referee_tearoom',
  'easter_mercy_courier',
  'easter_oracle_prophecy',
  'easter_true_ending',
] as const;
export type EasterEggId = (typeof EASTER_EGG_IDS)[number];
export const EasterEggIdSchema = z.enum(EASTER_EGG_IDS);

export interface EasterEggDef {
  readonly id: EasterEggId;
  readonly name: string;
  readonly nameZh: string;
  readonly hint: string;
  readonly hintZh: string;
  readonly lore: string;
  readonly loreZh: string;
  readonly iconEmoji: string;
  readonly mapIds: readonly MapId[];
  readonly rewardSummary: string;
  readonly rewardSummaryZh: string;
}
