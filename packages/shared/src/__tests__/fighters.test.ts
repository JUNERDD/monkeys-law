import { describe, expect, it } from 'vitest';
import {
  CHALLENGER_FIGHTER_IDS,
  CHALLENGER_UNLOCK_CONDITIONS,
  CORE_FIGHTER_IDS,
  DEFAULT_FIGHTER_ID,
  FIGHTER_AWAKENING_BY_ID,
  FIGHTER_AWAKENING_CATALOG,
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
  IDENTITY_AWAKENING_MODIFIERS,
  getDefaultFighterForSlot,
  getEffectiveAwakeningModifiers,
  getFighterAwakeningDef,
  getFighterDef,
  isChallengerFighterId,
  isChallengerUnlocked,
  isCoreFighterId,
  isFighterId,
} from '../index.js';

describe('Arena fighter archetypes catalog (6 Core + 4 Unlockable Challengers)', () => {
  it('defines all 10 unique fighters with valid schemas, 3 skills + 1 ultimate, bilingual fields, and portrait paths', () => {
    expect(CORE_FIGHTER_IDS).toEqual([
      'bramble',
      'voltbean',
      'aubergoliath',
      'peachy',
      'zestlock',
      'gilded',
    ]);
    expect(CHALLENGER_FIGHTER_IDS).toEqual([
      'aeris_playable',
      'glitch_playable',
      'solenne_playable',
      'vesper_playable',
    ]);
    expect(FIGHTER_IDS).toEqual([...CORE_FIGHTER_IDS, ...CHALLENGER_FIGHTER_IDS]);
    expect(FIGHTER_DOWN_SPECIAL_KINDS).toHaveLength(10);
    expect(FIGHTER_ULTIMATE_KINDS).toHaveLength(10);
    expect(DEFAULT_FIGHTER_ID).toBe('bramble');
    expect(FIGHTER_CATALOG).toHaveLength(10);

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
      expect(fighter.portraitPath).toBe(
        `/art/fighters/fighter-${fighter.id.replaceAll('_', '-')}.webp`,
      );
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
    expect(getFighterDef('vesper_playable')).toMatchObject({
      name: 'Vespera',
      nameZh: '星灯墨徒·薇丝帕',
      portraitPath: '/art/fighters/fighter-vesper-playable.webp',
      ultimateKind: 'grand_ledger_rewrite',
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
    expect(getFighterDef('aeris_playable').airJumps).toBe(2);
    expect(getFighterDef('vesper_playable').airJumps).toBe(2);
  });

  it('validates isFighterId, core/challenger predicates, and deterministic 6-core slot wrap-around', () => {
    for (const id of FIGHTER_IDS) {
      expect(isFighterId(id)).toBe(true);
    }
    for (const id of CORE_FIGHTER_IDS) {
      expect(isCoreFighterId(id)).toBe(true);
      expect(isChallengerFighterId(id)).toBe(false);
    }
    for (const id of CHALLENGER_FIGHTER_IDS) {
      expect(isCoreFighterId(id)).toBe(false);
      expect(isChallengerFighterId(id)).toBe(true);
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

  it('defines Sovereign Awakening titles, dual-track Vespera unlock, and strictly PvE-only resonance modifiers', () => {
    expect(FIGHTER_AWAKENING_CATALOG).toHaveLength(10);
    for (const id of FIGHTER_IDS) {
      const def = getFighterAwakeningDef(id);
      expect(FIGHTER_AWAKENING_BY_ID[id]).toBe(def);
      expect(def.resonanceTitle.trim().length).toBeGreaterThan(0);
      expect(def.resonanceTitleZh.trim().length).toBeGreaterThan(0);
      expect(def.passiveName.trim().length).toBeGreaterThan(0);
      expect(def.passiveNameZh.trim().length).toBeGreaterThan(0);
      expect(def.creed.trim().length).toBeGreaterThan(0);
      expect(def.creedZh.trim().length).toBeGreaterThan(0);
    }

    expect(getFighterAwakeningDef('bramble').resonanceTitle).toBe('Thorn-Crown Sovereign');
    expect(getFighterAwakeningDef('gilded').resonanceTitleZh).toBe('无字秘库执钥人');
    expect(getFighterAwakeningDef('vesper_playable').resonanceTitle).toBe(
      'Chronicler of the Unbound Dawn',
    );
    expect(CHALLENGER_UNLOCK_CONDITIONS.vesper_playable.pvpSketchBrawlMatchesRequired).toBe(5);

    // Vespera dual unlock: sq2_ink_apprentice OR 5 sketch_brawl PvP matches
    expect(isChallengerUnlocked('vesper_playable', {})).toBe(false);
    expect(isChallengerUnlocked('vesper_playable', { pvpSketchBrawlMatches: 4 })).toBe(false);
    expect(isChallengerUnlocked('vesper_playable', { pvpSketchBrawlMatches: 5 })).toBe(true);
    expect(
      isChallengerUnlocked('vesper_playable', { completedSideQuests: ['sq2_ink_apprentice'] }),
    ).toBe(true);
    expect(
      isChallengerUnlocked('aeris_playable', { plantedSeals: ['seal_highpeaks_bridge_oath'] }),
    ).toBe(true);
    expect(
      isChallengerUnlocked('glitch_playable', { completedSideQuests: ['sq2_tick_sanctuary'] }),
    ).toBe(true);
    expect(
      isChallengerUnlocked('solenne_playable', {
        plantedSeals: ['seal_astral_blindfold_shard'],
      }),
    ).toBe(true);

    // PvP always receives exact identity (zero boost) regardless of awakenedTier
    for (const pvpMode of ['standard', 'sketch_brawl', 'deck', 'pure_deck_replay'] as const) {
      expect(
        getEffectiveAwakeningModifiers('bramble', { matchMode: pvpMode, awakenedTier: 2 }),
      ).toEqual(IDENTITY_AWAKENING_MODIFIERS);
      expect(
        getEffectiveAwakeningModifiers('vesper_playable', { matchMode: pvpMode, awakenedTier: 1 }),
      ).toEqual(IDENTITY_AWAKENING_MODIFIERS);
    }

    // PvE tier 0 is identity; tier 1 is half boost; tier 2 is full Sovereign Awakening boost
    expect(
      getEffectiveAwakeningModifiers('bramble', { matchMode: 'pve_campaign', awakenedTier: 0 }),
    ).toEqual(IDENTITY_AWAKENING_MODIFIERS);
    const tier1 = getEffectiveAwakeningModifiers('bramble', {
      matchMode: 'pve_campaign',
      awakenedTier: 1,
    });
    const tier2 = getEffectiveAwakeningModifiers('bramble', {
      matchMode: 'pve_campaign',
      awakenedTier: 2,
    });
    expect(tier1.damageDealtMult).toBeGreaterThan(1);
    expect(tier2.damageDealtMult).toBeGreaterThan(tier1.damageDealtMult);
    expect(tier2.cooldownMult).toBeLessThan(tier1.cooldownMult);
  });
});
