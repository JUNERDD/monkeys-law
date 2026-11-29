import type { SensoryEvent } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { ArenaSensoryState } from '../render/arena/arenaSensoryState.js';
import { GroundDecalPool } from '../render/arena/groundDecalPool.js';
import { KoEffectsDirector } from '../render/arena/koEffectsDirector.js';
import { triggerStarKoTwinkleEffect } from '../render/arena/koEffectsActions.js';
import { koWakeAngle, koWakeViewEntry, rememberKoExit } from '../render/arena/koTrajectory.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import {
  dispatchPostProcessSensoryEvents,
  dispatchSparkSensoryEvents,
} from '../render/webgl/glSensoryEvents.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';

const view = { left: -300, right: 300, top: -200, bottom: 200 };
const burst = {
  k: 'ko_burst',
  x: 500,
  y: -90,
  vx: 800,
  vy: -310,
  radius: 22,
  color: '#905DCA',
  role: 'hero',
  deathStyle: 'blast_cannon',
} satisfies SensoryEvent;
const companions: SensoryEvent[] = [
  { k: 'fx', preset: 'ko_blast_cannon', x: burst.x, y: burst.y, color: burst.color, count: 6 },
  { k: 'sfx', id: 'ko_cannon_blast', x: burst.x, y: burst.y },
  { k: 'fx', preset: 'ko_beam', x: burst.x, y: burst.y, color: burst.color, count: 1 },
];

describe('ring-out presentation', () => {
  it('follows diagonal departures to the visible edge and keeps on-screen or missed rays in place', () => {
    for (const [normal, x, y, vx, vy] of [
      [0, -500, 10, -650, 310],
      [Math.PI, 500, -30, 600, -240],
      [Math.PI / 2, 0, -450, 260, -720],
      [-Math.PI / 2, 120, 410, -180, 480],
    ] as const) {
      const angle = koWakeAngle(normal, vx, vy);
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      expect(Math.abs(dx * vy - dy * vx)).toBeLessThan(0.001);
      const entry = koWakeViewEntry(x, y, dx, dy, view);
      expect(entry).toBeGreaterThan(0);
      const px = x + dx * entry,
        py = y + dy * entry;
      expect(
        Math.min(Math.abs(px + 300), Math.abs(px - 300), Math.abs(py + 200), Math.abs(py - 200)),
      ).toBeLessThan(0.001);
    }
    expect(koWakeViewEntry(40, 55, -1, 0, view)).toBe(0);
    expect(koWakeViewEntry(-900, -400, 1, 0, view)).toBe(0);
    expect(koWakeViewEntry(500, -350, 0.5, -0.86, view)).toBe(0);
    expect(koWakeAngle(Math.PI, 0, 0)).toBe(Math.PI);
  });

  it('holds the visible exit on the same edge while the camera rapidly reframes surviving fighters', () => {
    const particles = new ParticleSystem();
    const wake = particles.spawnKo('ko_blast_cannon', -1500, 12, 1, '#D66952', 0, 1)!;
    rememberKoExit(wake, view.left, 40, view);
    const translate = vi.fn();
    const noop = () => {};
    const ctx = new Proxy(
      { translate },
      {
        get: (target, key) => (key === 'translate' ? target.translate : noop),
      },
    ) as unknown as CanvasRenderingContext2D;
    const reframed = { left: 200, right: 800, top: -50, bottom: 250 };
    drawParticlesAndFloats(ctx, [], [], reframed, [wake], reframed);
    expect(translate).toHaveBeenCalledWith(200, 130);
    expect(wake.x).toBe(-1500);
    expect(wake.y).toBe(12);
    const camera = new ArenaCamera();
    const padded = camera.getWorldViewportBounds(140);
    const exact = camera.getWorldViewportBounds(0);
    expect(exact.left - padded.left).toBe(140);
  });

  it('hands the wake to the last visible camera position when the boundary scrolls offscreen', () => {
    const particles = new ParticleSystem();
    const wake = particles.spawnKo('ko_blast_cannon', -280, 80, 1, '#D66952', 0, 1)!;
    rememberKoExit(wake, -280, 80, view);
    const translate = vi.fn();
    const ctx = new Proxy(
      { translate },
      {
        get: (target, k) => (k === 'translate' ? target.translate : () => {}),
      },
    ) as unknown as CanvasRenderingContext2D;
    const last = { ...view, left: -281, right: 319 };
    drawParticlesAndFloats(ctx, [], [], last, [wake], last);
    const next = { ...view, left: -277, right: 323 };
    drawParticlesAndFloats(ctx, [], [], next, [wake], next);
    expect(translate).toHaveBeenLastCalledWith(-276, 80);
  });

  it('keeps a recognisable top-exit fighter below the HUD when the camera leaves it behind', () => {
    const camera = new ArenaCamera();
    camera.resize(1280, 744);
    camera.activeScale = 0.54;
    camera.setSafeInsets({ left: 16, right: 16, top: 62, bottom: 96 });
    const visible = camera.getWorldViewportBounds(0);
    const actor = {
      x: 100,
      y: visible.top - 45,
      vx: -691,
      vy: -1054,
      radius: 20,
      fighterId: 'voltbean',
      enemyKind: null,
      color: '#1AC1D4',
      facing: -1,
    } as const;
    const director = new KoEffectsDirector();
    const particles = new ParticleSystem();
    triggerStarKoTwinkleEffect(
      actor,
      {
        camera,
        echoes: director.echoes,
        particles,
        sensory: new ArenaSensoryState(),
        decals: new GroundDecalPool(),
      },
      true,
    );
    const echo = director.echoes.slots.find((s) => s.active)!;
    expect(echo.fighterId).toBe('voltbean');
    expect(
      echo.exitV! * camera.height +
        echo.vy * 0.23 * camera.activeScale -
        echo.radius * camera.activeScale,
    ).toBeGreaterThan(camera.safeInsets.top);
    expect(particles.koParticles.some((p) => p.preset === 'ko_beam')).toBe(false);
  });

  it('places the plume on the moving molten surface at the actual crossing, then vents steam there on stock loss', () => {
    const director = new KoEffectsDirector();
    const camera = new ArenaCamera(),
      decals = new GroundDecalPool(),
      sensory = new ArenaSensoryState(),
      particles = new ParticleSystem();
    const arena = makeSnapshot().arena;
    const hero = makePlayer({ x: 0, y: 210, vy: 770, radius: 20, role: 'hero' });
    arena.lavaY = 250;
    const observe = () =>
      director.observeAndStep(
        'ROUND_ACTIVE',
        1,
        arena,
        [hero],
        1 / 30,
        false,
        particles,
        decals,
        sensory,
        camera,
      );
    observe();
    hero.x = 60;
    hero.y = 261;
    arena.lavaY = 271;
    observe();
    expect(particles.koParticles.filter((p) => p.lavaWake === 'entry')).toMatchObject([
      { x: 40, y: 271 },
    ]);
    hero.x = 71;
    hero.y = arena.blastZone.bottom - 12;
    arena.lavaY = 296;
    observe();
    director.handleKoBurstEvent(
      { ...burst, fighterId: hero.fighterId, x: 72, y: arena.blastZone.bottom, vx: 24, vy: 770 },
      arena,
      particles,
      decals,
      sensory,
      camera,
    );
    expect(particles.koParticles.filter((p) => p.lavaWake === 'steam')).toMatchObject([
      { x: 40, y: 296 },
    ]);
  });

  it('renders two simultaneous stock losses once each across Canvas, GPU sparks and refraction, while standalone effects still work', () => {
    const other = { ...burst, x: -520, vx: -700, vy: 250 };
    const standalone = { k: 'fx', preset: 'ko_beam', x: -40, y: 0, count: 1 } as const;
    const events: SensoryEvent[] = [
      companions[0]!,
      other,
      ...companions.slice(1),
      burst,
      standalone,
    ];
    const camera = new ArenaCamera();
    const particles = new ParticleSystem();
    const sensory = new ArenaSensoryState();
    const extras = { koDirector: new KoEffectsDirector(), decals: new GroundDecalPool(), camera };
    sensory.ingest(events, particles, 0, 0, 'en', extras);
    expect(particles.koParticles.filter((p) => p.preset === 'ko_blast_cannon')).toHaveLength(2);
    expect(particles.particles.filter((p) => p.preset === 'ko_beam')).toHaveLength(1);
    expect(particles.particles.some((p) => p.preset === 'ko_blast_cannon')).toBe(false);
    const sparks = { spawnSparks: vi.fn() },
      post = { spawnShockwave: vi.fn(), triggerChromaticPunch: vi.fn() };
    dispatchSparkSensoryEvents(events, sparks);
    dispatchPostProcessSensoryEvents(events, post);
    expect(sparks.spawnSparks).toHaveBeenCalledTimes(3);
    expect(post.spawnShockwave).toHaveBeenCalledTimes(3);
    const legacy = new ParticleSystem();
    sensory.ingest([burst, ...companions], legacy, 0, 0, 'en');
    expect(legacy.particles.some((p) => p.preset === 'ko_blast_cannon')).toBe(true);
    expect(legacy.particles.some((p) => p.preset === 'ko_beam')).toBe(true);
  });
});
