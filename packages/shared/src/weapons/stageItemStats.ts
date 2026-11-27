import { WEAPON_RECORDS } from './catalog.js';

// ---------------------------------------------------------------------------
// Derived STAGE_ITEM_STATS View (Single Source of Truth in WEAPON_CATALOG)
// ---------------------------------------------------------------------------

function baseItemMeta<
  T extends {
    readonly uses: number;
    readonly color: string;
    readonly emoji: string;
    readonly ttlSec: number;
  },
>(weapon: T) {
  return {
    uses: weapon.uses,
    color: weapon.color,
    emoji: weapon.emoji,
    ttlSec: weapon.ttlSec,
  } as const;
}

/**
 * Backward-compatible flat stage-item stats table derived programmatically from
 * `WEAPON_CATALOG` / `WEAPON_RECORDS` so zero per-weapon tuning values are duplicated.
 */
export const STAGE_ITEM_STATS = {
  hammer: {
    ...baseItemMeta(WEAPON_RECORDS.hammer),
    damage: WEAPON_RECORDS.hammer.meleeSpec.damage,
    baseKb: WEAPON_RECORDS.hammer.meleeSpec.baseKb,
    kbScaling: WEAPON_RECORDS.hammer.meleeSpec.kbScaling,
    range: WEAPON_RECORDS.hammer.meleeSpec.range,
    radius: WEAPON_RECORDS.hammer.meleeSpec.radius,
  },
  bomb: {
    ...baseItemMeta(WEAPON_RECORDS.bomb),
    ...WEAPON_RECORDS.bomb.bombSpec,
  },
  peach_heal: {
    ...baseItemMeta(WEAPON_RECORDS.peach_heal),
    ...WEAPON_RECORDS.peach_heal.consumableSpec,
  },
  star_orb: {
    ...baseItemMeta(WEAPON_RECORDS.star_orb),
    ...WEAPON_RECORDS.star_orb.consumableSpec,
  },
  slime_blaster: {
    ...baseItemMeta(WEAPON_RECORDS.slime_blaster),
    ...WEAPON_RECORDS.slime_blaster.blasterSpec,
  },
  spring_mine: {
    ...baseItemMeta(WEAPON_RECORDS.spring_mine),
    ...WEAPON_RECORDS.spring_mine.mineSpec,
  },
  katana: {
    ...baseItemMeta(WEAPON_RECORDS.katana),
    damage: WEAPON_RECORDS.katana.meleeSpec.damage,
    baseKb: WEAPON_RECORDS.katana.meleeSpec.baseKb,
    kbScaling: WEAPON_RECORDS.katana.meleeSpec.kbScaling,
    range: WEAPON_RECORDS.katana.meleeSpec.range,
    radius: WEAPON_RECORDS.katana.meleeSpec.radius,
    dashVx: WEAPON_RECORDS.katana.meleeSpec.dashVx,
  },
  greatsword: {
    ...baseItemMeta(WEAPON_RECORDS.greatsword),
    damage: WEAPON_RECORDS.greatsword.meleeSpec.damage,
    baseKb: WEAPON_RECORDS.greatsword.meleeSpec.baseKb,
    kbScaling: WEAPON_RECORDS.greatsword.meleeSpec.kbScaling,
    range: WEAPON_RECORDS.greatsword.meleeSpec.range,
    radius: WEAPON_RECORDS.greatsword.meleeSpec.radius,
    shieldBreakMult: WEAPON_RECORDS.greatsword.meleeSpec.shieldBreakMult,
  },
  railgun: {
    ...baseItemMeta(WEAPON_RECORDS.railgun),
    ...WEAPON_RECORDS.railgun.railgunSpec,
  },
  frost_staff: {
    ...baseItemMeta(WEAPON_RECORDS.frost_staff),
    ...WEAPON_RECORDS.frost_staff.frostSpec,
  },
  boomerang: {
    ...baseItemMeta(WEAPON_RECORDS.boomerang),
    ...WEAPON_RECORDS.boomerang.boomerangSpec,
  },
  lightning_rod: {
    ...baseItemMeta(WEAPON_RECORDS.lightning_rod),
    ...WEAPON_RECORDS.lightning_rod.lightningSpec,
  },
  ult_core: {
    ...baseItemMeta(WEAPON_RECORDS.ult_core),
    ...WEAPON_RECORDS.ult_core.consumableSpec,
  },
} as const;
