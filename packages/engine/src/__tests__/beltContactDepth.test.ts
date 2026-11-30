import { PHASE_DURATIONS, TICK_RATE } from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  MatchMachine,
  findPlayer,
  ingestPlayerInput,
  stepPhysics,
  type EntityState,
} from '../index.js';

function road() {
  const machine = new MatchMachine({
    roomId: 'contact-depth',
    matchSeed: 1457,
    config: { matchMode: 'pve_campaign', autoFillBots: false, difficulty: 'normal' },
  });
  machine.addPlayer({ id: 'host', name: 'Scout', fighterId: 'bramble' });
  machine.addPlayer({ id: 'visitor', name: 'Visitor', fighterId: 'bramble' });
  machine.startMatch();
  machine.skipStory('host');
  for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 2; i++) machine.tick();
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');
  const { world } = machine;
  world.arenaEventsEnabled = false;
  world.entities.length = 0;
  const hero = findPlayer(world, 'host')!;
  const visitor = findPlayer(world, 'visitor')!;
  visitor.team = 'enemies';
  for (const p of [hero, visitor]) {
    p.x = p === hero ? 600 : 2000;
    p.z = 0;
    p.vx = p.vy = p.vz = 0;
    p.y = world.arena.beltPlane!.groundY - p.radius;
    p.grounded = true;
    p.standingPlatformId = 'belt_road_floor';
    p.invulnTicks = 0;
  }
  return { world, hero, visitor };
}

function projectile(patch: Partial<EntityState>): EntityState {
  return {
    id: 'contact_test',
    ownerModId: '__engine__',
    kind: 'magic_bolt',
    projectileKind: 'magic_bolt',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    radius: 12,
    solid: false,
    bounciness: 0,
    color: '#86EFAC',
    emoji: null,
    ttl: 2,
    tag: null,
    damage: 20,
    ...patch,
  };
}

describe('belt-scroll contact depth', () => {
  it('only lands on an elevated walkway in the depth it occupies', () => {
    for (const z of [0, 125]) {
      const { world, hero } = road();
      const deck = world.arena.platforms.find((p) => p.styleTag === 'catwalk')!;
      hero.x = deck.x;
      hero.y = deck.y - deck.h * 0.5 - hero.radius - 34;
      hero.z = z;
      hero.vy = 280;
      hero.grounded = false;
      hero.standingPlatformId = null;
      for (let tick = 0; tick < 50; tick++) stepPhysics(world);
      expect(hero.standingPlatformId, `support at lane ${z}`).toBe(
        z === 0 ? deck.id : 'belt_road_floor',
      );
      if (z === 0) {
        ingestPlayerInput(world, hero.id, { ...hero.input, seq: hero.lastAckSeq + 1, moveY: 1 });
        for (let tick = 0; tick < 20; tick++) stepPhysics(world);
        expect(hero.standingPlatformId).toBe('belt_road_floor');
        expect(hero.z).toBeGreaterThan(50);
      }
    }
  });

  it('separates hostile fighters along depth when they face each other across lanes', () => {
    const { world, hero, visitor } = road();
    hero.x = visitor.x = 600;
    hero.z = -9;
    visitor.z = 9;
    stepPhysics(world);
    expect(hero.x).toBeCloseTo(600);
    expect(visitor.x).toBeCloseTo(600);
    expect(visitor.z - hero.z).toBeGreaterThan(18);
  });

  it('keeps a fighter grounded across successive ticks on a pillar top', () => {
    const { world, hero } = road();
    const pillar = world.arena.props.find((prop) => prop.kind === 'pillar')!;
    hero.x = pillar.x;
    hero.y = pillar.y - pillar.h * 0.5 - hero.radius - 20;
    hero.z = pillar.z ?? 0;
    hero.vy = 230;
    hero.grounded = false;
    hero.standingPlatformId = null;
    for (let tick = 0; tick < 20; tick++) stepPhysics(world);
    for (let tick = 0; tick < 6; tick++) {
      stepPhysics(world);
      expect(hero.grounded).toBe(true);
      expect(hero.y + hero.radius).toBeCloseTo(pillar.y - pillar.h * 0.5);
    }
  });

  it('leaves a trap armed when a fighter walks past it in a distant lane', () => {
    const { world, hero } = road();
    const trap = projectile({
      kind: 'spring_mine_trap',
      projectileKind: 'spring_mine_trap',
      x: hero.x,
      y: hero.y,
      z: 120,
      ownerTeam: 'enemies',
      static: true,
    });
    world.entities.push(trap);
    const hp = hero.hp;
    stepPhysics(world);
    expect(hero.hp).toBe(hp);
    expect(world.entities).toContain(trap);

    hero.z = 120;
    stepPhysics(world);
    expect(hero.hp).toBeLessThan(hp);
    expect(world.entities).not.toContain(trap);
  });

  it('hits the closed gate before a distant-lane projectile can hit a fighter behind it', () => {
    const { world, hero, visitor } = road();
    const gate = world.arena.props.find((prop) => prop.kind === 'castle_gate')!;
    hero.x = gate.x - 120;
    visitor.x = gate.x + gate.w * 0.5 + visitor.radius;
    visitor.z = 120;
    const bolt = projectile({
      x: gate.x - 4,
      y: visitor.y,
      z: visitor.z,
      vx: 1600,
      ownerPlayerId: hero.id,
      ownerTeam: 'heroes',
    });
    const hp = visitor.hp;
    world.entities.push(bolt);
    stepPhysics(world);
    expect(visitor.hp).toBe(hp);
    expect(gate.hp).toBeLessThan(gate.maxHp);
    expect(world.entities).not.toContain(bolt);
  });

  it('intercepts a rear-lane shot at the side wall before it reaches an enemy', () => {
    const { world, hero, visitor } = road();
    const gate = world.arena.props.find((prop) => prop.kind === 'castle_gate')!;
    const z = world.arena.beltPlane!.minZ;
    hero.x = gate.x - 220;
    hero.z = z;
    visitor.x = gate.x - 103;
    visitor.z = z;
    const shot = projectile({
      x: gate.x - 180,
      y: visitor.y,
      z,
      vx: 2500,
      ownerPlayerId: hero.id,
      ownerTeam: 'heroes',
    });
    const hp = visitor.hp;
    world.entities.push(shot);
    stepPhysics(world);
    expect(visitor.hp).toBe(hp);
    expect(gate.hp).toBeLessThan(gate.maxHp);
    expect(shot.x).toBeCloseTo(gate.x - 156.28 - shot.radius);
    expect(world.entities).not.toContain(shot);
  });

  it('uses the earliest contact along a traveling shot even when the victim was added later', () => {
    const { world, hero, visitor } = road();
    visitor.x = 677;
    const closer = { ...visitor, id: 'closer', x: 618, radius: 10 };
    // Keep body contact out of this setup so the two hurtboxes stay at known positions.
    world.players.push(closer);
    hero.x = 520;
    const bolt = projectile({
      x: 607,
      y: visitor.y,
      radius: 4,
      vx: 1600,
      ownerPlayerId: hero.id,
      ownerTeam: 'heroes',
    });
    const hp = visitor.hp;
    world.entities.push(bolt);
    stepPhysics(world);
    expect(visitor.hp).toBe(hp);
    expect(closer.hp).toBeLessThan(hp);
  });
});
