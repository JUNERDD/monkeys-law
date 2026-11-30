import {
  PHASE_DURATIONS,
  PveObjectiveSnapshotSchema,
  TICK_RATE,
  getPveScrollStage,
  isFastValidSnapshotMessage,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  MatchMachine,
  createEmptyTickPhysicsEvents,
  damageProp,
  finalizePveEnemyDefeat,
} from '../index.js';
import { activateScrollZone } from '../sim/pve/scrollZones.js';

const chapterId = 'ch1_crownhold_keep';
const chapter = getPveScrollStage(chapterId);

function startChapter() {
  const machine = new MatchMachine({
    matchSeed: 1457,
    config: { matchMode: 'pve_campaign', campaignMissionId: chapterId, autoFillBots: false },
  });
  machine.addPlayer({ id: 'hero', name: 'Scout', fighterId: 'bramble' });
  expect(machine.startMatch().ok).toBe(true);
  expect(machine.skipStory('hero').ok).toBe(true);
  for (let tick = 0; tick < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 2; tick++) machine.tick();
  const world = machine.world;
  const hero = world.players.find((player) => player.id === 'hero')!;
  hero.invulnTicks = 900;

  return {
    machine,
    hero,
    world,
    defeatEnemies() {
      for (const enemy of world.players.slice()) {
        if (enemy.team === 'enemies') finalizePveEnemyDefeat(world, enemy, hero, 'hp');
      }
    },
  };
}

describe('road objective cues', () => {
  it('counts down staggered and scheduled cohorts before the next travel cue', () => {
    const { machine, defeatEnemies } = startChapter();
    defeatEnemies();
    const firstGap = machine.tick().snapshot.pveState!;
    expect(firstGap.scrollBounds?.goArrow).toBe(false);
    expect(firstGap.objective).toMatchObject({ label: 'Reinforcements arrive in' });
    expect(firstGap.objective?.timeLeftSec).toBeGreaterThan(2);
    expect(firstGap.objective?.roadAction).toBeUndefined();

    for (let tick = 0; tick < TICK_RATE * 3; tick++) machine.tick();
    defeatEnemies();
    const scheduledGap = machine.tick().snapshot.pveState!;
    expect(scheduledGap.enemiesRemaining).toBe(0);
    expect(scheduledGap.objective).toMatchObject({ labelZh: '援军抵达倒计时' });
    expect(scheduledGap.objective?.timeLeftSec).toBeGreaterThan(2);
    expect(scheduledGap.objective?.focusX).toBeUndefined();

    for (let tick = 0; tick < TICK_RATE * 3; tick++) machine.tick();
    const arrived = machine.tick().snapshot.pveState!;
    expect(arrived.enemiesRemaining).toBeGreaterThan(0);
    expect(arrived.objective?.label).toBe('Clear Zone 1/5');
    expect(arrived.objective?.timeLeftSec).toBeUndefined();
    defeatEnemies();
    expect(machine.tick().snapshot.pveState?.scrollBounds?.goArrow).toBe(true);
  });

  it('marks the gate during combat, then points to the remaining crystal in its lane', () => {
    const { machine, hero, world, defeatEnemies } = startChapter();
    defeatEnemies();
    const zone = chapter.zones[1]!;
    hero.x = zone.triggerX + 20;
    activateScrollZone(world, zone.zoneIndex);

    const combat = machine.tick().snapshot;
    expect(combat.pveState?.enemiesRemaining).toBeGreaterThan(0);
    expect(combat.pveState?.objective).toMatchObject({
      roadAction: 'break_gate',
      label: 'Breach the Castle Gate & Clear Foes',
      focusX: zone.gateX,
      focusZ: 0,
    });
    expect(PveObjectiveSnapshotSchema.safeParse(combat.pveState?.objective).success).toBe(true);
    expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: combat })).toBe(true);

    for (let tick = 0; tick < TICK_RATE * 8; tick++) {
      defeatEnemies();
      machine.tick();
    }
    expect(machine.tick().snapshot.pveState?.objective?.label).toBe('Break the castle gate');
    const gate = world.arena.props.find((prop) => prop.kind === 'castle_gate')!;
    const events = createEmptyTickPhysicsEvents();
    damageProp(world, gate, 20, 0, 0, hero.id, events);
    expect(machine.tick().snapshot.pveState?.objective).toMatchObject({
      progress: gate.maxHp - gate.hp,
      target: gate.maxHp,
    });
    damageProp(world, gate, gate.hp, 0, 0, hero.id, events);

    expect(machine.tick().snapshot.pveState?.objective).toMatchObject({
      roadAction: 'shatter_crystal',
      focusX: 2980,
      focusZ: 60,
      labelZh: '击碎腐化水晶',
    });
    const crystal = world.arena.props.find((prop) => prop.corrupted)!;
    damageProp(world, crystal, crystal.hp, 0, 0, hero.id, createEmptyTickPhysicsEvents());
    const travel = machine.tick().snapshot.pveState!;
    expect(travel.scrollBounds?.goArrow).toBe(true);
    expect(travel.objective?.roadAction).toBeUndefined();
    expect(travel.objective?.focusZ).toBeUndefined();
  });

  it('points back to a paused outpost and resumes the countdown when the hero returns', () => {
    const { machine, hero, world, defeatEnemies } = startChapter();
    defeatEnemies();
    const outpost = chapter.zones.find((zone) => zone.kind === 'outpost_defense')!;
    hero.x = outpost.lockMaxX + 300;
    activateScrollZone(world, outpost.zoneIndex);
    const paused = machine.tick().snapshot.pveState?.objective;
    expect(paused).toMatchObject({
      roadAction: 'return_to_outpost',
      label: 'Holdout paused',
      focusX: outpost.triggerX,
      timeLeftSec: outpost.holdoutSeconds,
    });
    for (let tick = 0; tick < TICK_RATE; tick++) machine.tick();
    expect(machine.tick().snapshot.pveState?.objective?.timeLeftSec).toBe(paused?.timeLeftSec);

    hero.x = outpost.triggerX;
    for (let tick = 0; tick < TICK_RATE; tick++) machine.tick();
    const resumed = machine.tick().snapshot.pveState?.objective;
    expect(resumed?.label).toBe('Hold the Outpost & Repel Waves');
    expect(resumed?.timeLeftSec).toBeLessThan(paused?.timeLeftSec ?? 0);
    expect(resumed?.roadAction).toBeUndefined();
  });
});
