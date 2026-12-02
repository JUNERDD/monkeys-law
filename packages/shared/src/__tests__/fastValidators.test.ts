import { describe, expect, it } from 'vitest';
import {
  ARMOR_MAX_CAP_HP,
  BLAST_ZONE_DEFAULT,
  InputFrameMessageSchema,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_STAGE_PLATFORMS,
  ServerSnapshotSchema,
  SnapshotMessageSchema,
  createInitialEpochState,
  isFastValidInputMessage,
  isFastValidSnapshotMessage,
  type InputFrameMessage,
  type PackedArenaEvent,
  type PackedEntity,
  type PackedPlatform,
  type PackedPlayer,
  type PackedProp,
  type PackedPveState,
  type PackedZone,
  type SensoryEvent,
  type ServerSnapshot,
} from '../index.js';

function makePlayer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedPlayer = {
    id: 'p1',
    name: 'Alice',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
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
    score: 2,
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
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: 'hammer',
    heldItemUses: 3,
    koType: null,
  };
  return { ...base, ...overrides };
}

function makeFullOptionalPlayer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return makePlayer({
    upSpecialCooldownRatio: 0.25,
    downSpecialCooldownRatio: 0.5,
    ultimateCharge: 85,
    ultimateActiveTicks: 12,
    comboCount: 4,
    comboDamage: 38.5,
    activeWeaponKind: 'katana',
    heldItemMaxUses: 5,
    team: 'enemies',
    role: 'boss',
    enemyKind: 'warden_crag',
    hp: 420,
    maxHp: 500,
    bossPhase: 2,
    bossEnraged: true,
    downedReviveProgress: 0.4,
    z: -48,
    mana: 75,
    maxMana: 100,
    pveWeaponId: 'molten_greatsword',
    companionId: 'pippin_jay',
    mountKind: 'war_boar',
    titanTicks: 120,
    potions: 3,
    tonics: 2,
    level: 7,
    ...overrides,
  });
}

function makePlatform(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedPlatform = {
    id: 'main_deck',
    x: 0,
    y: 160,
    w: 1680,
    h: 48,
    kind: 'solid',
    passThrough: false,
    vx: 0,
    vy: 0,
    state: 'intact',
    material: 'stone',
    styleTag: 'deck',
  };
  return { ...base, ...overrides };
}

function makeProp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedProp = {
    id: 'prop_barrel_1',
    kind: 'barrel',
    x: -740,
    y: 112,
    vx: 0,
    vy: 0,
    w: 40,
    h: 48,
    hp: 18,
    maxHp: 18,
    state: 'ignited',
    fuseTicks: 12,
    anchorId: 'main_deck',
    corrupted: false,
    z: 35,
  };
  return { ...base, ...overrides };
}

function makeEntity(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedEntity = {
    id: 'ent_1',
    ownerModId: 'mod_1',
    kind: 'projectile',
    x: 120,
    y: -80,
    vx: 300,
    vy: 0,
    radius: 16,
    solid: false,
    color: '#38BDF8',
    emoji: '⚡',
    ttl: 2.5,
    pickupKind: 'bomb',
    hp: 10,
    maxHp: 20,
    static: false,
    z: -24,
    lootKind: 'food_drumstick',
    visualKind: 'solar_beam',
    shape: 'beam',
    w: 360,
    h: 40,
    rotation: 0.5,
    phase: 'active',
    telegraphProgress: 0.75,
    dirX: 1,
    dirY: 0,
    label: 'Beam',
    labelZh: '光束',
    tag: 'boss_atk',
  };
  return { ...base, ...overrides };
}

function makeZone(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedZone = {
    id: 'zone_1',
    ownerModId: 'mod_1',
    x: -200,
    y: 80,
    radius: 110,
    effect: 'ice',
    strength: 120,
    color: '#06B6D4',
    ttl: 4,
    visualKind: 'ice_sheet',
    shape: 'rect',
    w: 240,
    h: 40,
    rotation: 0,
    phase: 'telegraph',
    telegraphProgress: 0.3,
    dirX: -0.5,
    dirY: 0.5,
    label: 'Frost',
    labelZh: '寒霜',
    tag: null,
  };
  return { ...base, ...overrides };
}

function makeArenaEvent(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedArenaEvent = {
    id: 'ev_1',
    kind: 'meteor_shower',
    phase: 'active',
    progress: 0.5,
    timeLeftSec: 3.2,
    focusX: 120,
    focusY: -200,
    dirX: -0.5,
  };
  return { ...base, ...overrides };
}

function makePveState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedPveState = {
    missionId: 'ch1_crownhold_keep',
    isSideQuest: false,
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠要塞',
    difficulty: 'normal',
    waveIndex: 1,
    totalWaves: 3,
    enemiesRemaining: 4,
    enemiesDefeatedTotal: 10,
    objective: {
      kind: 'elimination',
      label: 'Defeat raiders',
      labelZh: '击败掠夺者',
      progress: 2,
      target: 6,
      timeLeftSec: 45,
      focusX: 100,
      focusY: -40,
    },
    sideObjective: {
      id: 'so_1',
      title: 'No Stock Loss',
      titleZh: '无阵亡通关',
      progress: 0,
      target: 1,
      status: 'active',
    },
    dialogueLines: [
      {
        speaker: 'Warden Crag',
        speakerZh: '岩壁典狱长',
        portraitId: 'warden_crag',
        text: 'Hold the gate!',
        textZh: '守住大门！',
        audioClipId: 'clip_1',
      },
      {
        speaker: 'Bramble',
        speakerZh: '荆棘',
        portraitId: 'bramble',
        text: 'Onward!',
        textZh: '前进！',
      },
    ],
    dialogueIndex: 0,
    storySource: 'fallback',
    activeRelicIds: ['relic_titan_heart'],
    relicChoices: ['relic_vamp_fang', 'relic_volt_tempo'],
    relicPickedId: null,
    completedChapters: ['ch1_crownhold_keep'],
    completedSideQuests: [],
    unlockedSideQuestId: 'sq_monkey_archive',
    discoveredSecrets: ['easter_golden_paw'],
    trueEndingUnlocked: false,
    campaignElapsedSec: 123.4,
    nextMissionId: 'ch2_emerald_canopy',
    oracleProphecy: {
      title: 'The Shifting Bridge',
      titleZh: '动摇之桥',
      text: 'Beware the crumbling stone.',
      textZh: '小心崩裂的石桥。',
      source: 'gemini',
    },
    stageStyle: 'belt_scroll',
    scrollBounds: {
      minX: 400,
      maxX: 1650,
      locked: true,
      goArrow: false,
      zoneIndex: 1,
      totalZones: 4,
    },
    currentNodeId: 'node_ch1_keep',
    unlockedNodeIds: ['node_ch1_keep', 'node_shop_keep'],
    completedNodeIds: ['node_ch1_keep'],
    partyGold: 245,
    heroProgress: {
      p1: {
        level: 4,
        xp: 120,
        xpToNext: 250,
        statPoints: 2,
        stats: { str: 6, mag: 4, def: 5, agi: 3 },
        equippedWeaponId: 'goblin_boomhammer',
        equippedCompanionId: 'pippin_jay',
        unlockedWeaponIds: ['rusty_cleaver', 'goblin_boomhammer'],
        unlockedCompanionIds: ['pippin_jay'],
        potions: 2,
        tonics: 1,
      },
    },
    forgedGear: [
      {
        id: 'forged_1',
        name: 'Hot-Sauce Cleaver',
        nameZh: '辣酱砍刀',
        flavor: 'Sizzles brightly.',
        flavorZh: '烈焰滋滋作响。',
        slot: 'weapon',
        baseId: 'goblin_boomhammer',
        element: 'fire',
        statDelta: { str: 4, mag: 1, def: -1, agi: 2 },
        procTag: 'fire',
        curseSummary: 'Slightly fragile guard.',
        curseSummaryZh: '防御略降。',
      },
    ],
    crossroads: {
      nodeId: 'node_crossroads_1',
      encounterId: 'goblin_blacksmith',
      npcName: 'Shady Goblin Blacksmith',
      npcNameZh: '奸商哥布林铁匠',
      npcEmoji: '⚒️',
      prompt: 'Care for a cursed bargain?',
      promptZh: '来场诅咒交易吗？',
      wishHint: 'Forge a fire sword',
      wishHintZh: '锻造烈焰大剑',
      choices: [
        {
          id: 'c1',
          label: 'Buy Cleaver',
          labelZh: '定制砍刀',
          description: 'Fire blade for gold.',
          descriptionZh: '金币换火刃。',
        },
      ],
      status: 'resolved',
      selectedChoiceId: 'c1',
      customWishText: null,
      resolution: {
        summary: 'Forged in hot sauce!',
        summaryZh: '辣酱淬火完成！',
        goldDelta: -40,
        waveTwist: 'barrel_bonanza',
        source: 'fallback',
      },
    },
    currentTownId: 'town_oakhaven',
    talkedNpcIds: ['elder_rowan', 'innkeeper_mira'],
    activeTownBuff: 'hearth_stew',
    activeBounties: [
      { bountyId: 'bounty_ironpaw_sweep', progress: 8, completed: false },
      { bountyId: 'bounty_prop_demolition', progress: 12, completed: true },
    ],
    completedBountyIds: ['bounty_canopy_culling'],
    purchasedCurioIds: ['curio_training_tome'],
  };
  return { ...base, ...overrides };
}

const ALL_SENSORY_EVENTS: readonly SensoryEvent[] = [
  { k: 'sfx', id: 'hit_smash', x: 10, y: -20, vol: 0.8, pitch: 1.2 },
  { k: 'sfx', id: 'enemy_ko_crunch' },
  { k: 'voice', id: 'announce_fight', vol: 0.9 },
  { k: 'voice', id: 'go_arrow' },
  { k: 'fx', preset: 'ko_beam', x: 0, y: 0, color: '#EF4444', count: 16, emoji: '💥' },
  { k: 'fx', preset: 'enemy_death_burst', x: 10, y: 20 },
  { k: 'shake', intensity: 0.6, ms: 200 },
  { k: 'hitstop', ms: 60 },
  {
    k: 'announce',
    text: 'DOUBLE KO!',
    textZh: '双杀！',
    tone: 'ko',
    icon: '💥',
    ms: 3000,
    voiceId: 'announce_double_ko',
    eventKind: 'meteor_shower',
  },
  { k: 'announce', text: 'FIGHT!', tone: 'hype' },
  { k: 'float', text: '+1 KO', textZh: '+1 击落', x: 10, y: -40, color: '#FFCA3A' },
  { k: 'float', text: 'PARRY', x: 0, y: 0 },
  {
    k: 'ko_burst',
    x: 420,
    y: 140,
    vx: 260,
    vy: -310,
    radius: 26,
    color: '#F97316',
    role: 'boss',
    deathStyle: 'boss_cataclysm',
    fighterId: 'aubergoliath',
    enemyKind: 'warden_crag',
  },
  {
    k: 'ko_burst',
    x: 120,
    y: 180,
    vx: -180,
    vy: -240,
    radius: 20,
    color: '#65A30D',
    role: 'minion',
    deathStyle: 'ragdoll_soul',
  },
  {
    k: 'speech_bubble',
    speakerId: 'boss_1',
    text: 'Stop juggling my goblins!',
    textZh: '别再把我的哥布林连到天上了！',
    tone: 'taunt',
    durationMs: 2800,
  },
];

function makeSnapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: ServerSnapshot = {
    tick: 120,
    roundTick: 45,
    phase: 'ROUND_ACTIVE',
    phaseTimeLeftSec: 52.3,
    round: 1,
    totalRounds: 5,
    arena: {
      mapId: 'crownhold_keep',
      blastZone: { ...BLAST_ZONE_DEFAULT },
      playableBounds: { left: -1200, right: 1200, top: -700, bottom: 500 },
      worldBounds: { left: -3000, right: 3000, top: -2000, bottom: 1800 },
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
      platforms: [makePlatform() as unknown as PackedPlatform],
      props: [makeProp() as unknown as PackedProp],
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
    players: [makePlayer() as unknown as PackedPlayer],
    entities: [makeEntity() as unknown as PackedEntity],
    zones: [makeZone() as unknown as PackedZone],
    events: [...ALL_SENSORY_EVENTS],
  };
  return { ...base, ...overrides };
}

function assertSnapshotParity(msg: unknown, expected: boolean, label: string): void {
  const zodOk = SnapshotMessageSchema.safeParse(msg).success;
  const fastOk = isFastValidSnapshotMessage(msg);
  expect(zodOk, `Zod expectation mismatch for: ${label}`).toBe(expected);
  expect(fastOk, `Fast validator parity mismatch for: ${label}`).toBe(zodOk);
}

function assertInputParity(msg: unknown, expected: boolean, label: string): void {
  const zodOk = InputFrameMessageSchema.safeParse(msg).success;
  const fastOk = isFastValidInputMessage(msg);
  expect(zodOk, `Zod expectation mismatch for: ${label}`).toBe(expected);
  expect(fastOk, `Fast validator parity mismatch for: ${label}`).toBe(zodOk);
}

describe('Fast wire validators vs Zod .strict() contract parity', () => {
  it('matches InputFrameMessageSchema across omitted/present optionals, explicit undefined, bounds, and unknown keys', () => {
    const base: InputFrameMessage = {
      type: 'INPUT',
      seq: 42,
      moveX: 0.5,
      moveY: -1,
      jump: true,
      attack: false,
      special: false,
      shield: true,
    };

    const allOptionals: InputFrameMessage = {
      ...base,
      downSkill: true,
      ultimate: false,
      throwItem: true,
      aimX: -0.75,
      aimY: 0.25,
    };

    // Valid cases
    assertInputParity(base, true, 'minimal valid INPUT');
    assertInputParity(allOptionals, true, 'all 5 optionals present');
    assertInputParity({ ...base, downSkill: true, aimX: 1 }, true, 'subset of optionals present');
    assertInputParity(
      { ...base, downSkill: undefined, ultimate: undefined, aimX: undefined },
      true,
      'known optional keys explicitly set to undefined',
    );

    // Unknown extra keys MUST be rejected (strict parity)
    assertInputParity({ ...base, extra: 1 }, false, 'extra unknown key on minimal INPUT');
    assertInputParity({ ...allOptionals, extra: true }, false, 'extra key with all 5 optionals');
    assertInputParity(
      { ...base, extra: undefined },
      false,
      'unknown key with explicit undefined value',
    );
    assertInputParity(
      { ...base, aimX: 0, extra: 0 },
      false,
      'mix of known optional + unknown extra key',
    );

    // Invalid types, NaN/Infinity, out-of-range
    assertInputParity(null, false, 'null');
    assertInputParity({ ...base, type: 'PING' }, false, 'wrong message type');
    assertInputParity({ ...base, seq: -1 }, false, 'negative seq');
    assertInputParity({ ...base, seq: 1.5 }, false, 'non-integer seq');
    assertInputParity({ ...base, moveX: Number.NaN }, false, 'NaN moveX');
    assertInputParity({ ...base, moveY: Number.POSITIVE_INFINITY }, false, 'Infinity moveY');
    assertInputParity({ ...base, moveX: 1.01 }, false, 'moveX > 1');
    assertInputParity({ ...base, moveY: -1.01 }, false, 'moveY < -1');
    assertInputParity({ ...base, aimX: Number.NaN }, false, 'NaN aimX');
    assertInputParity({ ...base, aimY: 2 }, false, 'aimY > 1');
    assertInputParity({ ...base, downSkill: 'yes' }, false, 'non-boolean downSkill');
    assertInputParity({ ...base, ultimate: 1 }, false, 'non-boolean ultimate');
    assertInputParity({ ...base, throwItem: null }, false, 'null throwItem');
  });

  it('matches ServerSnapshotSchema on PvP, PvE STORY_BRIEFING, and non-briefing snapshots with all optional fields', () => {
    const pvpSnap = makeSnapshot();
    expect(ServerSnapshotSchema.safeParse(pvpSnap).success).toBe(true);
    assertSnapshotParity({ type: 'SNAPSHOT', snapshot: pvpSnap }, true, 'standard PvP snapshot');

    // Minimal arena (optional playableBounds/worldBounds omitted) and minimal player
    const minimalArena = { ...(pvpSnap.arena as Record<string, unknown>) };
    delete minimalArena.playableBounds;
    delete minimalArena.worldBounds;
    delete minimalArena.beltPlane;
    assertSnapshotParity(
      { type: 'SNAPSHOT', snapshot: makeSnapshot({ arena: minimalArena }) },
      true,
      'arena without optional bounds',
    );

    // PvE STORY_BRIEFING snapshot with dialogueLines, storySource, oracleProphecy, and boss player
    const briefingSnap = makeSnapshot({
      phase: 'STORY_BRIEFING',
      players: [makePlayer(), makeFullOptionalPlayer({ id: 'boss_1', isBot: true, isHost: false })],
      arenaEvents: [makeArenaEvent()],
      pveState: makePveState(),
    });
    expect(ServerSnapshotSchema.safeParse(briefingSnap).success).toBe(true);
    assertSnapshotParity(
      { type: 'SNAPSHOT', snapshot: briefingSnap },
      true,
      'PvE STORY_BRIEFING snapshot with full optional sub-objects',
    );

    // PvE non-briefing WAVE_CLEAR snapshot with dialogueLines & oracleProphecy omitted
    const nonBriefingPve = makePveState();
    delete nonBriefingPve.dialogueLines;
    delete nonBriefingPve.dialogueIndex;
    delete nonBriefingPve.storySource;
    delete nonBriefingPve.oracleProphecy;
    delete nonBriefingPve.objective;
    delete nonBriefingPve.sideObjective;
    const waveClearSnap = makeSnapshot({
      phase: 'WAVE_CLEAR',
      pveState: nonBriefingPve,
    });
    assertSnapshotParity(
      { type: 'SNAPSHOT', snapshot: waveClearSnap },
      true,
      'PvE non-briefing WAVE_CLEAR snapshot',
    );

    // Known optional key explicitly set to undefined
    assertSnapshotParity(
      { type: 'SNAPSHOT', snapshot: makeSnapshot({ arenaEvents: undefined, pveState: undefined }) },
      true,
      'snapshot with explicit undefined optional fields',
    );
  });

  it('rejects unknown extra keys at every nested object level in parity with .strict()', () => {
    const baseSnap = makeSnapshot({
      phase: 'STORY_BRIEFING',
      players: [makeFullOptionalPlayer()],
      arenaEvents: [makeArenaEvent()],
      pveState: makePveState(),
    });

    const baseArena = baseSnap.arena as Record<string, unknown>;
    const basePve = baseSnap.pveState as Record<string, unknown>;

    const extraKeyCases: ReadonlyArray<[string, unknown]> = [
      ['outer SnapshotMessage envelope', { type: 'SNAPSHOT', snapshot: baseSnap, extra: 1 }],
      ['ServerSnapshot root', { type: 'SNAPSHOT', snapshot: { ...baseSnap, extra: 1 } }],
      [
        'ServerSnapshot root explicit undefined extra',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, rogue: undefined } },
      ],
      [
        'PackedArena',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, arena: { ...baseArena, extra: true } } },
      ],
      [
        'BlastZone',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: { ...baseArena, blastZone: { ...BLAST_ZONE_DEFAULT, extra: 0 } },
          },
        },
      ],
      [
        'PackedPlayer (minimal + extra)',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, players: [makePlayer({ extra: 1 })] } },
      ],
      [
        'PackedPlayer (all optionals + extra)',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makeFullOptionalPlayer({ extra: 1 })] },
        },
      ],
      [
        'PackedPlatform',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: { ...baseArena, platforms: [makePlatform({ extra: 'x' })] },
          },
        },
      ],
      [
        'PackedProp',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: { ...baseArena, props: [makeProp({ extra: 'x' })] },
          },
        },
      ],
      [
        'PackedEntity',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, entities: [makeEntity({ extra: 1 })] } },
      ],
      [
        'PackedZone',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, zones: [makeZone({ extra: 1 })] } },
      ],
      [
        'PackedArenaEvent',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, arenaEvents: [makeArenaEvent({ extra: 1 })] },
        },
      ],
      [
        'PackedPveState',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, pveState: { ...basePve, extra: 1 } } },
      ],
      [
        'PveObjectiveSnapshot',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              objective: { ...(basePve.objective as Record<string, unknown>), extra: 1 },
            },
          },
        },
      ],
      [
        'PveSideObjectiveSnapshot',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              sideObjective: { ...(basePve.sideObjective as Record<string, unknown>), extra: 1 },
            },
          },
        },
      ],
      [
        'StoryDialogueLine',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              dialogueLines: [
                {
                  ...(basePve.dialogueLines as Record<string, unknown>[])[0],
                  extra: 1,
                },
              ],
            },
          },
        },
      ],
      [
        'OracleProphecySnapshot',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              oracleProphecy: { ...(basePve.oracleProphecy as Record<string, unknown>), extra: 1 },
            },
          },
        },
      ],
      [
        'BeltPlane',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: {
              ...baseArena,
              beltPlane: { minZ: -140, maxZ: 140, groundY: 220, extra: 1 },
            },
          },
        },
      ],
      [
        'PveScrollBounds',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              scrollBounds: { ...(basePve.scrollBounds as Record<string, unknown>), extra: 1 },
            },
          },
        },
      ],
      [
        'HeroPveProgress',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              heroProgress: {
                p1: {
                  ...(basePve.heroProgress as Record<string, Record<string, unknown>>).p1,
                  extra: 1,
                },
              },
            },
          },
        },
      ],
      [
        'ForgedPveGear',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              forgedGear: [{ ...(basePve.forgedGear as Record<string, unknown>[])[0], extra: 1 }],
            },
          },
        },
      ],
      [
        'PackedCrossroadsState',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              crossroads: { ...(basePve.crossroads as Record<string, unknown>), extra: 1 },
            },
          },
        },
      ],
      [
        'PackedPveBountyProgress',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              activeBounties: [
                {
                  ...(basePve.activeBounties as Record<string, unknown>[])[0],
                  extra: 1,
                },
              ],
            },
          },
        },
      ],
    ];

    for (const [label, payload] of extraKeyCases) {
      assertSnapshotParity(payload, false, `extra key on ${label}`);
    }

    // Extra keys on every SensoryEvent variant
    for (const ev of ALL_SENSORY_EVENTS) {
      assertSnapshotParity(
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, events: [{ ...ev, extra: 1 }] } },
        false,
        `extra key on SensoryEvent kind=${ev.k}`,
      );
    }
  });

  it('rejects NaN, Infinity, out-of-range values, invalid enums, and array cap overflows with exact Zod parity', () => {
    const baseSnap = makeSnapshot({ arenaEvents: [makeArenaEvent()], pveState: makePveState() });
    const baseArena = baseSnap.arena as Record<string, unknown>;
    const basePve = baseSnap.pveState as Record<string, unknown>;

    const invalidCases: ReadonlyArray<[string, unknown]> = [
      [
        'NaN player x',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, players: [makePlayer({ x: Number.NaN })] } },
      ],
      [
        'Infinity player vy',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ vy: Number.POSITIVE_INFINITY })] },
        },
      ],
      [
        'out-of-range damagePct',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, players: [makePlayer({ damagePct: 1000 })] } },
      ],
      [
        'invalid bossPhase 4',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makeFullOptionalPlayer({ bossPhase: 4 })] },
        },
      ],
      [
        'zero player radius',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, players: [makePlayer({ radius: 0 })] } },
      ],
      [
        'inverted BlastZone',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: { ...baseArena, blastZone: { left: 10, right: -10, top: -10, bottom: 10 } },
          },
        },
      ],
      ['negative totalRounds', { type: 'SNAPSHOT', snapshot: { ...baseSnap, totalRounds: 0 } }],
      ['non-int tick', { type: 'SNAPSHOT', snapshot: { ...baseSnap, tick: 1.5 } }],
      [
        'entity maxHp=0',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, entities: [makeEntity({ maxHp: 0 })] } },
      ],
      [
        'zone w out of range',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, zones: [makeZone({ w: 10 })] } },
      ],
      [
        'announce ms=0',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, events: [{ k: 'announce', text: 'Hi', tone: 'hype', ms: 0 }] },
        },
      ],
      [
        'hitstop ms > max',
        { type: 'SNAPSHOT', snapshot: { ...baseSnap, events: [{ k: 'hitstop', ms: 999 }] } },
      ],
      [
        'arenaEvents exceeds MAX_ACTIVE_ARENA_EVENTS',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arenaEvents: Array.from({ length: MAX_ACTIVE_ARENA_EVENTS + 1 }, (_, i) =>
              makeArenaEvent({ id: `ev_${i}` }),
            ),
          },
        },
      ],
      [
        'platforms exceeds MAX_STAGE_PLATFORMS',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: {
              ...baseArena,
              platforms: Array.from({ length: MAX_STAGE_PLATFORMS + 1 }, (_, i) =>
                makePlatform({ id: `plat_${i}` }),
              ),
            },
          },
        },
      ],
      [
        'PvE invalid storySource',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, storySource: 'openai' } },
        },
      ],
      [
        'PvE objective target=0',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              objective: { ...(basePve.objective as Record<string, unknown>), target: 0 },
            },
          },
        },
      ],
      [
        'inverted BeltPlane',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: { ...baseArena, beltPlane: { minZ: 100, maxZ: -100, groundY: 220 } },
          },
        },
      ],
      [
        'inverted PveScrollBounds',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              scrollBounds: {
                minX: 2000,
                maxX: 1000,
                locked: true,
                goArrow: false,
                zoneIndex: 0,
                totalZones: 3,
              },
            },
          },
        },
      ],
      [
        'invalid ko_burst deathStyle',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            events: [
              {
                k: 'ko_burst',
                x: 0,
                y: 0,
                vx: 0,
                vy: 0,
                radius: 20,
                color: '#FF0000',
                role: 'minion',
                deathStyle: 'vaporize',
              },
            ],
          },
        },
      ],
      [
        'invalid speech_bubble durationMs > 10000',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            events: [
              {
                k: 'speech_bubble',
                speakerId: 'b1',
                text: 'Hi',
                textZh: '嗨',
                tone: 'taunt',
                durationMs: 25000,
              },
            ],
          },
        },
      ],
      [
        'invalid player mountKind',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            players: [makeFullOptionalPlayer({ mountKind: 'unicorn' })],
          },
        },
      ],
      [
        'invalid PVE currentTownId',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, currentTownId: 'town_nowhere' } },
        },
      ],
      [
        'invalid PVE activeTownBuff',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, activeTownBuff: 'mystery_soup' } },
        },
      ],
      [
        'invalid PVE activeBounties overflow (> 4)',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              activeBounties: Array.from({ length: 5 }, () => ({
                bountyId: 'bounty_ironpaw_sweep',
                progress: 1,
                completed: false,
              })),
            },
          },
        },
      ],
      [
        'invalid PVE bounty progress negative',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              activeBounties: [
                { bountyId: 'bounty_ironpaw_sweep', progress: -1, completed: false },
              ],
            },
          },
        },
      ],
      [
        'invalid PVE chapterNumber > 24',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, chapterNumber: 25 } },
        },
      ],
    ];

    // Also verify valid PVE_TOWN snapshot with expanded chapterNumber=16 and new mapId passes parity
    assertSnapshotParity(
      {
        type: 'SNAPSHOT',
        snapshot: makeSnapshot({
          phase: 'PVE_TOWN',
          arena: { ...baseArena, mapId: 'sunspire_bazaar' },
          pveState: makePveState({ chapterNumber: 16, waveIndex: 7, totalWaves: 7 }),
        }),
      },
      true,
      'valid PVE_TOWN snapshot with expanded map and chapter caps',
    );

    for (const [label, payload] of invalidCases) {
      assertSnapshotParity(payload, false, label);
    }
  });

  it('maintains exact Zod parity for optExt player fields, walkable_town, epochState, activeCutscene, 64 nodes, and 3rd paradox choices', () => {
    const baseSnap = makeSnapshot();
    const basePve = makePveState({
      stageStyle: 'walkable_town',
      currentTownId: 'town_starlight_cloister',
      talkedNpcIds: ['elder_rowan', 'npc_cloister_vesper'],
      unlockedNodeIds: Array.from({ length: 64 }, (_, i) => `node_${i}`),
      completedNodeIds: Array.from({ length: 64 }, (_, i) => `node_${i}`),
      crossroads: {
        ...(makePveState().crossroads as Record<string, unknown>),
        choices: [
          {
            id: 'c1',
            label: 'Buy Cleaver',
            labelZh: '定制砍刀',
            description: 'Fire blade for gold.',
            descriptionZh: '金币换火刃。',
            tone: 'slapstick',
          },
          {
            id: 'c3_paradox',
            label: 'Present Sealed Audit',
            labelZh: '呈递秘库审计',
            description: 'Plant dormant sovereign seal in blind spot.',
            descriptionZh: '在观测盲区埋下休眠主权暗印。',
            tone: 'paradox_insight',
            requiresCycle2Insight: 'preserved_20tick_test_souls',
            grantsSealId: 'seal_ironcrypt_20tick_audit',
            grantsBlindSpotFlag: 'unmasked_vellum_wax_seal',
          },
        ],
      },
      epochState: {
        ...createInitialEpochState(),
        cycle: 'chronicle_2',
        rewindCount: 1,
        chronometerAnchorSource: 'sq_harbor_automaton',
        oracleRememberedHeroIds: ['bramble', 'gilded'],
        plantedSeals: ['seal_crownlands_quarantine'],
        blindSpotFlags: ['evacuated_flooded_valley'],
        awakenedFighterIds: ['bramble'],
        unlockedChallengerIds: ['aeris_playable', 'vesper_playable'],
        sketchBrawlMatches: 5,
      },
      activeCutscene: {
        scriptId: 'ch16_epochal_rewind',
        elapsedTicks: 90,
        skippable: true,
        mode: 'playable_setpiece',
      },
    });

    const optExtPlayer = makeFullOptionalPlayer({
      fighterId: 'vesper_playable',
      enemyKind: 'censor_vellum',
      bossPhase: 3,
      awakenedTier: 2,
      visualTier: 'boss_bespoke_rig',
      rigPartMask: 0x007f,
      cutscenePose: 4,
      veilGlitchPct: 0.5,
      sealAuraMask: 0x3f,
    });

    assertSnapshotParity(
      {
        type: 'SNAPSHOT',
        snapshot: { ...baseSnap, players: [optExtPlayer], pveState: basePve },
      },
      true,
      'valid optExt + walkable_town + epochState + activeCutscene + 64 nodes + paradox choice',
    );

    const badEpochMissingRealm = {
      ...createInitialEpochState(),
      realmVeilIntegrity: { crownlands: 1 },
    };
    const badEpochExtraKey = {
      ...createInitialEpochState(),
      extra: true,
    };

    const parityInvalidCases: ReadonlyArray<[string, unknown]> = [
      [
        'awakenedTier out of range (3)',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ awakenedTier: 3 })] },
        },
      ],
      [
        'invalid visualTier',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ visualTier: 'colossal' })] },
        },
      ],
      [
        'rigPartMask > 0xffff',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ rigPartMask: 0x10000 })] },
        },
      ],
      [
        'cutscenePose > 255',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ cutscenePose: 256 })] },
        },
      ],
      [
        'veilGlitchPct > 1',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ veilGlitchPct: 1.1 })] },
        },
      ],
      [
        'sealAuraMask > 63',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ sealAuraMask: 64 })] },
        },
      ],
      [
        'unlockedNodeIds > 64',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              unlockedNodeIds: Array.from({ length: 65 }, (_, i) => `node_${i}`),
            },
          },
        },
      ],
      [
        'epochState missing realmVeilIntegrity keys',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, epochState: badEpochMissingRealm } },
        },
      ],
      [
        'epochState extra unknown key',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, pveState: { ...basePve, epochState: badEpochExtraKey } },
        },
      ],
      [
        'epochState sketchBrawlMatches > 9999',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              epochState: { ...createInitialEpochState(), sketchBrawlMatches: 10000 },
            },
          },
        },
      ],
      [
        'activeCutscene elapsedTicks > 1800',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              activeCutscene: {
                scriptId: 's1',
                elapsedTicks: 1801,
                skippable: true,
                mode: 'micro_cutscene',
              },
            },
          },
        },
      ],
      [
        'activeCutscene extra unknown key',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            pveState: {
              ...basePve,
              activeCutscene: {
                scriptId: 's1',
                elapsedTicks: 10,
                skippable: true,
                mode: 'micro_cutscene',
                extra: 1,
              },
            },
          },
        },
      ],
    ];

    for (const [label, payload] of parityInvalidCases) {
      assertSnapshotParity(payload, false, label);
    }
  });

  it('maintains exact Zod parity for PvP armor fields and arena collapse telemetry', () => {
    const baseSnap = makeSnapshot();
    const baseArena = baseSnap.arena as Record<string, unknown>;

    // Valid full PvP armor + arena collapse fields
    assertSnapshotParity(
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...baseSnap,
          arena: {
            ...baseArena,
            collapseBounds: { left: -520, right: 520, top: -240, bottom: 350 },
            collapseProgress: 0.65,
          },
          players: [
            makePlayer({ armorHp: 45.5, maxArmorHp: 80, armorBroken: false }),
            makePlayer({ id: 'p2', armorHp: 0, maxArmorHp: ARMOR_MAX_CAP_HP, armorBroken: true }),
          ],
          events: [
            { k: 'voice', id: 'announce_stage_collapse', vol: 0.9 },
            { k: 'voice', id: 'announce_armor_break' },
          ],
        },
      },
      true,
      'valid PvP armor + collapseBounds + collapseProgress + new announcer voices',
    );

    // Explicit undefined optional keys still pass parity
    assertSnapshotParity(
      {
        type: 'SNAPSHOT',
        snapshot: {
          ...baseSnap,
          arena: { ...baseArena, collapseBounds: undefined, collapseProgress: undefined },
          players: [
            makePlayer({ armorHp: undefined, maxArmorHp: undefined, armorBroken: undefined }),
          ],
        },
      },
      true,
      'explicit undefined PvP armor and collapse optional fields',
    );

    const invalidCases: ReadonlyArray<[string, unknown]> = [
      [
        'armorHp < 0',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ armorHp: -0.1 })] },
        },
      ],
      [
        'armorHp > ARMOR_MAX_CAP_HP',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ armorHp: ARMOR_MAX_CAP_HP + 1 })] },
        },
      ],
      [
        'armorHp NaN',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ armorHp: Number.NaN })] },
        },
      ],
      [
        'maxArmorHp === 0',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ maxArmorHp: 0 })] },
        },
      ],
      [
        'maxArmorHp > ARMOR_MAX_CAP_HP',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ maxArmorHp: ARMOR_MAX_CAP_HP + 0.5 })] },
        },
      ],
      [
        'armorBroken non-boolean',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, players: [makePlayer({ armorBroken: 1 })] },
        },
      ],
      [
        'inverted collapseBounds',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: {
              ...baseArena,
              collapseBounds: { left: 200, right: -200, top: -100, bottom: 100 },
            },
          },
        },
      ],
      [
        'collapseBounds extra unknown key',
        {
          type: 'SNAPSHOT',
          snapshot: {
            ...baseSnap,
            arena: {
              ...baseArena,
              collapseBounds: { left: -200, right: 200, top: -100, bottom: 100, extra: 1 },
            },
          },
        },
      ],
      [
        'collapseProgress < 0',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, arena: { ...baseArena, collapseProgress: -0.01 } },
        },
      ],
      [
        'collapseProgress > 1',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, arena: { ...baseArena, collapseProgress: 1.01 } },
        },
      ],
      [
        'collapseProgress NaN',
        {
          type: 'SNAPSHOT',
          snapshot: { ...baseSnap, arena: { ...baseArena, collapseProgress: Number.NaN } },
        },
      ],
    ];

    for (const [label, payload] of invalidCases) {
      assertSnapshotParity(payload, false, label);
    }
  });
});
