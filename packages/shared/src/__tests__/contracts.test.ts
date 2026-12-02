import { describe, expect, it } from 'vitest';
import {
  ACT5_CHAPTER_IDS,
  ALL_TOWN_NPC_IDS,
  ANNOUNCE_MAX_LEN,
  AnnounceCommandSchema,
  BLIND_SPOT_FLAG_IDS,
  BOSS_SILHOUETTE_ARCHETYPES,
  CAMERA_MODES,
  CAMPAIGN_CYCLES,
  CYCLE2_SIDE_QUEST_IDS,
  CameraModeSchema,
  ConservedEpochStateSchema,
  CreateRoomRequestSchema,
  CrossroadsChoiceDefSchema,
  DEFAULT_CAMERA_MODE,
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_PVE_CAMERA_MODE,
  DEFAULT_ROOM_CONFIG,
  DEFAULT_SIDE_QUEST_ID,
  ENEMY_ARCHETYPE_CATALOG,
  ENEMY_ARCHETYPE_IDS,
  ENEMY_VISUAL_TIERS,
  EXPANDED_PVE_TOWN_IDS,
  EnemyVisualRigSpecSchema,
  LOCAL_TOWN_RESIDENT_DEFS,
  LOCAL_TOWN_RESIDENT_IDS,
  MAIN_CHAPTER_IDS,
  NG1_MAIN_CHAPTER_IDS,
  NG1_SIDE_QUEST_IDS,
  PVE_SCROLL_BIOME_IDS,
  PVE_SCROLL_MAX_STAGE_WIDTH,
  PVE_TOWN_IDS,
  SIDE_QUEST_IDS,
  SOVEREIGN_SEAL_DEFS,
  SOVEREIGN_SEAL_IDS,
  STAGE_BEAT_MODES,
  STAGE_ITEM_STATS,
  STAGE_TRANSFORM_KINDS,
  StageBeatScriptSchema,
  TOWN_CYCLE_LAYERS,
  TOWN_INTERACTIVE_PROP_KINDS,
  WEAPON_BY_ID,
  WalkableTownStageDefSchema,
  canonicalizePveRoomConfig,
  createInitialEpochState,
  getEnemyArchetype,
  getLocalTownResidentDef,
  getSovereignSealDef,
  isCameraMode,
  resolveDefaultCameraMode,
  type RoomConfig,
} from '../index.js';

describe('canonicalizePveRoomConfig & CreateRoomRequestSchema (B1 / F12)', () => {
  it('canonicalizes PvE mode, mission, mapId, and difficulty deterministically for initial configs and patches', () => {
    expect(DEFAULT_SIDE_QUEST_ID).toBe('sq_monkey_archive');

    // 1. pve_side_quest without mission -> sq_monkey_archive + neon_arcade
    const sqDefault = canonicalizePveRoomConfig(
      { ...DEFAULT_ROOM_CONFIG, matchMode: 'pve_side_quest' },
      { matchMode: 'pve_side_quest' },
    );
    expect(sqDefault.matchMode).toBe('pve_side_quest');
    expect(sqDefault.campaignMissionId).toBe('sq_monkey_archive');
    expect(sqDefault.mapId).toBe('neon_arcade');
    expect(sqDefault.difficulty).toBe('normal');

    // 2. pve_campaign with mismatched mapId overrides mapId to mission's canonical map
    const mapLocked = canonicalizePveRoomConfig(
      { ...DEFAULT_ROOM_CONFIG },
      {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch2_emerald_canopy',
        mapId: 'magma_foundry',
        difficulty: 'hard',
      },
    );
    expect(mapLocked.matchMode).toBe('pve_campaign');
    expect(mapLocked.campaignMissionId).toBe('ch2_emerald_canopy');
    expect(mapLocked.mapId).toBe('emerald_canopy');
    expect(mapLocked.difficulty).toBe('hard');

    // 3. pve_campaign + side-quest missionId in patch syncs matchMode -> pve_side_quest
    const sqSync = canonicalizePveRoomConfig(
      { ...DEFAULT_ROOM_CONFIG },
      {
        matchMode: 'pve_campaign',
        campaignMissionId: 'sq_forge_trials',
      },
    );
    expect(sqSync.matchMode).toBe('pve_side_quest');
    expect(sqSync.campaignMissionId).toBe('sq_forge_trials');
    expect(sqSync.mapId).toBe('magma_foundry');

    // 4. Switching from side-quest back to pve_campaign without explicit mission resets to ch1
    const backToMain = canonicalizePveRoomConfig(sqSync, { matchMode: 'pve_campaign' });
    expect(backToMain.matchMode).toBe('pve_campaign');
    expect(backToMain.campaignMissionId).toBe(DEFAULT_CAMPAIGN_MISSION_ID);
    expect(backToMain.mapId).toBe('crownhold_keep');

    // 5. Picking a main chapter while in pve_side_quest switches matchMode -> pve_campaign
    const mainFromSq = canonicalizePveRoomConfig(sqSync, {
      campaignMissionId: 'ch3_sky_citadel',
    });
    expect(mainFromSq.matchMode).toBe('pve_campaign');
    expect(mainFromSq.campaignMissionId).toBe('ch3_sky_citadel');
    expect(mainFromSq.mapId).toBe('sky_citadel');

    // 6. Switching from main chapter to pve_side_quest without mission selects default side quest
    const sqFromMain = canonicalizePveRoomConfig(mainFromSq, { matchMode: 'pve_side_quest' });
    expect(sqFromMain.matchMode).toBe('pve_side_quest');
    expect(sqFromMain.campaignMissionId).toBe('sq_monkey_archive');
    expect(sqFromMain.mapId).toBe('neon_arcade');

    // 7. Patching only difficulty while in side-quest preserves mission & map
    const diffPatched = canonicalizePveRoomConfig(sqSync, { difficulty: 'nightmare' });
    expect(diffPatched.matchMode).toBe('pve_side_quest');
    expect(diffPatched.campaignMissionId).toBe('sq_forge_trials');
    expect(diffPatched.mapId).toBe('magma_foundry');
    expect(diffPatched.difficulty).toBe('nightmare');

    // 8. Unpatched canonicalization of pve_campaign with side-quest mission syncs mode
    const unpatchedSq = canonicalizePveRoomConfig({
      ...DEFAULT_ROOM_CONFIG,
      matchMode: 'pve_campaign',
      campaignMissionId: 'sq_shadow_mirror',
      difficulty: undefined,
    });
    expect(unpatchedSq.matchMode).toBe('pve_side_quest');
    expect(unpatchedSq.campaignMissionId).toBe('sq_shadow_mirror');
    expect(unpatchedSq.mapId).toBe('sunken_abyss');
    expect(unpatchedSq.difficulty).toBe('normal');

    // 9. Non-PvE configs normalize legacy mapId without switching mode or injecting omitted fields
    const legacyPvp: RoomConfig = {
      totalRounds: 5,
      stocks: 3,
      autoFillBots: true,
      botFillCount: 4,
      chaosBotEnabled: true,
      matchMode: 'standard',
      pureDeckReplay: false,
      deckId: null,
      mapId: 'crownhold_keep',
    };
    const normalizedPvp = canonicalizePveRoomConfig(legacyPvp, { mapId: 'porcelain_court' });
    expect(normalizedPvp.matchMode).toBe('standard');
    expect(normalizedPvp.mapId).toBe('crownhold_keep');
    expect('difficulty' in normalizedPvp).toBe(false);
    expect('campaignMissionId' in normalizedPvp).toBe(false);
  });

  it('rejects conflicting deckId + PvE matchMode in CreateRoomRequestSchema', () => {
    const campaignConflict = CreateRoomRequestSchema.safeParse({
      deckId: 'deck_abc123',
      matchMode: 'pve_campaign',
    });
    expect(campaignConflict.success).toBe(false);
    if (!campaignConflict.success) {
      expect(campaignConflict.error.issues[0]?.path).toEqual(['deckId']);
    }

    const sideQuestConflict = CreateRoomRequestSchema.safeParse({
      deckId: 'deck_abc123',
      matchMode: 'pve_side_quest',
      campaignMissionId: 'sq_monkey_archive',
    });
    expect(sideQuestConflict.success).toBe(false);
    if (!sideQuestConflict.success) {
      expect(sideQuestConflict.error.issues[0]?.path).toEqual(['deckId']);
    }

    // Valid non-conflicting combinations still parse cleanly
    expect(CreateRoomRequestSchema.safeParse({ deckId: 'deck_abc123' }).success).toBe(true);
    expect(
      CreateRoomRequestSchema.safeParse({ deckId: 'deck_abc123', matchMode: 'deck' }).success,
    ).toBe(true);
    expect(
      CreateRoomRequestSchema.safeParse({ deckId: 'deck_abc123', matchMode: 'pure_deck_replay' })
        .success,
    ).toBe(true);
    expect(
      CreateRoomRequestSchema.safeParse({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
      }).success,
    ).toBe(true);
    expect(CreateRoomRequestSchema.safeParse({ matchMode: 'pve_side_quest' }).success).toBe(true);
  });
});

describe('Canonical CameraMode Contract (F32)', () => {
  it('exports CAMERA_MODES, DEFAULT_CAMERA_MODE, DEFAULT_PVE_CAMERA_MODE, resolveDefaultCameraMode, CameraModeSchema, and isCameraMode', () => {
    expect(CAMERA_MODES).toEqual(['personal', 'global', 'auto']);
    expect(DEFAULT_CAMERA_MODE).toBe('personal');
    expect(DEFAULT_PVE_CAMERA_MODE).toBe('auto');
    expect(resolveDefaultCameraMode(false)).toBe('personal');
    expect(resolveDefaultCameraMode(true)).toBe('auto');

    for (const mode of CAMERA_MODES) {
      expect(CameraModeSchema.safeParse(mode).success).toBe(true);
      expect(isCameraMode(mode)).toBe(true);
    }

    expect(CameraModeSchema.safeParse('cinematic').success).toBe(false);
    expect(isCameraMode('cinematic')).toBe(false);
    expect(isCameraMode('')).toBe(false);
    expect(isCameraMode(null)).toBe(false);
    expect(isCameraMode(42)).toBe(false);
  });
});

describe('AnnounceCommandSchema Alignment with Sandbox Envelope (F35)', () => {
  it('accepts lenient string lengths truncated downstream while enforcing strict keys and tone', () => {
    expect(AnnounceCommandSchema.safeParse({ type: 'announce', text: 'Fight!' }).success).toBe(
      true,
    );
    expect(
      AnnounceCommandSchema.safeParse({
        type: 'announce',
        text: 'X'.repeat(ANNOUNCE_MAX_LEN + 64),
        tone: 'hype',
        textZh: '中'.repeat(ANNOUNCE_MAX_LEN + 16),
      }).success,
    ).toBe(true);
    expect(AnnounceCommandSchema.safeParse({ type: 'announce', text: '' }).success).toBe(true);

    // Rejects invalid types, invalid tone, and extra keys
    expect(AnnounceCommandSchema.safeParse({ type: 'announce', text: 123 }).success).toBe(false);
    expect(
      AnnounceCommandSchema.safeParse({ type: 'announce', text: 'Hi', tone: 'scream' }).success,
    ).toBe(false);
    expect(
      AnnounceCommandSchema.safeParse({ type: 'announce', text: 'Hi', textZh: 12345 }).success,
    ).toBe(false);
    expect(
      AnnounceCommandSchema.safeParse({ type: 'announce', text: 'Hi', extra: true }).success,
    ).toBe(false);
  });
});

describe('Derived STAGE_ITEM_STATS Parity with WEAPON_CATALOG (F13)', () => {
  it('preserves exact combat values including distinct bomb toss-vs-use speeds', () => {
    // Bomb generic weapon throw vs bomb attack use stay distinct and exact
    expect(WEAPON_BY_ID.bomb.throwSpeed).toBe(760);
    expect(STAGE_ITEM_STATS.bomb).toEqual({
      uses: 1,
      damage: 24,
      baseKb: 480,
      kbScaling: 560,
      throwSpeed: 640,
      fuseSec: 2.0,
      blastRadius: 115,
      color: '#1F2937',
      emoji: '💣',
      ttlSec: 16,
    });

    expect(STAGE_ITEM_STATS.hammer).toEqual({
      uses: 3,
      damage: 22,
      baseKb: 520,
      kbScaling: 620,
      range: 78,
      radius: 34,
      color: '#D97706',
      emoji: '🔨',
      ttlSec: 16,
    });

    expect(STAGE_ITEM_STATS.peach_heal).toEqual({
      uses: 1,
      healPct: 35,
      color: '#FB7185',
      emoji: '🍑',
      ttlSec: 14,
    });

    expect(STAGE_ITEM_STATS.star_orb).toEqual({
      uses: 1,
      durationSec: 5.0,
      speedMult: 1.35,
      superArmor: true,
      color: '#FACC15',
      emoji: '⭐',
      ttlSec: 14,
    });

    expect(STAGE_ITEM_STATS.slime_blaster).toEqual({
      uses: 5,
      damage: 9,
      baseKb: 220,
      kbScaling: 260,
      projectileSpeed: 760,
      fireCooldownSec: 0.18,
      color: '#84CC16',
      emoji: '🔫',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.spring_mine).toEqual({
      uses: 1,
      damage: 12,
      baseKb: 540,
      kbScaling: 420,
      triggerRadius: 36,
      armedDelaySec: 0.35,
      mineTtlSec: 14,
      color: '#06B6D4',
      emoji: '🌀',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.katana).toEqual({
      uses: 6,
      damage: 12,
      baseKb: 240,
      kbScaling: 280,
      range: 84,
      radius: 30,
      dashVx: 360,
      color: '#38BDF8',
      emoji: '⚔️',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.greatsword).toEqual({
      uses: 3,
      damage: 26,
      baseKb: 580,
      kbScaling: 660,
      range: 98,
      radius: 40,
      shieldBreakMult: 2.2,
      color: '#DC2626',
      emoji: '🗡️',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.railgun).toEqual({
      uses: 2,
      damage: 25,
      baseKb: 560,
      kbScaling: 520,
      beamWidth: 820,
      beamHeight: 36,
      telegraphTicks: 8,
      beamTtlSec: 0.45,
      color: '#6366F1',
      emoji: '⚡',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.frost_staff).toEqual({
      uses: 4,
      damage: 11,
      baseKb: 240,
      kbScaling: 250,
      projectileSpeed: 700,
      chillDurationSec: 2.2,
      chillSpeedMult: 0.55,
      color: '#0EA5E9',
      emoji: '❄️',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.boomerang).toEqual({
      uses: 4,
      damage: 11,
      baseKb: 260,
      kbScaling: 260,
      projectileSpeed: 680,
      outboundSec: 0.62,
      color: '#F59E0B',
      emoji: '🪃',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.lightning_rod).toEqual({
      uses: 3,
      damage: 19,
      baseKb: 460,
      kbScaling: 440,
      strikeOffsetX: 170,
      telegraphSec: 0.45,
      columnWidth: 72,
      columnHeight: 860,
      color: '#EAB308',
      emoji: '🌩️',
      ttlSec: 18,
    });

    expect(STAGE_ITEM_STATS.ult_core).toEqual({
      uses: 1,
      ultChargeGain: 45,
      color: '#A855F7',
      emoji: '💠',
      ttlSec: 15,
    });
  });
});

describe('Two-Cycle Lore Schemas: Epoch, StageBeat, Walkable Towns, 3-Tier Rigs & 31 Enemies', () => {
  it('validates epochTypes: 3 cycles, 6 sovereign seals, 8 blind-spot flags, and createInitialEpochState', () => {
    expect(CAMPAIGN_CYCLES).toEqual(['chronicle_1', 'chronicle_2', 'convergence_act5']);
    expect(SOVEREIGN_SEAL_IDS).toHaveLength(6);
    expect(BLIND_SPOT_FLAG_IDS).toHaveLength(8);
    expect(SOVEREIGN_SEAL_DEFS).toHaveLength(6);

    const realms = new Set<string>();
    for (const seal of SOVEREIGN_SEAL_DEFS) {
      expect(getSovereignSealDef(seal.id)).toBe(seal);
      expect(seal.name.trim().length).toBeGreaterThan(0);
      expect(seal.nameZh.trim().length).toBeGreaterThan(0);
      expect(seal.description.trim().length).toBeGreaterThan(0);
      expect(seal.descriptionZh.trim().length).toBeGreaterThan(0);
      realms.add(seal.realmId);
    }
    expect(realms.size).toBe(6);

    const initial = createInitialEpochState();
    expect(ConservedEpochStateSchema.safeParse(initial).success).toBe(true);
    expect(initial.cycle).toBe('chronicle_1');
    expect(initial.rewindCount).toBe(0);
    expect(initial.chronometerMainspringSnapped).toBe(false);
    expect(Object.keys(initial.realmVeilIntegrity)).toHaveLength(6);
  });

  it('validates StageBeatScriptSchema, WalkableTownStageDefSchema, CrossroadsChoiceDefSchema & scroll expansion', () => {
    expect(STAGE_BEAT_MODES).toEqual([
      'non_blocking_overlay',
      'playable_setpiece',
      'micro_cutscene',
    ]);
    expect(STAGE_TRANSFORM_KINDS).toHaveLength(8);

    const validBeat = {
      id: 'ch16_rewind_setpiece',
      trigger: 'boss_clear',
      cycleCondition: 'cycle1_only',
      mode: 'playable_setpiece',
      totalTicks: 450,
      skippable: true,
      cues: [
        {
          atTick: 0,
          camera: { op: 'zoom', scale: 1.15, durationTicks: 45 },
          stageTransform: { kind: 'epochal_rewind_field', originX: 600, durationTicks: 450 },
          balloon: {
            speakerActorId: 'gilded',
            line: {
              speaker: 'Gilded',
              speakerZh: '镀金锁爵',
              portraitId: 'gilded',
              text: 'Hold tight—winding the brass chronometer back seven days!',
              textZh: '抓稳了——把黄铜时计拨回七天前！',
            },
            style: 'awakening_shout',
            holdTicks: 120,
          },
        },
      ],
    };
    expect(StageBeatScriptSchema.safeParse(validBeat).success).toBe(true);
    expect(StageBeatScriptSchema.safeParse({ ...validBeat, extra: true }).success).toBe(false);

    expect(PVE_TOWN_IDS).toHaveLength(6);
    expect(EXPANDED_PVE_TOWN_IDS).toEqual(PVE_TOWN_IDS);
    expect(LOCAL_TOWN_RESIDENT_IDS).toHaveLength(6);
    expect(ALL_TOWN_NPC_IDS).toHaveLength(12);
    expect(TOWN_CYCLE_LAYERS).toEqual(['cycle1_veiled', 'cycle2_crisis', 'act5_convergence']);
    expect(TOWN_INTERACTIVE_PROP_KINDS).toHaveLength(11);

    for (const resident of LOCAL_TOWN_RESIDENT_DEFS) {
      expect(getLocalTownResidentDef(resident.id)).toBe(resident);
      expect(resident.portraitPath).toBe(`/art/story/${resident.id.replaceAll('_', '-')}.webp`);
      expect(resident.nameZh.trim().length).toBeGreaterThan(0);
      expect(resident.roleZh.trim().length).toBeGreaterThan(0);
      expect(resident.barkCycle1Zh.trim().length).toBeGreaterThan(0);
      expect(resident.barkCycle2Zh.trim().length).toBeGreaterThan(0);
    }

    const validTownStage = {
      townId: 'town_starlight_cloister',
      kingdomId: 'astralrealm',
      stageWidth: 4400,
      gravityMult: 0.88,
      minZ: -55,
      maxZ: 75,
      groundY: 220,
      caravanDockX: 280,
      spawnX: 460,
      ambientAudioKey: 'bgm_starlight_cloister',
      cutaways: [
        {
          id: 'cut_refectory',
          x: 680,
          y: 40,
          width: 420,
          height: 180,
          facadeStyle: 'astral_refectory',
        },
      ],
      zones: [
        { id: 'z_dock', minX: 0, maxX: 1100, name: 'Mist Lift Dock', nameZh: '水雾升降港' },
        { id: 'z_altar', minX: 1100, maxX: 2400, name: 'Verdict Altar', nameZh: '终裁编年祭坛' },
        { id: 'z_gate', minX: 2400, maxX: 4400, name: 'Six-Realm Gate', nameZh: '六界总星门' },
      ],
      props: [
        {
          propId: 'p_anvil',
          kind: 'anvil',
          x: 2800,
          z: 0,
          elevationTier: 1,
          interactRadius: 96,
          serviceKind: 'armory',
          label: 'Astral Anvil',
          labelZh: '圣铸星辉铁砧',
        },
        {
          propId: 'p_cauldron',
          kind: 'cauldron',
          x: 840,
          z: -10,
          elevationTier: 1,
          interactRadius: 96,
          serviceKind: 'inn',
          label: 'Starlight Kettle',
          labelZh: '星光茶灶',
        },
        {
          propId: 'p_alcove',
          kind: 'secret_alcove',
          x: 1850,
          z: -20,
          elevationTier: 1,
          interactRadius: 88,
          serviceKind: 'epoch_shrine',
          label: 'Dormant Seal Alcove',
          labelZh: '休眠秘印圣龛',
          cycleMask: ['cycle2_crisis', 'act5_convergence'],
        },
        {
          propId: 'p_gate',
          kind: 'rift_gate',
          x: 4160,
          z: 0,
          elevationTier: 1,
          interactRadius: 120,
          serviceKind: 'pvp_crucible',
          label: 'Eternal Crucible Gate',
          labelZh: '永恒裂隙星门',
        },
      ],
      npcSchedules: [
        {
          npcId: 'elder_rowan',
          homeX: 1700,
          homeZ: 0,
          patrolWaypoints: [
            [1640, 0],
            [1760, 0],
          ],
          idlePose: 'reading',
          ambientBarkCycle1: 'Before Null hoarded the shards, all six realms traded freely.',
          ambientBarkCycle1Zh: '努尔夺走碎片前，六界曾自由通商。',
          ambientBarkCycle2: 'Take my Counter-Quill before Vellum signs the blank Crown.',
          ambientBarkCycle2Zh: '收下破封反笔，在维勒姆替空白圣冠落笔前阻止他。',
        },
        {
          npcId: 'smith_gorim',
          homeX: 2860,
          homeZ: 10,
          patrolWaypoints: [],
          idlePose: 'hammering',
          ambientBarkCycle1: 'Step up to the astral anvil!',
          ambientBarkCycle1Zh: '上圣铸铁砧敲一锤吧！',
          ambientBarkCycle2: 'Let us temper steel that cannot be redacted.',
          ambientBarkCycle2Zh: '咱们锻造连伪律都抹不掉的神兵。',
        },
        {
          npcId: 'innkeeper_mira',
          homeX: 880,
          homeZ: -8,
          patrolWaypoints: [],
          idlePose: 'stirring',
          ambientBarkCycle1: 'Warm oolong and stew before the tribunal!',
          ambientBarkCycle1Zh: '进圣庭前先喝碗热汤！',
          ambientBarkCycle2: 'Our brass lanterns keep every memory awake.',
          ambientBarkCycle2Zh: '黄铜提灯守着我们清醒的记忆。',
        },
        {
          npcId: 'npc_cloister_vesper',
          homeX: 1380,
          homeZ: 5,
          patrolWaypoints: [[1440, 5]],
          idlePose: 'lantern_chant',
          ambientBarkCycle1: 'Rowan taught me to sketch stairs from wall-ink.',
          ambientBarkCycle1Zh: '罗文老师教我从墙面剥取灵墨画阶梯。',
          ambientBarkCycle2: 'Let us cross out Vellum’s red ink together!',
          ambientBarkCycle2Zh: '咱们一起亲手划掉维勒姆的红墨！',
        },
      ],
      cycleVariants: {
        cycle1_veiled: {
          layer: 'cycle1_veiled',
          skyPaletteId: 'astral_veiled',
          lightingTintHex: '#A855F7',
          lanternBrightness: 0.9,
          bannerMood: 'festive_veil',
          extraPropIds: [],
        },
        cycle2_crisis: {
          layer: 'cycle2_crisis',
          skyPaletteId: 'astral_conjunction',
          lightingTintHex: '#6366F1',
          lanternBrightness: 0.75,
          bannerMood: 'tense_evacuation',
          extraPropIds: ['p_alcove'],
        },
        act5_convergence: {
          layer: 'act5_convergence',
          skyPaletteId: 'astral_dawn',
          lightingTintHex: '#FACC15',
          lanternBrightness: 1.35,
          bannerMood: 'astral_dawn',
          extraPropIds: ['p_alcove'],
        },
      },
    };
    expect(WalkableTownStageDefSchema.safeParse(validTownStage).success).toBe(true);

    expect(
      CrossroadsChoiceDefSchema.safeParse({
        id: 'paradox_seal',
        label: 'Plant Dormant Seal',
        labelZh: '埋设休眠真印',
        description: 'Hide sovereign proof inside the observational blind spot.',
        descriptionZh: '将主权铁证藏入观测盲区。',
        tone: 'paradox_insight',
        requiresCycle2Insight: 'archived_oracle_true_coords',
        grantsSealId: 'seal_highpeaks_bridge_oath',
        grantsBlindSpotFlag: 'unmasked_vellum_wax_seal',
      }).success,
    ).toBe(true);

    expect(NG1_MAIN_CHAPTER_IDS).toHaveLength(16);
    expect(ACT5_CHAPTER_IDS).toHaveLength(4);
    expect(MAIN_CHAPTER_IDS).toHaveLength(20);
    expect(NG1_SIDE_QUEST_IDS).toHaveLength(6);
    expect(CYCLE2_SIDE_QUEST_IDS).toHaveLength(4);
    expect(SIDE_QUEST_IDS).toHaveLength(10);
    expect(PVE_SCROLL_BIOME_IDS).toContain('six_bridges');
    expect(PVE_SCROLL_MAX_STAGE_WIDTH).toBe(16000);
  });

  it('validates all 31 enemy/boss archetypes, 14 bespoke boss silhouettes, and 2.6-3.6px cel contour rigs', () => {
    expect(ENEMY_VISUAL_TIERS).toEqual(['minion_compact', 'elite_asymmetric', 'boss_bespoke_rig']);
    expect(BOSS_SILHOUETTE_ARCHETYPES).toHaveLength(14);
    expect(ENEMY_ARCHETYPE_IDS).toHaveLength(31);
    expect(ENEMY_ARCHETYPE_CATALOG).toHaveLength(31);

    const bossSilhouettesSeen = new Set<string>();
    const validBossSilhouettes = new Set<string>(BOSS_SILHOUETTE_ARCHETYPES);

    for (const def of ENEMY_ARCHETYPE_CATALOG) {
      expect(getEnemyArchetype(def.id)).toBe(def);
      expect(EnemyVisualRigSpecSchema.safeParse(def.visualRig).success).toBe(true);
      expect(def.visualRig.contourWidthPx).toBeGreaterThanOrEqual(2.6);
      expect(def.visualRig.contourWidthPx).toBeLessThanOrEqual(3.6);
      expect(def.portraitPath).toMatch(/^\/art\/(bosses|fighters)\/[a-z-]+\.webp$/);
      expect(def.nameZh.trim().length).toBeGreaterThan(0);
      expect(def.titleZh.trim().length).toBeGreaterThan(0);

      if (def.defaultRole === 'boss') {
        expect(def.visualRig.tier).toBe('boss_bespoke_rig');
        expect(validBossSilhouettes.has(def.visualRig.silhouetteId)).toBe(true);
        bossSilhouettesSeen.add(def.visualRig.silhouetteId);
      }
    }

    expect(bossSilhouettesSeen.size).toBe(14);
    expect(getEnemyArchetype('censor_vellum').bossPhases).toBe(3);
    expect(getEnemyArchetype('censor_vellum').portraitPath).toBe(
      '/art/bosses/boss-censor-vellum.webp',
    );
    expect(getEnemyArchetype('archon_null').bossPhases).toBe(3);
  });
});
