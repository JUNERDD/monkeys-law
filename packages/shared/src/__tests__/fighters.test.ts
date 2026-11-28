import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIGHTER_ID,
  FIGHTER_BY_ID,
  FIGHTER_CATALOG,
  FIGHTER_DOWN_SPECIAL_KINDS,
  FIGHTER_IDS,
  FIGHTER_SPECIAL_KINDS,
  FIGHTER_ULTIMATE_KINDS,
  FIGHTER_UP_SPECIAL_KINDS,
  FighterDefSchema,
  FighterDownSpecialKindSchema,
  FighterIdSchema,
  FighterUltimateKindSchema,
  getDefaultFighterForSlot,
  getFighterDef,
  isFighterId,
} from '../index.js';

describe('Arena fighter archetypes catalog', () => {
  it('defines all 6 unique fighters with valid schemas, 3 skills + 1 ultimate, bilingual fields, and portrait paths', () => {
    expect(FIGHTER_IDS).toEqual([
      'bramble',
      'voltbean',
      'aubergoliath',
      'peachy',
      'zestlock',
      'gilded',
    ]);
    expect(FIGHTER_DOWN_SPECIAL_KINDS).toEqual([
      'thorn_counter',
      'tesla_coil',
      'iron_bulwark',
      'petal_decoy',
      'zest_turret',
      'gilded_snare',
    ]);
    expect(FIGHTER_ULTIMATE_KINDS).toEqual([
      'crimson_flurry',
      'thunder_overdrive',
      'colossus_meteor',
      'blossom_tempest',
      'citrus_barrage',
      'sovereign_beam',
    ]);
    expect(DEFAULT_FIGHTER_ID).toBe('bramble');
    expect(FIGHTER_CATALOG).toHaveLength(6);

    const colors = new Set<string>();
    const specials = new Set<string>();
    const upSpecials = new Set<string>();
    const downSpecials = new Set<string>();
    const ultimates = new Set<string>();

    for (const fighter of FIGHTER_CATALOG) {
      expect(FighterDefSchema.safeParse(fighter).success).toBe(true);
      expect(FighterIdSchema.safeParse(fighter.id).success).toBe(true);
      expect(FighterDownSpecialKindSchema.safeParse(fighter.downSpecialKind).success).toBe(true);
      expect(FighterUltimateKindSchema.safeParse(fighter.ultimateKind).success).toBe(true);
      expect(fighter.portraitPath).toBe(`/art/fighters/fighter-${fighter.id}.webp`);
      expect(FIGHTER_BY_ID[fighter.id]).toEqual(fighter);
      expect(getFighterDef(fighter.id)).toEqual(fighter);

      expect(fighter.nameZh.trim().length).toBeGreaterThan(0);
      expect(fighter.titleZh.trim().length).toBeGreaterThan(0);
      expect(fighter.specialNameZh.trim().length).toBeGreaterThan(0);
      expect(fighter.upSpecialNameZh.trim().length).toBeGreaterThan(0);
      expect(fighter.downSpecialName.trim().length).toBeGreaterThan(0);
      expect(fighter.downSpecialNameZh.trim().length).toBeGreaterThan(0);
      expect(fighter.ultimateName.trim().length).toBeGreaterThan(0);
      expect(fighter.ultimateNameZh.trim().length).toBeGreaterThan(0);

      expect(colors.has(fighter.color)).toBe(false);
      colors.add(fighter.color);
      expect(specials.has(fighter.specialKind)).toBe(false);
      specials.add(fighter.specialKind);
      expect(upSpecials.has(fighter.upSpecialKind)).toBe(false);
      upSpecials.add(fighter.upSpecialKind);
      expect(downSpecials.has(fighter.downSpecialKind)).toBe(false);
      downSpecials.add(fighter.downSpecialKind);
      expect(ultimates.has(fighter.ultimateKind)).toBe(false);
      ultimates.add(fighter.ultimateKind);
    }

    expect(specials.size).toBe(FIGHTER_SPECIAL_KINDS.length);
    expect(upSpecials.size).toBe(FIGHTER_UP_SPECIAL_KINDS.length);
    expect(downSpecials.size).toBe(FIGHTER_DOWN_SPECIAL_KINDS.length);
    expect(ultimates.size).toBe(FIGHTER_ULTIMATE_KINDS.length);

    expect(getFighterDef('bramble')).toMatchObject({
      nameZh: '莓刃骑士',
      downSpecialKind: 'thorn_counter',
      ultimateKind: 'crimson_flurry',
    });
    expect(getFighterDef('gilded')).toMatchObject({
      nameZh: '镀金锁爵',
      downSpecialKind: 'gilded_snare',
      ultimateKind: 'sovereign_beam',
    });

    // Distinct archetype feel checks
    expect(getFighterDef('aubergoliath').weight).toBeGreaterThan(getFighterDef('bramble').weight);
    expect(getFighterDef('voltbean').weight).toBeLessThan(getFighterDef('bramble').weight);
    expect(getFighterDef('voltbean').runSpeed).toBeGreaterThan(
      getFighterDef('aubergoliath').runSpeed,
    );
    expect(getFighterDef('peachy').fallSpeed).toBeLessThan(getFighterDef('aubergoliath').fallSpeed);
    expect(getFighterDef('peachy').airJumps).toBe(2);
    expect(getFighterDef('voltbean').airJumps).toBe(2);
  });

  it('validates isFighterId and deterministic getDefaultFighterForSlot wrap-around', () => {
    for (const id of FIGHTER_IDS) {
      expect(isFighterId(id)).toBe(true);
    }
    expect(isFighterId('unknown_fighter')).toBe(false);
    expect(isFighterId(null)).toBe(false);
    expect(isFighterId(42)).toBe(false);

    expect(getDefaultFighterForSlot(0)).toBe('bramble');
    expect(getDefaultFighterForSlot(1)).toBe('voltbean');
    expect(getDefaultFighterForSlot(2)).toBe('aubergoliath');
    expect(getDefaultFighterForSlot(3)).toBe('peachy');
    expect(getDefaultFighterForSlot(4)).toBe('zestlock');
    expect(getDefaultFighterForSlot(5)).toBe('gilded');
    expect(getDefaultFighterForSlot(6)).toBe('bramble');
    expect(getDefaultFighterForSlot(-1)).toBe('gilded');
    expect(getDefaultFighterForSlot(Number.NaN)).toBe(DEFAULT_FIGHTER_ID);
  });
});
