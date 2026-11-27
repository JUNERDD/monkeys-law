import { describe, expect, it } from 'vitest';
import {
  ANNOUNCE_MAX_LEN,
  AnnounceCommandSchema,
  CAMERA_MODES,
  CameraModeSchema,
  CreateRoomRequestSchema,
  DEFAULT_CAMERA_MODE,
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_ROOM_CONFIG,
  DEFAULT_SIDE_QUEST_ID,
  STAGE_ITEM_STATS,
  WEAPON_BY_ID,
  canonicalizePveRoomConfig,
  isCameraMode,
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
  it('exports CAMERA_MODES, DEFAULT_CAMERA_MODE, CameraModeSchema, and isCameraMode', () => {
    expect(CAMERA_MODES).toEqual(['personal', 'global', 'auto']);
    expect(DEFAULT_CAMERA_MODE).toBe('auto');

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
