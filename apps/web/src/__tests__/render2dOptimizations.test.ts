import { FIGHTER_CATALOG, MAX_VISIBLE_PARTICLES } from '@monkeys-law/shared';
import type { PackedEntity, PackedZone } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import type { DeathEchoSlot } from '../render/arena/deathEchoPool.js';
import { drawDeathEchoSlots } from '../render/arena/deathEchoDraw.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import { createBlankParticle } from '../render/arena/particlePresets.js';
import { ACTIVE_PARTICLE_CAP } from '../render/arena/particleSpawner.js';
import {
  PARTICLE_ATLAS_CELL_SIZE,
  PARTICLE_ATLAS_REGIONS,
  PARTICLE_ATLAS_SIZE,
  clearParticleSpriteAtlas,
  getParticleSpriteAtlas,
} from '../render/arena/particleSpriteAtlas.js';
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

describe('Render Layer 1A: Cel Particle Atlas, Exact Silhouette Hit-Flash, Gradient Caches & Startup Trim', () => {
  afterEach(() => {
    clearParticleSpriteAtlas();
    clearHitFlashScratch();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('pre-bakes a 1024x1024 cel particle sprite atlas once, exposes valid UVs, blits atlas sprites, and falls back to vectors cleanly', () => {
    // 1) Without OffscreenCanvas or document, returns null cleanly
    expect(getParticleSpriteAtlas()).toBeNull();

    // 2) Incomplete mock 2D context also returns null cleanly (no throws)
    class MinimalOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return { fillRect: vi.fn() };
      }
    }
    vi.stubGlobal('OffscreenCanvas', MinimalOffscreenCanvas);
    expect(getParticleSpriteAtlas()).toBeNull();

    // 3) Capable OffscreenCanvas bakes once and exposes 64 non-overlapping 128x128 UV regions
    const createdSurfaces: Array<{
      width: number;
      height: number;
      ctx: ReturnType<typeof createMockCtx>['ctx'];
    }> = [];
    class CapableOffscreenCanvas {
      width: number;
      height: number;
      readonly ctx = createMockCtx().ctx;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        createdSurfaces.push(this);
      }
      getContext() {
        return this.ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', CapableOffscreenCanvas);

    const atlas1 = getParticleSpriteAtlas();
    const atlas2 = getParticleSpriteAtlas();
    expect(atlas1).not.toBeNull();
    expect(atlas2).toBe(atlas1);
    expect(createdSurfaces).toHaveLength(1);
    expect(createdSurfaces[0]!.width).toBe(PARTICLE_ATLAS_SIZE);
    expect(createdSurfaces[0]!.height).toBe(PARTICLE_ATLAS_SIZE);

    const regions = Object.values(PARTICLE_ATLAS_REGIONS);
    expect(regions).toHaveLength(64);
    const seenCells = new Set<string>();
    for (const reg of regions) {
      expect(reg.w).toBe(PARTICLE_ATLAS_CELL_SIZE);
      expect(reg.h).toBe(PARTICLE_ATLAS_CELL_SIZE);
      expect(reg.u0).toBeCloseTo(reg.x / PARTICLE_ATLAS_SIZE, 6);
      expect(reg.v0).toBeCloseTo(reg.y / PARTICLE_ATLAS_SIZE, 6);
      expect(reg.u1).toBeCloseTo((reg.x + reg.w) / PARTICLE_ATLAS_SIZE, 6);
      expect(reg.v1).toBeCloseTo((reg.y + reg.h) / PARTICLE_ATLAS_SIZE, 6);
      seenCells.add(`${reg.x},${reg.y}`);
    }
    expect(seenCells.size).toBe(64);

    // 4) Atlas-backed particle presets blit via drawImage without per-puff vector arcs
    const particles: Particle[] = [
      makeParticle({ preset: 'smoke', x: 0, y: 0, size: 12, variant: 1 }),
      makeParticle({ preset: 'smoke', x: 10, y: 0, size: 12, variant: 0 }),
      makeParticle({ preset: 'flame', x: 20, y: 0, size: 12 }),
      makeParticle({ preset: 'star_burst', x: 30, y: 0, size: 10, color: '#FFE14D' }),
      makeParticle({ preset: 'frost', x: 40, y: 0, size: 8, color: '#38BDF8' }),
      makeParticle({ preset: 'debris_stone', x: 50, y: 0, size: 10, variant: 0 }),
      makeParticle({ preset: 'debris_wood', x: 60, y: 0, size: 10 }),
      makeParticle({ preset: 'debris_metal', x: 70, y: 0, size: 10 }),
      makeParticle({ preset: 'petals', x: 80, y: 0, size: 8, color: '#FFB5C2' }),
      makeParticle({ preset: 'ultimate_aura', x: 90, y: 0, size: 10, color: '#F4C430' }),
    ];
    const atlasRender = createMockCtx();
    drawParticlesAndFloats(atlasRender.typedCtx, particles, []);
    expect(atlasRender.ctx.drawImage).toHaveBeenCalledTimes(particles.length);
    expect(atlasRender.ctx.arc).not.toHaveBeenCalled();

    // Clearing atlas zeroes backing dimensions cleanly
    const cachedSurface = createdSurfaces[0]!;
    clearParticleSpriteAtlas();
    expect(cachedSurface.width).toBe(0);
    expect(cachedSurface.height).toBe(0);

    // 5) Fallback path when OffscreenCanvas is absent renders vector paths cleanly
    vi.unstubAllGlobals();
    const fallbackRender = createMockCtx();
    drawParticlesAndFloats(fallbackRender.typedCtx, particles, []);
    expect(fallbackRender.ctx.drawImage).not.toHaveBeenCalled();
    expect(fallbackRender.ctx.arc).toHaveBeenCalled();
    expect(fallbackRender.ctx.beginPath).toHaveBeenCalled();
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

  it('reuses cached paints and avoids gradient shaders on moving zones and projectiles', () => {
    // 1) Floating text numerals (damage, gold, heal) allocate 1 gradient per kind per ctx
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

    // 2) Stage minimap lava gradient reuses cached instance across frames at same lavaY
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

    // 3) Animated zone silhouettes sample six fixed CPU paint tiles at every world size.
    const tiles: ReturnType<typeof createMockCtx>[] = [];
    const tileContexts = vi.fn(() => {
      const tile = createMockCtx();
      tiles.push(tile);
      return tile.typedCtx;
    });
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(
          readonly width: number,
          readonly height: number,
        ) {}
        getContext = tileContexts;
      },
    );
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
      const frameCtx = { ...zctx, r: 90 + f * 12, w: 180 + f * 25, time: 1 + f * 0.1 };
      drawOverdriveBeaconZone(zoneMock.typedCtx, frameCtx);
      drawBlossomVortexZone(zoneMock.typedCtx, frameCtx);
      drawMagmaVentZone(zoneMock.typedCtx, frameCtx);
      drawIceSheetZone(zoneMock.typedCtx, frameCtx);
      drawGravityVortexZone(zoneMock.typedCtx, frameCtx);
      drawAcidPoolZone(zoneMock.typedCtx, frameCtx);
    }
    expect(tiles).toHaveLength(6);
    expect(tileContexts).toHaveBeenCalledWith('2d', { willReadFrequently: true });
    expect(tiles.flatMap((tile) => tile.linearGrads)).toHaveLength(4);
    expect(tiles.flatMap((tile) => tile.radialGrads)).toHaveLength(2);
    expect(zoneMock.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(zoneMock.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(zoneMock.ctx.drawImage).toHaveBeenCalledTimes(18);

    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return null;
        }
      },
    );
    const fallback = createMockCtx();
    drawIceSheetZone(fallback.typedCtx, zctx);
    drawBlossomVortexZone(fallback.typedCtx, zctx);
    expect(fallback.ctx.drawImage).not.toHaveBeenCalled();
    expect(fallback.ctx.fillRect).toHaveBeenCalledTimes(3);
    expect(fallback.ctx.fill).toHaveBeenCalledWith('evenodd');
    expect(fallback.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(fallback.ctx.createRadialGradient).not.toHaveBeenCalled();

    // 4) The small moving silhouettes retain their vector contour and use solid cel tones.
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
      drawSolarBeamSilhouette(entMock.typedCtx, ent, 26, 1 + f * 0.1, 1);
      drawFrostLanceSilhouette(entMock.typedCtx, ent, 26, 1 + f * 0.1, 1);
      drawBowlingBallSilhouette(entMock.typedCtx, ent, 26, 1 + f * 0.1, 1);
    }
    expect(entMock.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(entMock.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(entMock.ctx.fill).toHaveBeenCalled();
    expect(entMock.ctx.stroke).toHaveBeenCalled();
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
