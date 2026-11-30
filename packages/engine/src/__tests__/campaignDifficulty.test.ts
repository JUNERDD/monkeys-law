import {
  DIFFICULTY_LEVELS,
  PHASE_DURATIONS,
  TICK_RATE,
  getDifficultyPreset,
  getPveScrollStage,
  type DifficultyLevel,
  type MainChapterId,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  MatchMachine,
  computeBotInput,
  createEmptyTickPhysicsEvents,
  stepBots,
  stepCombatProjectiles,
} from '../index.js';
import { stepAlivePlayers } from '../sim/physics/playerKinematics.js';
import { stepBossChoreography } from '../sim/pve/bossBehaviors.js';
import { stepBeltZoneHazard } from '../sim/pve/scrollZoneHazards.js';
import { activateScrollZone } from '../sim/pve/scrollZones.js';
import { spawnPveActor } from '../sim/pve/spawner.js';

function enterChapter(
  difficulty: DifficultyLevel,
  missionId: MainChapterId = 'ch1_crownhold_keep',
  withAlly = false,
  seed = 4242,
) {
  const m = new MatchMachine({
    roomId: 'campaign_difficulty',
    matchSeed: seed,
    config: {
      matchMode: 'pve_campaign',
      campaignMissionId: missionId,
      autoFillBots: withAlly,
      botFillCount: 2,
      stocks: 3,
    },
  });
  const hero = m.addPlayer({ id: 'leader', name: 'Leader', fighterId: 'bramble' }).player!;
  m.updateConfig({ difficulty });
  expect(m.startMatch().ok).toBe(true);
  expect(m.skipStory(hero.id).ok).toBe(true);
  for (
    let t = 0;
    m.getPhase() !== 'ROUND_ACTIVE' && t <= PHASE_DURATIONS.ROUND_INTRO * TICK_RATE;
    t++
  ) {
    m.tick();
  }
  expect(m.getPhase()).toBe('ROUND_ACTIVE');
  return { machine: m, world: m.world, hero, pve: m.world.pve! };
}

/** A novice follows the nearest enemy, taps attack and occasionally uses the basic skill. */
function playOpening(
  difficulty: DifficultyLevel,
  mission: MainChapterId,
  withAlly: boolean,
  seed: number,
) {
  const { machine, world, pve, hero } = enterChapter(difficulty, mission, withAlly, seed);
  hero.x = getPveScrollStage(mission).zones[0]!.triggerX;
  hero.z = 0;
  let moveX = 0;
  let moveY = 0;
  let aimX = 1;
  let hpLost = 0;
  let ticks = 0;
  while (ticks < 60 * TICK_RATE && hero.lifecycle === 'ALIVE' && !pve.scrollZoneClearedFlags[0]) {
    if (ticks % 6 === 0) {
      const distance = (p: typeof hero) => Math.hypot(p.x - hero.x, p.z - hero.z);
      const target = world.players
        .filter((p) => p.team === 'enemies' && p.lifecycle === 'ALIVE')
        .sort((a, b) => distance(a) - distance(b))[0];
      moveX = 0;
      moveY = 0;
      if (target) {
        const dx = target.x - hero.x;
        const dz = target.z - hero.z;
        aimX = Math.sign(dx) || hero.facing;
        moveX = Math.abs(dx) > 50 ? aimX : aimX * 0.2;
        moveY = Math.abs(dz) > 16 ? Math.sign(dz) : 0;
      }
    }
    machine.ingestInput(hero.id, {
      seq: hero.lastAckSeq + 1,
      moveX,
      moveY,
      aimX,
      aimY: 0,
      attack: ticks % 12 === 0,
      special: ticks % 90 === 45,
      jump: false,
      shield: false,
    });
    const hpBefore = hero.hp;
    machine.tick();
    hpLost += Math.max(0, hpBefore - hero.hp);
    ticks++;
  }
  return { cleared: pve.scrollZoneClearedFlags[0], hpLost };
}

describe('campaign encounters played at the lobby difficulty', () => {
  it.each([
    ['ch1_crownhold_keep', false],
    ['ch1_crownhold_keep', true],
    ['ch20_unwritten_dawn', false],
    ['ch20_unwritten_dawn', true],
  ] as const)(
    'gives basic attacks room to clear the opening of %s (ally = %s)',
    { timeout: 30_000 },
    (mission, withAlly) => {
      const samples = DIFFICULTY_LEVELS.map((difficulty) =>
        Array.from({ length: 12 }, (_, i) => playOpening(difficulty, mission, withAlly, 100 + i)),
      );
      const damage = samples.map(
        (runs) => runs.reduce((sum, r) => sum + r.hpLost, 0) / runs.length,
      );
      expect(samples[0]!.every((r) => r.cleared)).toBe(true);
      expect(samples[1]!.every((r) => r.cleared)).toBe(true);
      // A 264-HP starting hero should lose less than 100 HP on average in these Normal ambushes.
      expect(damage[1]).toBeLessThan(100);
      for (let i = 1; i < damage.length; i++) expect(damage[i]).toBeGreaterThan(damage[i - 1]!);
    },
  );

  it('scales the first ambush, its delayed reinforcements, and ring-out stocks for one hero', () => {
    const encounters = DIFFICULTY_LEVELS.map((difficulty) => {
      const { world, pve, hero } = enterChapter(difficulty);
      const enemies = world.players.filter((p) => p.team === 'enemies');
      return [
        enemies.length + pve.pendingSpawns.length,
        pve.waveObjectiveTarget,
        enemies[0]!.maxHp,
        hero.stocks,
      ];
    });
    expect(encounters).toEqual([
      [2, 3, 38, 4],
      [4, 6, 56, 3],
      [5, 7, 76, 3],
      [6, 8, 97, 2],
    ]);
  });

  it.each([
    ['treasure_mimic', 'attack'],
    ['ironpaw_raider', 'downSkill'],
    ['pixel_drone', 'bolt'],
  ] as const)(
    'paces %s against one hero while another hero can be attacked independently',
    (kind, move) => {
      const { world, hero } = enterChapter('normal', 'ch1_crownhold_keep', true);
      const ally = world.players.find((p) => p.team === 'heroes' && p.id !== hero.id)!;
      world.players = [hero, ally];
      world.arena.props.length = 0;
      for (const [i, target] of [hero, ally].entries()) {
        Object.assign(target, { x: 1000 + i * 1000, z: 0, actionState: 'jab_1' });
      }
      const decide = (target: typeof hero) => {
        const bot = spawnPveActor(world, {
          archetypeId: kind,
          role: 'minion',
          delayRemainingSec: 0,
          side: 1,
        })!;
        Object.assign(bot, {
          x: target.x + (move === 'bolt' ? 220 : 36),
          y: target.y,
          z: 0,
          invulnTicks: 0,
        });
        const input = computeBotInput(world, bot, () => 0.01);
        return move === 'bolt'
          ? world.entities.some((e) => e.ownerPlayerId === bot.id && e.tag === 'pixel_cursor_lance')
          : input[move];
      };
      expect(decide(hero)).toBe(true);
      expect(decide(hero)).toBe(false);
      expect(decide(ally)).toBe(true);
      world.matchTick += getDifficultyPreset('normal').pve.enemyGroupAttackGapTicks - 1;
      expect(decide(hero)).toBe(false);
      world.matchTick += 1;
      expect(decide(hero)).toBe(true);
    },
  );

  it.each([
    {
      mission: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      hp: [228, 312, 426, 551],
      allyHp: [324, 442, 604, 782],
      baseSlam: 17.25,
    },
    {
      mission: 'ch20_unwritten_dawn',
      bossId: 'censor_vellum',
      hp: [552, 754, 1030, 1334],
      allyHp: [784, 1071, 1463, 1894],
      baseSlam: 24,
    },
  ] as const)(
    'applies a single damage multiplier to $bossId in solo and with an ally',
    ({ mission, bossId, hp, allyHp, baseSlam }) => {
      for (const [i, difficulty] of DIFFICULTY_LEVELS.entries()) {
        for (const withAlly of [false, true]) {
          const { world, pve, hero } = enterChapter(difficulty, mission, withAlly);
          world.players = world.players.filter((p) => p.team === 'heroes');
          pve.pendingSpawns.length = 0;
          activateScrollZone(world, getPveScrollStage(mission).zones.length - 1);
          const boss = world.players.find((p) => p.role === 'boss')!;
          expect(boss.enemyKind).toBe(bossId);
          expect(boss.maxHp).toBe((withAlly ? allyHp : hp)[i]);
          boss.x = hero.x + 40;
          boss.y = hero.y;
          boss.z = hero.z;
          hero.invulnTicks = 0;
          boss.invulnTicks = 0;
          const healthBefore = hero.hp;
          const events = createEmptyTickPhysicsEvents();
          const tuning = getDifficultyPreset(difficulty).pve;
          stepBossChoreography(world, events);
          expect(boss.bossAim).toBeDefined();
          for (let t = 0; t < tuning.bossWindupTicks; t++) {
            expect(hero.hp).toBe(healthBefore);
            world.matchTick++;
            stepBossChoreography(world, events);
          }
          expect(healthBefore - hero.hp).toBeCloseTo(baseSlam * tuning.enemyDamageMult);
          expect(boss.bossActionCooldownSec).toBeCloseTo(4.2 * tuning.enemyCooldownMult);
        }
      }
    },
  );

  it('retains the launch damage of a specialist bolt when its owner is defeated before impact', () => {
    for (const [i, difficulty] of DIFFICULTY_LEVELS.entries()) {
      for (const ownerDefeated of [false, true]) {
        const { world, hero } = enterChapter(difficulty);
        world.players = [hero];
        const drone = spawnPveActor(world, {
          archetypeId: 'pixel_drone',
          role: 'minion',
          delayRemainingSec: 0,
          side: 1,
        })!;
        drone.invulnTicks = 0;
        drone.x = hero.x + 215;
        drone.y = hero.y;
        drone.z = hero.z;
        computeBotInput(world, drone, world.botRng);
        const shot = world.entities.find((e) => e.tag === 'pixel_cursor_lance')!;
        shot.x = hero.x;
        shot.y = hero.y;
        if (ownerDefeated) world.players = [hero];
        hero.invulnTicks = 0;
        const healthBefore = hero.hp;
        stepCombatProjectiles(world, createEmptyTickPhysicsEvents(), new Set());
        expect(healthBefore - hero.hp).toBeCloseTo([5.508, 7.956, 10.812, 13.464][i]!);
      }
    }
  });

  it('measures specialist cooldowns in simulation time and scales authored road hazards through the whole encounter', () => {
    for (const [i, difficulty] of DIFFICULTY_LEVELS.entries()) {
      const mission = 'ch20_unwritten_dawn';
      const { world, hero } = enterChapter(difficulty, mission);
      world.players = [hero];
      const summoner = spawnPveActor(world, {
        archetypeId: 'necromancer_adept',
        role: 'elite',
        side: 1,
        delayRemainingSec: 0,
      })!;
      summoner.necroSummonCooldownSec = 2;
      for (let t = 0; t < TICK_RATE; t++) {
        world.matchTick += 1;
        stepBots(world);
        stepAlivePlayers(world, createEmptyTickPhysicsEvents());
      }
      expect(summoner.necroSummonCooldownSec).toBeCloseTo(1);

      const zone = getPveScrollStage(mission).zones.find((z) => z.hazard === 'void_beams')!;
      const casts: number[] = [];
      world.entities.length = 0;
      for (let t = 0; t < 30 * TICK_RATE; t++) {
        stepBeltZoneHazard(world, zone);
        if (world.entities.length > 0) {
          casts.push(t);
          expect(world.entities[0]!.pveDamageMult).toBe(
            getDifficultyPreset(difficulty).pve.enemyDamageMult,
          );
        }
        world.entities.length = 0;
      }
      expect(casts.length).toBeGreaterThan(2);
      const interval = casts[1]! - casts[0]!;
      expect(
        Math.abs(interval - (5.5 * TICK_RATE) / [0.65, 0.85, 1.05, 1.22][i]!),
      ).toBeLessThanOrEqual(1.01);
    }
  });
});
