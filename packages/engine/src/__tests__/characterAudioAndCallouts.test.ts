import {
  FIGHTER_IDS,
  SMASH_CHARGE_COMMIT_TICKS,
  ULTIMATE_CHARGE_MAX,
  getFighterDef,
  type FighterId,
  type SensoryEvent,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  CircuitBreaker,
  ResourceQuotaTracker,
  applyCombatHit,
  createEmptyTickPhysicsEvents,
  createPlayerState,
  createWorld,
  ingestPlayerInput,
  stepSimulation,
  type PlayerInput,
  type WorldState,
} from '../index.js';
import {
  FIGHTER_VOICE_PITCH,
  computeFighterVoicePitch,
  emitCharacterVocalSfx,
} from '../sim/combat/characterAudio.js';

function makeInput(seq: number, partial: Partial<PlayerInput> = {}): PlayerInput {
  return {
    seq,
    moveX: 0,
    moveY: 0,
    jump: false,
    attack: false,
    special: false,
    shield: false,
    downSkill: false,
    ultimate: false,
    throwItem: false,
    ...partial,
  };
}

function makeDuel(
  fighterA: FighterId,
  fighterB: FighterId,
  opts: { xA?: number; xB?: number; yA?: number; yB?: number; botA?: boolean; botB?: boolean } = {},
) {
  const world = createWorld({
    matchSeed: 707,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 55,
    roundStocks: 3,
    mapId: 'crownhold_keep',
    arenaEventsEnabled: false,
  });
  const p1 = createPlayerState({
    id: 'p1',
    name: 'HeroOne',
    fighterId: fighterA,
    isBot: opts.botA ?? false,
    x: opts.xA ?? -310,
    y: opts.yA ?? 214,
  });
  const p2 = createPlayerState({
    id: 'p2',
    name: 'RivalTwo',
    fighterId: fighterB,
    isBot: opts.botB ?? false,
    x: opts.xB ?? -262,
    y: opts.yB ?? 214,
  });
  p1.grounded = true;
  p1.standingPlatformId = 'keep_court_left';
  p1.facing = 1;
  p1.invulnTicks = 0;

  p2.grounded = true;
  p2.standingPlatformId = 'keep_court_left';
  p2.facing = -1;
  p2.invulnTicks = 0;
  world.players.push(p1, p2);

  return {
    world,
    p1,
    p2,
    qt: new ResourceQuotaTracker(0),
    cb: new CircuitBreaker(),
  };
}

function stepAndCollect(
  world: WorldState,
  qt: ResourceQuotaTracker,
  cb: CircuitBreaker,
  ticks: number,
): SensoryEvent[] {
  const collected: SensoryEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    collected.push(...world.events);
  }
  return collected;
}

describe('Skill-name shoutout removal & restrained character SFX', () => {
  it('uses the recovery move sound and emits a single material cue for a tactical deployment', () => {
    for (const [fighter, expected] of [
      ['bramble', 'katana_slash'],
      ['voltbean', 'zap'],
      ['vesper_playable', 'chalk_peel'],
    ] as const) {
      const { world, qt, cb } = makeDuel(fighter, 'bramble', { xA: -260, xB: 250 });
      ingestPlayerInput(world, 'p1', makeInput(1, { special: true, moveY: -1 }));
      const events = stepAndCollect(world, qt, cb, 1);
      expect(events).toContainEqual(expect.objectContaining({ k: 'sfx', id: expected }));
      expect(events).not.toContainEqual(expect.objectContaining({ k: 'sfx', id: 'jump_whoosh' }));
    }
    const { world, qt, cb } = makeDuel('voltbean', 'bramble', { xA: -260, xB: 250 });
    ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
    const events = stepAndCollect(world, qt, cb, 1);
    expect(events).toContainEqual(
      expect.objectContaining({ k: 'sfx', id: 'zap', x: -218, y: 214 }),
    );
    expect(world.entities.find((entity) => entity.kind === 'tesla_pylon')?.x).toBe(-218);
    expect(events).toContainEqual(
      expect.objectContaining({ k: 'fx', preset: 'lightning', x: -218, y: 214 }),
    );
    expect(events).not.toContainEqual(expect.objectContaining({ k: 'sfx', id: 'skill_cast' }));
  });

  it('removes skill-name floating/announce callouts on specials, down-specials, counter, time seal, and ultimates while preserving mechanical feedback', () => {
    // 1. Aubergoliath Iron Bulwark -> no "IRON BULWARK!" / "铁壁震吼！" float
    {
      const { world, p2, qt, cb } = makeDuel('aubergoliath', 'bramble', { xA: -260, xB: -210 });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      const events = stepAndCollect(world, qt, cb, 2);
      expect(events.some((e) => e.k === 'float' && /IRON BULWARK|铁壁/i.test(e.text))).toBe(false);
      expect(events.some((e) => e.k === 'sfx' && e.id === 'char_effort')).toBe(true);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 2. Bramble Thorn Counter trigger -> no "COUNTER!" / "荆棘反击！" float, emits char_focus
    {
      const { world, p1, p2, qt, cb } = makeDuel('bramble', 'voltbean', { xA: -260, xB: -220 });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepAndCollect(world, qt, cb, 1);
      expect(p1.counterStanceTicks).toBeGreaterThan(0);
      ingestPlayerInput(world, 'p2', makeInput(1, { attack: true }));
      const events = stepAndCollect(world, qt, cb, 6);
      expect(events.some((e) => e.k === 'float' && /COUNTER|荆棘反击/i.test(e.text))).toBe(false);
      expect(events.some((e) => e.k === 'sfx' && e.id === 'char_focus')).toBe(true);
      expect(p2.damagePct).toBeGreaterThanOrEqual(14);
    }

    // 3. Gilded Time Seal trigger -> no "TIME SEAL!" / "黄金时停！" float
    {
      const { world, p2, qt, cb } = makeDuel('gilded', 'bramble', { xA: -260, xB: -210 });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepAndCollect(world, qt, cb, 1);
      const snare = world.entities.find((e) => e.projectileKind === 'vault_trap');
      expect(snare).toBeDefined();
      stepAndCollect(world, qt, cb, 8);
      p2.x = snare!.x;
      p2.y = snare!.y;
      const events = stepAndCollect(world, qt, cb, 2);
      expect(events.some((e) => e.k === 'float' && /TIME SEAL|黄金时停/i.test(e.text))).toBe(false);
      expect(p2.hitstunTicks).toBeGreaterThanOrEqual(18);
    }

    // 4. All 6 Ultimates -> zero skill-name announce banners, preserves ultimate_burst + announce_ultimate voice + Peachy heal float
    for (const fighterId of FIGHTER_IDS) {
      const def = getFighterDef(fighterId);
      const { world, p1, qt, cb } = makeDuel(fighterId, 'bramble');
      p1.ultimateCharge = ULTIMATE_CHARGE_MAX;
      p1.damagePct = 40;
      ingestPlayerInput(world, 'p1', makeInput(1, { ultimate: true }));
      const events = stepAndCollect(world, qt, cb, 1);
      expect(
        events.some((e) => e.k === 'announce' && e.text.includes(def.ultimateName)),
        `${fighterId} should not shout ultimateName`,
      ).toBe(false);
      expect(events.some((e) => e.k === 'sfx' && e.id === 'char_effort')).toBe(true);
      if (fighterId === 'peachy') {
        expect(events.some((e) => e.k === 'float' && e.text.includes('HEAL!'))).toBe(true);
      }
    }

    // 5. Mechanical feedback preserved: PARRY! & SHIELD BREAK! & char_focus
    {
      const { world, p1, p2 } = makeDuel('bramble', 'aubergoliath');
      p2.actionState = 'shield';
      p2.shieldRaiseTicks = 1;
      p2.shieldHp = 100;
      const phys = createEmptyTickPhysicsEvents();
      const outcome = applyCombatHit(world, phys, {
        attacker: p1,
        victim: p2,
        damage: 10,
        baseKb: 220,
        kbScaling: 180,
        dirX: 1,
        dirY: -0.4,
        attackKind: 'jab_1',
      });
      expect(outcome).toBe('parried');
      expect(world.events.some((e) => e.k === 'float' && e.text === 'PARRY!')).toBe(true);
      expect(world.events.some((e) => e.k === 'sfx' && e.id === 'char_focus')).toBe(true);
    }
  });

  it('emits char_effort on heavy smashes & specials but NEVER on light jab spam', () => {
    // Light jab chain -> zero char_effort
    {
      const { world, qt, cb } = makeDuel('bramble', 'voltbean', { xA: -320, xB: 320 });
      const events: SensoryEvent[] = [];
      for (let seq = 1; seq <= 3; seq++) {
        ingestPlayerInput(world, 'p1', makeInput(seq * 2 - 1, { attack: true }));
        events.push(...stepAndCollect(world, qt, cb, 3));
        ingestPlayerInput(world, 'p1', makeInput(seq * 2, { attack: false }));
        events.push(...stepAndCollect(world, qt, cb, 3));
      }
      expect(events.some((e) => e.k === 'sfx' && e.id === 'char_effort')).toBe(false);
    }

    // Committed charged side smash -> emits char_effort
    {
      const { world, qt, cb } = makeDuel('aubergoliath', 'voltbean', { xA: -320, xB: 320 });
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepAndCollect(world, qt, cb, SMASH_CHARGE_COMMIT_TICKS + 4);
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      const releaseEvents = stepAndCollect(world, qt, cb, 2);
      expect(releaseEvents.some((e) => e.k === 'sfx' && e.id === 'char_effort')).toBe(true);
    }
  });

  it('emits char_hurt ONLY on heavy hits (>= 16 dmg / meteor / heavy launch) and NEVER on light chip damage', () => {
    // Light chip hit -> zero char_hurt
    {
      const { world, p1, p2 } = makeDuel('voltbean', 'bramble');
      applyCombatHit(world, createEmptyTickPhysicsEvents(), {
        attacker: p1,
        victim: p2,
        damage: 6,
        baseKb: 140,
        kbScaling: 120,
        dirX: 1,
        dirY: -0.4,
        attackKind: 'jab_1',
      });
      expect(world.events.some((e) => e.k === 'sfx' && e.id === 'char_hurt')).toBe(false);
    }

    // Heavy hit (rawDamage >= 16) -> emits char_hurt at victim fighter pitch
    {
      const { world, p1, p2 } = makeDuel('voltbean', 'aubergoliath');
      applyCombatHit(world, createEmptyTickPhysicsEvents(), {
        attacker: p1,
        victim: p2,
        damage: 18,
        baseKb: 320,
        kbScaling: 300,
        dirX: 1,
        dirY: -0.5,
        attackKind: 'side_smash',
      });
      const hurtEv = world.events.find((e) => e.k === 'sfx' && e.id === 'char_hurt');
      expect(hurtEv).toBeDefined();
      if (hurtEv?.k === 'sfx') {
        expect(hurtEv.pitch).toBeLessThan(0.9);
      }
    }
  });

  it('emits char_hop on jumps & up-special, char_focus on air dodge, and char_ko on ring-out', () => {
    // Jump + Double Jump + Up-Special -> char_hop
    {
      const { world, p1, qt, cb } = makeDuel('peachy', 'bramble', { xA: -200, xB: 260 });
      ingestPlayerInput(world, 'p1', makeInput(1, { jump: true }));
      const jumpEvs = stepAndCollect(world, qt, cb, 1);
      expect(jumpEvs.some((e) => e.k === 'sfx' && e.id === 'char_hop')).toBe(true);

      ingestPlayerInput(world, 'p1', makeInput(2, { jump: false }));
      stepAndCollect(world, qt, cb, 2);
      ingestPlayerInput(world, 'p1', makeInput(3, { jump: true }));
      const dblJumpEvs = stepAndCollect(world, qt, cb, 1);
      expect(dblJumpEvs.some((e) => e.k === 'sfx' && e.id === 'char_hop')).toBe(true);

      ingestPlayerInput(world, 'p1', makeInput(4, { moveY: -0.9, special: true }));
      const upSpecEvs = stepAndCollect(world, qt, cb, 1);
      expect(upSpecEvs.some((e) => e.k === 'sfx' && e.id === 'char_hop')).toBe(true);
      expect(p1.actionState).toBe('up_special');
    }

    // Air dodge -> char_focus
    {
      const { world, p1, qt, cb } = makeDuel('gilded', 'bramble');
      p1.grounded = false;
      p1.standingPlatformId = null;
      p1.y = 80;
      ingestPlayerInput(world, 'p1', makeInput(1, { shield: true, moveX: 1 }));
      const dodgeEvs = stepAndCollect(world, qt, cb, 1);
      expect(dodgeEvs.some((e) => e.k === 'sfx' && e.id === 'char_focus')).toBe(true);
    }

    // Ring-out KO -> char_ko
    {
      const { world, p1, qt, cb } = makeDuel('zestlock', 'bramble');
      p1.x = world.arena.blastZone.right + 80;
      const koEvs = stepAndCollect(world, qt, cb, 1);
      expect(koEvs.some((e) => e.k === 'sfx' && e.id === 'char_ko')).toBe(true);
    }
  });

  it('scales fighter pitch deterministically, attenuates bots, deduplicates same-tick vocal bursts, and ignores non-fighter roles', () => {
    expect(FIGHTER_VOICE_PITCH.aubergoliath).toBeLessThan(FIGHTER_VOICE_PITCH.bramble);
    expect(FIGHTER_VOICE_PITCH.bramble).toBeLessThan(FIGHTER_VOICE_PITCH.peachy);
    expect(FIGHTER_VOICE_PITCH.peachy).toBeLessThan(FIGHTER_VOICE_PITCH.voltbean);

    // Bit-exact deterministic pitch for identical (fighterId, matchTick, joinedOrder)
    const pA = computeFighterVoicePitch('bramble', 42, 0);
    const pB = computeFighterVoicePitch('bramble', 42, 0);
    expect(pA).toBe(pB);

    // Same-tick deduplication prevents multi-bot vocal pileups; bot volume is softer than human
    const { world, p1, p2 } = makeDuel('bramble', 'voltbean', { botA: false, botB: true });
    expect(emitCharacterVocalSfx(world, p1, 'char_hop')).toBe(true);
    expect(emitCharacterVocalSfx(world, p2, 'char_effort')).toBe(false);
    const firstEv = world.events[0];
    expect(firstEv?.k).toBe('sfx');
    if (firstEv?.k === 'sfx') {
      expect(firstEv.vol).toBeCloseTo(0.96, 2);
    }

    // Next tick: bot emits with softer volume; non-fighter minion is suppressed
    world.events.length = 0;
    expect(emitCharacterVocalSfx(world, p2, 'char_effort')).toBe(true);
    const botEv = world.events[0];
    if (botEv?.k === 'sfx') {
      expect(botEv.vol).toBeCloseTo(0.72, 2);
    }

    world.events.length = 0;
    p2.role = 'minion';
    expect(emitCharacterVocalSfx(world, p2, 'char_hurt')).toBe(false);
    expect(world.events).toHaveLength(0);
  });
});
