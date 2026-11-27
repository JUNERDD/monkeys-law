import { z } from 'zod';
import type { AttackSpec } from '../constants/combat.js';
import type { MapPickupKind } from '../maps/types.js';
import type { LocalizedText } from '../providers/types.js';

// ---------------------------------------------------------------------------
// Data-Driven Arena Weapon & Pickup Types
// ---------------------------------------------------------------------------

export const WEAPON_CATEGORIES = [
  'melee',
  'ranged',
  'explosive',
  'consumable',
  'trap',
  'beam',
  'elemental',
  'throwable',
] as const;
export type WeaponCategory = (typeof WEAPON_CATEGORIES)[number];
export const WeaponCategorySchema = z.enum(WEAPON_CATEGORIES);

export const WEAPON_RARITIES = ['common', 'rare', 'epic'] as const;
export type WeaponRarity = (typeof WEAPON_RARITIES)[number];
export const WeaponRaritySchema = z.enum(WEAPON_RARITIES);

export interface WeaponMeleeSpec extends AttackSpec {
  readonly durationTicks: number;
  readonly dashVx?: number;
  readonly hitCancelable?: boolean;
  readonly shieldBreakMult?: number;
  readonly breaksTerrain?: boolean;
}

export interface BombActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  /** Arcing toss speed when activated via attack (distinct from generic throw-item speed). */
  readonly throwSpeed: number;
  readonly fuseSec: number;
  readonly blastRadius: number;
}

export interface BlasterActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly projectileSpeed: number;
  readonly fireCooldownSec: number;
}

export interface SpringMineActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly triggerRadius: number;
  readonly armedDelaySec: number;
  readonly mineTtlSec: number;
}

export interface RailgunActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly beamWidth: number;
  readonly beamHeight: number;
  readonly telegraphTicks: number;
  readonly beamTtlSec: number;
}

export interface FrostStaffActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly projectileSpeed: number;
  readonly chillDurationSec: number;
  readonly chillSpeedMult: number;
}

export interface BoomerangActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly projectileSpeed: number;
  readonly outboundSec: number;
}

export interface LightningRodActionSpec {
  readonly damage: number;
  readonly baseKb: number;
  readonly kbScaling: number;
  readonly strikeOffsetX: number;
  readonly telegraphSec: number;
  readonly columnWidth: number;
  readonly columnHeight: number;
}

export interface ConsumableEffectSpec {
  readonly healPct?: number;
  readonly durationSec?: number;
  readonly speedMult?: number;
  readonly superArmor?: boolean;
  readonly ultChargeGain?: number;
}

export interface WeaponDef {
  readonly id: MapPickupKind;
  readonly category: WeaponCategory;
  readonly rarity: WeaponRarity;
  readonly weight: number;
  readonly uses: number;
  readonly ttlSec: number;
  readonly color: string;
  readonly accentColor: string;
  readonly emoji: string;
  readonly iconPath: string;
  readonly name: LocalizedText;
  readonly shortDesc: LocalizedText;
  readonly throwDamage: number;
  readonly throwBaseKb: number;
  readonly throwSpeed: number;
  readonly meleeSpec?: WeaponMeleeSpec;
  readonly bombSpec?: BombActionSpec;
  readonly blasterSpec?: BlasterActionSpec;
  readonly mineSpec?: SpringMineActionSpec;
  readonly railgunSpec?: RailgunActionSpec;
  readonly frostSpec?: FrostStaffActionSpec;
  readonly boomerangSpec?: BoomerangActionSpec;
  readonly lightningSpec?: LightningRodActionSpec;
  readonly consumableSpec?: ConsumableEffectSpec;
}

export const WEAPON_THROW_SPEED = 760;
