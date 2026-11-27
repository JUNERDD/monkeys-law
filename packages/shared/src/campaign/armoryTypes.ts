import { z } from 'zod';
import type { MapPickupKind } from '../maps/types.js';

// ---------------------------------------------------------------------------
// PvE Armory Types, RPG Stat Schemas & AI-Forged Gear Contract
// ---------------------------------------------------------------------------

export const PVE_GEAR_ELEMENTS = [
  'none',
  'fire',
  'ice',
  'lightning',
  'poison',
  'holy',
  'crit',
  'gold',
] as const;

export type PveGearElement = (typeof PVE_GEAR_ELEMENTS)[number];
export const PveGearElementSchema = z.enum(PVE_GEAR_ELEMENTS);

export const PVE_STAT_KEYS = ['str', 'mag', 'def', 'agi'] as const;
export type PveStatKey = (typeof PVE_STAT_KEYS)[number];
export const PveStatKeySchema = z.enum(PVE_STAT_KEYS);

export const PveHeroStatsSchema = z
  .object({
    str: z.number().int().min(0).max(50),
    mag: z.number().int().min(0).max(50),
    def: z.number().int().min(0).max(50),
    agi: z.number().int().min(0).max(50),
  })
  .strict();

export type PveHeroStats = z.infer<typeof PveHeroStatsSchema>;

export const PveStatDeltaSchema = z
  .object({
    str: z.number().int().min(-10).max(15),
    mag: z.number().int().min(-10).max(15),
    def: z.number().int().min(-10).max(15),
    agi: z.number().int().min(-10).max(15),
  })
  .strict();

export type PveStatDelta = z.infer<typeof PveStatDeltaSchema>;

export const ForgedPveGearSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(64),
    nameZh: z.string().min(1).max(64),
    flavor: z.string().min(1).max(160),
    flavorZh: z.string().min(1).max(160),
    slot: z.enum(['weapon', 'companion']),
    baseId: z.string().min(1).max(64),
    element: PveGearElementSchema,
    statDelta: PveStatDeltaSchema,
    procTag: PveGearElementSchema,
    curseSummary: z.string().min(1).max(120),
    curseSummaryZh: z.string().min(1).max(120),
  })
  .strict();

export type ForgedPveGear = z.infer<typeof ForgedPveGearSchema>;

export const PVE_ARMORY_WEAPON_IDS = [
  'rusty_cleaver',
  'iron_broadsword',
  'thief_dagger',
  'oak_cudgel',
  'rapids_harpoon',
  'thorn_katana',
  'goblin_boomhammer',
  'gale_halberd',
  'glacier_lance',
  'molten_greatsword',
  'neon_railblade',
  'lich_bone_scythe',
  'vanguard_sunmace',
  'abyss_trident',
  'royal_gilded_saber',
  'dragonfire_claymore',
  'stormcaller_scepter',
  'crown_forged_sovereign',
] as const;

export type PveArmoryWeaponId = (typeof PVE_ARMORY_WEAPON_IDS)[number];
export const PveArmoryWeaponIdSchema = z.enum(PVE_ARMORY_WEAPON_IDS);
export const DEFAULT_PVE_WEAPON_ID: PveArmoryWeaponId = 'rusty_cleaver';

export interface PveArmoryWeaponDef {
  readonly id: PveArmoryWeaponId;
  readonly name: string;
  readonly nameZh: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly statDelta: PveStatDelta;
  readonly element: PveGearElement;
  readonly procTag: PveGearElement;
  readonly renderWeaponKind: MapPickupKind;
  readonly levelReq: number;
  readonly shopCost: number;
  readonly emoji: string;
  readonly accentHex: string;
}
