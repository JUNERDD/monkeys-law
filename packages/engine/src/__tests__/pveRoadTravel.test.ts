import { describe, expect, it } from 'vitest';
import {
  PHASE_DURATIONS,
  TICK_RATE,
  getPveScrollStage,
  getBeltGateEdgeX,
  type MainChapterId,
} from '@monkeys-law/shared';
import {
  MatchMachine,
  ResourceQuotaTracker,
  applyModCommands,
  computeBotInput,
  createEmptyTickPhysicsEvents,
  damageProp,
  finalizePveEnemyDefeat,
  findPlayer,
  type PlayerState,
} from '../index.js';
import { findNearestHostile } from '../sim/bots/helpers.js';
import { triggerArenaEvent } from '../sim/arenaEvents.js';
import { advanceEntityTelegraph } from '../sim/combat/explosivesAndBeams.js';
import { activateScrollZone } from '../sim/pve/scrollZones.js';

const chapterId = 'ch1_crownhold_keep';
const road = getPveScrollStage(chapterId);

function startRoad(withSquad = false, missionId: MainChapterId = chapterId): MatchMachine {
  const machine = new MatchMachine({
    roomId: 'road',
    matchSeed: 1457,
    config: {
      matchMode: 'pve_campaign',
      campaignMissionId: missionId,
      difficulty: 'normal',
      autoFillBots: withSquad,
      botFillCount: 3,
    },
  });
  machine.addPlayer({ id: 'host', name: 'Scout', fighterId: 'bramble' });
  if (withSquad) {
    machine.addPlayer({ id: 'guest', name: 'Guard', fighterId: 'bramble' });
  }
  machine.startMatch();
  machine.skipStory('host');
  for (let t = 0; t < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 2; t++) machine.tick();
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');
  machine.world.arenaEventsEnabled = false;
  return machine;
}

function spawnStormColumn(machine: MatchMachine) {
  const { world } = machine;
  expect(triggerArenaEvent(world, 'lightning_storm')).toBe(true);
  for (
    let n = 0;
    n < 4 * TICK_RATE && !world.entities.some((ent) => ent.tag === 'lightning_storm');
    n++
  )
    machine.tick();
  const bolt = world.entities.find((ent) => ent.tag === 'lightning_storm')!;
  expect(bolt.phase).toBe('telegraph');
  return bolt;
}

function place(machine: MatchMachine, actor: PlayerState, x: number, z: number): void {
  actor.x = x;
  actor.y = machine.world.arena.beltPlane!.groundY - actor.radius;
  actor.z = z;
  actor.vx = actor.vy = actor.vz = 0;
  actor.grounded = true;
  actor.standingPlatformId = 'belt_road_floor';
  actor.invulnTicks = 5000;
}

function walk(machine: MatchMachine, hero: PlayerState, targetX: number, lane: number): string[] {
  const direction = Math.sign(targetX - hero.x);
  const announcements: string[] = [];
  for (let t = 0; t < 1400 && (targetX - hero.x) * direction > 0; t++) {
    machine.ingestInput(hero.id, {
      ...hero.input,
      seq: hero.lastAckSeq + 1,
      moveX: direction,
      moveY: Math.abs(lane - hero.z) > 8 ? Math.sign(lane - hero.z) : 0,
      jump:
        t % 12 === 0 &&
        machine.world.players.some(
          (p) =>
            p.team === 'enemies' &&
            p.lifecycle === 'ALIVE' &&
            Math.abs(p.z - hero.z) < 48 &&
            (p.x - hero.x) * direction >= 0 &&
            (p.x - hero.x) * direction < hero.radius + p.radius + 32,
        ),
    });
    for (const event of machine.tick().snapshot.events) {
      if (event.k === 'announce') announcements.push(event.text);
    }
  }
  expect(
    (targetX - hero.x) * direction,
    `walking to ${targetX} from x=${hero.x}`,
  ).toBeLessThanOrEqual(0);
  return announcements;
}

function settleEnemyWave(machine: MatchMachine): void {
  const { world } = machine;
  world.pve!.scrollZoneTriggeredReinforcements.fill(true);
  world.pve!.pendingSpawns.length = 0;
  for (const actor of world.players.slice()) {
    if (actor.team === 'enemies')
      finalizePveEnemyDefeat(world, actor, findPlayer(world, 'host')!, 'hp');
  }
  machine.tick();
}

describe('campaign road travel', () => {
  it.each([-1, 1])('keeps the hero grounded when running past road end %s', (moveX) => {
    const machine = startRoad();
    const { world } = machine;
    const hero = findPlayer(world, 'host')!;
    const edge = moveX < 0 ? 0 : road.stageWidth;
    place(machine, hero, edge - moveX * 100, 130);
    const stocks = hero.stocks;

    for (let tick = 0; tick < 90; tick++) {
      machine.ingestInput(hero.id, { ...hero.input, seq: hero.lastAckSeq + 1, moveX });
      machine.tick();
      expect(hero.lifecycle).toBe('ALIVE');
      expect(hero.standingPlatformId).toBe('belt_road_floor');
    }

    expect(hero.x).toBe(edge - moveX * hero.radius);
    expect(hero.vx).toBe(0);
    expect(hero.stocks).toBe(stocks);
    walk(machine, hero, edge - 180 * moveX, 130);
  });

  it.each([
    { moveX: 1, lane: -140, face: -156.28 },
    { moveX: -1, lane: -140, face: -140.28 },
    { moveX: 1, lane: 0, face: -34 },
    { moveX: 1, lane: 135, face: -34 },
  ])(
    'blocks approach $moveX in lane $lane at the wall face and opens after breach',
    ({ moveX, lane, face }) => {
      const machine = startRoad();
      const { world } = machine;
      const hero = findPlayer(world, 'host')!;
      const gate = world.arena.props.find((prop) => prop.kind === 'castle_gate')!;
      const stopX = gate.x + face - moveX * hero.radius;
      place(machine, hero, gate.x - moveX * 245, lane);
      for (let tick = 0; tick < 90; tick++) {
        machine.ingestInput(hero.id, {
          ...hero.input,
          seq: hero.lastAckSeq + 1,
          moveX,
          jump: tick % 25 === 0,
        });
        machine.tick();
        expect((hero.x - stopX) * moveX).toBeLessThan(1e-7);
      }
      expect(hero.x).toBeCloseTo(stopX);
      expect(gate.hp).toBe(gate.maxHp);

      for (let tick = 0; tick < 540 && world.arena.props.includes(gate); tick++) {
        const dz = (gate.z ?? 0) - hero.z;
        machine.ingestInput(hero.id, {
          ...hero.input,
          seq: hero.lastAckSeq + 1,
          moveX,
          moveY: Math.abs(dz) > 12 ? Math.sign(dz) : 0,
          aimX: moveX,
          jump: false,
          attack: Math.abs(dz) <= 12 && tick % 15 === 0,
        });
        machine.tick();
      }
      expect(world.arena.props, `gate hp=${gate.hp}`).not.toContain(gate);
      walk(machine, hero, gate.x + moveX * 190, lane);
    },
  );

  it('keeps diagonal travel on the approach side as the rear wall moves toward the hero', () => {
    const machine = startRoad();
    const { world } = machine;
    const hero = findPlayer(world, 'host')!;
    const gate = world.arena.props.find((prop) => prop.kind === 'castle_gate')!;
    const { minZ } = world.arena.beltPlane!;
    place(machine, hero, gate.x - gate.w / 2 - hero.radius, -20);
    for (let tick = 0; tick < 50; tick++) {
      machine.ingestInput(hero.id, {
        ...hero.input,
        seq: hero.lastAckSeq + 1,
        moveX: 1,
        moveY: -1,
      });
      machine.tick();
      expect(hero.x + hero.radius).toBeLessThanOrEqual(
        getBeltGateEdgeX(gate, minZ, hero.z, -1) + 1e-7,
      );
    }
    expect(hero.z).toBe(minZ);
    expect(hero.x + hero.radius).toBeCloseTo(gate.x - 156.28);
  });

  it('walks past encounter borders with enemies alive after breaching the gate, then retraces the road', () => {
    function replay() {
      const machine = startRoad();
      const { world } = machine;
      const hero = findPlayer(world, 'host')!;
      hero.invulnTicks = 5000;
      const pursuer = world.players.find((p) => p.team === 'enemies')!;
      const first = road.zones[0]!;
      const gate = world.arena.props.find((p) => p.kind === 'castle_gate')!;
      const campChest = world.arena.props.find(
        (p) => p.kind === 'treasure_chest' && p.pveZoneIndex === 2,
      )!;
      expect(campChest).toBeDefined();
      walk(machine, hero, first.lockMinX - 140, 125);
      damageProp(world, gate, gate.maxHp, 0, 0, hero.id, createEmptyTickPhysicsEvents());
      walk(machine, hero, road.zones[2]!.triggerX, 125);
      expect(pursuer.x).toBeGreaterThan(first.lockMaxX + 200);
      expect(world.pve?.scrollZoneIndex).toBe(0);
      expect(world.pve?.scrollZoneActive).toBe(true);
      expect(world.arena.props).not.toContain(gate);
      const turn = world.players.map((p) => [p.id, p.x, p.y, p.z]);
      walk(machine, hero, first.lockMinX - 160, -115);
      expect(pursuer.x).toBeLessThan(first.lockMaxX);
      expect(world.arena.props).toContain(campChest);
      expect(machine.getPhase()).toBe('ROUND_ACTIVE');
      return [turn, world.players.map((p) => [p.id, p.x, p.y, p.z, p.hp]), world.pve!.partyGold];
    }
    expect(replay()).toEqual(replay());
  });

  it('keeps a fleeing mimic in reach of the encounter that spawned it', () => {
    const missionId = 'ch4_frostpeak_glacier';
    const zone = getPveScrollStage(missionId).zones[4]!;
    const machine = startRoad(false, missionId);
    const { world } = machine;
    const hero = findPlayer(world, 'host')!;
    activateScrollZone(world, zone.zoneIndex);
    const mimic = world.players.find((actor) => actor.enemyKind === 'treasure_mimic')!;
    place(machine, hero, zone.lockMinX + 60, -110);
    place(machine, mimic, zone.lockMaxX - 210, 45);

    for (let tick = 0; tick < 160; tick++) {
      machine.tick();
      expect(mimic.x).toBeLessThan(zone.lockMaxX);
    }
  });

  it('requires a living human to reach the next encounter when a party splits and keeps the far player in place', () => {
    const machine = startRoad(true);
    const { world } = machine;
    const host = findPlayer(world, 'host')!;
    const guest = findPlayer(world, 'guest')!;
    const ally = world.players.find((actor) => actor.role === 'ally')!;
    const gateZone = road.zones[1]!;
    place(machine, host, gateZone.lockMaxX + 1700, 130);
    place(machine, guest, gateZone.triggerX - 175, -120);
    place(machine, ally, gateZone.triggerX + 120, 0);
    settleEnemyWave(machine);
    for (let i = 0; i < 4; i++) machine.tick();
    expect(world.pve!.scrollZoneActive).toBe(false);
    expect(world.pve!.waveFocusX).toBe(gateZone.triggerX);
    walk(machine, guest, gateZone.triggerX + 12, -120);
    expect(world.pve!.scrollZoneActive).toBe(true);
    expect(host.x).toBeGreaterThan(gateZone.lockMaxX + 1600);
    const gate = world.arena.props.find((p) => p.kind === 'castle_gate')!;
    const crystal = world.arena.props.find((p) => p.corrupted && p.pveZoneIndex === 1)!;
    settleEnemyWave(machine);
    expect(world.pve!.scrollZoneIndex).toBe(1);
    expect(world.pve!.waveFocusX).toBe(gate.x);
    const events = createEmptyTickPhysicsEvents();
    damageProp(world, gate, gate.maxHp + 60, 0, 0, guest.id, events);
    crystal.x = gateZone.lockMaxX + 240;
    machine.tick();
    expect(world.pve!.waveFocusX).toBeCloseTo(crystal.x, 1);
    expect(world.pve!.scrollZoneIndex).toBe(1);
    damageProp(world, crystal, crystal.maxHp + 60, 0, 0, guest.id, events);
    machine.tick();
    expect(world.pve!.scrollZoneIndex).toBe(2);
  });

  it('lets two co-op heroes pass each other in the same lane without jumping', () => {
    const machine = startRoad(true);
    const host = findPlayer(machine.world, 'host')!;
    const guest = findPlayer(machine.world, 'guest')!;
    for (const bot of machine.world.players.filter((p) => p.isBot)) place(machine, bot, 2200, -120);
    place(machine, host, 720, 120);
    place(machine, guest, 840, 120);
    for (let tick = 0; tick < 42; tick++) {
      for (const [hero, moveX] of [
        [host, 1],
        [guest, -1],
      ] as const) {
        machine.ingestInput(hero.id, { ...hero.input, seq: hero.lastAckSeq + 1, moveX });
      }
      machine.tick();
    }
    expect(host.x).toBeGreaterThan(930);
    expect(guest.x).toBeLessThan(630);
    expect(host.z).toBe(guest.z);
    expect(host.grounded && guest.grounded).toBe(true);
  });

  it('regroups with the nearer human in either direction and acquires enemies using lane depth', () => {
    const machine = startRoad(true);
    const { world } = machine;
    const host = findPlayer(world, 'host')!;
    const guest = findPlayer(world, 'guest')!;
    const ally = world.players.find((actor) => actor.role === 'ally')!;
    const enemies = world.players.filter((p) => p.team === 'enemies');
    const raider = enemies[0]!;
    for (const enemy of enemies) place(machine, enemy, 1100, 20);
    place(machine, host, 6500, 110);
    place(machine, guest, 2950, 55);
    place(machine, ally, 2400, -100);
    const choose = (p: PlayerState) => computeBotInput(world, p, () => 0.95);
    expect(choose(ally).moveX).toBeGreaterThan(0);
    for (let t = 0; t < 55; t++) machine.tick();
    expect(ally.x).toBeGreaterThan(2600);
    place(machine, guest, 2200, -115);
    expect(choose(ally).moveX).toBeLessThan(0);

    place(machine, ally, 2400, 120);
    place(machine, guest, 2380, 120);
    place(machine, raider, 2320, 110);
    const farLane = enemies[1]!;
    place(machine, farLane, 2410, -130);
    expect(findNearestHostile(world, ally).nearest).toBe(raider);
    expect(choose(ally).moveX).toBeLessThan(0);
    place(machine, raider, 2530, 120);
    expect(choose(ally).moveX).toBeGreaterThan(0);

    // Outpost defense takes place far from the world origin.
    const outpost = road.zones.find((zone) => zone.kind === 'outpost_defense')!;
    activateScrollZone(world, outpost.zoneIndex);
    expect(world.pve!.beaconX).toBe(outpost.triggerX);
    place(machine, raider, outpost.triggerX - 480, 100);
    place(machine, ally, outpost.triggerX + 120, 100);
    place(machine, guest, outpost.triggerX + 160, 100);
    place(machine, host, outpost.triggerX + 500, -80);
    expect(choose(raider).moveX).toBeGreaterThan(0);
    place(machine, raider, outpost.triggerX + 800, 100);
    expect(choose(raider).moveX).toBeLessThan(0);
  });

  it('lets the party return from the far side to breach a gate and claim camp supplies once', () => {
    const machine = startRoad();
    const { world } = machine;
    const hero = findPlayer(world, 'host')!;
    const gateZone = road.zones[1]!;
    const camp = road.zones[2]!;
    place(machine, hero, gateZone.lockMaxX + 90, 125);
    settleEnemyWave(machine);
    machine.tick();
    expect(world.pve!.scrollZoneActive).toBe(false);
    walk(machine, hero, gateZone.lockMaxX - 12, 125);
    expect(world.pve!.scrollZoneActive).toBe(true);
    const events = createEmptyTickPhysicsEvents();
    for (const prop of world.arena.props.slice()) {
      if (prop.pveZoneIndex === 1 && (prop.kind === 'castle_gate' || prop.corrupted))
        damageProp(world, prop, prop.maxHp + 10, 0, 0, hero.id, events);
    }
    settleEnemyWave(machine);
    walk(machine, hero, camp.triggerX + 12, 125);
    expect(world.pve!.scrollZoneActive).toBe(true);
    walk(machine, hero, camp.lockMaxX + 240, 125);
    settleEnemyWave(machine);
    expect(world.pve!.scrollZoneIndex).toBe(2);
    expect(world.pve!.waveFocusX).toBe(camp.triggerX);
    expect(world.pve!.waveObjectiveLabel).toBe('Return to the wayfarer camp');
    const gold = world.pve!.partyGold;
    const arrival = walk(machine, hero, camp.lockMaxX - 10, 125);
    expect(world.pve!.scrollZoneIndex).toBe(3);
    expect(arrival.filter((text) => text.includes('Camp secured'))).toHaveLength(1);
    expect(world.pve!.partyGold).toBeGreaterThanOrEqual(gold + camp.campEncounter!.bonusGold);
    walk(machine, hero, camp.lockMaxX + 100, 125);
    const revisit = walk(machine, hero, camp.lockMaxX - 10, 125);
    expect(revisit.filter((text) => text.includes('Camp secured'))).toHaveLength(0);
  });

  it('places a storm discharge on the road only when its column crosses the floor', () => {
    const machine = startRoad();
    const { world } = machine;
    const bolt = spawnStormColumn(machine);
    const floor = world.arena.beltPlane!.groundY;
    expect(floor).toBe(220);
    expect(Math.abs(bolt.y - floor)).toBeLessThan(bolt.h! / 2);
    // The quiet electrical cue belongs to placement. The thunder begins at discharge.
    expect(world.events).toContainEqual(
      expect.objectContaining({ k: 'sfx', id: 'zap', vol: 0.34 }),
    );
    function discharge(atY: number, depth?: number) {
      const point = { ...bolt, y: atY, z: depth, telegraphRemainingSec: 1 / TICK_RATE };
      world.events.length = 0;
      advanceEntityTelegraph(world, point);
      return world.events.flatMap((e) =>
        e.k === 'sfx' || e.k === 'fx' ? [[e.k === 'sfx' ? e.id : e.preset, e.x, e.y]] : [],
      );
    }
    expect(discharge(bolt.y)).toEqual([
      ['boom', bolt.x, floor],
      ['lightning', bolt.x, floor],
      ['shockwave', bolt.x, floor],
    ]);
    expect(discharge(bolt.y, 100)).toEqual([
      ['boom', bolt.x, floor + 100],
      ['lightning', bolt.x, floor + 100],
      ['shockwave', bolt.x, floor + 100],
    ]);
    const suspendedY = floor - bolt.h! / 2 - 100;
    expect(discharge(suspendedY)).toEqual([
      ['boom', bolt.x, suspendedY + bolt.h! / 2],
      ['lightning', bolt.x, suspendedY + bolt.h! / 2],
      ['shockwave', bolt.x, suspendedY + bolt.h! / 2],
    ]);
  });

  it('emits one onset per thunder column across a fractional tick while retaining its active TTL', () => {
    const machine = startRoad();
    const { world } = machine;
    const bolt = spawnStormColumn(machine);
    const dt = 1 / TICK_RATE;
    const tags = [
      'lightning_storm',
      'boss_strike',
      'lightning_rod',
      'thunder_overdrive',
      'audit_proof_overload',
    ];
    for (const tag of [
      ...tags,
      'weld_harpoon_drop',
      'mirage_echo_pillar',
      'auditor_bell_toll',
      'vellum_collapse_pillar',
      'zone_hazard',
    ]) {
      const column = {
        ...bolt,
        tag,
        telegraphRemainingSec: dt * 2 + 1e-10,
        telegraphSec: dt * 2,
        activeTtlSec: 0.4,
        ttl: 0.7,
      };
      world.events.length = 0;
      advanceEntityTelegraph(world, column);
      expect(column.phase).toBe('telegraph');
      expect(world.events).toEqual([]);
      advanceEntityTelegraph(world, column);
      expect(column.phase).toBe('active');
      expect(column.telegraphRemainingSec).toBeGreaterThan(0);
      expect(column.ttl).toBe(0.4);
      const electric = tags.includes(tag);
      expect(
        world.events.map((e) => (e.k === 'sfx' ? e.id : e.k === 'fx' ? e.preset : e.k)),
      ).toEqual([electric ? 'boom' : 'zap', 'lightning', 'shockwave', 'shake']);
      const onset = [...world.events];
      world.events.length = 0;
      column.ttl -= dt;
      advanceEntityTelegraph(world, column);
      expect(column.telegraphRemainingSec).toBe(0);
      expect(column.phase).toBe('active');
      expect(column.ttl).toBe(0.4); // The original simulation refreshes TTL on this tick.
      expect(world.events).toEqual(electric ? [] : onset);
    }
  });

  it('keeps the whole authored road reachable during arena rules and locates random events near the party', () => {
    const machine = startRoad();
    const { world } = machine;
    const hero = findPlayer(world, 'host')!;
    place(machine, hero, 6800, 80);
    const blastZone = { ...world.arena.blastZone };
    const quota = new ResourceQuotaTracker();
    applyModCommands(world, 'road_test', [{ type: 'pulseArenaShrink', deltaRadius: -90 }], quota);
    applyModCommands(
      world,
      'road_test',
      [{ type: 'setArenaRule', patch: { bumpBorder: true } }],
      quota,
    );
    expect(world.arena.blastZone).toEqual(blastZone);
    expect(world.arena.bumpBorder).toBe(false);
    expect(triggerArenaEvent(world, 'hurricane_gale')).toBe(true);
    const wind = world.zones.find((zone) => zone.tag === 'hurricane_gale')!;
    expect(Math.abs(wind.x - hero.x)).toBeLessThanOrEqual(420);
    expect(world.activeArenaEvents[0]!.focusX).toBe(wind.x);
  });
});
