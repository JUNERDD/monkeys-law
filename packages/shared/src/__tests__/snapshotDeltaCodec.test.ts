import { describe, expect, it } from 'vitest';
import {
  BIN_V1_OP_INPUT,
  BIN_V1_OP_PONG,
  BIN_V1_OP_SNAPSHOT,
  BIN_V1_OP_SNAPSHOT_DELTA,
  BLAST_ZONE_DEFAULT,
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  ClientMessageSchema,
  ClientVisibilityMessageSchema,
  GRAVITY_Y,
  R_BASE,
  SNAPSHOT_BINARY_VERSION,
  SnapshotMessageSchema,
  createInitialEpochState,
  decodeBinaryServerFrame,
  decodeBinarySnapshot,
  encodeBinaryInput,
  encodeBinaryPong,
  encodeBinarySnapshot,
  isFastValidClientVisibilityMessage,
  isFastValidSnapshotMessage,
  mulberry32,
  type PackedPlatform,
  type PackedPlayer,
  type PackedProp,
  type PackedPveState,
  type PongMessage,
  type SnapshotMessage,
} from '../index.js';

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: '莓刃骑士Bramble',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 120.5,
    y: -44.2,
    vx: 185.5,
    vy: -210.4,
    aimX: 0.8,
    aimY: -0.2,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0.25,
    abilityCooldownRatio: 0.5,
    fallProgress: 0,
    score: 3,
    badgeEmoji: '👑',
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 42.5,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'run',
    actionTick: 12,
    attackDir: null,
    shieldHp: 90,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: 'katana',
    heldItemUses: 4,
    koType: null,
    lastAckSeq: 100,
    speedMult: 1.05,
    ...overrides,
  };
}

function makeRichPveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch_2c_sunspire_caravan',
    isSideQuest: false,
    chapterNumber: 7,
    chapterTitle: 'Sunspire Caravan Raid',
    chapterTitleZh: '第七章：日尖商队突围',
    difficulty: 'hard',
    waveIndex: 3,
    totalWaves: 6,
    enemiesRemaining: 5,
    enemiesDefeatedTotal: 19,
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
    ...overrides,
  };
}

function makePlatforms(count: number): PackedPlatform[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `plat:stage_${i}`,
    x: -1000 + i * 85,
    y: -260 + (i % 4) * 140,
    w: 190,
    h: 24,
    kind: i === 1 ? 'moving' : i === 2 ? 'breakable_floor' : i % 3 === 0 ? 'passthrough' : 'solid',
    passThrough: i % 3 === 0,
    vx: i === 1 ? 35 : 0,
    vy: 0,
    state: 'intact',
    ...(i === 2 ? { hp: 60, maxHp: 60, destructible: true } : {}),
    material: i % 2 === 0 ? 'stone' : 'wood',
    styleTag: i === 0 ? 'bridge' : 'island',
  }));
}

function makeProps(count: number): PackedProp[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `prop:stage_${i}`,
    kind: i % 3 === 0 ? 'barrel' : i % 3 === 1 ? 'crate' : 'pillar',
    x: -700 + i * 95,
    y: 132,
    vx: 0,
    vy: 0,
    w: 42,
    h: 50,
    hp: 40,
    maxHp: 40,
    state: 'intact',
    ...(i % 4 === 0 ? { z: -20 + i * 2 } : {}),
  }));
}

function makeSnapshot(
  tick: number,
  options: {
    mapId?: SnapshotMessage['snapshot']['arena']['mapId'];
    platforms?: PackedPlatform[];
    props?: PackedProp[];
    players?: PackedPlayer[];
    pveState?: PackedPveState;
    withArenaEvents?: boolean;
  } = {},
): SnapshotMessage {
  return {
    type: 'SNAPSHOT',
    snapshot: {
      tick,
      roundTick: tick,
      phase: 'ROUND_ACTIVE',
      phaseTimeLeftSec: Math.max(0, 80 - tick * 0.1),
      round: 2,
      totalRounds: 5,
      arena: {
        mapId: options.mapId ?? 'astral_colosseum',
        blastZone: { ...BLAST_ZONE_DEFAULT },
        playableBounds: { left: -1200, right: 1200, top: -700, bottom: 520 },
        worldBounds: { left: -2600, right: 2600, top: -1600, bottom: 1400 },
        beltPlane: { minZ: -120, maxZ: 120, groundY: 220, biomeTheme: 'castle_courtyard' },
        platforms: options.platforms ?? makePlatforms(24),
        props: options.props ?? makeProps(15),
        lavaY: 480.5,
        suddenDeath: false,
        radius: R_BASE,
        baseRadius: R_BASE,
        minRadius: 480,
        shrinkWarning: false,
        bumpBorder: true,
        gravityX: 0,
        gravityY: GRAVITY_Y,
        frictionMult: 1,
        themeTint: '#A855F7',
      },
      players: options.players ?? [
        makePlayer({
          id: 'hero_1',
          name: 'HeroOne',
          isHost: true,
          team: 'heroes',
          role: 'hero',
          hp: 160,
          maxHp: 200,
          mana: 90,
          maxMana: 120,
          pveWeaponId: 'blade_of_crownhold',
          companionId: 'glint_fox',
          potions: 3,
          tonics: 2,
          level: 14,
          x: -200 + tick * 4,
          y: 120,
        }),
        makePlayer({
          id: 'hero_2',
          name: 'HeroTwo',
          color: '#00BBF9',
          isHost: false,
          fighterId: 'peachy',
          team: 'heroes',
          role: 'hero',
          hp: 195,
          maxHp: 200,
          pveWeaponId: 'sunspire_glaive',
          x: 150 - tick * 3,
          y: 110,
          badgeEmoji: null,
          heldItem: null,
        }),
      ],
      entities: [],
      zones: [],
      events: [],
      ...(options.withArenaEvents
        ? {
            arenaEvents: [
              {
                id: 'aev_1',
                kind: 'hurricane_gale',
                phase: 'active',
                progress: 0.5,
                timeLeftSec: 4.5,
                focusX: 50,
                focusY: -20,
                dirX: -0.75,
              },
            ],
          }
        : {}),
      ...(options.pveState !== undefined ? { pveState: options.pveState } : {}),
    },
  };
}

describe('ClientVisibilityMessageSchema & fast validator', () => {
  it('validates valid CLIENT_VISIBILITY messages and rejects malformed or extra-key payloads', () => {
    const hiddenTrue = { type: 'CLIENT_VISIBILITY', hidden: true } as const;
    const hiddenFalse = { type: 'CLIENT_VISIBILITY', hidden: false } as const;

    expect(ClientVisibilityMessageSchema.parse(hiddenTrue)).toEqual(hiddenTrue);
    expect(ClientVisibilityMessageSchema.parse(hiddenFalse)).toEqual(hiddenFalse);
    expect(ClientMessageSchema.safeParse(hiddenTrue).success).toBe(true);
    expect(ClientMessageSchema.safeParse(hiddenFalse).success).toBe(true);
    expect(isFastValidClientVisibilityMessage(hiddenTrue)).toBe(true);
    expect(isFastValidClientVisibilityMessage(hiddenFalse)).toBe(true);

    const invalidCases: unknown[] = [
      null,
      undefined,
      'CLIENT_VISIBILITY',
      { type: 'CLIENT_VISIBILITY' },
      { type: 'CLIENT_VISIBILITY', hidden: 'true' },
      { type: 'CLIENT_VISIBILITY', hidden: 1 },
      { type: 'CLIENT_VISIBILITY', hidden: true, extra: 1 },
      { type: 'PING', hidden: true },
    ];
    for (const bad of invalidCases) {
      expect(ClientVisibilityMessageSchema.safeParse(bad).success).toBe(false);
      expect(isFastValidClientVisibilityMessage(bad)).toBe(false);
    }
  });
});

describe('Stateful Binary Snapshot Delta Codec (0x93)', () => {
  it('round-trips multi-tick PvP & PvE sequences with moving/destructible platforms, damaged props, enemy spawns/despawns, and pveState transitions', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();
    expect(encoder.getWireSeq()).toBe(0);
    expect(decoder.hasBaseline()).toBe(false);

    const basePlatforms = makePlatforms(24);
    const baseProps = makeProps(15);
    const pveA = makeRichPveState();

    // Tick 1: Initial keyframe (PvE active, arenaEvents present)
    const tick1 = makeSnapshot(100, {
      platforms: basePlatforms.map((p) => ({ ...p })),
      props: baseProps.map((p) => ({ ...p })),
      pveState: pveA,
      withArenaEvents: true,
    });
    const bytes1 = encoder.encode(tick1);
    expect(bytes1[0]).toBe(BIN_V1_OP_SNAPSHOT_DELTA);
    expect(encoder.getWireSeq()).toBe(1);
    const res1 = decoder.decode(bytes1);
    expect(res1).not.toBeNull();
    expect(decoder.hasBaseline()).toBe(true);
    expect(res1?.message).toEqual(tick1);
    expect(res1?.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });
    expect(isFastValidSnapshotMessage(res1?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(res1?.message).success).toBe(true);

    // Tick 2: Delta with 1 moving platform, 1 cracked platform, 1 ignited barrel, unchanged pveState, +1 spawned enemy
    const plats2 = basePlatforms.map((p) => ({ ...p }));
    plats2[1]!.x += 12.5;
    plats2[1]!.vx = 40;
    plats2[2]!.hp = 25;
    plats2[2]!.state = 'cracked';
    const props2 = baseProps.map((p) => ({ ...p }));
    props2[0]!.hp = 12.5;
    props2[0]!.state = 'ignited';
    props2[0]!.fuseTicks = 30;
    props2[0]!.corrupted = true;
    const enemy1 = makePlayer({
      id: 'enemy_001',
      name: 'Warden Crag',
      color: '#9B5DE5',
      isBot: true,
      isHost: false,
      fighterId: 'aubergoliath',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'warden_crag',
      hp: 450,
      maxHp: 500,
      bossPhase: 2,
      bossEnraged: true,
      z: 32.5,
      x: 420,
      y: 100,
    });
    const tick2 = makeSnapshot(101, {
      platforms: plats2,
      props: props2,
      players: [...tick1.snapshot.players, enemy1],
      pveState: makeRichPveState(), // distinct object, identical JSON -> pveStateMode = 1 (0 bytes)
      withArenaEvents: false,
    });
    const bytes2 = encoder.encode(tick2, { serverDropped: 3 });
    const res2 = decoder.decode(bytes2);
    expect(res2?.message).toEqual(tick2);
    expect(res2?.wireMeta).toEqual({ wireSeq: 2, serverDropped: 3 });
    expect(isFastValidSnapshotMessage(res2?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(res2?.message).success).toBe(true);

    // Tick 3: Static platform & prop removed (layout change triggers full list without keyframe),
    // enemy despawns, hero mutates static fields (host migration + weapon/companion swap), pveState mutates
    const plats3 = plats2.filter((_, i) => i !== 2);
    const props3 = props2.filter((_, i) => i !== 0);
    const hero1Swapped = makePlayer({
      ...tick1.snapshot.players[0]!,
      isHost: false,
      pveWeaponId: 'sunspire_katana',
      companionId: undefined,
      x: 45.5,
    });
    const hero2Host = makePlayer({
      ...tick1.snapshot.players[1]!,
      isHost: true,
      name: 'NewHost',
      x: 80.2,
    });
    const pveB = makeRichPveState({
      enemiesRemaining: 4,
      enemiesDefeatedTotal: 20,
      partyGold: 275,
    });
    const tick3 = makeSnapshot(102, {
      platforms: plats3,
      props: props3,
      players: [hero1Swapped, hero2Host],
      pveState: pveB,
    });
    const bytes3 = encoder.encode(tick3, { serverDropped: -9 }); // negative clamps to 0
    const res3 = decoder.decode(bytes3);
    expect(res3?.message).toEqual(tick3);
    expect(res3?.wireMeta).toEqual({ wireSeq: 3, serverDropped: 0 });
    expect(isFastValidSnapshotMessage(res3?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(res3?.message).success).toBe(true);

    // Tick 4: pveState clears to undefined (PvP transition without map change)
    const tick4 = makeSnapshot(103, {
      platforms: plats3.map((p) => ({ ...p })),
      props: props3.map((p) => ({ ...p })),
      players: [
        { ...hero1Swapped, x: 52.5, y: 118 },
        { ...hero2Host, x: 84.0, y: 109 },
      ],
      pveState: undefined,
    });
    const bytes4 = encoder.encode(tick4, { serverDropped: 2.9 }); // floors to 2
    const res4 = decoder.decode(bytes4);
    expect(res4?.message).toEqual(tick4);
    expect(res4?.wireMeta).toEqual({ wireSeq: 4, serverDropped: 2 });
    expect(res4?.message.type === 'SNAPSHOT' && res4.message.snapshot.pveState).toBeUndefined();
    expect(isFastValidSnapshotMessage(res4?.message)).toBe(true);

    // Tick 5: mapId change automatically forces a self-contained keyframe
    const tick5 = makeSnapshot(104, {
      mapId: 'sky_citadel',
      platforms: makePlatforms(10),
      props: makeProps(6),
      players: [hero1Swapped, hero2Host],
      pveState: undefined,
    });
    const bytes5 = encoder.encode(tick5);
    const freshDecoder = new BinarySnapshotDecoder();
    const res5Fresh = freshDecoder.decode(bytes5);
    expect(res5Fresh?.message).toEqual(tick5);
    expect(res5Fresh?.wireMeta).toEqual({ wireSeq: 5, serverDropped: 0 });
    expect(decoder.decode(bytes5)?.message).toEqual(tick5);
  });

  it('achieves >65% byte-size reduction vs 0x91 full snapshot on a 24-platform + 15-prop + pveState frame', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();

    const players4: PackedPlayer[] = [
      makePlayer({
        id: 'p1',
        name: 'BrambleHero',
        team: 'heroes',
        role: 'hero',
        pveWeaponId: 'blade_of_crownhold',
        companionId: 'glint_fox',
      }),
      makePlayer({
        id: 'p2',
        name: 'PeachyKnight',
        color: '#00BBF9',
        isHost: false,
        fighterId: 'peachy',
        team: 'heroes',
        role: 'hero',
        pveWeaponId: 'sunspire_glaive',
        companionId: 'ember_owl',
      }),
      makePlayer({
        id: 'p3',
        name: 'CitrusMage',
        color: '#8AC926',
        isHost: false,
        fighterId: 'zestlock',
        team: 'heroes',
        role: 'hero',
        pveWeaponId: 'frost_halberd',
      }),
      makePlayer({
        id: 'p4',
        name: 'GoliathTank',
        color: '#FFCA3A',
        isHost: false,
        fighterId: 'aubergoliath',
        team: 'heroes',
        role: 'hero',
        pveWeaponId: 'ironpaw_maul',
      }),
    ];

    const keyframeSnap = makeSnapshot(500, {
      platforms: makePlatforms(24),
      props: makeProps(15),
      players: players4,
      pveState: makeRichPveState(),
    });
    const deltaSnap = makeSnapshot(501, {
      platforms: makePlatforms(24),
      props: makeProps(15),
      players: players4.map((p, idx) => ({
        ...p,
        x: p.x + 8.5 + idx,
        y: p.y - 3.2,
        vx: 140.5,
        vy: -45.5,
        actionTick: p.actionTick + 1,
        lastAckSeq: (p.lastAckSeq ?? 0) + 1,
      })),
      pveState: makeRichPveState(),
    });

    const full0x91Bytes = encodeBinarySnapshot(deltaSnap);
    const keyframeBytes = encoder.encode(keyframeSnap);
    const deltaBytes = encoder.encode(deltaSnap);

    expect(decoder.decode(keyframeBytes)?.message).toEqual(keyframeSnap);
    const decodedDelta = decoder.decode(deltaBytes);
    expect(decodedDelta?.message).toEqual(deltaSnap);
    expect(isFastValidSnapshotMessage(decodedDelta?.message)).toBe(true);

    const reduction = 1 - deltaBytes.byteLength / full0x91Bytes.byteLength;
    expect(full0x91Bytes.byteLength).toBeGreaterThan(1000);
    expect(reduction).toBeGreaterThan(0.65);
  });

  it('handles >64 distinct spawning/despawning enemies via bounded 64-slot LRU eviction without desyncing active heroes', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();

    const hero = makePlayer({
      id: 'hero_persistent',
      name: 'PersistentHero',
      team: 'heroes',
      role: 'hero',
      pveWeaponId: 'blade_of_crownhold',
      companionId: 'glint_fox',
    });
    const platforms = makePlatforms(6);
    const props = makeProps(4);

    // Keyframe establishes hero at slot 0
    const kf = makeSnapshot(1, { platforms, props, players: [hero] });
    expect(decoder.decode(encoder.encode(kf))?.message).toEqual(kf);

    // Spawn 80 distinct enemies across ticks (exceeding 64-slot table cap without a keyframe)
    for (let wave = 0; wave < 80; wave++) {
      const enemy = makePlayer({
        id: `enemy_wave_${wave}`,
        name: `Goblin_${wave}`,
        color: '#9B5DE5',
        isBot: true,
        isHost: false,
        team: 'enemies',
        role: 'minion',
        enemyKind: 'bomb_goblin',
        x: 300 + wave,
        y: 120,
      });
      const snap = makeSnapshot(wave + 2, {
        platforms,
        props,
        players: [{ ...hero, x: hero.x + wave }, enemy],
      });
      const bytes = encoder.encode(snap);
      const decoded = decoder.decode(bytes);
      expect(decoded?.message).toEqual(snap);
      expect(decoded?.wireMeta?.wireSeq).toBe(wave + 2);
      expect(isFastValidSnapshotMessage(decoded?.message)).toBe(true);
    }

    // Hero stays cached and compact on tick 82 even after 80 enemy evictions
    const finalSnap = makeSnapshot(82, {
      platforms,
      props,
      players: [{ ...hero, x: 999 }],
    });
    const finalBytes = encoder.encode(finalSnap);
    expect(decoder.decode(finalBytes)?.message).toEqual(finalSnap);
  });

  it('isolates encoder and decoder baselines from in-place caller mutations', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();

    const snap = makeSnapshot(10, {
      platforms: makePlatforms(4),
      props: makeProps(3),
      pveState: makeRichPveState(),
    });
    const firstDecoded = decoder.decode(encoder.encode(snap));
    expect(firstDecoded?.message).toEqual(snap);

    // Mutate BOTH caller's original input objects AND decoder's returned output objects in-place
    snap.snapshot.tick = 11;
    snap.snapshot.arena.platforms[0]!.x += 77.5;
    snap.snapshot.arena.props[0]!.hp = 12;
    snap.snapshot.pveState!.partyGold = 999;

    if (firstDecoded?.message.type === 'SNAPSHOT') {
      firstDecoded.message.snapshot.arena.platforms[1]!.y = -9999;
      firstDecoded.message.snapshot.arena.props[1]!.hp = 0;
      firstDecoded.message.snapshot.pveState!.partyGold = 0;
    }

    const secondDecoded = decoder.decode(encoder.encode(snap));
    expect(secondDecoded?.message).toEqual(snap);
    expect(isFastValidSnapshotMessage(secondDecoded?.message)).toBe(true);
  });

  it('supports 0x92 PONG, 0x91 baseline seeding, reset/reconnect recovery, and preserves stateless decodeBinaryServerFrame', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();

    // 0x92 PONG passes through without setting baseline
    const pong: PongMessage = { type: 'PONG', clientTimeMs: 1234.5, serverTimeMs: 1250.25 };
    const pongBytes = encodeBinaryPong(pong);
    expect(pongBytes[0]).toBe(BIN_V1_OP_PONG);
    expect(decoder.decode(pongBytes)).toEqual({ message: pong });
    expect(decoder.hasBaseline()).toBe(false);
    expect(decodeBinaryServerFrame(pongBytes)).toEqual(pong);

    // 0x91 stateless full snapshot seeds decoder baseline and stays intact in stateless API
    const fullSnap = makeSnapshot(20, { pveState: makeRichPveState() });
    const full0x91 = encodeBinarySnapshot(fullSnap);
    expect(full0x91[0]).toBe(BIN_V1_OP_SNAPSHOT);
    expect(decodeBinaryServerFrame(full0x91)).toEqual(fullSnap);
    const seeded = decoder.decode(full0x91);
    expect(seeded).toEqual({ message: fullSnap });
    expect(seeded?.wireMeta).toBeUndefined();
    expect(decoder.hasBaseline()).toBe(true);

    // Verify 0x91-seeded baseline genuinely feeds a subsequent 0x93 non-keyframe delta
    // (when players are defined as new IDs, platforms/props/pveState are reused from 0x91!)
    const seededEncoder = new BinarySnapshotEncoder();
    seededEncoder.encode(fullSnap); // keyframe populates encoder with same platforms/props/pveState
    const deltaAfter0x91Snap = makeSnapshot(21, {
      platforms: fullSnap.snapshot.arena.platforms.map((p) => ({ ...p })),
      props: fullSnap.snapshot.arena.props.map((p) => ({ ...p })),
      players: [makePlayer({ id: 'fresh_p1', name: 'FreshHero', x: 55, y: 120 })],
      pveState: makeRichPveState(),
    });
    const deltaAfter0x91Bytes = seededEncoder.encode(deltaAfter0x91Snap);
    expect(deltaAfter0x91Bytes[3]! & 0x01).toBe(0); // non-keyframe delta!
    const decodedAfter0x91 = decoder.decode(deltaAfter0x91Bytes);
    expect(decodedAfter0x91?.message).toEqual(deltaAfter0x91Snap);
    expect(decodedAfter0x91?.wireMeta).toEqual({ wireSeq: 2, serverDropped: 0 });
    expect(isFastValidSnapshotMessage(decodedAfter0x91?.message)).toBe(true);

    // Delta before keyframe on a fresh decoder is rejected cleanly
    const kfBytes = encoder.encode(fullSnap);
    const deltaSnap = makeSnapshot(21, { pveState: makeRichPveState() });
    const deltaBytes = encoder.encode(deltaSnap);
    const coldDecoder = new BinarySnapshotDecoder();
    expect(coldDecoder.decode(deltaBytes)).toBeNull();
    expect(coldDecoder.hasBaseline()).toBe(false);

    // Reset + forced keyframe recovery (decoder resets mid-stream, server sends forceKeyframe: true)
    expect(coldDecoder.decode(kfBytes)?.message).toEqual(fullSnap);
    expect(coldDecoder.decode(deltaBytes)?.message).toEqual(deltaSnap);
    coldDecoder.reset();
    expect(coldDecoder.hasBaseline()).toBe(false);
    expect(coldDecoder.decode(encoder.encode(makeSnapshot(22)))).toBeNull();

    const recoverySnap = makeSnapshot(23, { pveState: makeRichPveState({ partyGold: 500 }) });
    const recoveryKf = encoder.encode(recoverySnap, { forceKeyframe: true, serverDropped: 7 });
    const recovered = coldDecoder.decode(recoveryKf);
    expect(recovered?.message).toEqual(recoverySnap);
    expect(recovered?.wireMeta).toEqual({ wireSeq: 4, serverDropped: 7 });
    expect(coldDecoder.hasBaseline()).toBe(true);

    // Subsequent delta after recovery decodes cleanly
    const postRecovery = makeSnapshot(24, { pveState: makeRichPveState({ partyGold: 500 }) });
    const postDecoded = coldDecoder.decode(encoder.encode(postRecovery));
    expect(postDecoded?.message).toEqual(postRecovery);
    expect(postDecoded?.wireMeta).toEqual({ wireSeq: 5, serverDropped: 0 });

    // Full encoder reset restarts wireSeq at 0 -> 1
    encoder.reset();
    expect(encoder.getWireSeq()).toBe(0);
    const afterReset = encoder.encode(postRecovery);
    expect(encoder.getWireSeq()).toBe(1);
    expect(coldDecoder.decode(afterReset)?.wireMeta).toEqual({ wireSeq: 1, serverDropped: 0 });
  });

  it('rejects truncated, trailing-byte, invalid-flag, corrupted, and fuzzed buffers without corrupting baseline state', () => {
    const encoder = new BinarySnapshotEncoder();
    const decoder = new BinarySnapshotDecoder();

    const snap1 = makeSnapshot(1, { pveState: makeRichPveState() });
    const snap2 = makeSnapshot(2, { pveState: makeRichPveState() });
    const snap3 = makeSnapshot(3, { pveState: makeRichPveState() });

    const kfBytes = encoder.encode(snap1);
    const delta2Bytes = encoder.encode(snap2);
    const delta3Bytes = encoder.encode(snap3);

    // Reject unknown/C2S/empty frames
    expect(decoder.decode(new Uint8Array(0))).toBeNull();
    expect(decoder.decode(new Uint8Array([0xfe, 1, 2, 3]))).toBeNull();
    expect(
      decoder.decode(
        encodeBinaryInput({
          type: 'INPUT',
          seq: 1,
          moveX: 0,
          moveY: 0,
          jump: false,
          attack: false,
          special: false,
          shield: false,
        }),
      ),
    ).toBeNull();
    expect(
      encodeBinaryInput({
        type: 'INPUT',
        seq: 0,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      })[0],
    ).toBe(BIN_V1_OP_INPUT);

    // Establish valid baseline
    expect(decoder.decode(kfBytes)?.message).toEqual(snap1);
    expect(decoder.decode(delta2Bytes)?.message).toEqual(snap2);

    // Every truncated prefix and trailing byte fails without breaking decoder baseline
    for (
      let len = 0;
      len < delta3Bytes.byteLength;
      len += Math.max(1, Math.floor(delta3Bytes.byteLength / 30))
    ) {
      expect(decoder.decode(delta3Bytes.subarray(0, len))).toBeNull();
    }
    expect(decoder.decode(new Uint8Array([...delta3Bytes, 0x00]))).toBeNull();

    // Reserved flag bits (bits 6..7) and invalid pveStateMode === 3 fail
    const badReservedFlags = delta3Bytes.slice();
    badReservedFlags[3] = badReservedFlags[3]! | 0x40;
    expect(decoder.decode(badReservedFlags)).toBeNull();

    const badPveMode = delta3Bytes.slice();
    badPveMode[3] = (badPveMode[3]! & ~0x30) | 0x30;
    expect(decoder.decode(badPveMode)).toBeNull();

    // Keyframe with pveStateMode = 1 (unchanged) or platformsFull = 0 is invalid
    const badKfUnchangedPve = kfBytes.slice();
    badKfUnchangedPve[3] = (badKfUnchangedPve[3]! & ~0x30) | 0x10;
    expect(decoder.decode(badKfUnchangedPve)).toBeNull();

    const badKfPartialPlats = kfBytes.slice();
    badKfPartialPlats[3] = badKfPartialPlats[3]! & ~0x02;
    expect(decoder.decode(badKfPartialPlats)).toBeNull();

    // wireSeq = 0 is invalid
    const badSeq = delta3Bytes.slice();
    badSeq[1] = 0;
    expect(decoder.decode(badSeq)).toBeNull();

    // Atomic encoder safety: failed encode (unsafe integer) leaves wireSeq & baseline untouched
    const seqBeforeThrow = encoder.getWireSeq();
    expect(() => encoder.encode({ ...snap3, snapshot: { ...snap3.snapshot, tick: 1e20 } })).toThrow(
      RangeError,
    );
    expect(encoder.getWireSeq()).toBe(seqBeforeThrow);

    // Valid delta3 STILL decodes cleanly after all rejected frames!
    expect(decoder.decode(delta3Bytes)?.message).toEqual(snap3);

    // Deterministic fuzzing (500 mutated & random buffers): never throws, any accepted frame passes Zod & fastValidator
    const rng = mulberry32(0x93d317a5);
    const fuzzDecoder = new BinarySnapshotDecoder();
    expect(fuzzDecoder.decode(kfBytes)?.message).toEqual(snap1);
    for (let i = 0; i < 500; i++) {
      let buf: Uint8Array;
      if (i % 2 === 0) {
        buf = (i % 4 === 0 ? kfBytes : delta2Bytes).slice();
        const flips = 1 + Math.floor(rng() * 4);
        for (let f = 0; f < flips; f++) {
          buf[Math.floor(rng() * buf.length)] = Math.floor(rng() * 256);
        }
      } else {
        const len = Math.floor(rng() * 128);
        buf = new Uint8Array(len);
        for (let j = 0; j < len; j++) buf[j] = Math.floor(rng() * 256);
      }
      const decoded = fuzzDecoder.decode(buf);
      if (decoded !== null && decoded.message.type === 'SNAPSHOT') {
        expect(isFastValidSnapshotMessage(decoded.message)).toBe(true);
        expect(SnapshotMessageSchema.safeParse(decoded.message).success).toBe(true);
      }
    }
  });

  it('encodes conditional optExt u16 with 0 extra PvP bytes, round-trips all 6 optExt fields + epoch/cutscene pveState, and rejects reserved bits', () => {
    expect(SNAPSHOT_BINARY_VERSION).toBe(3);

    // 1. Standard PvP player without optExt uses 0 extra bytes and clears bit 10 / bit 27
    const pvpPlayer = makePlayer({ id: 'pvp_1', name: 'A', color: '#112233' });
    const pvpSnap = makeSnapshot(10, {
      platforms: [],
      props: [],
      players: [pvpPlayer],
      pveState: undefined,
    });
    const pvp0x91 = encodeBinarySnapshot(pvpSnap);
    expect(decodeBinarySnapshot(pvp0x91)).toEqual(pvpSnap);

    // Adding optExt with 1 u8 field adds exactly 2 (optExt u16) + 1 (awakenedTier u8) = 3 bytes in 0x91
    const awakenedSnap = makeSnapshot(10, {
      platforms: [],
      props: [],
      players: [{ ...pvpPlayer, awakenedTier: 2 }],
      pveState: undefined,
    });
    const awakened0x91 = encodeBinarySnapshot(awakenedSnap);
    expect(awakened0x91.byteLength - pvp0x91.byteLength).toBe(3);
    expect(decodeBinarySnapshot(awakened0x91)).toEqual(awakenedSnap);

    // Verify 0x93 delta codec also pays 0 extra bytes when optExt is omitted vs present
    const pvpDeltaEnc = new BinarySnapshotEncoder();
    const pvpDeltaDec = new BinarySnapshotDecoder();
    const pvpKf = pvpDeltaEnc.encode(pvpSnap);
    expect(pvpDeltaDec.decode(pvpKf)?.message).toEqual(pvpSnap);
    const pvpDeltaPlain = pvpDeltaEnc.encode(
      makeSnapshot(11, { platforms: [], props: [], players: [pvpPlayer], pveState: undefined }),
    );
    expect(pvpDeltaDec.decode(pvpDeltaPlain)).not.toBeNull();
    const pvpDeltaWithExt = pvpDeltaEnc.encode(
      makeSnapshot(12, {
        platforms: [],
        props: [],
        players: [{ ...pvpPlayer, awakenedTier: 2 }],
        pveState: undefined,
      }),
    );
    expect(pvpDeltaWithExt.byteLength).toBeGreaterThan(pvpDeltaPlain.byteLength);
    expect(pvpDeltaDec.decode(pvpDeltaWithExt)?.message.type).toBe('SNAPSHOT');
    const pvpDeltaBackToPlain = pvpDeltaEnc.encode(
      makeSnapshot(13, { platforms: [], props: [], players: [pvpPlayer], pveState: undefined }),
    );
    expect(pvpDeltaBackToPlain.byteLength).toBe(pvpDeltaPlain.byteLength);
    expect(pvpDeltaDec.decode(pvpDeltaBackToPlain)).not.toBeNull();

    // 2. Full optExt round-trip (all 6 fields + edge values) across 0x91 and 0x93 delta transitions
    const epoch = {
      ...createInitialEpochState(),
      cycle: 'convergence_act5' as const,
      rewindCount: 1,
      chronometerAnchorSource: 'gorim_backup_casing' as const,
      chronometerMainspringSnapped: true,
      oracleRememberedHeroIds: ['bramble' as const, 'gilded' as const],
      plantedSeals: [
        'seal_crownlands_quarantine' as const,
        'seal_highpeaks_bridge_oath' as const,
        'seal_sunspire_true_ledger' as const,
        'seal_ironcrypt_20tick_audit' as const,
        'seal_brassharbor_ark_manifest' as const,
        'seal_astral_blindfold_shard' as const,
      ],
      blindSpotFlags: ['evacuated_flooded_valley' as const, 'preserved_20tick_test_souls' as const],
      awakenedFighterIds: ['bramble' as const, 'gilded' as const, 'vesper_playable' as const],
      unlockedChallengerIds: ['aeris_playable' as const, 'vesper_playable' as const],
    };
    const pveWithEpoch = makeRichPveState({
      missionId: 'ch20_unwritten_dawn',
      chapterNumber: 20,
      stageStyle: 'walkable_town',
      currentTownId: 'town_starlight_cloister',
      talkedNpcIds: ['elder_rowan', 'npc_cloister_vesper'],
      unlockedNodeIds: Array.from({ length: 64 }, (_, i) => `node_${i}`),
      completedNodeIds: Array.from({ length: 43 }, (_, i) => `node_${i}`),
      epochState: epoch,
      activeCutscene: {
        scriptId: 'act5_ch20_six_hero_clash',
        elapsedTicks: 180,
        skippable: true,
        mode: 'playable_setpiece',
      },
    });

    const bossWithAllOptExt = makePlayer({
      id: 'boss_vellum',
      name: 'High Censor Vellum',
      color: '#F5F0E1',
      isBot: true,
      isHost: false,
      fighterId: 'vesper_playable',
      team: 'enemies',
      role: 'boss',
      enemyKind: 'censor_vellum',
      hp: 920,
      maxHp: 920,
      bossPhase: 3,
      bossEnraged: true,
      chalk: 80,
      heldSketchId: 'sk_quill_01',
      awakenedTier: 2,
      visualTier: 'boss_bespoke_rig',
      rigPartMask: 0x007f,
      cutscenePose: 6,
      veilGlitchPct: 0.75,
      sealAuraMask: 0x3f,
    });
    const edgeZeroOptExt = makePlayer({
      id: 'hero_edge',
      name: 'EdgeHero',
      fighterId: 'solenne_playable',
      awakenedTier: 0,
      visualTier: 'minion_compact',
      rigPartMask: 0xffff,
      cutscenePose: 255,
      veilGlitchPct: 0.3333333333,
      sealAuraMask: 0,
    });

    const fullExtSnap = makeSnapshot(200, {
      platforms: makePlatforms(4),
      props: makeProps(3),
      players: [bossWithAllOptExt, edgeZeroOptExt],
      pveState: pveWithEpoch,
    });

    // 0x91 stateless full snapshot
    const fullExt0x91 = encodeBinarySnapshot(fullExtSnap);
    const decodedExt0x91 = decodeBinarySnapshot(fullExt0x91);
    expect(decodedExt0x91).toEqual(fullExtSnap);
    expect(isFastValidSnapshotMessage(decodedExt0x91)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(decodedExt0x91).success).toBe(true);

    // 0x93 stateful keyframe -> delta with optExt mutation -> delta clearing optExt back to undefined
    const enc = new BinarySnapshotEncoder();
    const dec = new BinarySnapshotDecoder();
    const kfBytes = enc.encode(fullExtSnap);
    expect(dec.decode(kfBytes)?.message).toEqual(fullExtSnap);

    const deltaMutated = makeSnapshot(201, {
      platforms: fullExtSnap.snapshot.arena.platforms,
      props: fullExtSnap.snapshot.arena.props,
      players: [
        { ...bossWithAllOptExt, rigPartMask: 0x003f, veilGlitchPct: 0.25, sealAuraMask: 0x15 },
        pvpPlayer,
      ],
      pveState: pveWithEpoch,
    });
    const deltaBytes1 = enc.encode(deltaMutated);
    const decDelta1 = dec.decode(deltaBytes1);
    expect(decDelta1?.message).toEqual(deltaMutated);
    expect(isFastValidSnapshotMessage(decDelta1?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(decDelta1?.message).success).toBe(true);

    // 3. Reject malformed reserved optExt bits (bits 6..15) and zero optExt when bit 10 is set
    const badOptExtReserved = awakened0x91.slice();
    // Locate the optExt u16 bytes in awakened0x91 by scanning for the 0x01 0x00 following bf bit 10 (0x04 in high byte of bf)
    // Flip bit 15 of optExt (0x80 in second byte of optExt) after finding bf (bit 10 set -> 0x04 in bf high byte)
    let foundBad = false;
    for (let i = 10; i < badOptExtReserved.length - 8; i++) {
      // bf has connected(4)|isHost(2)|facing(128)|grounded(256)|badge(512)|hasOptExt(1024) = 0x0786 -> [0x86, 0x07]
      if (badOptExtReserved[i] === 0x86 && badOptExtReserved[i + 1] === 0x07) {
        // opt u32 is at i+2..i+5, optExt u16 is at i+6..i+7 (should be [0x01, 0x00])
        expect(badOptExtReserved[i + 6]).toBe(0x01);
        expect(badOptExtReserved[i + 7]).toBe(0x00);

        const withReservedOptExt = badOptExtReserved.slice();
        withReservedOptExt[i + 7] = 0x80; // reserved bit 15
        expect(decodeBinarySnapshot(withReservedOptExt)).toBeNull();

        const withReservedOptExtBit9 = badOptExtReserved.slice();
        withReservedOptExtBit9[i + 7] = 0x02; // reserved bit 9 (first reserved bit after armorBroken bit 8)
        expect(decodeBinarySnapshot(withReservedOptExtBit9)).toBeNull();

        const withZeroOptExt = badOptExtReserved.slice();
        withZeroOptExt[i + 6] = 0x00; // dangling HAS_EXT_OPT_MASK with optExt=0
        expect(decodeBinarySnapshot(withZeroOptExt)).toBeNull();

        const withReservedBf = badOptExtReserved.slice();
        withReservedBf[i + 1] = 0x0f; // reserved bit 11 set
        expect(decodeBinarySnapshot(withReservedBf)).toBeNull();

        foundBad = true;
        break;
      }
    }
    expect(foundBad).toBe(true);
  });

  it('round-trips PvP armor optExt bits (6..8) and arena collapse header fields across 0x93 keyframe and delta frames', () => {
    const enc = new BinarySnapshotEncoder();
    const dec = new BinarySnapshotDecoder();

    const p1Base = makePlayer({
      id: 'pvp_a',
      name: 'Alpha',
      armorHp: 80,
      maxArmorHp: 80,
      armorBroken: false,
    });
    const p2Base = makePlayer({
      id: 'pvp_b',
      name: 'Bravo',
      color: '#00BBF9',
      isHost: false,
      armorHp: 104,
      maxArmorHp: 104,
      armorBroken: false,
    });

    const kfSnap = makeSnapshot(100, {
      platforms: makePlatforms(4),
      props: makeProps(2),
      players: [p1Base, p2Base],
      pveState: undefined,
    });
    kfSnap.snapshot.arena.collapseBounds = { left: -900, right: 900, top: -600, bottom: 600 };
    kfSnap.snapshot.arena.collapseProgress = 0.25;

    const kfDecoded = dec.decode(enc.encode(kfSnap));
    expect(kfDecoded?.message).toEqual(kfSnap);
    expect(isFastValidSnapshotMessage(kfDecoded?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(kfDecoded?.message).success).toBe(true);

    // Tick 2: armor depletes & breaks on p1, collapseBounds shrinks, collapseProgress reaches 1
    const deltaSnap = makeSnapshot(101, {
      platforms: kfSnap.snapshot.arena.platforms,
      props: kfSnap.snapshot.arena.props,
      players: [
        { ...p1Base, armorHp: 0, maxArmorHp: 80, armorBroken: true },
        { ...p2Base, armorHp: 52.5, maxArmorHp: 104, armorBroken: false },
      ],
      pveState: undefined,
    });
    deltaSnap.snapshot.arena.collapseBounds = { left: -420, right: 420, top: -220, bottom: 340 };
    deltaSnap.snapshot.arena.collapseProgress = 1;

    const deltaDecoded = dec.decode(enc.encode(deltaSnap));
    expect(deltaDecoded?.message).toEqual(deltaSnap);
    expect(isFastValidSnapshotMessage(deltaDecoded?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(deltaDecoded?.message).success).toBe(true);

    // Tick 3: optional collapse & armor fields cleared back to undefined
    const clearedSnap = makeSnapshot(102, {
      platforms: kfSnap.snapshot.arena.platforms,
      props: kfSnap.snapshot.arena.props,
      players: [
        makePlayer({ id: 'pvp_a', name: 'Alpha' }),
        makePlayer({ id: 'pvp_b', name: 'Bravo', color: '#00BBF9', isHost: false }),
      ],
      pveState: undefined,
    });
    const clearedDecoded = dec.decode(enc.encode(clearedSnap));
    expect(clearedDecoded?.message).toEqual(clearedSnap);
    expect(isFastValidSnapshotMessage(clearedDecoded?.message)).toBe(true);
    expect(SnapshotMessageSchema.safeParse(clearedDecoded?.message).success).toBe(true);
  });
});
