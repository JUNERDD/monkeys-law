import { METEOR_IMPACT_GEOMETRY, getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  createEmptyTickPhysicsEvents,
  createWorld,
  triggerArenaEvent,
  type EntityState,
} from '../index.js';
import { stepArenaEvents } from '../sim/arenaEvents.js';
import { stepDynamicStageMechanics } from '../sim/maps/dynamicPlatforms.js';
import { spawnMeteorEntity } from '../sim/arenaEvents/meteorShower.js';
import { detonateBombEntity } from '../sim/combat/explosivesAndBeams.js';
import { meteorImpactCommands } from '../sim/combat/meteorImpactFx.js';
import { pruneRemovedEntities, stepDynamicEntities } from '../sim/physics/entityStepping.js';

function meteor(overrides: Partial<EntityState> = {}): EntityState {
  return {
    id: 'eng_ev_meteor_7',
    ownerModId: '__engine__',
    kind: 'arena_meteor',
    tag: 'arena_meteor',
    projectileKind: 'arena_meteor',
    visualKind: 'meteor',
    x: 30,
    y: 120,
    z: 31,
    vx: 0,
    vy: 560,
    radius: 26,
    solid: false,
    bounciness: 0.2,
    ttl: 4.5,
    color: '#EF4444',
    emoji: '☄️',
    blastRadius: METEOR_IMPACT_GEOMETRY.blastRadius,
    ...overrides,
  };
}

describe('meteor material on impact', () => {
  it('warns on the first surface along the launched path, including overhead decks, and skips an unsupported shot', () => {
    const world = createWorld({ mapId: 'crownhold_keep', matchSeed: 56321, round: 1 });
    expect(triggerArenaEvent(world, 'meteor_shower')).toBe(true);
    const event = world.activeArenaEvents[0]!;
    const warnings = world.entities.filter((e) => e.kind === 'meteor_reticle');
    expect(warnings).toHaveLength(3);
    expect([event.focusX, event.focusY]).toEqual([
      warnings[0]!.x,
      warnings[0]!.y - METEOR_IMPACT_GEOMETRY.markerOffsetY,
    ]);
    for (let i = 0; i < warnings.length; i++) {
      world.entities.length = 0;
      world.events.length = 0;
      spawnMeteorEntity(world, event, i);
      const removed = new Set<string>();
      const physics = createEmptyTickPhysicsEvents();
      for (let tick = 0; tick < 135 && !removed.size; tick++)
        stepDynamicEntities(world, physics, removed);
      const impact = world.events.find((e) => e.k === 'fx' && e.preset === 'debris_stone');
      expect(impact).toMatchObject({
        x: warnings[i]!.x,
        y: warnings[i]!.y - METEOR_IMPACT_GEOMETRY.markerOffsetY,
      });
    }
    const voidWorld = createWorld();
    voidWorld.arena.platforms.length = 0;
    expect(triggerArenaEvent(voidWorld, 'meteor_shower')).toBe(true);
    expect(voidWorld.entities.filter((e) => e.kind === 'meteor_reticle')).toHaveLength(0);
    expect(voidWorld.activeArenaEvents[0]!.focusY).toBeUndefined();
  });
  it('tracks a rising Sky Citadel lift through the warning and forecasts the scheduled second strike', () => {
    const w = createWorld({ mapId: 'sky_citadel', matchSeed: 1, round: 1 });
    stepDynamicStageMechanics(w);
    triggerArenaEvent(w, 'meteor_shower');
    const warning = w.entities.filter((e) => e.kind === 'meteor_reticle')[1]!;
    const anchor = warning.meteorWarningSupport!;
    const lift = w.arena.platforms.find((p) => p.id === anchor.platformId)!;
    expect(lift.kind).toBe('moving');
    const initialY = warning.y;
    let strikes = 0;
    for (let t = 1; t <= 220 && strikes < 2; t++) {
      w.matchTick++;
      w.events.length = 0;
      stepDynamicStageMechanics(w);
      stepArenaEvents(w);
      if (t < 45) {
        expect(warning.x).toBeCloseTo(lift.x + anchor.offsetX, 7);
        expect(warning.y).toBeCloseTo(
          getPlatformSurfaceYAtX(lift, warning.x) + METEOR_IMPACT_GEOMETRY.markerOffsetY,
          7,
        );
        if (t === 30) expect(Math.abs(warning.y - initialY)).toBeGreaterThan(5);
      }
      const removed = new Set<string>();
      stepDynamicEntities(w, createEmptyTickPhysicsEvents(), removed);
      pruneRemovedEntities(w, removed);
      for (const e of w.events) {
        if (e.k !== 'fx' || e.preset !== 'debris_stone' || e.color !== '#F59A5F') continue;
        if (++strikes !== 2) continue;
        const x = lift.x + anchor.offsetX;
        expect(e.x).toBeCloseTo(x, 7);
        expect(e.y).toBeCloseTo(getPlatformSurfaceYAtX(lift, x), 7);
        expect(e.y).toBeCloseTo(74.24858, 4);
      }
    }
    expect(strikes).toBe(2);
  });
  it('ejects the shell from the actual sloped contact while damage stays at the stopping body', () => {
    const w = createWorld();
    const plat = {
      ...w.arena.platforms[0]!,
      x: 10,
      y: 170,
      w: 140,
      h: 20,
      kind: 'moving' as const,
      passThrough: true,
      isSeesaw: true,
      tilt: 0.1803,
    };
    w.arena.platforms.splice(0, w.arena.platforms.length, plat);
    w.arena.beltPlane = { minZ: -140, maxZ: 140, groundY: 240 };
    const surface = getPlatformSurfaceYAtX(plat, 30);
    expect(surface).toBeCloseTo(163.64, 1);
    const e = meteor({ y: surface - 30 });
    w.entities.push(e);
    const physics = createEmptyTickPhysicsEvents(),
      removed = new Set<string>();
    stepDynamicEntities(w, physics, removed);
    expect(removed.has(e.id)).toBe(true);
    expect(e.y).toBeCloseTo(surface - e.radius);
    expect(physics.blastPulses[0]).toMatchObject({
      x: e.x,
      y: e.y,
      z: 31,
      radius: METEOR_IMPACT_GEOMETRY.blastRadius * 1.25,
    });
    const fx = w.events.filter((v) => v.k === 'fx');
    expect(fx.map((v) => [v.preset, v.count])).toEqual([
      ['debris_stone', 5],
      ['flame', 2],
      ['smoke', 3],
      ['shockwave', 1],
    ]);
    expect(fx.every((v) => v.x === e.x && v.y === surface + 31)).toBe(true);
    expect(meteorImpactCommands(e.x, surface + 31)).toEqual(
      fx.map((v) => ({
        type: 'spawnParticles',
        x: v.x,
        y: v.y,
        preset: v.preset,
        opts: { count: v.count, color: v.color },
      })),
    );
  });

  it('bursts on the airborne body and keeps catapult or barrel substitutes on their own effects', () => {
    const w = createWorld();
    w.arena.beltPlane = { minZ: -140, maxZ: 140, groundY: 240 };
    const body = meteor({ y: -90 });
    detonateBombEntity(w, body, createEmptyTickPhysicsEvents(), new Set());
    expect(w.events.filter((v) => v.k === 'fx').every((v) => v.y === -59)).toBe(true);
    w.events.length = 0;
    detonateBombEntity(
      w,
      meteor({ visualKind: 'bowling_ball' }),
      createEmptyTickPhysicsEvents(),
      new Set(),
      240,
    );
    const ordinary = w.events.filter((v) => v.k === 'fx');
    expect(ordinary.map((v) => v.preset)).toEqual(['flame', 'shockwave', 'smoke']);
    expect(ordinary.every((v) => v.y === 151)).toBe(true);
  });
});
