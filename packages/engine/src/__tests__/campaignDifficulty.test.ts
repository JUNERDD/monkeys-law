import {
  DIFFICULTY_LEVELS,
  PHASE_DURATIONS,
  TICK_RATE,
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

describe('campaign encounters played at the lobby difficulty', () => {
  it(
    'reduces mean survival time across all four tiers in the playable opening ambush',
    { timeout: 20_000 },
    () => {
      const mission = 'ch1_crownhold_keep';
      const entryX = getPveScrollStage(mission).zones[0]!.triggerX;
      const survival = DIFFICULTY_LEVELS.map((difficulty) => {
        let totalTicks = 0;
        for (let seed = 100; seed < 112; seed++) {
          const { machine, hero } = enterChapter(difficulty, mission, false, seed);
          hero.x = entryX;
          hero.z = 0;
          // The stationary leader takes identical inputs. Count up to 30 seconds until downed.
          for (let t = 0; t < 30 * TICK_RATE && hero.lifecycle === 'ALIVE'; t++) {
            machine.tick();
            totalTicks++;
          }
        }
        return totalTicks / (12 * TICK_RATE);
      });
      for (let i = 1; i < survival.length; i++) {
        expect(survival[i - 1]!).toBeGreaterThan(survival[i]!);
      }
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
      [3, 4, 48, 4],
      [5, 7, 68, 3],
      [7, 10, 92, 3],
      [9, 13, 122, 2],
    ]);
  });

  it.each([
    {
      mission: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      hp: [285, 380, 532, 722],
      allyHp: [405, 540, 755, 1025],
      normalSlam: 17.25,
    },
    {
      mission: 'ch20_unwritten_dawn',
      bossId: 'censor_vellum',
      hp: [690, 920, 1288, 1748],
      allyHp: [980, 1306, 1829, 2482],
      normalSlam: 24,
    },
  ] as const)(
    'applies a single damage multiplier to $bossId in solo and with an ally',
    ({ mission, bossId, hp, allyHp, normalSlam }) => {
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
          const healthBefore = hero.hp;
          stepBossChoreography(world, createEmptyTickPhysicsEvents());
          expect(healthBefore - hero.hp).toBeCloseTo(normalSlam * [0.7, 1, 1.3, 1.65][i]!);
          expect(boss.bossActionCooldownSec).toBeCloseTo([5.67, 4.2, 3.36, 2.604][i]!);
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
        expect(healthBefore - hero.hp).toBeCloseTo([7.14, 10.2, 13.26, 16.83][i]!);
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
        if (world.entities.length > 0) casts.push(t);
        world.entities.length = 0;
      }
      expect(casts.length).toBeGreaterThan(2);
      const interval = casts[1]! - casts[0]!;
      expect(Math.abs(interval - (5.5 * TICK_RATE) / [0.75, 1, 1.2, 1.4][i]!)).toBeLessThanOrEqual(
        1.01,
      );
    }
  });
});
