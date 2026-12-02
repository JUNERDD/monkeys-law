import { describe, expect, it } from 'vitest';
import {
  ANNOUNCER_VOICE_IDS,
  ARMOR_MAX_CAP_HP,
  AbortMatchMessageSchema,
  AddUltimateChargeCommandSchema,
  AnnounceCommandSchema,
  BLAST_ZONE_DEFAULT,
  BlastZoneSchema,
  COLLAPSE_OVERTIME_CLOSEOUT_SEC,
  ClientMessageSchema,
  CreateDeckRequestSchema,
  CreateDeckResponseSchema,
  CreateRoomRequestSchema,
  DEFAULT_MAP_ID,
  DEFAULT_ROOM_CONFIG,
  DeckPreviewSchema,
  GiveWeaponCommandSchema,
  HostLlmConfigRequestSchema,
  InputFrameMessageSchema,
  LEGACY_MAP_ID_ALIASES,
  LlmStatusSummarySchema,
  LobbyPlayerSchema,
  MAP_CATALOG,
  MAP_COLLAPSE_PATTERNS,
  MAP_IDS,
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  MapCollapsePatternSchema,
  PLAYER_ACTION_STATES,
  PLATFORM_KINDS,
  PLATFORM_MATERIALS,
  PROP_STATES,
  PackedArenaSchema,
  PackedEntitySchema,
  PackedPlatformSchema,
  PackedPlayerSchema,
  PackedPropSchema,
  PackedZoneSchema,
  RoomConfigPatchSchema,
  RuleCardMetaSchema,
  RuleDeckSnapshotSchema,
  RuleEvictedMessageSchema,
  SensoryEventSchema,
  ServerMessageSchema,
  ServerSnapshotSchema,
  createInitialEpochState,
  getMapCatalogEntry,
  isFastValidInputMessage,
  isMapId,
  normalizeMapId,
  toDeckPreview,
  toSafeLlmStatusSummary,
  type AbortMatchMessage,
  type LlmStatusSummary,
  type ModApi,
  type ModCommand,
  type ModHooks,
  type RuleCardMeta,
  type RuleDeckSnapshot,
  type WorldView,
} from '../index.js';

const sampleCardMeta: RuleCardMeta = {
  id: 'mod_banana_1',
  title: 'Banana Panic',
  monkeyPawNote: 'Everyone slips equally — even the one who wished for it.',
  category: 'hazard',
  iconEmoji: '🍌',
  fairnessMode: 'symmetric',
  authorName: 'Alice',
  authorId: 'p1',
  wishText: 'Spawn slippery banana peels everywhere',
  origin: 'compiled',
};

const sampleSnapshot: RuleDeckSnapshot = {
  schemaVersion: 1,
  deckId: 'va_7k3m9p',
  createdAt: '2026-11-25T12:00:00.000Z',
  title: 'Chaos Night',
  rules: [
    {
      meta: sampleCardMeta,
      code: 'exports.onRoundStart = function(world, api) { api.playSfx("slip"); };',
    },
  ],
};

const samplePlatform = {
  id: 'main_deck',
  x: 0,
  y: 160,
  w: 1680,
  h: 48,
  kind: 'solid' as const,
  passThrough: false,
  vx: 0,
  vy: 0,
  state: 'intact' as const,
  material: 'stone' as const,
  styleTag: 'deck',
};

const sampleProp = {
  id: 'prop_barrel_1',
  kind: 'barrel' as const,
  x: -740,
  y: 112,
  vx: 0,
  vy: 0,
  w: 40,
  h: 48,
  hp: 18,
  maxHp: 18,
  state: 'intact' as const,
};

const samplePackedPlayer = {
  id: 'p1',
  name: 'Alice',
  color: '#FF595E',
  isBot: false,
  isHost: true,
  connected: true,
  lifecycle: 'ALIVE' as const,
  x: 0,
  y: 110,
  vx: 10,
  vy: -5,
  aimX: 1,
  aimY: 0,
  radius: 22,
  scale: 1,
  dashing: false,
  dashCooldownRatio: 0,
  abilityCooldownRatio: 0,
  fallProgress: 0,
  score: 0,
  badgeEmoji: '👑',
  invertControls: false,
  slippery: false,
  impulseImmune: false,
  fighterId: 'bramble' as const,
  damagePct: 42.5,
  stocks: 3,
  facing: 1 as const,
  grounded: true,
  jumpsLeft: 1,
  actionState: 'idle' as const,
  actionTick: 0,
  attackDir: null,
  shieldHp: 100,
  hitstunTicks: 0,
  invulnTicks: 0,
  chargeRatio: 0,
  heldItem: 'hammer' as const,
  heldItemUses: 3,
  koType: null,
};

describe('SensoryEventSchema (Arena SFX, Voice & FX)', () => {
  it('validates all 7 sensory event kinds including Arena SFX, announcer voice, and new FX presets', () => {
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'boing', vol: 0.8 })).toEqual({
      k: 'sfx',
      id: 'boing',
      vol: 0.8,
    });
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'meteor_spike', pitch: 1.1 })).toEqual({
      k: 'sfx',
      id: 'meteor_spike',
      pitch: 1.1,
    });
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'parry_clang' })).toBeTruthy();
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'star_ko_ding' })).toBeTruthy();
    expect(
      SensoryEventSchema.parse({ k: 'sfx', id: 'stone_shatter', x: -1900, y: 400 }),
    ).toBeTruthy();
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'barrel_ignite' })).toBeTruthy();
    expect(SensoryEventSchema.parse({ k: 'sfx', id: 'crystal_shatter' })).toBeTruthy();

    for (const voiceId of ANNOUNCER_VOICE_IDS) {
      expect(SensoryEventSchema.safeParse({ k: 'voice', id: voiceId, vol: 0.9 }).success).toBe(
        true,
      );
    }

    expect(
      SensoryEventSchema.parse({ k: 'fx', preset: 'ko_beam', x: -2050, y: 0, count: 20 }),
    ).toBeTruthy();
    expect(
      SensoryEventSchema.parse({ k: 'fx', preset: 'debris_stone', x: 1450, y: -320, count: 14 }),
    ).toBeTruthy();
    expect(
      SensoryEventSchema.parse({ k: 'fx', preset: 'debris_glass', x: -1200, y: 120, count: 12 }),
    ).toBeTruthy();
    expect(
      SensoryEventSchema.parse({ k: 'fx', preset: 'slash', x: 10, y: -20, count: 8 }),
    ).toBeTruthy();
    expect(SensoryEventSchema.parse({ k: 'shake', intensity: 0.7, ms: 250 })).toBeTruthy();
    expect(SensoryEventSchema.parse({ k: 'hitstop', ms: 85 })).toBeTruthy();
    expect(
      SensoryEventSchema.parse({
        k: 'announce',
        text: 'DOUBLE KO!',
        tone: 'ko',
        icon: '💥',
        voiceId: 'announce_double_ko',
      }),
    ).toBeTruthy();
    expect(
      SensoryEventSchema.parse({ k: 'float', text: '+1 KO', x: 0, y: 0, color: '#FFCA3A' }),
    ).toBeTruthy();

    expect(SensoryEventSchema.safeParse({ k: 'shake', intensity: 1.5, ms: 250 }).success).toBe(
      false,
    );
    expect(SensoryEventSchema.safeParse({ k: 'hitstop', ms: 120 }).success).toBe(false);
    expect(
      SensoryEventSchema.safeParse({ k: 'fx', preset: 'confetti', x: 0, y: 0, count: 99 }).success,
    ).toBe(false);
  });
});

describe('ClientMessageSchema & ServerMessageSchema', () => {
  it('accepts every valid Arena ClientMessage variant including SELECT_FIGHTER and platform-fighter INPUT', () => {
    const messages = [
      {
        type: 'JOIN_ROOM',
        playerName: 'Alice',
        roomCode: 'AB12',
        reconnectToken: 'tok_abc123',
        deckId: 'va_7k3m9p',
        fighterId: 'peachy',
      },
      {
        type: 'SELECT_FIGHTER',
        fighterId: 'aubergoliath',
      },
      {
        type: 'INPUT',
        seq: 42,
        moveX: 1,
        moveY: -1,
        jump: true,
        attack: false,
        special: true,
        shield: false,
        aimX: 1,
        aimY: 0,
      },
      {
        type: 'INPUT',
        seq: 43,
        moveX: 0,
        moveY: 1,
        jump: false,
        attack: true,
        special: false,
        shield: false,
      },
      {
        type: 'UPDATE_ROOM_CONFIG',
        patch: { totalRounds: 5, stocks: 3, chaosBotEnabled: true, mapId: 'sky_citadel' },
      },
      { type: 'START_MATCH' },
      { type: 'SUBMIT_WISH', text: 'Make everyone giant bouncy balls', wishEpoch: 'm1:1' },
      { type: 'VOTE_EVICT', ruleId: 'mod_banana_1' },
      { type: 'VIBE_REACT', emoji: '🔥' },
      { type: 'PLAY_AGAIN', mode: 'replay' },
      { type: 'LEAVE_ROOM' },
      { type: 'ABORT_MATCH' },
      { type: 'PING', clientTimeMs: 1732500000000 },
      { type: 'SELECT_FIGHTER', fighterId: 'vesper_playable' },
      { type: 'SKIP_STAGE_CUTSCENE', scriptId: 'act1_ch1_gate_weld' },
      { type: 'INTERACT_TOWN_PROP', propId: 'prop_town_anvil' },
      { type: 'TOWN_MOVE_INTENT', targetX: 1420, targetZ: 12 },
      { type: 'TOWN_TALK_NPC', npcId: 'npc_cloister_vesper' },
      {
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: ['ch1_crownhold_keep', 'ch20_unwritten_dawn'],
        completedSideQuests: ['sq2_ink_apprentice'],
        discoveredSecrets: ['easter_golden_paw'],
        schemaVersion: 4,
        unlockedNodeIds: Array.from({ length: 64 }, (_, i) => `node_${i}`),
        completedNodeIds: ['node_ch1_keep'],
        talkedNpcIds: ['elder_rowan', 'npc_oakhaven_maren'],
        epochState: { ...createInitialEpochState(), sketchBrawlMatches: 3 },
        profileId: 'prof_abc12345_XYZ9',
      },
    ] as const;

    for (const msg of messages) {
      expect(ClientMessageSchema.safeParse(msg).success).toBe(true);
    }

    const abortMsg: AbortMatchMessage = AbortMatchMessageSchema.parse({ type: 'ABORT_MATCH' });
    expect(abortMsg).toEqual({ type: 'ABORT_MATCH' });
    expect(AbortMatchMessageSchema.safeParse({ type: 'ABORT_MATCH', extra: true }).success).toBe(
      false,
    );
    expect(
      ClientMessageSchema.safeParse({
        type: 'SYNC_CAMPAIGN_PROGRESS',
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        profileId: '../bad/id',
      }).success,
    ).toBe(false);
    expect(
      ClientMessageSchema.safeParse({ type: 'ABORT_MATCH', reason: 'unexpected' }).success,
    ).toBe(false);
    expect(typeof isFastValidInputMessage).toBe('function');

    // Rejects NaN input, legacy dash/ability fields without new controls, invalid fighterId, or XSS emoji
    expect(
      InputFrameMessageSchema.safeParse({
        type: 'INPUT',
        seq: 1,
        moveX: Number.NaN,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }).success,
    ).toBe(false);
    expect(
      ClientMessageSchema.safeParse({
        type: 'SELECT_FIGHTER',
        fighterId: 'invalid_fighter',
      }).success,
    ).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'VIBE_REACT', emoji: '<script>' }).success).toBe(
      false,
    );
  });

  it('accepts every valid ServerMessage variant with Arena PackedPlayer and PackedArena', () => {
    const llmStatus: LlmStatusSummary = {
      llmMode: 'platform_free',
      hasHostKey: false,
      platformRemainingToday: 24,
    };

    const lobbyPlayer = {
      id: 'p1',
      name: 'Alice',
      color: '#FF595E',
      fighterId: 'bramble' as const,
      isBot: false,
      isHost: true,
      connected: true,
      score: 0,
      lifecycle: 'ALIVE' as const,
    };
    expect(LobbyPlayerSchema.safeParse(lobbyPlayer).success).toBe(true);

    const messages = [
      {
        type: 'WELCOME',
        playerId: 'p1',
        reconnectToken: 'tok_xyz',
        roomCode: 'AB12',
        roomId: 'room_1',
        isHost: true,
        serverTimeMs: 1732500000000,
      },
      {
        type: 'ROOM_STATE',
        state: {
          roomCode: 'AB12',
          roomId: 'room_1',
          matchId: 'match_1',
          phase: 'LOBBY_WARMUP',
          phaseTimeLeftSec: 0,
          round: 0,
          totalRounds: 5,
          hostPlayerId: 'p1',
          config: DEFAULT_ROOM_CONFIG,
          players: [lobbyPlayer],
          activeRules: [],
          wishSlots: [],
          llmStatus,
        },
      },
      {
        type: 'SNAPSHOT',
        snapshot: {
          tick: 100,
          roundTick: 10,
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 54.6,
          round: 1,
          totalRounds: 5,
          arena: {
            mapId: 'crownhold_keep',
            blastZone: { ...BLAST_ZONE_DEFAULT },
            platforms: [samplePlatform],
            props: [sampleProp],
            lavaY: null,
            suddenDeath: false,
            radius: 1300,
            baseRadius: 1300,
            minRadius: 480,
            shrinkWarning: false,
            bumpBorder: false,
            gravityX: 0,
            gravityY: 1500,
            frictionMult: 1,
            themeTint: null,
          },
          players: [samplePackedPlayer],
          entities: [],
          zones: [],
          events: [
            { k: 'sfx', id: 'hit_smash' },
            { k: 'voice', id: 'announce_fight' },
          ],
        },
      },
      {
        type: 'RULE_REVEAL',
        round: 2,
        cards: [
          {
            slotIndex: 0,
            rule: sampleCardMeta,
            status: 'ACTIVE',
            activatedAtRound: 2,
            evictVotes: 0,
          },
        ],
        evictedRuleIds: [],
      },
      {
        type: 'RULE_EVICTED',
        ruleId: 'mod_banana_1',
        slotIndex: 0,
        reason: 'circuit_breaker',
        title: 'Banana Panic',
      },
      {
        type: 'LLM_STATUS',
        llmStatus,
        notice: 'Host migrated; BYOK key cleared.',
      },
      {
        type: 'WISH_PROGRESS',
        wishEpoch: 'match_1:1',
        slots: [
          {
            playerId: 'p1',
            playerName: 'Alice',
            isBot: false,
            submitted: true,
            status: 'compiling',
          },
        ],
      },
      {
        type: 'ERROR',
        code: 'UNAUTHORIZED',
        message: 'Only the host can start the match.',
      },
      {
        type: 'PONG',
        clientTimeMs: 1000,
        serverTimeMs: 1005,
      },
    ] as const;

    for (const msg of messages) {
      expect(ServerMessageSchema.safeParse(msg).success).toBe(true);
    }

    // Rejects out-of-range damagePct, facing, or shieldHp on PackedPlayer
    expect(PackedPlayerSchema.safeParse({ ...samplePackedPlayer, damagePct: 1200 }).success).toBe(
      false,
    );
    expect(PackedPlayerSchema.safeParse({ ...samplePackedPlayer, facing: 0 }).success).toBe(false);
    expect(PackedPlayerSchema.safeParse({ ...samplePackedPlayer, shieldHp: 150 }).success).toBe(
      false,
    );
  });
});

describe('HTTP payload schemas & strict non-leakage invariants', () => {
  it('enforces HostLlmConfigRequest security boundaries with Gemini 4 model IDs', () => {
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'gemini',
        apiKey: 'AIzaSyFakeTestKey12345',
        model: 'gemini-4-hydrogen',
      }).success,
    ).toBe(true);

    // Custom baseUrl is strictly forbidden for gemini
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'gemini',
        apiKey: 'AIzaSyFakeTestKey12345',
        baseUrl: 'https://evil.example.com',
      }).success,
    ).toBe(false);

    // Rejects path traversal in model, credentials/query/fragment in baseUrl, and CR/LF in apiKey
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: 'sk-valid-key',
        model: '../files#',
      }).success,
    ).toBe(false);
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: 'sk-valid-key',
        baseUrl: 'https://user:pass@api.openai.com/v1',
      }).success,
    ).toBe(false);
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: 'sk-valid-key',
        baseUrl: 'https://api.openai.com/v1?key=leak',
      }).success,
    ).toBe(false);
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: 'sk-bad\r\nkey',
      }).success,
    ).toBe(false);
  });

  it('strictly rejects secret/key leakage in LlmStatusSummary', () => {
    expect(
      LlmStatusSummarySchema.safeParse({
        llmMode: 'byok',
        hasHostKey: true,
        apiKey: 'sk-secret-must-never-leak',
      }).success,
    ).toBe(false);

    const dirty = {
      llmMode: 'byok' as const,
      hasHostKey: true,
      apiKey: 'sk-secret-value',
      llmKeyVault: { apiKey: 'sk-secret-value' },
    } as unknown as LlmStatusSummary;

    const clean = toSafeLlmStatusSummary(dirty);
    expect(clean).toEqual({ llmMode: 'byok', hasHostKey: true });
    expect('apiKey' in clean).toBe(false);
    expect('llmKeyVault' in clean).toBe(false);
  });

  it('strictly rejects raw JS or secret keys in CreateDeckRequest, RuleDeckSnapshot, and DeckPreview', () => {
    expect(CreateDeckRequestSchema.safeParse({ roomId: 'r1', matchId: 'm1' }).success).toBe(true);
    expect(
      CreateDeckRequestSchema.safeParse({
        roomId: 'r1',
        matchId: 'm1',
        rules: [{ code: 'while(1){}' }],
      }).success,
    ).toBe(false);

    expect(RuleDeckSnapshotSchema.safeParse(sampleSnapshot).success).toBe(true);
    expect(
      RuleDeckSnapshotSchema.safeParse({
        ...sampleSnapshot,
        apiKey: 'sk-leak',
      }).success,
    ).toBe(false);

    const preview = toDeckPreview(sampleSnapshot);
    expect(DeckPreviewSchema.safeParse(preview).success).toBe(true);
    expect(preview.rules).toHaveLength(1);
    expect(JSON.stringify(preview)).not.toContain('exports.onRoundStart');

    expect(
      CreateDeckResponseSchema.safeParse({
        deckId: preview.deckId,
        sharePath: `/?deck=${preview.deckId}`,
        preview,
      }).success,
    ).toBe(true);
  });
});

describe('Arena Stages, Platforms, BlastZones & ModApi contract', () => {
  it('validates all 12 multi-tiered stages, legacy map normalization, platforms, and pickups', () => {
    expect(DEFAULT_ROOM_CONFIG.mapId).toBe(DEFAULT_MAP_ID);
    expect(DEFAULT_MAP_ID).toBe('crownhold_keep');
    expect(DEFAULT_ROOM_CONFIG.stocks).toBe(3);
    expect(DEFAULT_ROOM_CONFIG.difficulty).toBe('normal');
    expect(DEFAULT_ROOM_CONFIG.campaignMissionId).toBe('ch1_crownhold_keep');
    expect(MAP_CATALOG.map((m) => m.id)).toEqual([...MAP_IDS]);
    expect(MAP_IDS).toEqual([
      'crownhold_keep',
      'sky_citadel',
      'magma_foundry',
      'neon_arcade',
      'emerald_canopy',
      'frostpeak_glacier',
      'sunken_abyss',
      'astral_colosseum',
      'sunspire_bazaar',
      'clockwork_harbor',
      'whispering_bamboo',
      'obsidian_throne',
    ]);
    expect(PLATFORM_KINDS).toEqual([
      'solid',
      'passthrough',
      'moving',
      'conveyor',
      'crumbling',
      'spring',
      'bumper',
      'breakable_floor',
      'breakable_wall',
    ]);
    expect(PLATFORM_MATERIALS).toEqual(['stone', 'wood', 'steel', 'glass', 'crystal', 'earth']);
    expect(MAP_PROP_KINDS).toEqual([
      'crate',
      'barrel',
      'pillar',
      'crystal',
      'treasure_chest',
      'castle_gate',
      'catapult',
    ]);
    expect(PROP_STATES).toEqual(['intact', 'cracked', 'ignited']);
    expect(MAP_PICKUP_KINDS).toEqual([
      'hammer',
      'bomb',
      'peach_heal',
      'star_orb',
      'slime_blaster',
      'spring_mine',
      'katana',
      'greatsword',
      'railgun',
      'frost_staff',
      'boomerang',
      'lightning_rod',
      'ult_core',
    ]);

    const prevBlastZoneArea = 1840 * 1020;
    const seenCollapsePatterns = new Set<string>();
    expect(MAP_COLLAPSE_PATTERNS).toHaveLength(12);
    for (const entry of MAP_CATALOG) {
      expect(isMapId(entry.id)).toBe(true);
      expect(getMapCatalogEntry(entry.id)).toEqual(entry);
      expect(entry.nameZh.trim().length).toBeGreaterThan(0);
      expect(entry.taglineZh.trim().length).toBeGreaterThan(0);
      expect(entry.featureSummaryZh.trim().length).toBeGreaterThan(0);
      expect(entry.artPath).toMatch(/^\/art\/stages\/stage-[a-z-]+\.webp$/);
      expect(BlastZoneSchema.safeParse(entry.blastZone).success).toBe(true);
      const bzW = entry.blastZone.right - entry.blastZone.left;
      const bzH = entry.blastZone.bottom - entry.blastZone.top;
      expect(bzW).toBeGreaterThanOrEqual(4000);
      expect(bzW).toBeLessThanOrEqual(7600);
      expect(bzH).toBeGreaterThanOrEqual(2100);
      expect(bzH).toBeLessThanOrEqual(3600);
      expect(bzW * bzH).toBeGreaterThanOrEqual(prevBlastZoneArea * 4);
      expect(entry.defaultGravityY).toBeGreaterThan(1000);
      expect(entry.summaryKey).toBe(`map.${entry.id}.summary`);

      // Unique per-map collapse profile invariants
      const cp = entry.collapseProfile;
      expect(MapCollapsePatternSchema.safeParse(cp.pattern).success).toBe(true);
      seenCollapsePatterns.add(cp.pattern);
      expect(cp.startSec).toBeGreaterThan(0);
      expect(cp.durationSec).toBeGreaterThan(0);
      expect(cp.startSec + cp.durationSec + COLLAPSE_OVERTIME_CLOSEOUT_SEC).toBeLessThanOrEqual(
        144,
      );
      expect(cp.finalHalfWidth).toBeGreaterThan(0);
      expect(cp.finalHalfWidth).toBeLessThan(entry.playableBounds.right);
      expect(cp.finalTopY).toBeLessThan(cp.finalBottomY);
      expect(cp.finalTopY).toBeGreaterThan(entry.blastZone.top);
      expect(cp.finalBottomY).toBeLessThan(entry.blastZone.bottom);
      expect(cp.hazardHex).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(seenCollapsePatterns.size).toBe(12);
    expect([...seenCollapsePatterns].sort()).toEqual([...MAP_COLLAPSE_PATTERNS].sort());
    expect(getMapCatalogEntry('crownhold_keep').collapseProfile).toEqual({
      pattern: 'wings_inward',
      startSec: 43,
      durationSec: 46,
      finalHalfWidth: 420,
      finalTopY: -220,
      finalBottomY: 340,
      hazardHex: '#9333EA',
    });
    expect(getMapCatalogEntry('obsidian_throne').collapseProfile).toEqual({
      pattern: 'decree_annihilation',
      startSec: 56,
      durationSec: 56,
      finalHalfWidth: 560,
      finalTopY: -300,
      finalBottomY: 390,
      hazardHex: '#EF4444',
    });
    expect(getMapCatalogEntry('magma_foundry').hasLavaHazard).toBe(true);
    expect(getMapCatalogEntry('crownhold_keep').hasLavaHazard).toBe(false);

    // Legacy ID normalization never crashes
    expect(normalizeMapId('porcelain_court')).toBe('crownhold_keep');
    expect(normalizeMapId('glacier_rink')).toBe('sky_citadel');
    expect(normalizeMapId('obsidian_foundry')).toBe('magma_foundry');
    expect(normalizeMapId('pinball_parlor')).toBe('neon_arcade');
    expect(Object.keys(LEGACY_MAP_ID_ALIASES)).toHaveLength(4);
    expect(normalizeMapId('neon_arcade')).toBe('neon_arcade');
    expect(normalizeMapId('unknown_stage')).toBe(DEFAULT_MAP_ID);
    expect(normalizeMapId(undefined)).toBe(DEFAULT_MAP_ID);

    expect(RoomConfigPatchSchema.safeParse({ mapId: 'magma_foundry', stocks: 4 }).success).toBe(
      true,
    );
    expect(RoomConfigPatchSchema.parse({ mapId: 'obsidian_foundry', stocks: 2 })).toEqual({
      mapId: 'magma_foundry',
      stocks: 2,
    });
    expect(RoomConfigPatchSchema.safeParse({ mapId: 'invalid_map' }).success).toBe(false);
    expect(RoomConfigPatchSchema.safeParse({ stocks: 9 }).success).toBe(false);
    expect(
      ClientMessageSchema.parse({
        type: 'UPDATE_ROOM_CONFIG',
        patch: { stocks: 4, mapId: 'glacier_rink' },
      }),
    ).toEqual({
      type: 'UPDATE_ROOM_CONFIG',
      patch: { stocks: 4, mapId: 'sky_citadel' },
    });

    expect(CreateRoomRequestSchema.parse({ stocks: 4, mapId: 'porcelain_court' })).toEqual({
      stocks: 4,
      mapId: 'crownhold_keep',
    });
    expect(CreateRoomRequestSchema.parse({ mapId: 'pinball_parlor' })).toEqual({
      mapId: 'neon_arcade',
    });
    expect(CreateRoomRequestSchema.safeParse({ mapId: 'sky_citadel' }).success).toBe(true);
    expect(CreateRoomRequestSchema.safeParse({ stocks: 9 }).success).toBe(false);
    expect(CreateRoomRequestSchema.safeParse({ stocks: 0 }).success).toBe(false);
    expect(CreateRoomRequestSchema.safeParse({ mapId: 'bogus_map' }).success).toBe(false);

    // BlastZone ordering invariant
    expect(
      BlastZoneSchema.safeParse({ left: 100, right: -100, top: -500, bottom: 500 }).success,
    ).toBe(false);
    expect(
      BlastZoneSchema.safeParse({ left: -900, right: 900, top: 500, bottom: -500 }).success,
    ).toBe(false);

    // Platform variants (conveyor, seesaw tilt, crumbling)
    expect(
      PackedPlatformSchema.safeParse({
        id: 'conveyor_top',
        x: 0,
        y: -120,
        w: 320,
        h: 22,
        kind: 'conveyor',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'active',
        conveyorSpeed: 180,
      }).success,
    ).toBe(true);
    expect(
      PackedPlatformSchema.safeParse({
        id: 'seesaw_mid',
        x: 0,
        y: 60,
        w: 280,
        h: 20,
        kind: 'moving',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        tilt: 0.14,
      }).success,
    ).toBe(true);

    // Destructible platform variants & wide mega-stage coordinates (-2600..2600)
    expect(
      PackedPlatformSchema.safeParse({
        id: 'bridge_center',
        x: -1420,
        y: -260,
        w: 360,
        h: 28,
        kind: 'breakable_floor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'cracked',
        hp: 18,
        maxHp: 45,
        destructible: true,
        material: 'stone',
        styleTag: 'bridge',
      }).success,
    ).toBe(true);
    expect(
      PackedPlatformSchema.safeParse({
        id: 'glass_wall_east',
        x: 1580,
        y: -120,
        w: 32,
        h: 180,
        kind: 'breakable_wall',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 30,
        maxHp: 30,
        destructible: true,
        material: 'glass',
        styleTag: 'billboard',
      }).success,
    ).toBe(true);
    expect(
      PackedPropSchema.safeParse({
        id: 'barrel_east_1',
        kind: 'barrel',
        x: 1380,
        y: 120,
        vx: -120,
        vy: -40,
        w: 40,
        h: 48,
        hp: 6,
        maxHp: 18,
        state: 'ignited',
        fuseTicks: 14,
      }).success,
    ).toBe(true);
    expect(
      PackedPropSchema.safeParse({
        id: 'bad_prop',
        kind: 'barrel',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        w: 0,
        h: 48,
        hp: 10,
        maxHp: 18,
        state: 'intact',
      }).success,
    ).toBe(false);

    expect(
      PackedArenaSchema.safeParse({
        mapId: 'magma_foundry',
        blastZone: getMapCatalogEntry('magma_foundry').blastZone,
        platforms: [samplePlatform],
        props: [sampleProp],
        lavaY: 640,
        suddenDeath: true,
        radius: 1300,
        baseRadius: 1300,
        minRadius: 480,
        shrinkWarning: false,
        bumpBorder: true,
        gravityX: 120,
        gravityY: 1560,
        frictionMult: 1,
        themeTint: '#431407',
      }).success,
    ).toBe(true);

    // PackedArenaSchema requires props array & enforces 64-platform / 48-prop caps
    expect(
      PackedArenaSchema.safeParse({
        mapId: 'crownhold_keep',
        blastZone: { ...BLAST_ZONE_DEFAULT },
        platforms: [samplePlatform],
        lavaY: null,
        suddenDeath: false,
        radius: 1300,
        baseRadius: 1300,
        minRadius: 480,
        shrinkWarning: false,
        bumpBorder: false,
        gravityX: 0,
        gravityY: 1500,
        frictionMult: 1,
        themeTint: null,
      }).success,
    ).toBe(false);

    expect(
      PackedEntitySchema.safeParse({
        id: 'item_hammer_1',
        ownerModId: '__stage__',
        kind: 'item',
        x: 0,
        y: -40,
        vx: 0,
        vy: 0,
        radius: 20,
        solid: false,
        color: '#D97706',
        emoji: '🔨',
        ttl: 16,
        pickupKind: 'hammer',
      }).success,
    ).toBe(true);
  });

  it('supports extended WorldView, onPlayerHit hook, addDamage, and spawnItem ModApi contracts', () => {
    const world: WorldView = {
      tick: 12,
      matchTick: 42,
      dt: 1 / 30,
      round: 2,
      totalRounds: 5,
      timeLeftSec: 60,
      wisherId: 'p1',
      arena: {
        radius: 1300,
        baseRadius: 1300,
        minRadius: 480,
        frictionMult: 1,
        shrinkRateMult: 1,
        gravityX: 0,
        gravityY: 1500,
        bumpBorder: false,
        themeTint: null,
        mapId: 'crownhold_keep',
        blastZone: { ...BLAST_ZONE_DEFAULT },
        platforms: [
          {
            id: 'bridge_1',
            x: 0,
            y: 160,
            w: 420,
            h: 32,
            kind: 'breakable_floor',
            passThrough: false,
            moving: false,
            state: 'intact',
            destructible: true,
            hp: 40,
            maxHp: 40,
            material: 'stone',
          },
        ],
        props: [sampleProp],
        lavaY: null,
        suddenDeath: false,
        collapseBounds: { left: -600, right: 600, top: -300, bottom: 400 },
        collapseProgress: 0.4,
      },
      players: [
        {
          id: 'p1',
          name: 'Alice',
          x: 0,
          y: 110,
          vx: 0,
          vy: 0,
          aimX: 1,
          aimY: 0,
          radius: 22,
          alive: true,
          falling: false,
          dashing: false,
          dashCooldown: 0,
          abilityCooldown: 0,
          score: 2,
          isBot: false,
          badgeEmoji: null,
          damagePct: 55,
          stocks: 3,
          grounded: true,
          facing: 1,
          jumpsLeft: 1,
          shielding: false,
          fighterId: 'bramble',
          heldItem: 'bomb',
          armorHp: 42,
          maxArmorHp: 80,
          armorBroken: false,
        },
      ],
      entities: [],
      zones: [],
    };

    const commands: ModCommand[] = [
      { type: 'addDamage', playerId: 'p1', delta: 15 },
      { type: 'spawnItem', id: 'm1:e:1', kind: 'star_orb', x: 0, y: -100 },
      { type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: 1.5, durationSec: 5 },
      { type: 'setGlobalPlayerMod', key: 'gravityMult', value: 0.45 },
      { type: 'setPlayerMod', playerId: 'p1', key: 'damageDealtMult', value: 1.4 },
    ];

    const hookCheck: ModHooks = {
      onPlayerHit(ev, w, api) {
        if (ev.damagePct >= 100 && w.arena.platforms.length > 0) {
          api.addDamage(ev.targetId, 10);
          api.spawnItem('peach_heal', ev.x, ev.y - 40);
        }
      },
    };

    expect(world.arena.platforms).toHaveLength(1);
    expect(world.players[0]?.fighterId).toBe('bramble');
    expect(commands).toHaveLength(5);
    expect(typeof hookCheck.onPlayerHit).toBe('function');

    // Type-check ModApi new method signatures without requiring runtime mock
    const verifyApiSignature = (api: ModApi) => {
      api.addDamage('p1', -20);
      api.giveWeapon('p1', 'katana', 4);
      api.addUltimateCharge('p1', 25);
      api.announce('Meteor inbound!', 'warning', '陨石即将砸落！');
      const itemId: string | null = api.spawnItem('railgun', 0, 0);
      return itemId;
    };
    expect(typeof verifyApiSignature).toBe('function');
  });

  it('parses both legacy wire fixtures and full Wave-2 upgraded payloads strictly', () => {
    expect(PLAYER_ACTION_STATES).toHaveLength(28);
    expect(PLAYER_ACTION_STATES).toEqual(
      expect.arrayContaining([
        'forward_tilt',
        'up_tilt',
        'neutral_air',
        'forward_air',
        'up_air',
        'down_special',
        'ultimate',
      ]),
    );

    // Legacy & upgraded InputFrameMessage
    expect(
      InputFrameMessageSchema.safeParse({
        type: 'INPUT',
        seq: 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }).success,
    ).toBe(true);
    expect(
      InputFrameMessageSchema.safeParse({
        type: 'INPUT',
        seq: 2,
        moveX: 1,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        downSkill: true,
        ultimate: true,
        throwItem: true,
        aimX: 1,
        aimY: 0,
      }).success,
    ).toBe(true);

    // Upgraded PackedPlayer, PackedEntity, PackedZone, ServerSnapshot with arenaEvents
    const upgradedPlayer = {
      ...samplePackedPlayer,
      actionState: 'ultimate' as const,
      upSpecialCooldownRatio: 0.5,
      downSpecialCooldownRatio: 0.25,
      ultimateCharge: 100,
      ultimateActiveTicks: 18,
      comboCount: 5,
      comboDamage: 48.5,
      activeWeaponKind: 'katana' as const,
      heldItem: 'katana' as const,
      heldItemUses: 4,
      heldItemMaxUses: 6,
    };
    expect(PackedPlayerSchema.safeParse(upgradedPlayer).success).toBe(true);
    expect(
      PackedPlayerSchema.safeParse({
        ...upgradedPlayer,
        armorHp: 0,
        maxArmorHp: ARMOR_MAX_CAP_HP,
        armorBroken: true,
      }).success,
    ).toBe(true);
    expect(
      PackedPlayerSchema.safeParse({ ...upgradedPlayer, armorHp: ARMOR_MAX_CAP_HP + 1 }).success,
    ).toBe(false);
    expect(PackedPlayerSchema.safeParse({ ...upgradedPlayer, maxArmorHp: 0 }).success).toBe(false);
    expect(PackedPlayerSchema.safeParse({ ...upgradedPlayer, ultimateCharge: 105 }).success).toBe(
      false,
    );

    const upgradedEntity = {
      id: 'beam_1',
      ownerModId: '__engine__',
      kind: 'rail_beam',
      x: 120,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 20,
      solid: false,
      color: '#6366F1',
      emoji: '⚡',
      ttl: 0.45,
      visualKind: 'rail_beam' as const,
      shape: 'beam' as const,
      w: 820,
      h: 36,
      rotation: 0,
      phase: 'active' as const,
      telegraphProgress: 1,
      dirX: 1,
      dirY: 0,
      label: 'RAIL BEAM',
      labelZh: '磁轨光束',
      tag: 'railgun',
    };
    expect(PackedEntitySchema.safeParse(upgradedEntity).success).toBe(true);

    const upgradedZone = {
      id: 'zone_wind_1',
      ownerModId: '__engine__',
      x: 0,
      y: -120,
      radius: 180,
      effect: 'repel' as const,
      strength: 340,
      color: '#06B6D4',
      ttl: 7.5,
      visualKind: 'wind_tunnel' as const,
      shape: 'rect' as const,
      w: 2200,
      h: 460,
      rotation: 0,
      phase: 'telegraph' as const,
      telegraphProgress: 0.5,
      dirX: 1,
      dirY: 0,
      label: 'HURRICANE GALE',
      labelZh: '飓风过境',
      tag: 'hurricane_gale',
    };
    expect(PackedZoneSchema.safeParse(upgradedZone).success).toBe(true);

    expect(
      ServerSnapshotSchema.safeParse({
        tick: 600,
        roundTick: 520,
        phase: 'ROUND_ACTIVE',
        phaseTimeLeftSec: 40,
        round: 1,
        totalRounds: 5,
        arena: {
          mapId: 'crownhold_keep',
          blastZone: { ...BLAST_ZONE_DEFAULT },
          platforms: [samplePlatform],
          props: [sampleProp],
          lavaY: null,
          suddenDeath: false,
          radius: 1300,
          baseRadius: 1300,
          minRadius: 480,
          shrinkWarning: false,
          bumpBorder: false,
          gravityX: 0,
          gravityY: 1500,
          frictionMult: 1,
          themeTint: null,
        },
        players: [upgradedPlayer],
        entities: [upgradedEntity],
        zones: [upgradedZone],
        events: [
          {
            k: 'announce',
            text: 'Meteor Shower incoming!',
            textZh: '陨石天降即将来袭！',
            tone: 'warning',
            voiceId: 'announce_event',
            eventKind: 'meteor_shower',
          },
          {
            k: 'float',
            text: '5 HIT COMBO!',
            textZh: '5 连超燃连击！',
            x: 10,
            y: -20,
            color: '#F97316',
          },
        ],
        arenaEvents: [
          {
            id: 'ev_1',
            kind: 'meteor_shower',
            phase: 'telegraph',
            progress: 0.4,
            timeLeftSec: 1.3,
            focusX: 0,
            focusY: -200,
            dirX: 1,
          },
        ],
      }).success,
    ).toBe(true);

    // Bilingual RuleCardMeta & RuleEvictedMessage (both optional)
    expect(
      RuleCardMetaSchema.safeParse({
        ...sampleCardMeta,
        titleZh: '香蕉恐慌',
        monkeyPawNoteZh: '全场所有人都会同样打滑，包括许愿者本人。',
      }).success,
    ).toBe(true);
    expect(
      RuleEvictedMessageSchema.safeParse({
        type: 'RULE_EVICTED',
        ruleId: 'mod_banana_1',
        slotIndex: 0,
        reason: 'slot_limit',
        title: 'Banana Panic',
        titleZh: '香蕉恐慌',
        monkeyPawNote: 'Everyone slips equally.',
        monkeyPawNoteZh: '全场打滑。',
      }).success,
    ).toBe(true);

    // New ModCommand schemas
    expect(
      GiveWeaponCommandSchema.safeParse({
        type: 'giveWeapon',
        playerId: 'p1',
        kind: 'greatsword',
        uses: 3,
      }).success,
    ).toBe(true);
    expect(
      GiveWeaponCommandSchema.safeParse({
        type: 'giveWeapon',
        playerId: 'p1',
        kind: 'greatsword',
        uses: 99,
      }).success,
    ).toBe(false);
    expect(
      AddUltimateChargeCommandSchema.safeParse({
        type: 'addUltimateCharge',
        playerId: 'p1',
        delta: 35,
      }).success,
    ).toBe(true);
    expect(
      AddUltimateChargeCommandSchema.safeParse({
        type: 'addUltimateCharge',
        playerId: 'p1',
        delta: 80,
      }).success,
    ).toBe(false);
    expect(
      AnnounceCommandSchema.safeParse({
        type: 'announce',
        text: 'Watch out!',
        tone: 'warning',
        textZh: '小心头顶！',
      }).success,
    ).toBe(true);
  });
});
