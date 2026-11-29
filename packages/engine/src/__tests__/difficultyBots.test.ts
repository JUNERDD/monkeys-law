import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_LEVELS,
  PHASE_DURATIONS,
  TICK_RATE,
  getDifficultyPreset,
  type DifficultyLevel,
} from '@monkeys-law/shared';
import {
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  applyCombatHit,
  assertWorldFinite,
  computeBotInput,
  createEmptyTickPhysicsEvents,
  createPlayerState,
  createStageItemEntity,
  createWorld,
  populateMapLayout,
  stepArenaEvents,
  stepBots,
  stepSimulation,
} from '../index.js';

function runSeededBotMatch(difficulty: DifficultyLevel, seed: number, ticks = 360) {
  const machine = new MatchMachine({
    roomId: `diff_${difficulty}_${seed}`,
    matchSeed: seed,
    config: {
      difficulty,
      mapId: 'crownhold_keep',
      stocks: 3,
      totalRounds: 1,
      autoFillBots: true,
      botFillCount: 4,
      pureDeckReplay: true,
    },
  });
  machine.addPlayer({ id: 'b1', name: 'Bot1', fighterId: 'bramble', isBot: true });
  machine.startMatch();

  const introTicks = PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 2;
  for (let t = 0; t < introTicks; t++) {
    machine.tick();
  }
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');

  let shieldTicks = 0;
  let downSkillTicks = 0;
  let attackTicks = 0;
  let specialTicks = 0;
  const snapshots: string[] = [];

  for (let t = 0; t < ticks; t++) {
    const res = machine.tick();
    assertWorldFinite(machine.world);
    for (const p of machine.world.players) {
      if (p.lifecycle !== 'ALIVE') continue;
      if (p.input.shield) shieldTicks += 1;
      if (p.input.downSkill) downSkillTicks += 1;
      if (p.input.attack) attackTicks += 1;
      if (p.input.special) specialTicks += 1;
    }
    if (t % 30 === 0) {
      snapshots.push(JSON.stringify(res.snapshot));
    }
  }

  let totalHits = 0;
  let totalDamage = 0;
  for (const stats of machine.world.telemetry.byPlayer.values()) {
    totalHits += stats.slapHits;
    totalDamage += stats.damageDealt;
  }

  return {
    digest: snapshots.join('\n'),
    shieldTicks,
    downSkillTicks,
    attackTicks,
    specialTicks,
    totalHits,
    totalDamage,
  };
}

describe('4-Tier Selectable Difficulty AI (casual | normal | hard | nightmare)', () => {
  it('respects reaction intervals even under hitstun while co-op allies retain Normal tactics', () => {
    const reactions = DIFFICULTY_LEVELS.map((difficulty) => {
      const world = createWorld({ matchSeed: 4242, phase: 'ROUND_ACTIVE', difficulty });
      const bots = (['ffa', 'heroes', 'enemies'] as const).map((team) =>
        createPlayerState({ id: team, name: team, isBot: true, team }),
      );
      world.players.push(...bots);
      const counts = [0, 0, 0];
      for (let t = 1; t <= TICK_RATE; t++) {
        world.matchTick = t;
        for (const bot of bots) bot.hitstunTicks = 4;
        stepBots(world);
        bots.forEach((bot, i) => {
          if (bot.botDecisionTick === t) counts[i] = counts[i]! + 1;
        });
      }
      return counts;
    });
    expect(reactions).toEqual([
      [5, 10, 5],
      [10, 10, 10],
      [15, 10, 15],
      [30, 10, 30],
    ]);
  });

  it('uses the same PvP hit damage and knockback for human and CPU fighters on all tiers', () => {
    let baselineVelocity: number | undefined;
    for (const difficulty of DIFFICULTY_LEVELS) {
      for (const isBot of [false, true]) {
        const world = createWorld({ matchSeed: 4242, phase: 'ROUND_ACTIVE', difficulty });
        const attacker = createPlayerState({ id: 'rival', name: 'Rival', isBot });
        const victim = createPlayerState({ id: 'hero', name: 'Hero' });
        world.players.push(attacker, victim);
        applyCombatHit(world, createEmptyTickPhysicsEvents(), {
          attacker,
          victim,
          damage: 12,
          baseKb: 225,
          kbScaling: 150,
          dirX: 1,
          dirY: 0,
          attackKind: 'forward_tilt',
        });
        expect(victim.damagePct).toBe(12);
        baselineVelocity ??= victim.vx;
        expect(victim.vx).toBe(baselineVelocity);
      }
    }
  });

  it('persists difficulty on MatchMachine config/world and produces 100% deterministic seeded runs across all 4 tiers', () => {
    for (const level of DIFFICULTY_LEVELS) {
      const m = new MatchMachine({ roomId: `cfg_${level}`, matchSeed: 5555 });
      m.updateConfig({ difficulty: level });
      expect(m.getConfig().difficulty).toBe(level);
      expect(m.world.difficulty).toBe(level);

      const runA = runSeededBotMatch(level, 7701, 180);
      const runB = runSeededBotMatch(level, 7701, 180);
      expect(runA.digest).toBe(runB.digest);
      expect(runA.attackTicks).toBe(runB.attackTicks);
      expect(runA.shieldTicks).toBe(runB.shieldTicks);
    }
  });

  it('produces measurably stronger defensive, offensive, and combo behavior on nightmare vs casual', () => {
    const casual = runSeededBotMatch('casual', 8821, 450);
    const nightmare = runSeededBotMatch('nightmare', 8821, 450);

    // Nightmare bots react on a 1-tick cadence, while Casual bots reconsider every 6 ticks.
    const casualTotalActions =
      casual.attackTicks + casual.specialTicks + casual.shieldTicks + casual.downSkillTicks;
    const nightmareTotalActions =
      nightmare.attackTicks +
      nightmare.specialTicks +
      nightmare.shieldTicks +
      nightmare.downSkillTicks;

    expect(nightmare.digest).not.toBe(casual.digest);
    expect(nightmareTotalActions).toBeGreaterThan(casualTotalActions);
    expect(nightmare.shieldTicks + nightmare.downSkillTicks).toBeGreaterThan(
      casual.shieldTicks + casual.downSkillTicks,
    );
  });

  it('scales item greed range and survival DI quality across difficulty tiers', () => {
    // 1. A pickup 500px away is within Nightmare's 620px range and outside Casual's 240px range.
    const testGreed = (difficulty: DifficultyLevel): number => {
      const world = createWorld({
        matchSeed: 4040,
        phase: 'ROUND_ACTIVE',
        round: 1,
        mapId: 'crownhold_keep',
        difficulty,
      });
      populateMapLayout(world, 'crownhold_keep');
      const bot = createPlayerState({
        id: 'bot_greed',
        name: 'GreedBot',
        fighterId: 'bramble',
        isBot: true,
        x: -200,
        y: 120,
      });
      bot.grounded = true;
      const foe = createPlayerState({
        id: 'foe_far',
        name: 'FarFoe',
        fighterId: 'voltbean',
        isBot: false,
        x: -950,
        y: 120,
      });
      foe.grounded = true;
      world.players.push(bot, foe);
      // Place katana to the right (+500px from bot), opposite direction of foe (-750px left)
      const item = createStageItemEntity(world, 'katana', 300, 120, '__map__');
      world.entities.push(item);

      const input = computeBotInput(world, bot, world.botRng);
      return input.moveX;
    };

    expect(getDifficultyPreset('casual').bot.itemGreedRange).toBeLessThan(500);
    expect(getDifficultyPreset('nightmare').bot.itemGreedRange).toBeGreaterThan(500);
    expect(testGreed('casual')).toBeLessThan(0); // ignores distant right pickup, heads left toward foe
    expect(testGreed('nightmare')).toBeGreaterThan(0); // chases right pickup at 500px

    // 2. Survival DI in hitstun: nightmare steers inward far more strongly than casual
    const testDi = (difficulty: DifficultyLevel): number => {
      const world = createWorld({
        matchSeed: 5050,
        phase: 'ROUND_ACTIVE',
        round: 1,
        mapId: 'crownhold_keep',
        difficulty,
      });
      populateMapLayout(world, 'crownhold_keep');
      const bot = createPlayerState({
        id: 'bot_di',
        name: 'DIBot',
        fighterId: 'peachy',
        isBot: true,
        x: 650,
        y: -80,
      });
      bot.hitstunTicks = 20;
      bot.vx = 520;
      bot.vy = -120;
      world.players.push(bot);
      const input = computeBotInput(world, bot, world.botRng);
      return Math.hypot(input.moveX, input.moveY);
    };

    expect(testDi('nightmare')).toBeGreaterThan(testDi('casual') + 0.4);
  });

  it('scales off-stage recovery reliability and PvE arena event hazard cadence by difficulty', () => {
    const countRecoveries = (difficulty: DifficultyLevel): number => {
      let recovered = 0;
      for (let trial = 0; trial < 30; trial++) {
        const world = createWorld({
          matchSeed: 9100 + trial * 17,
          phase: 'ROUND_ACTIVE',
          round: 1,
          mapId: 'crownhold_keep',
          difficulty,
        });
        populateMapLayout(world, 'crownhold_keep');
        const bot = createPlayerState({
          id: 'bot_rec',
          name: 'RecBot',
          fighterId: 'voltbean',
          isBot: true,
          x: -980,
          y: 260,
        });
        bot.grounded = false;
        bot.vy = 220;
        bot.jumpsLeft = 0;
        bot.upSpecialUsed = false;
        world.players.push(bot);
        const inp = computeBotInput(world, bot, world.botRng);
        if (inp.special && inp.moveY < -0.5) {
          recovered += 1;
        }
      }
      return recovered;
    };

    const casualRec = countRecoveries('casual');
    const nightmareRec = countRecoveries('nightmare');
    expect(nightmareRec).toBeGreaterThan(casualRec);

    // Arena event frequency in PvE ranges from 0.75× on Casual to 1.4× on Nightmare.
    const runEventCount = (difficulty: DifficultyLevel): number => {
      const world = createWorld({
        matchSeed: 3131,
        phase: 'ROUND_ACTIVE',
        round: 1,
        mapId: 'sky_citadel',
        difficulty,
        matchMode: 'pve_campaign',
      });
      populateMapLayout(world, 'sky_citadel');
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      const hero = createPlayerState({
        id: 'h1',
        name: 'Hero',
        team: 'heroes',
        role: 'hero',
      });
      world.players.push(hero);
      let eventTriggers = 0;
      const seenEventIds = new Set<string>();
      for (let t = 0; t < 1800; t++) {
        stepArenaEvents(world);
        for (const ev of world.activeArenaEvents) {
          if (!seenEventIds.has(ev.id)) {
            seenEventIds.add(ev.id);
            eventTriggers += 1;
          }
        }
        world.matchTick += 1;
      }
      void qt;
      void cb;
      return eventTriggers;
    };

    expect(runEventCount('nightmare')).toBeGreaterThan(runEventCount('casual'));

    // Full stepSimulation sanity under all 4 difficulties
    for (const difficulty of DIFFICULTY_LEVELS) {
      const world = createWorld({
        matchSeed: 2222,
        phase: 'ROUND_ACTIVE',
        round: 1,
        mapId: 'astral_colosseum',
        difficulty,
      });
      populateMapLayout(world, 'astral_colosseum');
      world.players.push(
        createPlayerState({ id: 'b1', name: 'B1', isBot: true, x: -200, y: 100 }),
        createPlayerState({ id: 'b2', name: 'B2', isBot: true, x: 200, y: 100 }),
      );
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      for (let t = 0; t < 60; t++) {
        stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
        assertWorldFinite(world);
      }
    }
  });
});
