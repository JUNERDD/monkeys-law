import { describe, expect, it } from 'vitest';
import {
  ANNOUNCER_AUDIO_PATHS,
  ANNOUNCER_AUDIO_PATHS_ZH,
  ANNOUNCER_VOICE_IDS,
  BGM_AUDIO_PATHS,
  BGM_TRACK_IDS,
  CAMPAIGN_MISSION_IDS,
  CAMPAIGN_MISSIONS,
  CAMPAIGN_RELIC_IDS,
  CAMPAIGN_RELICS,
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
  PLAYER_MOD_NUMERIC_CLAMPS,
  PVE_ENCOUNTER_KINDS,
  PackedPveStateSchema,
  PackedPlayerSchema,
  RoomConfigPatchSchema,
  RoomConfigSchema,
  RoomStatePayloadSchema,
  SIDE_QUEST_IDS,
  SIDE_QUEST_MISSIONS,
  STANDARD_RELIC_IDS,
  STORY_INTRO_AUDIO_PATHS,
  STORY_INTRO_AUDIO_PATHS_ZH,
  STORY_INTRO_CLIP_IDS,
  ServerSnapshotSchema,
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
  getEasterEggDef,
  getEnemyArchetype,
  getMapCatalogEntry,
  getNextMainChapterId,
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

    expect(casual.pve.autoReviveSec).toBe(12);
    expect(normal.pve.autoReviveSec).toBe(22);
    expect(hard.pve.autoReviveSec).toBe(35);
    expect(nightmare.pve.autoReviveSec).toBeNull();
    expect(casual.pve.heroStockDelta).toBe(1);
    expect(nightmare.pve.heroStockDelta).toBe(-1);

    // Co-op HP scaling formulas
    expect(computeScaledBossMaxHp(400, 'normal', 1)).toBe(400);
    expect(computeScaledBossMaxHp(400, 'normal', 4)).toBe(Math.round(400 * (1 + 3 * 0.42)));
    expect(computeScaledBossMaxHp(400, 'nightmare', 6)).toBeGreaterThan(
      computeScaledBossMaxHp(400, 'hard', 6),
    );
    expect(computeScaledEnemyMaxHp(100, 'casual', 1)).toBe(70);
    expect(computeScaledEnemyMaxHp(100, 'normal', 3)).toBe(Math.round(100 * (1 + 2 * 0.18)));
  });
});

describe('Co-op PvE Campaign Catalog: 16 Chapters, 6 Side Quests, 14 Relics, 6 Easter Eggs & 19 Archetypes', () => {
  it('validates all 19 enemy/boss archetypes with valid base fighters and locked portrait paths', () => {
    expect(ENEMY_ARCHETYPE_IDS).toHaveLength(19);
    expect(ENEMY_ARCHETYPE_CATALOG).toHaveLength(19);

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
    }

    // Chapter 1..7 bosses have 2 phases, Chapter 8 archon_null has 3 phases
    for (const bossId of [
      'warden_crag',
      'thornveil',
      'zephyr_aeris',
      'cryovex',
      'cinder_ignis',
      'glitch_nine',
      'maelstrom',
    ] as const) {
      expect(getEnemyArchetype(bossId).bossPhases).toBe(2);
      expect(getEnemyArchetype(bossId).portraitPath).toMatch(/^\/art\/bosses\/boss-[a-z-]+\.webp$/);
    }
    expect(getEnemyArchetype('archon_null').bossPhases).toBe(3);
    expect(getEnemyArchetype('archon_null').portraitPath).toBe('/art/bosses/boss-archon-null.webp');
  });

  it('validates all 16 main chapters and 6 side-quest missions, bilingual dialogue scripts, and cross-references', () => {
    expect(MAIN_CHAPTER_IDS).toHaveLength(16);
    expect(SIDE_QUEST_IDS).toHaveLength(6);
    expect(CAMPAIGN_MISSION_IDS).toHaveLength(22);
    expect(MAIN_CAMPAIGN_CHAPTERS).toHaveLength(16);
    expect(SIDE_QUEST_MISSIONS).toHaveLength(6);
    expect(CAMPAIGN_MISSIONS).toHaveLength(22);
    expect(DEFAULT_CAMPAIGN_MISSION_ID).toBe('ch1_crownhold_keep');
    expect(PVE_ENCOUNTER_KINDS).toHaveLength(7);

    expect(isMainChapterId('ch1_crownhold_keep')).toBe(true);
    expect(isMainChapterId('ch_1b_river_rapids')).toBe(true);
    expect(isMainChapterId('ch_2b_goblin_siege')).toBe(true);
    expect(isMainChapterId('ch_2c_sunspire_caravan')).toBe(true);
    expect(isMainChapterId('ch_2d_mirage_citadel')).toBe(true);
    expect(isMainChapterId('ch_3c_clockwork_docks')).toBe(true);
    expect(isMainChapterId('ch_3b_necromancer_crypt')).toBe(true);
    expect(isMainChapterId('ch_4a_astral_gauntlet')).toBe(true);
    expect(isMainChapterId('ch_4b_obsidian_tribunal')).toBe(true);
    expect(isSideQuestId('sq_monkey_archive')).toBe(true);
    expect(isSideQuestId('sq_caravan_escort')).toBe(true);
    expect(isSideQuestId('sq_harbor_automaton')).toBe(true);
    expect(isCampaignMissionId('ch8_astral_colosseum')).toBe(true);
    expect(normalizeCampaignMissionId('bogus')).toBe('ch1_crownhold_keep');

    // Main chapters cover all 12 unique maps and link sequentially ch1 -> ch16
    const coveredMaps = new Set<string>();
    const introClipSet = new Set<string>(STORY_INTRO_CLIP_IDS);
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

      const expectedNext = i < 15 ? MAIN_CHAPTER_IDS[i + 1] : null;
      expect(ch.nextChapterId).toBe(expectedNext);
      expect(getNextMainChapterId(ch.id as (typeof MAIN_CHAPTER_IDS)[number])).toBe(expectedNext);
    }
    expect(coveredMaps.size).toBe(12);

    // Chapter 8 has 5 waves + Phase 3 + Awakened Phase 3B + True Ending dialogue
    const ch8 = getCampaignMission('ch8_astral_colosseum');
    expect(ch8.waves).toHaveLength(5);
    expect(ch8.bossPhase3Dialogue?.length).toBeGreaterThanOrEqual(1);
    expect(ch8.awakenedPhase3Dialogue?.length).toBeGreaterThanOrEqual(1);
    expect(ch8.trueEndingDialogue?.length).toBeGreaterThanOrEqual(2);

    // All 4 side quests have 3 waves and guaranteed legendary relics
    for (const sq of SIDE_QUEST_MISSIONS) {
      expect(sq.isSideQuest).toBe(true);
      expect(sq.chapterNumber).toBe(0);
      expect(sq.waves).toHaveLength(3);
      expect(sq.guaranteedRelicId).toBeDefined();
      expect(getCampaignRelic(sq.guaranteedRelicId!).rarity).toBe('legendary');
      expect(isMapId(sq.mapId)).toBe(true);
    }

    // Validate EVERY dialogue line in EVERY mission against strict StoryDialogueLineSchema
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
      const allDialogueGroups = [
        mission.storyBriefing,
        mission.bossIntroDialogue,
        mission.bossEnrageDialogue,
        mission.bossPhase3Dialogue ?? [],
        mission.awakenedPhase3Dialogue ?? [],
        mission.chapterClearDialogue,
        mission.trueEndingDialogue ?? [],
      ];
      for (const group of allDialogueGroups) {
        for (const line of group) {
          expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
        }
      }
    }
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
  it('validates all 23 announcer audio paths, 7 BGM tracks, and 8 story intro narrator clips', () => {
    expect(ANNOUNCER_VOICE_IDS).toHaveLength(23);
    for (const id of ANNOUNCER_VOICE_IDS) {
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
});
