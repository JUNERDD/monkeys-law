import { describe, expect, it } from 'vitest';
import {
  ACT5_CHAPTER_IDS,
  ALL_STAGE_BEAT_SCRIPTS,
  ANNOUNCER_AUDIO_PATHS,
  ANNOUNCER_AUDIO_PATHS_ZH,
  ANNOUNCER_VOICE_IDS,
  PLAYABLE_ANNOUNCER_VOICE_IDS,
  BGM_AUDIO_PATHS,
  BGM_TRACK_IDS,
  BLIND_SPOT_FLAG_IDS,
  CAMPAIGN_MISSION_IDS,
  CAMPAIGN_MISSIONS,
  CAMPAIGN_RELIC_IDS,
  CAMPAIGN_RELICS,
  CHALLENGER_UNLOCK_CONDITIONS,
  CYCLE2_SIDE_QUEST_IDS,
  ClientMessageSchema,
  CreateRoomRequestSchema,
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_ROOM_CONFIG,
  DIFFICULTY_CATALOG,
  DIFFICULTY_LEVELS,
  DIFFICULTY_PRESETS,
  EASTER_EGG_CATALOG,
  EASTER_EGG_IDS,
  ENEMY_ARCHETYPE_CATALOG,
  ENEMY_ARCHETYPE_IDS,
  FIGHTER_IDS,
  GAME_PHASES,
  LEGACY_MAP_ID_ALIASES,
  LEGENDARY_RELIC_IDS,
  MAIN_CAMPAIGN_CHAPTERS,
  MAIN_CHAPTER_IDS,
  MAP_CATALOG,
  MAP_IDS,
  MAP_SIZE_TIERS,
  MAP_THEME_STYLES,
  MATCH_AWARD_IDS,
  MATCH_MODES,
  MAX_ACTIVE_COMBATANTS,
  MAX_PLAYERS,
  MAX_PVE_HERO_STOCKS,
  NG1_MAIN_CHAPTER_IDS,
  NG1_SIDE_QUEST_IDS,
  PLAYER_MOD_NUMERIC_CLAMPS,
  PVE_ENCOUNTER_KINDS,
  PackedPveStateSchema,
  PackedPlayerSchema,
  RoomConfigPatchSchema,
  RoomConfigSchema,
  RoomStatePayloadSchema,
  SIDE_QUEST_IDS,
  SIDE_QUEST_MISSIONS,
  SOVEREIGN_SEAL_IDS,
  STANDARD_RELIC_IDS,
  STORY_INTRO_AUDIO_PATHS,
  STORY_INTRO_AUDIO_PATHS_ZH,
  STORY_INTRO_CLIP_IDS,
  ServerSnapshotSchema,
  StageBeatScriptSchema,
  StoryDialogueLineSchema,
  WORLD_COORD_MAX,
  WORLD_COORD_MIN,
  computeScaledBossMaxHp,
  computeScaledEnemyMaxHp,
  computeSquadRelicBonuses,
  getAnnouncerAudioPath,
  getCampaignMission,
  getCampaignRelic,
  getDifficultyPreset,
  getPveSpawnCount,
  getEasterEggDef,
  getEnemyArchetype,
  getWorldMapNode,
  getMapCatalogEntry,
  getNextMainChapterId,
  getStageBeatScriptById,
  getStageBeatScriptsForMission,
  getStoryIntroAudioPath,
  getStoryNarrationAudioPath,
  isCampaignMissionId,
  isDifficultyLevel,
  isMainChapterId,
  isMapId,
  isPveMatchMode,
  isSideQuestId,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
} from '../index.js';

describe('12-Map Spatial, Camera & Visual Contracts', () => {
  it('validates all 12 maps, strict bounds nesting (playableBounds inside blastZone inside worldBounds), and locked art paths', () => {
    expect(MAP_IDS).toHaveLength(12);
    expect(MAP_CATALOG).toHaveLength(12);
    expect(MAP_SIZE_TIERS).toEqual(['standard', 'large', 'grand', 'colossal']);
    expect(MAP_THEME_STYLES).toEqual([
      'keep',
      'citadel',
      'foundry',
      'arcade',
      'canopy',
      'glacier',
      'abyss',
      'astral',
    ]);
    expect(DEFAULT_MAP_ID).toBe('crownhold_keep');

    for (const map of MAP_CATALOG) {
      expect(isMapId(map.id)).toBe(true);
      expect(getMapCatalogEntry(map.id)).toBe(map);
      expect(map.name.trim().length).toBeGreaterThan(0);
      expect(map.nameZh.trim().length).toBeGreaterThan(0);
      expect(map.tagline.trim().length).toBeGreaterThan(0);
      expect(map.taglineZh.trim().length).toBeGreaterThan(0);
      expect(map.featureSummary.trim().length).toBeGreaterThan(0);
      expect(map.featureSummaryZh.trim().length).toBeGreaterThan(0);
      expect(map.artPath).toMatch(/^\/art\/stages\/stage-[a-z-]+\.webp$/);

      // Strict nesting: worldBounds > blastZone > playableBounds
      expect(map.worldBounds.left).toBeLessThan(map.blastZone.left);
      expect(map.worldBounds.right).toBeGreaterThan(map.blastZone.right);
      expect(map.worldBounds.top).toBeLessThan(map.blastZone.top);
      expect(map.worldBounds.bottom).toBeGreaterThan(map.blastZone.bottom);

      expect(map.blastZone.left).toBeLessThan(map.playableBounds.left);
      expect(map.blastZone.right).toBeGreaterThan(map.playableBounds.right);
      expect(map.blastZone.top).toBeLessThan(map.playableBounds.top);
      expect(map.blastZone.bottom).toBeGreaterThan(map.playableBounds.bottom);

      // Fits inside global WORLD_COORD_MIN..WORLD_COORD_MAX
      expect(map.worldBounds.left).toBeGreaterThanOrEqual(WORLD_COORD_MIN);
      expect(map.worldBounds.right).toBeLessThanOrEqual(WORLD_COORD_MAX);
      expect(map.worldBounds.top).toBeGreaterThanOrEqual(WORLD_COORD_MIN);
      expect(map.worldBounds.bottom).toBeLessThanOrEqual(WORLD_COORD_MAX);

      // Camera zoom & spawn corridor sanity
      expect(map.cameraMinZoom).toBeGreaterThanOrEqual(0.24);
      expect(map.cameraMaxZoom).toBeLessThanOrEqual(1.18);
      expect(map.cameraMinZoom).toBeLessThan(map.cameraMaxZoom);
      expect(map.spawnCorridorHalfWidth).toBeGreaterThan(0);
      expect(map.spawnCorridorHalfWidth).toBeLessThan(map.playableBounds.right);
    }

    // Standard maps preserve 420 corridor & 0.38..1.18 zoom
    for (const id of ['crownhold_keep', 'sky_citadel', 'magma_foundry', 'neon_arcade'] as const) {
      const m = getMapCatalogEntry(id);
      expect(m.sizeTier).toBe('standard');
      expect(m.spawnCorridorHalfWidth).toBe(420);
      expect(m.cameraMinZoom).toBe(0.38);
      expect(m.cameraMaxZoom).toBe(1.18);
    }

    expect(getMapCatalogEntry('emerald_canopy').sizeTier).toBe('large');
    expect(getMapCatalogEntry('frostpeak_glacier').sizeTier).toBe('large');
    expect(getMapCatalogEntry('sunspire_bazaar').sizeTier).toBe('large');
    expect(getMapCatalogEntry('whispering_bamboo').sizeTier).toBe('standard');
    expect(getMapCatalogEntry('sunken_abyss').sizeTier).toBe('grand');
    expect(getMapCatalogEntry('sunken_abyss').defaultGravityY).toBe(1180);
    expect(getMapCatalogEntry('clockwork_harbor').sizeTier).toBe('grand');
    expect(getMapCatalogEntry('astral_colosseum').sizeTier).toBe('colossal');
    expect(getMapCatalogEntry('astral_colosseum').cameraMinZoom).toBe(0.24);
    expect(getMapCatalogEntry('obsidian_throne').sizeTier).toBe('colossal');
    expect(getMapCatalogEntry('obsidian_throne').cameraMinZoom).toBe(0.24);

    // Legacy map aliases still resolve cleanly
    expect(Object.keys(LEGACY_MAP_ID_ALIASES)).toHaveLength(4);
    expect(normalizeMapId('porcelain_court')).toBe('crownhold_keep');
    expect(normalizeMapId('glacier_rink')).toBe('sky_citadel');
    expect(normalizeMapId('obsidian_foundry')).toBe('magma_foundry');
    expect(normalizeMapId('pinball_parlor')).toBe('neon_arcade');
  });
});

describe('4 Selectable Difficulty Tiers (PvP + PvE)', () => {
  it('enforces strictly monotonic bot & PvE difficulty scaling across casual -> normal -> hard -> nightmare', () => {
    expect(DIFFICULTY_LEVELS).toEqual(['casual', 'normal', 'hard', 'nightmare']);
    expect(DEFAULT_DIFFICULTY).toBe('normal');
    expect(DIFFICULTY_CATALOG).toHaveLength(4);

    const { casual, normal, hard, nightmare } = DIFFICULTY_PRESETS;

    for (const preset of DIFFICULTY_CATALOG) {
      expect(isDifficultyLevel(preset.id)).toBe(true);
      expect(getDifficultyPreset(preset.id)).toBe(preset);
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.nameZh.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeGreaterThan(0);
      expect(preset.descriptionZh.length).toBeGreaterThan(0);
      expect(preset.badgeColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(normalizeDifficultyLevel('hard')).toBe('hard');
    expect(normalizeDifficultyLevel('invalid')).toBe('normal');

    // Bot tuning monotonicity
    expect(casual.bot.decisionIntervalTicks).toBeGreaterThan(normal.bot.decisionIntervalTicks);
    expect(normal.bot.decisionIntervalTicks).toBeGreaterThan(hard.bot.decisionIntervalTicks);
    expect(hard.bot.decisionIntervalTicks).toBeGreaterThan(nightmare.bot.decisionIntervalTicks);
    expect(nightmare.bot.decisionIntervalTicks).toBe(1);

    expect(casual.bot.shieldChance).toBeLessThan(normal.bot.shieldChance);
    expect(normal.bot.shieldChance).toBeLessThan(hard.bot.shieldChance);
    expect(hard.bot.shieldChance).toBeLessThan(nightmare.bot.shieldChance);

    expect(casual.bot.comboFollowupChance).toBeLessThan(normal.bot.comboFollowupChance);
    expect(normal.bot.comboFollowupChance).toBeLessThan(hard.bot.comboFollowupChance);
    expect(hard.bot.comboFollowupChance).toBeLessThan(nightmare.bot.comboFollowupChance);

    expect(casual.bot.diQuality).toBeLessThan(normal.bot.diQuality);
    expect(normal.bot.diQuality).toBeLessThan(hard.bot.diQuality);
    expect(hard.bot.diQuality).toBeLessThan(nightmare.bot.diQuality);

    expect(casual.bot.aggressionScale).toBeLessThan(normal.bot.aggressionScale);
    expect(normal.bot.aggressionScale).toBeLessThan(hard.bot.aggressionScale);
    expect(hard.bot.aggressionScale).toBeLessThan(nightmare.bot.aggressionScale);

    // PvE tuning monotonicity
    expect(casual.pve.enemyHpMult).toBeLessThan(normal.pve.enemyHpMult);
    expect(normal.pve.enemyHpMult).toBeLessThan(hard.pve.enemyHpMult);
    expect(hard.pve.enemyHpMult).toBeLessThan(nightmare.pve.enemyHpMult);

    expect(casual.pve.bossHpMult).toBeLessThan(normal.pve.bossHpMult);
    expect(normal.pve.bossHpMult).toBeLessThan(hard.pve.bossHpMult);
    expect(hard.pve.bossHpMult).toBeLessThan(nightmare.pve.bossHpMult);

    expect(casual.pve.enemyCooldownMult).toBeGreaterThan(normal.pve.enemyCooldownMult);
    expect(normal.pve.enemyCooldownMult).toBeGreaterThan(hard.pve.enemyCooldownMult);
    expect(hard.pve.enemyCooldownMult).toBeGreaterThan(nightmare.pve.enemyCooldownMult);

    expect(casual.pve.reviveHoldSec).toBeLessThan(normal.pve.reviveHoldSec);
    expect(normal.pve.reviveHoldSec).toBeLessThan(hard.pve.reviveHoldSec);
    expect(hard.pve.reviveHoldSec).toBeLessThan(nightmare.pve.reviveHoldSec);

    expect(casual.pve.autoReviveSec).toBe(10);
    expect(normal.pve.autoReviveSec).toBe(18);
    expect(hard.pve.autoReviveSec).toBe(28);
    expect(nightmare.pve.autoReviveSec).toBeNull();
    expect(casual.pve.heroStockDelta).toBe(1);
    expect(nightmare.pve.heroStockDelta).toBe(-1);

    // Keep singleton and elite groups intact, including timed reinforcements.
    for (const level of DIFFICULTY_LEVELS) {
      expect(getPveSpawnCount({ role: 'minion', count: 1 }, level)).toBe(1);
      expect(getPveSpawnCount({ role: 'elite', count: 3 }, level)).toBe(3);
    }
    expect(
      DIFFICULTY_LEVELS.map((level) => getPveSpawnCount({ role: 'minion', count: 5 }, level)),
    ).toEqual([2, 4, 5, 6]);
    expect(DIFFICULTY_CATALOG.map((preset) => preset.pvpHazardFrequencyMult)).toEqual([
      0.875, 1, 1.1, 1.2,
    ]);

    // Co-op HP scaling formulas
    expect(computeScaledBossMaxHp(400, 'normal', 1)).toBe(328);
    expect(computeScaledBossMaxHp(400, 'normal', 4)).toBe(Math.round(328 * (1 + 3 * 0.42)));
    expect(computeScaledBossMaxHp(400, 'nightmare', 6)).toBeGreaterThan(
      computeScaledBossMaxHp(400, 'hard', 6),
    );
    expect(computeScaledEnemyMaxHp(100, 'casual', 1)).toBe(56);
    expect(computeScaledEnemyMaxHp(100, 'normal', 3)).toBe(Math.round(83 * (1 + 2 * 0.18)));
  });
});

describe('Co-op PvE Campaign Catalog: 20 Chapters, 10 Side Quests, 14 Relics, 6 Easter Eggs & 31 Archetypes', () => {
  it('validates all 31 enemy/boss archetypes with valid base fighters, visualRigs, and locked portrait paths', () => {
    expect(ENEMY_ARCHETYPE_IDS).toHaveLength(31);
    expect(ENEMY_ARCHETYPE_CATALOG).toHaveLength(31);

    const fighterSet = new Set<string>(FIGHTER_IDS);
    for (const def of ENEMY_ARCHETYPE_CATALOG) {
      expect(getEnemyArchetype(def.id)).toBe(def);
      expect(fighterSet.has(def.baseFighterId)).toBe(true);
      expect(def.baseHp).toBeGreaterThan(0);
      expect(def.scale).toBeGreaterThan(0.5);
      expect(def.weightMult).toBeGreaterThan(0.5);
      expect(def.name.trim().length).toBeGreaterThan(0);
      expect(def.nameZh.trim().length).toBeGreaterThan(0);
      expect(def.title.trim().length).toBeGreaterThan(0);
      expect(def.titleZh.trim().length).toBeGreaterThan(0);
      expect(def.portraitPath).toMatch(/^\/art\/(bosses|fighters)\/[a-z-]+\.webp$/);
      expect(def.visualRig.contourWidthPx).toBeGreaterThanOrEqual(2.6);
      expect(def.visualRig.contourWidthPx).toBeLessThanOrEqual(3.6);
    }

    // 12 regional/act bosses have 2 phases; archon_null & censor_vellum have 3 phases
    for (const bossId of [
      'warden_crag',
      'brigand_weld',
      'thornveil',
      'mirage_siren',
      'zephyr_aeris',
      'cryovex',
      'dune_sultan',
      'cinder_ignis',
      'glitch_nine',
      'arch_auditor',
      'maelstrom',
      'justiciar_vow',
    ] as const) {
      expect(getEnemyArchetype(bossId).bossPhases).toBe(2);
      expect(getEnemyArchetype(bossId).portraitPath).toMatch(/^\/art\/bosses\/boss-[a-z-]+\.webp$/);
    }
    expect(getEnemyArchetype('archon_null').bossPhases).toBe(3);
    expect(getEnemyArchetype('archon_null').portraitPath).toBe('/art/bosses/boss-archon-null.webp');
    expect(getEnemyArchetype('censor_vellum').bossPhases).toBe(3);
    expect(getEnemyArchetype('censor_vellum').portraitPath).toBe(
      '/art/bosses/boss-censor-vellum.webp',
    );
  });

  it('validates all 20 main chapters, 10 side quests, M0 continuity/boss fixes, Cycle 2 overrides, and StageBeatScripts', () => {
    expect(NG1_MAIN_CHAPTER_IDS).toHaveLength(16);
    expect(ACT5_CHAPTER_IDS).toHaveLength(4);
    expect(MAIN_CHAPTER_IDS).toHaveLength(20);
    expect(NG1_SIDE_QUEST_IDS).toHaveLength(6);
    expect(CYCLE2_SIDE_QUEST_IDS).toHaveLength(4);
    expect(SIDE_QUEST_IDS).toHaveLength(10);
    expect(CAMPAIGN_MISSION_IDS).toHaveLength(30);
    expect(MAIN_CAMPAIGN_CHAPTERS).toHaveLength(20);
    expect(SIDE_QUEST_MISSIONS).toHaveLength(10);
    expect(CAMPAIGN_MISSIONS).toHaveLength(30);
    expect(DEFAULT_CAMPAIGN_MISSION_ID).toBe('ch1_crownhold_keep');
    expect(PVE_ENCOUNTER_KINDS).toHaveLength(7);

    expect(isMainChapterId('ch1_crownhold_keep')).toBe(true);
    expect(isMainChapterId('ch17_shattered_chancellery')).toBe(true);
    expect(isMainChapterId('ch18_six_realm_bridge')).toBe(true);
    expect(isMainChapterId('ch19_twenty_tick_sanctuary')).toBe(true);
    expect(isMainChapterId('ch20_unwritten_dawn')).toBe(true);
    expect(isSideQuestId('sq_monkey_archive')).toBe(true);
    expect(isSideQuestId('sq2_ink_apprentice')).toBe(true);
    expect(isSideQuestId('sq2_twin_crucible')).toBe(true);
    expect(isCampaignMissionId('ch8_astral_colosseum')).toBe(true);
    expect(normalizeCampaignMissionId('bogus')).toBe('ch1_crownhold_keep');

    // M0 boss replacements (zero reused regional bosses)
    expect(getCampaignMission('ch_1b_river_rapids').bossId).toBe('brigand_weld');
    expect(getCampaignMission('ch_2b_goblin_siege').bossId).toBe('brigand_weld');
    expect(getCampaignMission('ch_2c_sunspire_caravan').bossId).toBe('dune_sultan');
    expect(getCampaignMission('sq_caravan_escort').bossId).toBe('dune_sultan');
    expect(getCampaignMission('ch_2d_mirage_citadel').bossId).toBe('mirage_siren');
    expect(getCampaignMission('ch_3b_necromancer_crypt').bossId).toBe('arch_auditor');
    expect(getCampaignMission('ch_4b_obsidian_tribunal').bossId).toBe('justiciar_vow');

    // M0 F1 portrait fixes (incl. 'oracle' where Oracle Monolith speaks)
    expect(getCampaignMission('ch_2c_sunspire_caravan').storyBriefing[0]?.portraitId).toBe(
      'elder_rowan',
    );
    expect(getCampaignMission('sq_caravan_escort').storyBriefing[0]?.portraitId).toBe(
      'peddler_pip',
    );
    expect(getCampaignMission('sq_harbor_automaton').storyBriefing[0]?.portraitId).toBe(
      'smith_gorim',
    );
    expect(
      getCampaignMission('ch4_frostpeak_glacier').waves.some((w) =>
        (w.introDialogue ?? []).some((l) => l.portraitId === 'oracle'),
      ),
    ).toBe(true);
    expect(
      getCampaignMission('ch8_astral_colosseum').waves.some((w) =>
        (w.introDialogue ?? []).some((l) => l.portraitId === 'oracle'),
      ),
    ).toBe(true);

    // Act V allies & bosses
    expect(getCampaignMission('ch17_shattered_chancellery').allyArchetypeId).toBe('justiciar_vow');
    expect(getCampaignMission('ch18_six_realm_bridge').allyArchetypeId).toBe('justiciar_vow');
    expect(getCampaignMission('ch19_twenty_tick_sanctuary').bossId).toBe('censor_vellum');
    expect(getCampaignMission('ch20_unwritten_dawn').bossId).toBe('censor_vellum');

    // Cycle-aware next chapter gating at Ch 16 -> Ch 17
    expect(getNextMainChapterId('ch8_astral_colosseum')).toBeNull();
    expect(getNextMainChapterId('ch8_astral_colosseum', 'chronicle_1')).toBeNull();
    expect(getNextMainChapterId('ch8_astral_colosseum', 'chronicle_2')).toBeNull();
    expect(getNextMainChapterId('ch8_astral_colosseum', 'convergence_act5')).toBe(
      'ch17_shattered_chancellery',
    );
    expect(getNextMainChapterId('ch17_shattered_chancellery', 'convergence_act5')).toBe(
      'ch18_six_realm_bridge',
    );
    expect(getNextMainChapterId('ch20_unwritten_dawn', 'convergence_act5')).toBeNull();

    // Main chapters cover all 12 unique maps, have Cycle 2 overrides (Ch 1..16) & wave introDialogues
    const coveredMaps = new Set<string>();
    const introClipSet = new Set<string>(STORY_INTRO_CLIP_IDS);
    const plantedSeals = new Set<string>();
    const cycle2Flags = new Set<string>();
    const awakenedSet = new Set<string>();

    for (let i = 0; i < MAIN_CAMPAIGN_CHAPTERS.length; i++) {
      const ch = MAIN_CAMPAIGN_CHAPTERS[i]!;
      expect(ch.isSideQuest).toBe(false);
      expect(ch.chapterNumber).toBe(i + 1);
      expect(isMapId(ch.mapId)).toBe(true);
      coveredMaps.add(ch.mapId);
      expect(getEnemyArchetype(ch.bossId)).toBeDefined();
      expect(ch.sideObjective).toBeDefined();
      expect(ch.storyBriefing.length).toBeGreaterThanOrEqual(3);
      expect(ch.storyBriefing.length).toBeLessThanOrEqual(5);
      expect(introClipSet.has(ch.storyBriefing[0]?.audioClipId ?? '')).toBe(true);
      expect(ch.bossIntroDialogue.length).toBeGreaterThanOrEqual(1);
      expect(ch.bossEnrageDialogue.length).toBeGreaterThanOrEqual(1);
      expect(ch.chapterClearDialogue.length).toBeGreaterThanOrEqual(1);
      expect(ch.waves.some((w) => (w.introDialogue?.length ?? 0) > 0)).toBe(true);

      if (i < 16) {
        const expectedNext = i < 15 ? MAIN_CHAPTER_IDS[i + 1] : null;
        expect(ch.nextChapterId).toBe(expectedNext);
        expect(getNextMainChapterId(ch.id as (typeof MAIN_CHAPTER_IDS)[number])).toBe(expectedNext);
        expect(ch.cycle2Override).toBeDefined();
        if (ch.cycle2Override?.grantsSealId) plantedSeals.add(ch.cycle2Override.grantsSealId);
        if (ch.cycle2Override?.grantsBlindSpotFlag) {
          cycle2Flags.add(ch.cycle2Override.grantsBlindSpotFlag);
        }
        for (const fId of ch.cycle2Override?.awakensFighterIds ?? []) awakenedSet.add(fId);
      } else {
        expect(ch.requiredCycle).toBe('convergence_act5');
        const expectedNext = i < 19 ? MAIN_CHAPTER_IDS[i + 1] : null;
        expect(ch.nextChapterId).toBe(expectedNext);
        expect(
          getNextMainChapterId(ch.id as (typeof MAIN_CHAPTER_IDS)[number], 'convergence_act5'),
        ).toBe(expectedNext);
      }
    }
    expect(coveredMaps.size).toBe(12);
    expect(plantedSeals).toEqual(new Set(SOVEREIGN_SEAL_IDS));
    expect(cycle2Flags).toEqual(new Set(BLIND_SPOT_FLAG_IDS));
    expect(awakenedSet).toEqual(
      new Set(['bramble', 'voltbean', 'aubergoliath', 'peachy', 'zestlock', 'gilded']),
    );

    // Ch 16 and Ch 20 have Phase 3 + Awakened Phase 3B + True Ending dialogue
    const ch16 = getCampaignMission('ch8_astral_colosseum');
    expect(ch16.waves).toHaveLength(5);
    expect(ch16.bossPhase3Dialogue?.length).toBeGreaterThanOrEqual(1);
    expect(ch16.awakenedPhase3Dialogue?.length).toBeGreaterThanOrEqual(1);
    expect(ch16.trueEndingDialogue?.length).toBeGreaterThanOrEqual(2);

    const ch20 = getCampaignMission('ch20_unwritten_dawn');
    expect(ch20.bossPhase3Dialogue?.length).toBeGreaterThanOrEqual(1);
    expect(ch20.awakenedPhase3Dialogue?.length).toBeGreaterThanOrEqual(2);
    expect(ch20.trueEndingDialogue?.length).toBeGreaterThanOrEqual(2);

    // 6 NG1 side quests grant legendary relics; 4 Cycle 2 side quests require chronicle_2
    for (const sq of SIDE_QUEST_MISSIONS) {
      expect(sq.isSideQuest).toBe(true);
      expect(sq.chapterNumber).toBe(0);
      expect(sq.waves).toHaveLength(3);
      expect(isMapId(sq.mapId)).toBe(true);
      if (sq.requiredCycle === 'chronicle_2') {
        expect((CYCLE2_SIDE_QUEST_IDS as readonly string[]).includes(sq.id)).toBe(true);
      } else {
        expect(sq.guaranteedRelicId).toBeDefined();
        expect(getCampaignRelic(sq.guaranteedRelicId!).rarity).toBe('legendary');
      }
    }

    // Validate EVERY dialogue line (including wave introDialogue & cycle2Override) against strict schema
    for (const mission of CAMPAIGN_MISSIONS) {
      expect(mission.title.trim().length).toBeGreaterThan(0);
      expect(mission.titleZh.trim().length).toBeGreaterThan(0);
      expect(mission.subtitle.trim().length).toBeGreaterThan(0);
      expect(mission.subtitleZh.trim().length).toBeGreaterThan(0);
      for (const eggId of mission.easterEggIds) {
        expect(getEasterEggDef(eggId)).toBeDefined();
      }
      for (const wave of mission.waves) {
        expect(wave.durationSec).toBeUndefined();
      }
      const c2 = mission.cycle2Override;
      const allDialogueGroups = [
        mission.storyBriefing,
        mission.bossIntroDialogue,
        mission.bossEnrageDialogue,
        mission.bossPhase3Dialogue ?? [],
        mission.awakenedPhase3Dialogue ?? [],
        mission.chapterClearDialogue,
        mission.trueEndingDialogue ?? [],
        ...mission.waves.map((w) => w.introDialogue ?? []),
        c2?.storyBriefing ?? [],
        c2?.bossIntroDialogue ?? [],
        c2?.bossEnrageDialogue ?? [],
        c2?.bossPhase3Dialogue ?? [],
        c2?.awakenedPhase3Dialogue ?? [],
        c2?.chapterClearDialogue ?? [],
        c2?.trueEndingDialogue ?? [],
      ];
      for (const group of allDialogueGroups) {
        for (const line of group) {
          expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
          expect(line.text).not.toMatch(/eight realms|four kingdoms/i);
          expect(line.textZh).not.toMatch(/八大王国|四大王国/);
        }
      }

      // INV-3 Temporal Veil: no past NPC/boss in Cycle 2 speaks a hero's real name
      // (exempt: the 6 heroes themselves, Arena Referee/Chronicler, Oracle Monolith, Archon Null)
      const veilExemptSpeakers = new Set([
        'bramble',
        'voltbean',
        'aubergoliath',
        'peachy',
        'zestlock',
        'gilded',
        'referee',
        'oracle',
        'archon_null',
      ]);
      const realHeroNameRe =
        /\b(Bramble|Volt Bean|Aubergoliath|Peachy|Zestlock|Gilded)\b|莓刃|电光豆|茄巨霸|蜜桃|青柠|镀金锁爵/;
      const cycle2Lines = [
        ...(c2?.storyBriefing ?? []),
        ...(c2?.bossIntroDialogue ?? []),
        ...(c2?.bossEnrageDialogue ?? []),
        ...(c2?.chapterClearDialogue ?? []),
        ...(mission.requiredCycle === 'chronicle_2'
          ? [
              ...mission.storyBriefing,
              ...mission.bossIntroDialogue,
              ...mission.bossEnrageDialogue,
              ...mission.chapterClearDialogue,
              ...mission.waves.flatMap((w) => w.introDialogue ?? []),
            ]
          : []),
      ];
      for (const line of cycle2Lines) {
        if (!veilExemptSpeakers.has(line.portraitId)) {
          expect(line.text).not.toMatch(realHeroNameRe);
          expect(line.textZh).not.toMatch(realHeroNameRe);
        }
      }
    }

    // Validate ALL StageBeatScript cutscenes against strict StageBeatScriptSchema
    expect(ALL_STAGE_BEAT_SCRIPTS.length).toBeGreaterThanOrEqual(20);
    const seenTransforms = new Set<string>();
    for (const script of ALL_STAGE_BEAT_SCRIPTS) {
      expect(StageBeatScriptSchema.safeParse(script).success).toBe(true);
      expect(getStageBeatScriptById(script.id)).toBe(script);
      for (const cue of script.cues) {
        if (cue.stageTransform) seenTransforms.add(cue.stageTransform.kind);
      }
    }
    for (const requiredTransform of [
      'keep_gate_weld',
      'citadel_bridge_sever',
      'glacier_oracle_thaw',
      'worldline_seam_glitch',
      'twenty_tick_freeze',
      'epochal_rewind_field',
    ]) {
      expect(seenTransforms.has(requiredTransform)).toBe(true);
    }
    expect(
      getStageBeatScriptsForMission('ch8_astral_colosseum', 'chronicle_1').some(
        (s) => s.id === 'beat_ch16_c1_epochal_rewind' && s.totalTicks === 450,
      ),
    ).toBe(true);
    expect(
      getStageBeatScriptsForMission('ch8_astral_colosseum', 'chronicle_2').some(
        (s) => s.id === 'beat_ch16_c2_six_seal_fork',
      ),
    ).toBe(true);
    expect(
      getStageBeatScriptsForMission('ch20_unwritten_dawn', 'convergence_act5').some(
        (s) => s.id === 'beat_ch20_one_percent_socratic_clash',
      ),
    ).toBe(true);
  });

  it('validates all 14 squad relics, computeSquadRelicBonuses clamping, and all 6 Easter eggs', () => {
    expect(STANDARD_RELIC_IDS).toHaveLength(8);
    expect(LEGENDARY_RELIC_IDS).toHaveLength(6);
    expect(CAMPAIGN_RELIC_IDS).toHaveLength(14);
    expect(CAMPAIGN_RELICS).toHaveLength(14);

    for (const relic of CAMPAIGN_RELICS) {
      expect(getCampaignRelic(relic.id)).toBe(relic);
      expect(relic.name.trim().length).toBeGreaterThan(0);
      expect(relic.nameZh.trim().length).toBeGreaterThan(0);
      expect(relic.description.trim().length).toBeGreaterThan(0);
      expect(relic.descriptionZh.trim().length).toBeGreaterThan(0);
    }

    // Empty relic list returns neutral bonuses
    const empty = computeSquadRelicBonuses([]);
    expect(empty.extraStocks).toBe(0);
    expect(empty.speedMult).toBe(1);
    expect(empty.damageDealtMult).toBe(1);
    expect(empty.knockbackTakenMult).toBe(1);

    // Stacking ALL 12 relics respects PLAYER_MOD_NUMERIC_CLAMPS invariants
    const allBonuses = computeSquadRelicBonuses(CAMPAIGN_RELIC_IDS);
    expect(allBonuses.extraStocks).toBe(2);
    expect(allBonuses.healOnKoPct).toBe(12);
    expect(allBonuses.weaponBonusUses).toBe(1);
    expect(allBonuses.knockbackTakenMult).toBeGreaterThanOrEqual(
      PLAYER_MOD_NUMERIC_CLAMPS.knockbackTakenMult.global.min,
    );
    expect(allBonuses.damageDealtMult).toBeLessThanOrEqual(2.2);
    expect(allBonuses.speedMult).toBeLessThanOrEqual(1.8);
    expect(allBonuses.jumpMult).toBeLessThanOrEqual(1.6);

    // Duplicate relic IDs are deduplicated safely
    expect(computeSquadRelicBonuses(['relic_titan_heart', 'relic_titan_heart']).extraStocks).toBe(
      1,
    );

    // All 6 Easter eggs have bilingual hints, lore, rewards, and valid map IDs
    expect(EASTER_EGG_IDS).toHaveLength(6);
    expect(EASTER_EGG_CATALOG).toHaveLength(6);
    for (const egg of EASTER_EGG_CATALOG) {
      expect(getEasterEggDef(egg.id)).toBe(egg);
      expect(egg.name.trim().length).toBeGreaterThan(0);
      expect(egg.nameZh.trim().length).toBeGreaterThan(0);
      expect(egg.hint.trim().length).toBeGreaterThan(0);
      expect(egg.hintZh.trim().length).toBeGreaterThan(0);
      expect(egg.lore.trim().length).toBeGreaterThan(0);
      expect(egg.loreZh.trim().length).toBeGreaterThan(0);
      expect(egg.rewardSummary.trim().length).toBeGreaterThan(0);
      expect(egg.rewardSummaryZh.trim().length).toBeGreaterThan(0);
      expect(egg.mapIds.length).toBeGreaterThanOrEqual(1);
      for (const mapId of egg.mapIds) {
        expect(isMapId(mapId)).toBe(true);
      }
    }
  });
});

describe('Audio Paths, Protocol Extensions & Zod .default() Trap Invariant', () => {
  it('validates playable announcer audio paths, 7 BGM tracks, and 8 story intro narrator clips', () => {
    expect(ANNOUNCER_VOICE_IDS).toHaveLength(23);
    for (const id of PLAYABLE_ANNOUNCER_VOICE_IDS) {
      expect(ANNOUNCER_AUDIO_PATHS[id]).toMatch(/^\/audio\/announcer\/[a-z-]+\.mp3$/);
      expect(ANNOUNCER_AUDIO_PATHS_ZH[id]).toMatch(/^\/audio\/announcer\/zh\/[a-z-]+\.mp3$/);
      expect(getAnnouncerAudioPath(id, 'en')).toBe(ANNOUNCER_AUDIO_PATHS[id]);
      expect(getAnnouncerAudioPath(id, 'zh-CN')).toBe(ANNOUNCER_AUDIO_PATHS_ZH[id]);
    }

    expect(BGM_TRACK_IDS).toEqual([
      'lobby',
      'battle',
      'story',
      'boss',
      'overworld',
      'crossroads',
      'boss_final',
    ]);
    expect(BGM_AUDIO_PATHS.story).toBe('/audio/bgm/bgm-story.mp3');
    expect(BGM_AUDIO_PATHS.boss).toBe('/audio/bgm/bgm-boss.mp3');
    expect(BGM_AUDIO_PATHS.overworld).toBe('/audio/bgm/bgm-overworld.mp3');
    expect(BGM_AUDIO_PATHS.crossroads).toBe('/audio/bgm/bgm-crossroads.mp3');
    expect(BGM_AUDIO_PATHS.boss_final).toBe('/audio/bgm/bgm-boss-final.mp3');

    expect(STORY_INTRO_CLIP_IDS).toHaveLength(8);
    for (let ch = 1; ch <= 8; ch++) {
      const clipId = `ch${ch}-intro` as (typeof STORY_INTRO_CLIP_IDS)[number];
      expect(STORY_INTRO_AUDIO_PATHS[clipId]).toBe(`/audio/story/ch${ch}-intro.mp3`);
      expect(STORY_INTRO_AUDIO_PATHS_ZH[clipId]).toBe(`/audio/story/zh/ch${ch}-intro.mp3`);
      expect(getStoryIntroAudioPath(ch, 'en')).toBe(`/audio/story/ch${ch}-intro.mp3`);
      expect(getStoryIntroAudioPath(ch, 'zh-CN')).toBe(`/audio/story/zh/ch${ch}-intro.mp3`);
      expect(getStoryNarrationAudioPath(clipId, 'en')).toBe(`/audio/story/ch${ch}-intro.mp3`);
      expect(getStoryNarrationAudioPath(clipId, 'zh-CN')).toBe(`/audio/story/zh/ch${ch}-intro.mp3`);
    }
  });

  it('CRITICAL: RoomConfigPatchSchema NEVER injects difficulty or campaignMissionId defaults on partial updates', () => {
    const patch = RoomConfigPatchSchema.parse({ stocks: 4 });
    expect(patch).toEqual({ stocks: 4 });
    expect('difficulty' in patch).toBe(false);
    expect('campaignMissionId' in patch).toBe(false);

    // Legacy full RoomConfig without difficulty/campaignMissionId still parses cleanly
    const legacyConfig = {
      totalRounds: 5,
      stocks: 3,
      autoFillBots: true,
      botFillCount: 4,
      chaosBotEnabled: true,
      matchMode: 'standard' as const,
      pureDeckReplay: false,
      deckId: null,
      mapId: 'crownhold_keep' as const,
    };
    expect(RoomConfigSchema.safeParse(legacyConfig).success).toBe(true);

    // DEFAULT_ROOM_CONFIG always populates concrete defaults
    expect(DEFAULT_ROOM_CONFIG.difficulty).toBe('normal');
    expect(DEFAULT_ROOM_CONFIG.campaignMissionId).toBe('ch1_crownhold_keep');

    // CreateRoomRequest accepts optional PvE & difficulty fields
    expect(
      CreateRoomRequestSchema.parse({
        matchMode: 'pve_campaign',
        difficulty: 'hard',
        campaignMissionId: 'ch2_emerald_canopy',
        mapId: 'emerald_canopy',
      }),
    ).toEqual({
      matchMode: 'pve_campaign',
      difficulty: 'hard',
      campaignMissionId: 'ch2_emerald_canopy',
      mapId: 'emerald_canopy',
    });
  });

  it('validates extended modes, phases, awards, all 6 new PvE ClientMessages, and PackedPveStateSchema', () => {
    expect(MATCH_MODES).toEqual([
      'standard',
      'sketch_brawl',
      'deck',
      'pure_deck_replay',
      'pve_campaign',
      'pve_side_quest',
    ]);
    expect(isPveMatchMode('pve_campaign')).toBe(true);
    expect(isPveMatchMode('pve_side_quest')).toBe(true);
    expect(isPveMatchMode('standard')).toBe(false);

    expect(GAME_PHASES).toEqual(
      expect.arrayContaining([
        'WORLD_MAP',
        'PVE_TOWN',
        'PVE_CROSSROADS',
        'STORY_BRIEFING',
        'WAVE_CLEAR',
        'CHAPTER_COMPLETE',
        'CAMPAIGN_VICTORY',
        'CAMPAIGN_DEFEAT',
      ]),
    );
    expect(MATCH_AWARD_IDS).toEqual(
      expect.arrayContaining(['boss_slayer', 'team_savior', 'keeper_of_secrets']),
    );

    const pveClientMessages = [
      { type: 'ADVANCE_STORY' },
      { type: 'SKIP_STORY' },
      { type: 'PICK_RELIC', relicId: 'relic_titan_heart' },
      { type: 'NEXT_CHAPTER' },
      { type: 'NEXT_CHAPTER', missionId: 'sq_sprite_sanctuary' },
      { type: 'RETRY_CHAPTER' },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
        completedSideQuests: ['sq_sprite_sanctuary'],
        discoveredSecrets: ['easter_golden_paw', 'easter_mercy_courier'],
      },
    ] as const;

    for (const msg of pveClientMessages) {
      expect(ClientMessageSchema.safeParse(msg).success).toBe(true);
    }

    // Strict rejection on invalid relicId / extra keys
    expect(
      ClientMessageSchema.safeParse({ type: 'PICK_RELIC', relicId: 'invalid_relic' }).success,
    ).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'ADVANCE_STORY', extraField: true }).success).toBe(
      false,
    );

    const samplePveState = {
      missionId: 'ch8_astral_colosseum' as const,
      isSideQuest: false,
      chapterNumber: 8,
      chapterTitle: 'Coronation at Astral Colosseum',
      chapterTitleZh: '第八章：星穹圣殿的加冕',
      difficulty: 'hard' as const,
      waveIndex: 5,
      totalWaves: 5,
      enemiesRemaining: 1,
      enemiesDefeatedTotal: 22,
      objective: {
        kind: 'boss_battle' as const,
        label: 'Defeat Archon Null',
        labelZh: '击败虚无执政官·努尔',
        progress: 0,
        target: 1,
        focusX: 0,
        focusY: 200,
      },
      sideObjective: {
        id: 'so_ch8_fellowship',
        title: 'Unbroken Fellowship',
        titleZh: '不屈星穹羁绊',
        progress: 1,
        target: 2,
        status: 'completed' as const,
      },
      dialogueLines: [
        {
          speaker: 'Archon Null',
          speakerZh: '虚无执政官·努尔',
          portraitId: 'archon_null',
          text: 'Step onto the Coronation Dais!',
          textZh: '踏上加冕祭台！',
          audioClipId: 'ch8-intro',
        },
      ],
      dialogueIndex: 0,
      storySource: 'fallback' as const,
      activeRelicIds: ['relic_titan_heart', 'relic_astral_aegis'] as const,
      relicChoices: ['relic_crit_edge', 'relic_volt_tempo', 'relic_revive_spark'] as const,
      relicPickedId: null,
      completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'] as const,
      completedSideQuests: ['sq_shadow_mirror'] as const,
      unlockedSideQuestId: null,
      discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'] as const,
      trueEndingUnlocked: true,
      campaignElapsedSec: 1842.5,
      nextMissionId: null,
      oracleProphecy: {
        title: 'Starlight Prophecy',
        titleZh: '星光神谕',
        text: 'The fellowship shall mend the Shattered Crown.',
        textZh: '羁绊小队终将重铸星穹之冠。',
        source: 'gemini' as const,
      },
    };
    expect(PackedPveStateSchema.safeParse(samplePveState).success).toBe(true);

    // PackedPlayerSchema supports up to MAX_PVE_HERO_STOCKS (8) + boss telemetry
    const sampleBoss = {
      id: 'boss_null',
      name: 'Archon Null',
      color: '#312E81',
      isBot: true,
      isHost: false,
      connected: true,
      lifecycle: 'ALIVE' as const,
      x: 0,
      y: 200,
      vx: 0,
      vy: 0,
      aimX: -1,
      aimY: 0,
      radius: 40,
      scale: 1.85,
      dashing: false,
      dashCooldownRatio: 0,
      abilityCooldownRatio: 0,
      fallProgress: 0,
      score: 0,
      badgeEmoji: '👑',
      invertControls: false,
      slippery: false,
      impulseImmune: false,
      fighterId: 'gilded' as const,
      damagePct: 80,
      stocks: MAX_PVE_HERO_STOCKS,
      facing: -1 as const,
      grounded: true,
      jumpsLeft: 1,
      actionState: 'idle' as const,
      actionTick: 0,
      attackDir: null,
      shieldHp: 100,
      hitstunTicks: 0,
      invulnTicks: 0,
      chargeRatio: 0,
      heldItem: null,
      heldItemUses: 0,
      koType: null,
      team: 'enemies' as const,
      role: 'boss' as const,
      enemyKind: 'archon_null' as const,
      hp: 650,
      maxHp: 1200,
      bossPhase: 2,
      bossEnraged: true,
      downedReviveProgress: 0,
    };
    expect(PackedPlayerSchema.safeParse(sampleBoss).success).toBe(true);
    expect(
      PackedPlayerSchema.safeParse({ ...sampleBoss, stocks: MAX_PVE_HERO_STOCKS + 1 }).success,
    ).toBe(false);

    // ServerSnapshot accepts up to MAX_ACTIVE_COMBATANTS (16) and rejects 17
    const mapEntry = getMapCatalogEntry('astral_colosseum');
    const baseSnapshot = {
      tick: 100,
      roundTick: 50,
      phase: 'ROUND_ACTIVE' as const,
      phaseTimeLeftSec: 60,
      round: 1,
      totalRounds: 8,
      arena: {
        mapId: 'astral_colosseum' as const,
        blastZone: mapEntry.blastZone,
        playableBounds: mapEntry.playableBounds,
        worldBounds: mapEntry.worldBounds,
        platforms: [],
        props: [],
        lavaY: null,
        suddenDeath: false,
        radius: 2500,
        baseRadius: 2500,
        minRadius: 480,
        shrinkWarning: false,
        bumpBorder: false,
        gravityX: 0,
        gravityY: 1360,
        frictionMult: 1,
        themeTint: null,
      },
      players: Array.from({ length: MAX_ACTIVE_COMBATANTS }, (_, idx) => ({
        ...sampleBoss,
        id: `c_${idx}`,
      })),
      entities: [],
      zones: [],
      events: [],
      pveState: samplePveState,
    };
    expect(ServerSnapshotSchema.safeParse(baseSnapshot).success).toBe(true);
    expect(
      ServerSnapshotSchema.safeParse({
        ...baseSnapshot,
        players: [...baseSnapshot.players, { ...sampleBoss, id: 'c_overflow' }],
      }).success,
    ).toBe(false);

    // RoomStatePayload still enforces MAX_PLAYERS (6) cap
    const lobbyHero = {
      id: 'h1',
      name: 'Hero',
      color: '#FF595E',
      fighterId: 'bramble' as const,
      isBot: false,
      isHost: true,
      connected: true,
      score: 0,
      lifecycle: 'ALIVE' as const,
    };
    const baseRoomState = {
      roomCode: 'AB12',
      roomId: 'room_pve',
      matchId: 'match_pve',
      phase: 'STORY_BRIEFING' as const,
      phaseTimeLeftSec: 30,
      round: 1,
      totalRounds: 8,
      hostPlayerId: 'h1',
      config: { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_campaign' as const },
      players: Array.from({ length: MAX_PLAYERS }, (_, i) => ({ ...lobbyHero, id: `h_${i}` })),
      activeRules: [],
      wishSlots: [],
      llmStatus: { llmMode: 'fallback_only' as const, hasHostKey: false },
      pveState: samplePveState,
    };
    expect(RoomStatePayloadSchema.safeParse(baseRoomState).success).toBe(true);
    expect(
      RoomStatePayloadSchema.safeParse({
        ...baseRoomState,
        players: [...baseRoomState.players, { ...lobbyHero, id: 'h_overflow' }],
      }).success,
    ).toBe(false);
  });

  it('keeps Act V World Map nodes clear of top-right chrome (y in 0.20..0.28) and uses human quest titles in Challenger unlock copy', () => {
    for (const nodeId of [
      'node_ch17_chancellery',
      'node_ch18_six_bridges',
      'node_ch19_sanctuary',
      'node_ch20_dawn',
    ] as const) {
      const node = getWorldMapNode(nodeId);
      expect(node.y).toBeGreaterThanOrEqual(0.2);
      expect(node.y).toBeLessThanOrEqual(0.28);
    }
    expect(CHALLENGER_UNLOCK_CONDITIONS.glitch_playable.summary).not.toContain('sq2_');
    expect(CHALLENGER_UNLOCK_CONDITIONS.glitch_playable.summary).toContain(
      'Twenty-Tick Countdown Rescue',
    );
    expect(CHALLENGER_UNLOCK_CONDITIONS.vesper_playable.summary).not.toContain('sq2_');
    expect(CHALLENGER_UNLOCK_CONDITIONS.vesper_playable.summary).not.toContain('sketch_brawl');
  });
});
