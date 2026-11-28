import { describe, expect, it } from 'vitest';
import {
  MAP_PICKUP_KINDS,
  STAGE_ITEM_STATS,
  WEAPON_BY_ID,
  WEAPON_CATALOG,
  WEAPON_CATEGORIES,
  WEAPON_RARITIES,
  WeaponCategorySchema,
  WeaponRaritySchema,
  getWeaponDef,
  pickWeightedWeaponKind,
} from '../index.js';

describe('Data-driven Arena Weapon Catalog (13 Weapons)', () => {
  it('defines all 13 weapons matching MAP_PICKUP_KINDS with valid stats, rarities, icons, and bilingual text', () => {
    expect(WEAPON_CATEGORIES).toEqual([
      'melee',
      'ranged',
      'explosive',
      'consumable',
      'trap',
      'beam',
      'elemental',
      'throwable',
    ]);
    expect(WEAPON_RARITIES).toEqual(['common', 'rare', 'epic']);
    expect(WEAPON_CATALOG).toHaveLength(13);
    expect(WEAPON_CATALOG.map((w) => w.id)).toEqual([...MAP_PICKUP_KINDS]);

    for (const weapon of WEAPON_CATALOG) {
      expect(WeaponCategorySchema.safeParse(weapon.category).success).toBe(true);
      expect(WeaponRaritySchema.safeParse(weapon.rarity).success).toBe(true);
      expect(WEAPON_BY_ID[weapon.id]).toEqual(weapon);
      expect(getWeaponDef(weapon.id)).toEqual(weapon);
      expect(weapon.iconPath).toBe(`/art/weapons/${weapon.id}.webp`);
      expect(weapon.weight).toBeGreaterThan(0);
      expect(weapon.uses).toBe(STAGE_ITEM_STATS[weapon.id].uses);
      expect(weapon.ttlSec).toBe(STAGE_ITEM_STATS[weapon.id].ttlSec);
      expect(weapon.color).toBe(STAGE_ITEM_STATS[weapon.id].color);
      expect(weapon.emoji).toBe(STAGE_ITEM_STATS[weapon.id].emoji);
      expect(weapon.name.en.trim().length).toBeGreaterThan(0);
      expect(weapon.name['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(weapon.shortDesc.en.trim().length).toBeGreaterThan(0);
      expect(weapon.shortDesc['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(weapon.throwSpeed).toBe(760);

      if (weapon.rarity === 'common') {
        expect(weapon.throwDamage).toBe(10);
        expect(weapon.throwBaseKb).toBe(300);
      } else if (weapon.rarity === 'rare') {
        expect(weapon.throwDamage).toBe(14);
        expect(weapon.throwBaseKb).toBe(360);
      } else {
        expect(weapon.throwDamage).toBe(18);
        expect(weapon.throwBaseKb).toBe(440);
      }
    }

    // Melee weapons carry full AttackSpec-compatible meleeSpec
    expect(getWeaponDef('hammer').meleeSpec).toMatchObject({
      damage: 22,
      baseKb: 520,
      kbScaling: 620,
      durationTicks: 14,
      breaksTerrain: true,
    });
    expect(getWeaponDef('katana').meleeSpec).toMatchObject({
      damage: 12,
      baseKb: 240,
      kbScaling: 280,
      durationTicks: 9,
      dashVx: 360,
      hitCancelable: true,
    });
    expect(getWeaponDef('greatsword').meleeSpec).toMatchObject({
      damage: 26,
      baseKb: 580,
      kbScaling: 660,
      durationTicks: 18,
      shieldBreakMult: 2.2,
      breaksTerrain: true,
    });
  });

  it('deterministically selects weapons by weight and handles edge inputs safely', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const picked = pickWeightedWeaponKind(i / 200);
      seen.add(picked);
    }
    expect(seen.size).toBe(13);

    // Deterministic repeatability and boundary clamping
    expect(pickWeightedWeaponKind(0)).toBe('hammer');
    expect(pickWeightedWeaponKind(0.999999)).toBe('ult_core');
    expect(pickWeightedWeaponKind(1)).toBe('ult_core');
    expect(pickWeightedWeaponKind(-5)).toBe('hammer');
    expect(pickWeightedWeaponKind(Number.NaN)).toBe('hammer');

    // Optional subset pool filtering (e.g. Supply Airlift rare/epic drops)
    const highTier = [
      'katana',
      'greatsword',
      'railgun',
      'frost_staff',
      'lightning_rod',
      'ult_core',
    ] as const;
    for (let i = 0; i < 50; i++) {
      expect(highTier).toContain(pickWeightedWeaponKind(i / 50, highTier));
    }
  });
});
