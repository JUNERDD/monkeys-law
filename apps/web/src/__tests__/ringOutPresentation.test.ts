import type { SensoryEvent } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { ArenaSensoryState } from '../render/arena/arenaSensoryState.js';
import { GroundDecalPool } from '../render/arena/groundDecalPool.js';
import { KoEffectsDirector } from '../render/arena/koEffectsDirector.js';
import { koWakeAngle, koWakeViewEntry, rememberKoExit } from '../render/arena/koTrajectory.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import {
  dispatchPostProcessSensoryEvents,
  dispatchSparkSensoryEvents,
} from '../render/webgl/glSensoryEvents.js';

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
