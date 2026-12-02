import { describe, expect, it } from 'vitest';
import {
  BIN_V1_OP_INPUT,
  BIN_V1_OP_PING,
  BIN_V1_OP_PONG,
  BIN_V1_OP_SNAPSHOT,
  BLAST_ZONE_DEFAULT,
  GRAVITY_Y,
  InputFrameMessageSchema,
  JoinRoomMessageSchema,
  R_BASE,
  SnapshotMessageSchema,
  WelcomeMessageSchema,
  decodeBinaryClientFrame,
  decodeBinaryInput,
  decodeBinaryPing,
  decodeBinaryPong,
  decodeBinaryServerFrame,
  decodeBinarySnapshot,
  encodeBinaryInput,
  encodeBinaryPing,
  encodeBinaryPong,
  encodeBinarySnapshot,
  isFastValidInputMessage,
  isFastValidSnapshotMessage,
  mulberry32,
  type InputFrameMessage,
  type PackedPlayer,
  type PackedPveState,
  type PongMessage,
  type SensoryEvent,
  type SnapshotMessage,
} from '../index.js';
import { BinaryReader, BinaryWriter } from '../protocol/binary/io.js';

function makeBasePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: '莓刃骑士Bramble',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 123.4,
    y: -56.7,
    vx: 240.5,
    vy: -310.2,
    aimX: 0.75,
    aimY: -0.25,
    radius: 22,
    scale: 1.15,
    dashing: true,
    dashCooldownRatio: 0.33,
    abilityCooldownRatio: 0.5,
    fallProgress: 0,
    score: 7,
    badgeEmoji: '👑',
    invertControls: false,
    slippery: true,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 84.5,
    stocks: 3,
    facing: -1,
    grounded: false,
    jumpsLeft: 1,
    actionState: 'up_special',
    actionTick: 14,
    attackDir: 'up',
    shieldHp: 64.2,
    hitstunTicks: 3,
    invulnTicks: 12,
    chargeRatio: 0.99,
    heldItem: 'katana',
    heldItemUses: 4,
    koType: null,
    ...overrides,
  };
}

function makeRichPveState(): PackedPveState {
  return {
    missionId: 'ch_2c_sunspire_caravan',
    isSideQuest: false,
    chapterNumber: 7,
    chapterTitle: 'Sunspire Caravan Raid',
    chapterTitleZh: '第七章：日尖商队突围',
    difficulty: 'hard',
    waveIndex: 5,
    totalWaves: 6,
    enemiesRemaining: 5,
    enemiesDefeatedTotal: 21,
    activeRelicIds: ['relic_titan_heart', 'relic_sunspire_compass'],
    completedChapters: ['ch1_crownhold_keep', 'ch_2c_sunspire_caravan'],
    completedSideQuests: ['sq_caravan_escort'],
    discoveredSecrets: ['easter_golden_paw'],
    trueEndingUnlocked: false,
    campaignElapsedSec: 128.4,
    partyGold: 240,
    currentTownId: 'town_sunspire_oasis',
    talkedNpcIds: ['elder_rowan', 'peddler_pip'],
    activeTownBuff: 'fortune_dumplings',
    activeBounties: [{ bountyId: 'bounty_sunspire_caravan', progress: 1, completed: true }],
    completedBountyIds: ['bounty_ironpaw_sweep'],
    purchasedCurioIds: ['curio_training_tome'],
  };
}

function makeFullSnapshot(withPve = true): SnapshotMessage {
  const events: SensoryEvent[] = [
    { k: 'sfx', id: 'katana_slash', x: 10.5, y: -20.2, vol: 0.85, pitch: 1.15 },
    { k: 'sfx', id: 'boing' },
    { k: 'voice', id: 'announce_combo', vol: 0.9 },
    { k: 'voice', id: 'announce_ko' },
    { k: 'voice', id: 'announce_stage_collapse', vol: 0.95 },
    { k: 'voice', id: 'announce_armor_break' },
    { k: 'fx', preset: 'slash', x: 40.1, y: -12.3, color: '#FFCA3A', count: 12, emoji: '⚔️' },
    { k: 'fx', preset: 'smoke', x: 0, y: 0 },
    { k: 'shake', intensity: 0.75, ms: 180 },
    { k: 'hitstop', ms: 55 },
    {
      k: 'announce',
      text: 'MONKEY PAW AWAKENS!',
      textZh: '猴爪降临！',
      tone: 'karma',
      icon: '🐒',
      ms: 2500,
      voiceId: 'announce_monkeys_paw',
      eventKind: 'meteor_shower',
    },
    { k: 'announce', text: 'KO!', tone: 'ko' },
    { k: 'float', text: '+42%', textZh: '暴击 +42%', x: -55.5, y: 33.3, color: '#EF4444' },
    { k: 'float', text: 'PARRY', x: 0, y: 0 },
    {
      k: 'ko_burst',
      x: 500,
      y: -300,
      vx: 850,
      vy: -420,
      radius: 26,
      color: '#9B5DE5',
      role: 'boss',
      deathStyle: 'boss_cataclysm',
      fighterId: 'aubergoliath',
      enemyKind: 'warden_crag',
    },
    {
      k: 'speech_bubble',
      speakerId: 'boss_1',
      text: 'Kneel before the Paw!',
      textZh: '在猴爪面前臣服吧！',
      tone: 'taunt',
      durationMs: 3200,
    },
  ];

  const fullPlayer = makeBasePlayer({
    upSpecialCooldownRatio: 0.123456789,
    downSpecialCooldownRatio: 0.99999999,
    ultimateCharge: 99.5,
    ultimateActiveTicks: 30,
    comboCount: 6,
    comboDamage: 74.3,
    activeWeaponKind: 'railgun',
    heldItemMaxUses: 8,
    team: 'heroes',
    role: 'hero',
    enemyKind: 'warden_crag',
    hp: 145.5,
    maxHp: 200,
    bossPhase: 2,
    bossEnraged: true,
    downedReviveProgress: 0.65,
    z: -42.5,
    mana: 88.5,
    maxMana: 120,
    pveWeaponId: 'blade_of_crownhold',
    companionId: 'glint_fox',
    mountKind: 'war_boar',
    titanTicks: 150,
    potions: 3,
    tonics: 2,
    level: 17,
    // Frozen 4 client-prediction telemetry fields (including high-precision floats!)
    lastAckSeq: 4096,
    speedMult: 1.125,
    jumpMult: 1.3333333333,
    gravityMult: 0.875,
  });

  const minimalPlayer = makeBasePlayer({
    id: 'p2',
    name: 'Volt',
    color: '#00BBF9',
    isBot: true,
    isHost: false,
    badgeEmoji: null,
    attackDir: null,
    heldItem: null,
    koType: 'star',
    activeWeaponKind: null,
    gravityMult: 0,
    x: 12.3,
    y: 0.1,
    vx: 0,
    vy: 0,
    scale: 1e-6,
  });

  return {
    type: 'SNAPSHOT',
    snapshot: {
      tick: 98765,
      roundTick: 4321,
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: 63.4,
      round: 2,
      totalRounds: 5,
      arena: {
        mapId: 'astral_colosseum',
        blastZone: { ...BLAST_ZONE_DEFAULT },
        playableBounds: { left: -1200, right: 1200, top: -700, bottom: 520 },
        worldBounds: { left: -2600, right: 2600, top: -1600, bottom: 1400 },
        beltPlane: { minZ: -120, maxZ: 120, groundY: 220, biomeTheme: 'castle_courtyard' },
        platforms: [
          {
            id: 'plat:main',
            x: 0,
            y: 180,
            w: 840,
            h: 32,
            kind: 'solid',
            passThrough: false,
            vx: 0,
            vy: 0,
            state: 'intact',
            material: 'stone',
            styleTag: 'bridge',
          },
          {
            id: 'plat:seesaw',
            x: -320.5,
            y: -40.2,
            w: 220,
            h: 18,
            kind: 'moving',
            passThrough: true,
            vx: 45.5,
            vy: -12.3,
            state: 'cracked',
            conveyorSpeed: -80,
            tilt: 0.125,
            hp: 42.5,
            maxHp: 100,
            destructible: true,
            material: 'wood',
            styleTag: 'custom_platform_style',
          },
          {
            id: 'plat:nondestruct',
            x: 320,
            y: 20,
            w: 120,
            h: 16,
            kind: 'passthrough',
            passThrough: true,
            vx: 0,
            vy: 0,
            state: 'active',
            destructible: false,
          },
        ],
        props: [
          {
            id: 'prop:crate1',
            kind: 'crate',
            x: -110.5,
            y: 140,
            vx: 0,
            vy: 0,
            w: 44,
            h: 44,
            hp: 30,
            maxHp: 30,
            state: 'intact',
          },
          {
            id: 'prop:barrel1',
            kind: 'barrel',
            x: 215.2,
            y: 138.4,
            vx: 12.5,
            vy: -4.1,
            w: 40,
            h: 52,
            hp: 10.5,
            maxHp: 40,
            state: 'ignited',
            fuseTicks: 42,
            anchorId: 'plat:main',
            corrupted: true,
            z: 18.5,
          },
        ],
        lavaY: 480.5,
        suddenDeath: true,
        radius: R_BASE,
        baseRadius: R_BASE,
        minRadius: 480,
        shrinkWarning: true,
        bumpBorder: true,
        gravityX: -25.5,
        gravityY: GRAVITY_Y,
        frictionMult: 0.85,
        themeTint: '#A855F7',
      },
      players: [fullPlayer, minimalPlayer],
      entities: [
        {
          id: 'ent:beam',
          ownerModId: 'mod_1',
          kind: 'projectile',
          x: 80.5,
          y: -120.2,
          vx: 540,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#38BDF8',
          emoji: '⚡',
          ttl: 2.4,
          pickupKind: 'railgun',
          hp: 10,
          maxHp: 20,
          static: false,
          z: -15,
          lootKind: 'gold_sack',
          visualKind: 'rail_beam',
          shape: 'beam',
          w: 640,
          h: 28,
          rotation: 0.52,
          phase: 'active',
          telegraphProgress: 0.8,
          dirX: 0.8660254,
          dirY: -0.5,
          label: 'RAIL',
          labelZh: '轨道炮',
          tag: 'pierce',
        },
        {
          id: 'ent:nulltag',
          ownerModId: 'mod_2',
          kind: 'hazard',
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: 12,
          solid: true,
          color: '#EF4444',
          emoji: null,
          ttl: 5,
          static: true,
          tag: null,
        },
        {
          id: 'ent:emptytag',
          ownerModId: 'mod_2',
          kind: 'hazard',
          x: 5,
          y: 5,
          vx: 0,
          vy: 0,
          radius: 12,
          solid: false,
          color: '#EF4444',
          emoji: null,
          ttl: 0,
          tag: '',
        },
      ],
      zones: [
        {
          id: 'zone:ice',
          ownerModId: 'mod_1',
          x: -200,
          y: 160,
          radius: 120,
          effect: 'ice',
          strength: -150.5,
          color: '#38BDF8',
          ttl: 8.5,
          visualKind: 'ice_sheet',
          shape: 'rect',
          w: 260,
          h: 32,
          rotation: 0,
          phase: 'telegraph',
          telegraphProgress: 0.45,
          dirX: 1,
          dirY: 0,
          label: 'FROST',
          labelZh: '寒冰区',
          tag: null,
        },
      ],
      events,
      arenaEvents: [
        {
          id: 'aev_1',
          kind: 'hurricane_gale',
          phase: 'active',
          progress: 0.62,
          timeLeftSec: 4.1,
          focusX: 100.5,
          focusY: -50.2,
          dirX: -0.85,
        },
      ],
      ...(withPve ? { pveState: makeRichPveState() } : {}),
    },
  };
}

describe('bin_v1 Zero-Dependency Binary Wire Codec', () => {
  it('keeps the next field aligned across a multibyte length prefix and unpaired surrogate', () => {
    const prefix = '中'.repeat(41) + 'A🌱';
    const writer = new BinaryWriter(32);
    writer.str(prefix + '\ud800é');
    writer.u8(37);
    const bytes = writer.toUint8Array();
    expect(Array.from(bytes.subarray(0, 2))).toEqual([0x85, 0x01]);
    const reader = new BinaryReader(bytes);
    expect(reader.str(0, 128)).toBe(prefix + '�é');
    expect(reader.u8()).toBe(37);
    expect(reader.isEof).toBe(true);
  });

  it('validates wireEncoding negotiation fields on JOIN_ROOM and WELCOME schemas', () => {
    expect(
      JoinRoomMessageSchema.safeParse({
        type: 'JOIN_ROOM',
        playerName: 'Alice',
        wireEncoding: 'bin_v1',
      }).success,
    ).toBe(true);
    expect(
      JoinRoomMessageSchema.safeParse({
        type: 'JOIN_ROOM',
        playerName: 'Alice',
        wireEncoding: 'unknown_v9',
      }).success,
    ).toBe(false);
    expect(
      WelcomeMessageSchema.safeParse({
        type: 'WELCOME',
        playerId: 'p1',
        reconnectToken: 'tok_1',
        roomCode: 'ABCD',
        roomId: 'r1',
        isHost: true,
        serverTimeMs: 12345,
        wireEncoding: 'bin_v1',
      }).success,
    ).toBe(true);
  });

  it('round-trips INPUT (0x11) losslessly for minimal, partial-aim, and full frames with >=85% byte savings', () => {
    const cases: Array<{ msg: InputFrameMessage; expectedBytes: number }> = [
      {
        msg: {
          type: 'INPUT',
          seq: 0,
          moveX: 0,
          moveY: 0,
          jump: false,
          attack: false,
          special: false,
          shield: false,
        },
        expectedBytes: 15,
      },
      {
        msg: {
          type: 'INPUT',
          seq: 42,
          moveX: -1,
          moveY: 0.5,
          jump: true,
          attack: false,
          special: true,
          shield: false,
          aimX: 0.75,
        },
        expectedBytes: 19,
      },
      {
        msg: {
          type: 'INPUT',
          seq: 0xffffffff,
          moveX: 0.75,
          moveY: -0.25,
          jump: true,
          attack: true,
          special: false,
          shield: true,
          downSkill: true,
          ultimate: false,
          throwItem: true,
          aimX: 1,
          aimY: -0.5,
        },
        expectedBytes: 23,
      },
    ];

    for (const { msg, expectedBytes } of cases) {
      const encoded = encodeBinaryInput(msg);
      expect(encoded[0]).toBe(BIN_V1_OP_INPUT);
      expect(encoded.byteLength).toBe(expectedBytes);
      const decoded = decodeBinaryClientFrame(encoded);
      expect(decoded).toEqual(msg);
      expect(InputFrameMessageSchema.safeParse(decoded).success).toBe(true);
      expect(isFastValidInputMessage(decoded)).toBe(true);
    }

    const fullInput = cases[2]!.msg;
    const jsonBytes = JSON.stringify(fullInput).length;
    const binBytes = encodeBinaryInput(fullInput).byteLength;
    expect(1 - binBytes / jsonBytes).toBeGreaterThanOrEqual(0.85);
  });

  it('round-trips PING (0x12, 9 B) and PONG (0x92, 17 B) with exact f64 timestamps', () => {
    const now = 1_795_750_000_123.5;
    const ping = { type: 'PING' as const, clientTimeMs: now };
    const pingBytes = encodeBinaryPing(ping);
    expect(pingBytes[0]).toBe(BIN_V1_OP_PING);
    expect(pingBytes.byteLength).toBe(9);
    expect(decodeBinaryClientFrame(pingBytes)).toEqual(ping);
    expect(decodeBinaryPing(pingBytes)).toEqual(ping);

    const pong: PongMessage = { type: 'PONG', clientTimeMs: now, serverTimeMs: now + 14.25 };
    const pongBytes = encodeBinaryPong(pong);
    expect(pongBytes[0]).toBe(BIN_V1_OP_PONG);
    expect(pongBytes.byteLength).toBe(17);
    expect(decodeBinaryServerFrame(pongBytes)).toEqual(pong);
    expect(decodeBinaryPong(pongBytes)).toEqual(pong);
  });

  it('round-trips full PvE + PvP SNAPSHOT (0x91) bit-for-bit losslessly with full Zod & fastValidator parity', () => {
    const fullMsg = makeFullSnapshot(true);
    expect(SnapshotMessageSchema.safeParse(fullMsg).success).toBe(true);
    expect(isFastValidSnapshotMessage(fullMsg)).toBe(true);

    const bytes = encodeBinarySnapshot(fullMsg);
    expect(bytes[0]).toBe(BIN_V1_OP_SNAPSHOT);
    const decoded = decodeBinaryServerFrame(bytes);
    expect(decoded).toEqual(fullMsg);
    expect(SnapshotMessageSchema.safeParse(decoded).success).toBe(true);
    expect(isFastValidSnapshotMessage(decoded)).toBe(true);

    // Also verify omitted optional top-level fields (`arenaEvents`, `pveState`) & null `lavaY`/`themeTint`
    const minimalMsg = makeFullSnapshot(false);
    delete minimalMsg.snapshot.arenaEvents;
    minimalMsg.snapshot.arena.lavaY = null;
    minimalMsg.snapshot.arena.themeTint = null;
    delete minimalMsg.snapshot.arena.playableBounds;
    delete minimalMsg.snapshot.arena.worldBounds;
    delete minimalMsg.snapshot.arena.beltPlane;

    const minBytes = encodeBinarySnapshot(minimalMsg);
    const minDecoded = decodeBinarySnapshot(minBytes);
    expect(minDecoded).toEqual(minimalMsg);
    expect(SnapshotMessageSchema.safeParse(minDecoded).success).toBe(true);
    expect(isFastValidSnapshotMessage(minDecoded)).toBe(true);

    // Also verify PVE_TOWN phase + new expansion mapId round-trip cleanly in binary codec
    const townMsg = makeFullSnapshot(true);
    townMsg.snapshot.phase = 'PVE_TOWN';
    townMsg.snapshot.arena.mapId = 'sunspire_bazaar';
    const townBytes = encodeBinarySnapshot(townMsg);
    const townDecoded = decodeBinaryServerFrame(townBytes);
    expect(townDecoded).toEqual(townMsg);
    expect(SnapshotMessageSchema.safeParse(townDecoded).success).toBe(true);
    expect(isFastValidSnapshotMessage(townDecoded)).toBe(true);
  });

  it('achieves >=74% SNAPSHOT bandwidth reduction on realistic multi-platform arenas', () => {
    const base = makeFullSnapshot(false);
    // Simulate a 4-player Astral Colosseum frame (42 platforms, 28 props, 4 players, 16 entities, 4 zones)
    const platforms = Array.from({ length: 42 }, (_, i) => ({
      id: `plat:astral_${i}`,
      x: -1100 + i * 52,
      y: -300 + (i % 5) * 140,
      w: 180,
      h: 24,
      kind: (i % 3 === 0 ? 'passthrough' : 'solid') as 'passthrough' | 'solid',
      passThrough: i % 3 === 0,
      vx: 0,
      vy: 0,
      state: 'intact' as const,
      material: 'crystal' as const,
      styleTag: 'island',
    }));
    const props = Array.from({ length: 28 }, (_, i) => ({
      id: `prop:astral_${i}`,
      kind: (i % 2 === 0 ? 'crystal' : 'pillar') as 'crystal' | 'pillar',
      x: -900 + i * 64,
      y: 120,
      vx: 0,
      vy: 0,
      w: 40,
      h: 64,
      hp: 50,
      maxHp: 50,
      state: 'intact' as const,
    }));
    const players = Array.from({ length: 4 }, (_, i) =>
      makeBasePlayer({
        id: `p_${i}`,
        name: `Fighter${i + 1}`,
        isHost: i === 0,
        lastAckSeq: 120 + i,
        x: -300 + i * 200,
        y: 80.5,
      }),
    );
    const entities = Array.from({ length: 16 }, (_, i) => ({
      ...base.snapshot.entities[0]!,
      id: `ent_${i}`,
      x: -400 + i * 50,
      y: -80.5,
    }));
    const zones = Array.from({ length: 4 }, (_, i) => ({
      ...base.snapshot.zones[0]!,
      id: `zone_${i}`,
      x: -300 + i * 200,
    }));

    const heavyMsg: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        ...base.snapshot,
        arena: { ...base.snapshot.arena, platforms, props },
        players,
        entities,
        zones,
        events: [base.snapshot.events[0]!, base.snapshot.events[4]!],
      },
    };
    const jsonBytes = JSON.stringify(heavyMsg).length;
    const binBytes = encodeBinarySnapshot(heavyMsg).byteLength;
    expect(decodeBinarySnapshot(encodeBinarySnapshot(heavyMsg))).toEqual(heavyMsg);
    expect(1 - binBytes / jsonBytes).toBeGreaterThanOrEqual(0.74);
  });

  it('rejects malformed, truncated, trailing-byte, reserved-bit, out-of-range, invalid UTF-8, and fuzzed buffers without throwing', () => {
    // 1. Hot frame malformed checks
    expect(decodeBinaryClientFrame(new Uint8Array(0))).toBeNull();
    expect(decodeBinaryClientFrame(new Uint8Array([0x99, 1, 2, 3]))).toBeNull();
    expect(decodeBinaryServerFrame(new Uint8Array(0))).toBeNull();
    expect(decodeBinaryServerFrame(new Uint8Array([BIN_V1_OP_INPUT, 0, 0]))).toBeNull();

    const validInput = encodeBinaryInput({
      type: 'INPUT',
      seq: 1,
      moveX: 0.5,
      moveY: -0.5,
      jump: true,
      attack: false,
      special: false,
      shield: false,
      aimX: 0.25,
      aimY: 0.25,
    });
    // Truncated & trailing byte
    expect(decodeBinaryInput(validInput.slice(0, validInput.length - 1))).toBeNull();
    expect(decodeBinaryInput(new Uint8Array([...validInput, 0]))).toBeNull();
    // Reserved button bit 7 set
    const badBtn = validInput.slice();
    badBtn[1] = badBtn[1]! | 0x80;
    expect(decodeBinaryInput(badBtn)).toBeNull();
    // Dangling optional button bit when presence mask is 0
    const badDangling = encodeBinaryInput({
      type: 'INPUT',
      seq: 1,
      moveX: 0,
      moveY: 0,
      jump: false,
      attack: false,
      special: false,
      shield: false,
    });
    badDangling[1] = 1 << 4; // downSkill value bit without optMask bit
    expect(decodeBinaryInput(badDangling)).toBeNull();
    // Out-of-range axis (> 1) & NaN
    const badAxis = validInput.slice();
    new DataView(badAxis.buffer).setFloat32(7, 1.5, true);
    expect(decodeBinaryInput(badAxis)).toBeNull();
    new DataView(badAxis.buffer).setFloat32(7, Number.NaN, true);
    expect(decodeBinaryInput(badAxis)).toBeNull();

    // Negative / NaN PING & PONG
    const badPing = encodeBinaryPing({ type: 'PING', clientTimeMs: 10 });
    new DataView(badPing.buffer).setFloat64(1, -1, true);
    expect(decodeBinaryPing(badPing)).toBeNull();
    const badPong = encodeBinaryPong({ type: 'PONG', clientTimeMs: 10, serverTimeMs: 20 });
    new DataView(badPong.buffer).setFloat64(9, Number.POSITIVE_INFINITY, true);
    expect(decodeBinaryPong(badPong)).toBeNull();

    // 2. Snapshot truncation (every prefix!) & trailing byte
    const validSnap = encodeBinarySnapshot(makeFullSnapshot(true));
    for (
      let len = 0;
      len < validSnap.byteLength;
      len += Math.max(1, Math.floor(validSnap.byteLength / 40))
    ) {
      expect(decodeBinarySnapshot(validSnap.subarray(0, len))).toBeNull();
    }
    expect(decodeBinarySnapshot(new Uint8Array([...validSnap, 0x00]))).toBeNull();

    // 3. Invalid UTF-8 (overlong 0xC0 0xAF) in snapshot string fails decode
    const badUtf8 = encodeBinarySnapshot(makeFullSnapshot(false));
    const idx = badUtf8.indexOf(0x70); // 'p' in 'plat:main' or 'p1'
    expect(idx).toBeGreaterThan(0);
    badUtf8[idx] = 0xc0;
    badUtf8[idx + 1] = 0xaf;
    expect(decodeBinarySnapshot(badUtf8)).toBeNull();

    // 4. Deterministic fuzzing (500 random/mutated buffers): never throws, any accepted frame passes Zod & fastValidator
    const rng = mulberry32(0x2026b1a1);
    for (let i = 0; i < 500; i++) {
      let buf: Uint8Array;
      if (i % 2 === 0) {
        buf = validSnap.slice();
        const flips = 1 + Math.floor(rng() * 5);
        for (let f = 0; f < flips; f++) {
          buf[Math.floor(rng() * buf.length)] = Math.floor(rng() * 256);
        }
      } else {
        const len = Math.floor(rng() * 128);
        buf = new Uint8Array(len);
        for (let j = 0; j < len; j++) buf[j] = Math.floor(rng() * 256);
      }
      const c2s = decodeBinaryClientFrame(buf);
      if (c2s !== null && c2s.type === 'INPUT') {
        expect(InputFrameMessageSchema.safeParse(c2s).success).toBe(true);
        expect(isFastValidInputMessage(c2s)).toBe(true);
      }
      const s2c = decodeBinaryServerFrame(buf);
      if (s2c !== null && s2c.type === 'SNAPSHOT') {
        expect(SnapshotMessageSchema.safeParse(s2c).success).toBe(true);
        expect(isFastValidSnapshotMessage(s2c)).toBe(true);
      }
    }
  });

  it('maintains full schema parity on large entity/zone/event lists and safe-integer varuint bounds (#32.5)', () => {
    // 1. > 256 entities (270), > 64 zones (72), and > 256 events (300) round-trip cleanly under 512 KiB
    const base = makeFullSnapshot(false);
    const entities = Array.from({ length: 270 }, (_, i) => ({
      ...base.snapshot.entities[0]!,
      id: `e${i}`,
      x: i,
    }));
    const zones = Array.from({ length: 72 }, (_, i) => ({
      ...base.snapshot.zones[0]!,
      id: `z${i}`,
      x: i,
    }));
    const events = Array.from({ length: 300 }, (_, i) => ({
      k: 'fx' as const,
      preset: 'sparks' as const,
      x: i,
      y: i === 0 ? 0 : -i,
    }));
    const largeMsg: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        ...base.snapshot,
        tick: Number.MAX_SAFE_INTEGER,
        entities,
        zones,
        events,
      },
    };
    expect(SnapshotMessageSchema.safeParse(largeMsg).success).toBe(true);
    expect(isFastValidSnapshotMessage(largeMsg)).toBe(true);
    const encoded = encodeBinarySnapshot(largeMsg);
    const decoded = decodeBinarySnapshot(encoded);
    expect(decoded).toEqual(largeMsg);

    // 2. Unsafe integers (> Number.MAX_SAFE_INTEGER, e.g. 1e20) are rejected in parity by Zod,
    // fast validators, and BinaryWriter.vu (throwing RangeError without out-of-bounds buffer corruption)
    const unsafeSnap: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: { ...base.snapshot, tick: 1e20 },
    };
    expect(SnapshotMessageSchema.safeParse(unsafeSnap).success).toBe(false);
    expect(isFastValidSnapshotMessage(unsafeSnap)).toBe(false);
    expect(() => encodeBinarySnapshot(unsafeSnap)).toThrow(RangeError);
    expect(
      isFastValidInputMessage({
        type: 'INPUT',
        seq: 1e20,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(false);
  });

  it('round-trips PvP armor optExt bits (6..8) and arena collapse header bits (8..9) in 0x91 and rejects reserved arena bits', () => {
    const base = makeFullSnapshot(false);
    const withCollapseAndArmor: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        ...base.snapshot,
        arena: {
          ...base.snapshot.arena,
          collapseBounds: { left: -460.5, right: 460.5, top: -220, bottom: 340 },
          collapseProgress: 0.3333333333,
        },
        players: [
          makeBasePlayer({
            id: 'p_armored',
            armorHp: 64.5,
            maxArmorHp: 80,
            armorBroken: false,
          }),
          makeBasePlayer({
            id: 'p_broken',
            armorHp: 0,
            maxArmorHp: 110,
            armorBroken: true,
          }),
        ],
      },
    };
    const encoded = encodeBinarySnapshot(withCollapseAndArmor);
    const decoded = decodeBinarySnapshot(encoded);
    expect(decoded).toEqual(withCollapseAndArmor);
    expect(SnapshotMessageSchema.safeParse(decoded).success).toBe(true);
    expect(isFastValidSnapshotMessage(decoded)).toBe(true);

    // Arena header u16 flags live immediately after snapshot header (1 + 6 fields + 1 optMask + 1 mapId).
    // Verify reserved arena header bits (10..15, mask 0xfc00) are rejected cleanly.
    const smallMsg: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        tick: 1,
        roundTick: 1,
        phase: 'ROUND_ACTIVE',
        phaseTimeLeftSec: 10,
        round: 1,
        totalRounds: 3,
        arena: {
          mapId: 'crownhold_keep',
          blastZone: { ...BLAST_ZONE_DEFAULT },
          platforms: [],
          props: [],
          lavaY: null,
          suddenDeath: false,
          radius: R_BASE,
          baseRadius: R_BASE,
          minRadius: 480,
          shrinkWarning: false,
          bumpBorder: false,
          gravityX: 0,
          gravityY: GRAVITY_Y,
          frictionMult: 1,
          themeTint: null,
          collapseBounds: { left: -420, right: 420, top: -220, bottom: 340 },
          collapseProgress: 0.5,
        },
        players: [],
        entities: [],
        zones: [],
        events: [],
      },
    };
    const smallBytes = encodeBinarySnapshot(smallMsg);
    expect(decodeBinarySnapshot(smallBytes)).toEqual(smallMsg);
    // Offset breakdown for smallMsg:
    // [0]=0x91, [1]=tick(1), [2]=roundTick(1), [3]=phase, [4..5]=phaseTimeLeftSec(10->200*4=800->2B vu),
    // [6]=round(1), [7]=totalRounds(3), [8]=opt(0), [9]=mapId(0), [10..11]=arenaFlags(0x0300 -> [0x00, 0x03])
    expect(smallBytes[10]).toBe(0x00);
    expect(smallBytes[11]).toBe(0x03);
    const badArenaReservedBit10 = smallBytes.slice();
    badArenaReservedBit10[11] = badArenaReservedBit10[11]! | 0x04; // bit 10
    expect(decodeBinarySnapshot(badArenaReservedBit10)).toBeNull();
    const badArenaReservedBit15 = smallBytes.slice();
    badArenaReservedBit15[11] = badArenaReservedBit15[11]! | 0x80; // bit 15
    expect(decodeBinarySnapshot(badArenaReservedBit15)).toBeNull();
  });
});
