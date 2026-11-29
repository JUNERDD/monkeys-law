import { drawLayer3PlatformShadows } from '../render/arena/arenaBackdropLayers.js';
import { FIGHTER_CATALOG, MAX_VISIBLE_PARTICLES, PARTICLE_PRESETS } from '@monkeys-law/shared';
import type { PackedEntity, PackedZone } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import type { DeathEchoSlot } from '../render/arena/deathEchoPool.js';
import { drawDeathEchoSlots } from '../render/arena/deathEchoDraw.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import { createBlankParticle } from '../render/arena/particlePresets.js';
import { ACTIVE_PARTICLE_CAP } from '../render/arena/particleSpawner.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import { drawStageMinimap } from '../render/arena/stageMinimap.js';
import type { FloatingText, Particle } from '../render/arena/types.js';
import { drawBowlingBallSilhouette } from '../render/events/entitySilhouettesArcade.js';
import {
  drawFrostLanceSilhouette,
  drawSolarBeamSilhouette,
} from '../render/events/entitySilhouettesBeams.js';
import type { ZoneSilhouetteContext } from '../render/events/eventCommon.js';
import {
  drawBlossomVortexZone,
  drawMagmaVentZone,
  drawOverdriveBeaconZone,
} from '../render/events/zoneSilhouettesArena.js';
import {
  drawAcidPoolZone,
  drawGravityVortexZone,
  drawIceSheetZone,
} from '../render/events/zoneSilhouettesField.js';
import { ArenaAssetCache } from '../render/arenaAssets.js';
import {
  HIT_FLASH_SCRATCH_SIZE,
  clearHitFlashScratch,
  drawExactSilhouetteHitFlash,
} from '../render/mascot/hitFlashScratch.js';
import { resolveActorHandPalette } from '../render/mascot/celArtStyle.js';
import { computeHandRig } from '../render/mascot/mascotHandRigUnarmed.js';
import { drawVictimHitFlashOverlay } from '../render/mascot/mascotHandsAndAccessory.js';
import { clearMinionRigCache, drawScaledRigPart } from '../render/mascot/bossRigCache.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function createMockCtx() {
  const linearGrads: Array<{ args: number[]; stops: Array<[number, string]> }> = [];
  const radialGrads: Array<{ args: number[]; stops: Array<[number, string]> }> = [];
  const compositeOps: string[] = [];

  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fillRect: vi.fn(() => {
      compositeOps.push(ctx.globalCompositeOperation);
    }),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    createLinearGradient: vi.fn((...args: number[]) => {
      const entry = { args, stops: [] as Array<[number, string]> };
      linearGrads.push(entry);
      return {
        addColorStop: vi.fn((offset: number, color: string) => {
          entry.stops.push([offset, color]);
        }),
      };
    }),
    createRadialGradient: vi.fn((...args: number[]) => {
      const entry = { args, stops: [] as Array<[number, string]> };
      radialGrads.push(entry);
      return {
        addColorStop: vi.fn((offset: number, color: string) => {
          entry.stops.push([offset, color]);
        }),
      };
    }),
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '' as string | CanvasGradient,
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };

  return {
    ctx,
    typedCtx: ctx as unknown as CanvasRenderingContext2D,
    linearGrads,
    radialGrads,
    compositeOps,
  };
}

function makeParticle(overrides: Partial<Particle>): Particle {
  return { ...createBlankParticle(), ...overrides };
}

describe('Live combat particles, silhouette hit flashes and render budgets', () => {
  it('keeps light columns and resting items from casting an extra round shadow on the lane', () => {
    const { ctx, typedCtx } = createMockCtx();
    const base = makeTickSnapshot(1, []);
    const arena = {
      ...base.arena,
      platforms: [],
      beltPlane: { minZ: -100, maxZ: 100, groundY: 200 },
    };
    const body = {
      id: 'sun',
      ownerModId: '__engine__',
      x: 42,
      y: 175,
      z: 12,
      vx: 0,
      vy: 0,
      radius: 12,
      ttl: 3,
      solid: false,
      emoji: null,
      color: '#A5DCF3',
    };
    drawLayer3PlatformShadows(
      typedCtx,
      [],
      [],
      [
        { ...body, kind: 'lightning_strike', visualKind: 'lightning_bolt', shape: 'column' },
        { ...body, kind: 'pickup', pickupKind: 'hammer' },
      ],
      [],
      undefined,
      arena,
    );
    expect(ctx.ellipse).not.toHaveBeenCalled();
    drawLayer3PlatformShadows(
      typedCtx,
      [],
      [],
      [{ ...body, kind: 'anvil', visualKind: 'anvil', vy: 30 }],
      [],
      undefined,
      arena,
    );
    expect(ctx.ellipse).toHaveBeenCalledTimes(1);
    expect(ctx.ellipse.mock.calls[0]?.slice(0, 2)).toEqual([42, 214]);
  });

  afterEach(() => {
    clearHitFlashScratch();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(PARTICLE_PRESETS)('renders %s directly onto the current frame', (preset) => {
    const render = createMockCtx();
    const createSurface = vi.fn();
    vi.stubGlobal('OffscreenCanvas', createSurface);
    const particle = makeParticle({ preset, size: 12, life: 1, age: 0.2, vx: 14 });
    drawParticlesAndFloats(render.typedCtx, [particle], []);
    const paints = [render.ctx.fill, render.ctx.fillRect, render.ctx.stroke, render.ctx.fillText];
    expect(paints.some((paint) => paint.mock.calls.length > 0)).toBe(true);
    expect(render.ctx.drawImage).not.toHaveBeenCalled();
    expect(createSurface).not.toHaveBeenCalled();
  });

  it('raises internal ACTIVE_PARTICLE_CAP to 240 while strictly respecting configured quality caps', () => {
    expect(ACTIVE_PARTICLE_CAP).toBe(Math.min(MAX_VISIBLE_PARTICLES, 240));

    const ps = new ParticleSystem();
    ps.setQualityProfile(240, 1, 'high');
    for (let i = 0; i < 30; i++) {
      ps.spawn('sparks', i * 4, 0, 10, '#FFE14D');
    }
    expect(ps.particles).toHaveLength(240);

    // Stepping down to 120 or 56 trims active particles cleanly
    ps.setQualityProfile(120, 1, 'high');
    expect(ps.particles).toHaveLength(120);
    ps.setQualityProfile(56, 0.55, 'medium');
    expect(ps.particles).toHaveLength(56);
  });

  it('renders exact silhouette #FFFDF5 source-in hit-flash onto reusable 160x160 scratch canvas for victims and death echoes, with vector fallback', () => {
    // 1) Fallback without OffscreenCanvas draws oval '#FFFDF5' fill + '#FFFFFF' stroke
    const victim = makePlayer({ id: 'v1', fighterId: 'bramble', radius: 22 });
    const fallbackMock = createMockCtx();
    drawVictimHitFlashOverlay(fallbackMock.typedCtx, victim, 22, 60);
    expect(fallbackMock.ctx.drawImage).not.toHaveBeenCalled();
    expect(fallbackMock.ctx.ellipse).toHaveBeenCalledTimes(1);
    expect(fallbackMock.ctx.fillStyle).toBe('#FFFDF5');
    expect(fallbackMock.ctx.strokeStyle).toBe('#FFFFFF');

    // 2) Capable OffscreenCanvas reuses one 160x160 scratch surface with source-in compositing
    const scratchSurfaces: Array<{
      width: number;
      height: number;
      mock: ReturnType<typeof createMockCtx>;
    }> = [];
    class ScratchOffscreenCanvas {
      width: number;
      height: number;
      readonly mock = createMockCtx();
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        scratchSurfaces.push(this);
      }
      getContext() {
        return this.mock.ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', ScratchOffscreenCanvas);

    const mainMock = createMockCtx();
    drawVictimHitFlashOverlay(mainMock.typedCtx, victim, 22, 60);
    // Giant boss (> 36px radius) also reuses the exact same 160x160 scratch surface with downscale fit
    const boss = makePlayer({
      id: 'b1',
      role: 'boss',
      enemyKind: 'warden_crag',
      radius: 56,
    });
    drawVictimHitFlashOverlay(mainMock.typedCtx, boss, 56, 48);

    // Death echo strobe flash also reuses the exact same scratch surface
    const echoSlot: DeathEchoSlot = {
      active: true,
      mode: 'minion_ragdoll',
      fighterId: 'bramble',
      enemyKind: 'ironpaw_raider',
      color: '#EF4444',
      x: 120,
      y: 80,
      vx: 0,
      vy: 0,
      rotation: 0,
      spin: 0,
      radius: 24,
      facing: 1,
      age: 0.02,
      duration: 0.7,
      freezeSec: 0.06,
      bounces: 0,
      resting: false,
      restTimer: 0,
      restDuration: 0.6,
      chainTimer: 0,
      detonated: false,
      groundY: 100,
    };
    drawDeathEchoSlots(mainMock.typedCtx, [echoSlot], 1000);

    expect(scratchSurfaces).toHaveLength(1);
    const scratch = scratchSurfaces[0]!;
    expect(scratch.width).toBe(HIT_FLASH_SCRATCH_SIZE);
    expect(scratch.height).toBe(HIT_FLASH_SCRATCH_SIZE);
    expect(scratch.mock.ctx.clearRect).toHaveBeenCalledTimes(3);
    expect(scratch.mock.compositeOps.filter((op) => op === 'source-in')).toHaveLength(3);
    expect(scratch.mock.ctx.globalCompositeOperation).toBe('source-over');
    // Giant boss applied fit scale < 1 inside scratch surface
    expect(scratch.mock.ctx.scale).toHaveBeenCalled();
    expect(mainMock.ctx.drawImage).toHaveBeenCalledTimes(3);

    // Direct helper returns true and preserves parent alpha
    mainMock.ctx.globalAlpha = 0.5;
    expect(drawExactSilhouetteHitFlash(mainMock.typedCtx, 22, 0.8, vi.fn())).toBe(true);
    expect(mainMock.ctx.globalAlpha).toBe(0.5);

    clearHitFlashScratch();
    expect(scratch.width).toBe(0);
    expect(scratch.height).toBe(0);
  });

  it('reuses the visible enemy rig in its hit flash and paints uncached silhouettes directly', () => {
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        readonly mock = createMockCtx();
        constructor(
          public width: number,
          public height: number,
        ) {}
        getContext() {
          return this.mock.ctx;
        }
      },
    );
    const scene = createMockCtx().typedCtx;
    const paint = vi.fn();
    const drawPart = (ctx: CanvasRenderingContext2D, key: string) =>
      drawScaledRigPart(ctx, 'minion', key, 23, 2, 2, 1, 1, paint);
    drawPart(scene, 'raider');
    expect(paint).toHaveBeenCalledTimes(1);
    const flashed = drawExactSilhouetteHitFlash(scene, 23, 0.8, (scratch) => {
      drawPart(scratch, 'raider');
      expect(scratch.drawImage).toHaveBeenCalledOnce();
      expect(paint).toHaveBeenCalledTimes(1);
      drawPart(scratch, 'echo');
      expect(paint).toHaveBeenLastCalledWith(scratch, 23);
    });
    expect(flashed).toBe(true);
    clearMinionRigCache(scene);
  });

  it('balances scratch save/restore and prevents transform corruption after a throwing renderActor callback (#30.3)', () => {
    const scratchSurfaces: Array<{
      width: number;
      height: number;
      mock: ReturnType<typeof createMockCtx>;
    }> = [];
    class ThrowTestOffscreenCanvas {
      width: number;
      height: number;
      readonly mock = createMockCtx();
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        scratchSurfaces.push(this);
      }
      getContext() {
        return this.mock.ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', ThrowTestOffscreenCanvas);

    const mainMock = createMockCtx();
    mainMock.ctx.globalAlpha = 0.75;
    const failed = drawExactSilhouetteHitFlash(mainMock.typedCtx, 22, 0.8, () => {
      throw new Error('render failure');
    });
    expect(failed).toBe(false);
    expect(mainMock.ctx.globalAlpha).toBe(0.75);
    const failedScratch = scratchSurfaces[0]!;
    expect(failedScratch.mock.ctx.save.mock.calls.length).toBe(
      failedScratch.mock.ctx.restore.mock.calls.length,
    );
    expect(failedScratch.mock.ctx.globalCompositeOperation).toBe('source-over');

    // Subsequent valid call runs on a clean, uncorrupted scratch surface
    const ok = drawExactSilhouetteHitFlash(mainMock.typedCtx, 22, 0.8, (sctx) => {
      sctx.beginPath();
      sctx.arc(0, 0, 18, 0, Math.PI * 2);
      sctx.fill();
    });
    expect(ok).toBe(true);
    const cleanScratch = scratchSurfaces[scratchSurfaces.length - 1]!;
    expect(cleanScratch.mock.ctx.clearRect).toHaveBeenCalledWith(
      0,
      0,
      HIT_FLASH_SCRATCH_SIZE,
      HIT_FLASH_SCRATCH_SIZE,
    );
    expect(cleanScratch.mock.ctx.translate).toHaveBeenCalledTimes(1);
    expect(cleanScratch.mock.ctx.translate).toHaveBeenCalledWith(
      HIT_FLASH_SCRATCH_SIZE * 0.5,
      HIT_FLASH_SCRATCH_SIZE * 0.5,
    );
    expect(cleanScratch.mock.ctx.save.mock.calls.length).toBe(
      cleanScratch.mock.ctx.restore.mock.calls.length,
    );
  });

  it('passes live animation time and hand rig into drawVictimHitFlashOverlay silhouette (#30.4)', () => {
    const scratchSurfaces: Array<{
      width: number;
      height: number;
      mock: ReturnType<typeof createMockCtx>;
    }> = [];
    class PoseTestOffscreenCanvas {
      width: number;
      height: number;
      readonly mock = createMockCtx();
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        scratchSurfaces.push(this);
      }
      getContext() {
        return this.mock.ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', PoseTestOffscreenCanvas);

    const peachy = makePlayer({
      id: 'peachy-1',
      fighterId: 'peachy',
      radius: 22,
      vx: 240,
      actionState: 'run',
    });
    const handPalette = resolveActorHandPalette(peachy);
    const handRig = computeHandRig(peachy, 22, null, 0.175);

    const mainA = createMockCtx();
    drawVictimHitFlashOverlay(mainA.typedCtx, peachy, 22, 55, 0);
    const sctx = scratchSurfaces[0]!.mock.ctx;
    const translateCallsAtT0 = sctx.translate.mock.calls.map((c) => [...c]);

    sctx.translate.mockClear();
    const mainB = createMockCtx();
    drawVictimHitFlashOverlay(mainB.typedCtx, peachy, 22, 55, 0.175, handRig, handPalette, false);
    const translateCallsWithHandsAndTime = sctx.translate.mock.calls.map((c) => [...c]);

    // The live hand anchors must both contribute to the same silhouette as the body.
    expect(translateCallsWithHandsAndTime).not.toEqual(translateCallsAtT0);
    expect(sctx.translate).toHaveBeenCalledWith(handRig.front.x, handRig.front.y);
    expect(sctx.translate).toHaveBeenCalledWith(handRig.back.x, handRig.back.y);
  });

  it('reuses numeral palettes without a baking surface and reuses the minimap until the lava moves', () => {
    vi.stubGlobal('OffscreenCanvas', undefined);
    const floatMock = createMockCtx();
    const floats: FloatingText[] = [
      { text: '32', x: 0, y: 0, color: '#FFE14D', age: 0.1, life: 0.72 },
      { text: '+5G', x: 30, y: 0, color: '#FFE14D', age: 0.1, life: 0.72 },
      { text: '+20 HP', x: 60, y: 0, color: '#4ADE80', age: 0.1, life: 0.72 },
    ];
    drawParticlesAndFloats(floatMock.typedCtx, [], floats);
    drawParticlesAndFloats(floatMock.typedCtx, [], floats);
    drawParticlesAndFloats(floatMock.typedCtx, [], floats);
    expect(floatMock.ctx.createLinearGradient).toHaveBeenCalledTimes(3);

    const mapMock = createMockCtx();
    const cam = new ArenaCamera();
    cam.resize(1280, 720);
    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1' })]);
    const lavaArena = { ...snap.arena, lavaY: 180 };
    drawStageMinimap(mapMock.typedCtx, cam, lavaArena, snap.players, 'ROUND_ACTIVE', 'p1', 1000);
    drawStageMinimap(mapMock.typedCtx, cam, lavaArena, snap.players, 'ROUND_ACTIVE', 'p1', 1032);
    expect(mapMock.ctx.createLinearGradient).toHaveBeenCalledTimes(1);
    drawStageMinimap(
      mapMock.typedCtx,
      cam,
      { ...snap.arena, lavaY: 140 },
      snap.players,
      'ROUND_ACTIVE',
      'p1',
      1064,
    );
    expect(mapMock.ctx.createLinearGradient).toHaveBeenCalledTimes(2);
  });

  it('paints moving field and projectile contours directly at changing world sizes', () => {
    const createSurface = vi.fn();
    vi.stubGlobal('OffscreenCanvas', createSurface);
    const zoneMock = createMockCtx();
    const baseZone: PackedZone = {
      id: 'z1',
      ownerModId: 'mod1',
      x: 0,
      y: 0,
      radius: 90,
      w: 180,
      h: 72,
      shape: 'rect',
      effect: 'speed',
      color: '#F4C430',
      label: '',
      strength: 1,
      dirX: 1,
      dirY: 0,
      ttl: 5,
    };
    const zctx: ZoneSilhouetteContext = {
      zone: baseZone,
      isRectShape: true,
      w: 180,
      h: 72,
      hw: 90,
      hh: 36,
      r: 90,
      maxFillAlpha: 0.3,
      maxStrokeAlpha: 0.8,
      time: 1.0,
    };
    for (let f = 0; f < 3; f++) {
      const w = 180 + f * 25;
      const h = 72 + f * 15;
      const r = 90 + f * 12;
      const frameCtx = {
        ...zctx,
        zone: { ...baseZone, w, h, radius: r },
        w,
        h,
        hw: w / 2,
        hh: h / 2,
        r,
        time: 1 + f * 0.1,
      };
      drawOverdriveBeaconZone(zoneMock.typedCtx, frameCtx);
      drawBlossomVortexZone(zoneMock.typedCtx, frameCtx);
      drawMagmaVentZone(zoneMock.typedCtx, frameCtx);
      drawIceSheetZone(zoneMock.typedCtx, frameCtx);
      drawGravityVortexZone(zoneMock.typedCtx, frameCtx);
      drawAcidPoolZone(zoneMock.typedCtx, frameCtx);
    }
    expect(zoneMock.ctx.fill).toHaveBeenCalled();
    expect(zoneMock.ctx.quadraticCurveTo).toHaveBeenCalled();
    expect(zoneMock.ctx.drawImage).not.toHaveBeenCalled();
    expect(zoneMock.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(zoneMock.ctx.createRadialGradient).not.toHaveBeenCalled();

    const entMock = createMockCtx();
    const ent: PackedEntity = {
      id: 'e1',
      ownerModId: 'mod1',
      kind: 'solar_beam',
      x: 0,
      y: 0,
      vx: 300,
      vy: 0,
      radius: 26,
      solid: false,
      w: 360,
      h: 64,
      color: '#F4C430',
      emoji: null,
      tag: '',
      ttl: 2,
      dirX: 1,
      dirY: 0,
    };
    for (let f = 0; f < 3; f++) {
      const radius = 26 + f * 4;
      drawSolarBeamSilhouette(
        entMock.typedCtx,
        { ...ent, shape: 'beam', w: 360 + f * 32, h: 64 + f * 8 },
        radius,
        1 + f * 0.1,
        1,
      );
      drawFrostLanceSilhouette(entMock.typedCtx, ent, radius, 1 + f * 0.1, 1);
      drawBowlingBallSilhouette(entMock.typedCtx, ent, radius, 1 + f * 0.1, 1);
    }
    expect(entMock.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(entMock.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(entMock.ctx.fill).toHaveBeenCalled();
    expect(entMock.ctx.stroke).toHaveBeenCalled();
    expect(entMock.ctx.clip).not.toHaveBeenCalled();
    expect(entMock.ctx.drawImage).not.toHaveBeenCalled();
    expect(createSurface).not.toHaveBeenCalled();
  });

  it('preloads only fighter portraits in ArenaAssetCache.preloadAll() with zero unused combat sprite/atlas preloads', () => {
    const createdSrcs: string[] = [];
    class FakeImage {
      private currentSrc = '';
      decoding = '';
      naturalWidth = 256;
      naturalHeight = 256;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      get src(): string {
        return this.currentSrc;
      }
      set src(val: string) {
        this.currentSrc = val;
        if (val) createdSrcs.push(val);
      }
    }
    vi.stubGlobal('Image', FakeImage);

    const cache = new ArenaAssetCache();
    cache.preloadAll();

    // Only the 6 fighter portraits are preloaded (zero legacy sprite/strip/atlas PNGs)
    expect(createdSrcs).toHaveLength(FIGHTER_CATALOG.length);
    expect(createdSrcs.every((s) => s.includes('/art/fighters/fighter-'))).toBe(true);
    expect(createdSrcs.some((s) => s.includes('/sprite-') || s.includes('/strip-'))).toBe(false);
    expect(createdSrcs.some((s) => s.includes('atlas'))).toBe(false);

    // Lazy portrait & stage accessors still load on demand
    cache.getBossPortrait('warden_crag');
    expect(createdSrcs[createdSrcs.length - 1]).toContain('boss-warden-crag');
    cache.clear();
  });
});
