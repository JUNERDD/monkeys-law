import { BLAST_ZONE_DEFAULT, GRAVITY_Y, R_BASE } from '@monkeys-law/shared';
import type { PackedPlayer, PackedPveState, ServerSnapshot } from '@monkeys-law/shared';

export function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Bramble',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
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
    heldItem: null,
    heldItemUses: 0,
    koType: null,
    ...overrides,
  };
}

export function makePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    isSideQuest: false,
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠堡垒',
    difficulty: 'normal',
    waveIndex: 1,
    totalWaves: 3,
    enemiesRemaining: 4,
    enemiesDefeatedTotal: 2,
    activeRelicIds: ['relic_titan_heart'],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 32,
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  const baseArena: ServerSnapshot['arena'] = {
    mapId: 'crownhold_keep',
    blastZone: { ...BLAST_ZONE_DEFAULT },
    platforms: [
      {
        id: 'plat:static',
        x: 0,
        y: 120,
        w: 420,
        h: 28,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
      },
    ],
    props: [
      {
        id: 'prop:static',
        kind: 'crate',
        x: -60,
        y: 80,
        vx: 0,
        vy: 0,
        w: 40,
        h: 40,
        hp: 20,
        maxHp: 20,
        state: 'intact',
      },
    ],
    lavaY: null,
    suddenDeath: false,
    radius: R_BASE,
    baseRadius: R_BASE,
    minRadius: 160,
    shrinkWarning: false,
    bumpBorder: false,
    gravityX: 0,
    gravityY: GRAVITY_Y,
    frictionMult: 1,
    themeTint: null,
  };

  return {
    tick: 12,
    roundTick: 12,
    phase: 'ROUND_ACTIVE',
    phaseTimeLeftSec: 45,
    round: 1,
    totalRounds: 5,
    players: [makePlayer()],
    entities: [],
    zones: [],
    events: [],
    ...overrides,
    arena: {
      ...baseArena,
      ...overrides.arena,
    },
  };
}

export function makeTickSnapshot(
  tick: number,
  players: PackedPlayer[],
  overrides: Partial<ServerSnapshot> = {},
): ServerSnapshot {
  return makeSnapshot({
    tick,
    roundTick: tick,
    players,
    ...overrides,
  });
}
