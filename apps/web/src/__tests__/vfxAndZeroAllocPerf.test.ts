import type { PackedEntity, PackedZone } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { drawDeathEchoSlots } from '../render/arena/deathEchoDraw.js';
import type { DeathEchoSlot } from '../render/arena/deathEchoPool.js';
import {
  DECAL_CELL_SIZE,
  DECAL_SHEET_HEIGHT,
  DECAL_SHEET_WIDTH,
  clearVfxSpriteCaches,
  getDecalSpriteSheet,
} from '../render/arena/decalSpriteCache.js';
import { GroundDecalPool } from '../render/arena/groundDecalPool.js';
import { LocalFeedbackController } from '../render/arena/localFeedbackFx.js';
import { classifyFloatTextStyle, drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import type { PooledFloatingText } from '../render/arena/particleDraw.js';
import { createBlankParticle } from '../render/arena/particlePresets.js';
import type { PooledParticle } from '../render/arena/particlePresets.js';
import {
  PARTICLE_ATLAS_CELL_SIZE,
  PARTICLE_ATLAS_REGIONS,
  PARTICLE_ATLAS_SIZE,
  getParticleSpriteAtlas,
} from '../render/arena/particleSpriteAtlas.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import { drawTaperedCelSlash } from '../render/arena/slashFxDraw.js';
import { createTopEdgeTaperStyle } from '../render/events/entitySilhouettesBeams.js';
import { drawEventOrModEntity } from '../render/events/eventEntityDraw.js';
import { drawEventOrModZone } from '../render/events/eventZoneDraw.js';
import { clearHitFlashScratch } from '../render/mascot/hitFlashScratch.js';
import {
  drawAliveActorFrontOverlays,
  resetNameplateStaggerCache,
  resolveNameplateStaggerY,
} from '../render/mascot/mascotActorOverlays.js';
import {
  drawCombatSlashArc,
  drawHighDamageKnockbackTrail,
  drawMotionAfterimages,
  drawSmashChargeAura,
  drawSpecialBurstAura,
} from '../render/mascot/mascotCombatOverlays.js';
import { MascotSpringStore } from '../render/mascot/mascotSprings.js';
import {
  drawDizzyStars,
  drawParryGoldRing,
  drawShieldBubble,
  drawStatusRings,
} from '../render/mascot/mascotStatusOverlays.js';
import { extractSnapshotLights } from '../render/webgl/glSceneExtract.js';
import type { DynamicLightCollector, WorldToUvTransform } from '../render/webgl/glSceneExtract.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function createMockCtx() {
  const grad = { addColorStop: vi.fn() };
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
    fillRect: vi.fn(),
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
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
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
  return { ctx, typedCtx: ctx as unknown as CanvasRenderingContext2D };
}

function stubOffscreenCanvas() {
  const created: Array<{
    width: number;
    height: number;
    mock: ReturnType<typeof createMockCtx>;
  }> = [];
  class MockOffscreenCanvas {
    width: number;
    height: number;
    readonly mock = createMockCtx();
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
      created.push(this);
    }
    getContext() {
      return this.mock.ctx;
    }
  }
  vi.stubGlobal('OffscreenCanvas', MockOffscreenCanvas);
  return created;
}

describe('High-Precision Cel-Vector Combat VFX, 1024 Atlas, Decal Cache, Nameplates & Zero-Alloc Perf', () => {
  afterEach(() => {
    clearVfxSpriteCaches();
    clearHitFlashScratch();
    resetNameplateStaggerCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('bakes a 1024x1024 (64x128px) VFX atlas once with non-overlapping cells and releases VRAM cleanly', () => {
    const surfaces = stubOffscreenCanvas();
    const atlas = getParticleSpriteAtlas();
    expect(atlas).not.toBeNull();
    expect(getParticleSpriteAtlas()).toBe(atlas);
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]!.width).toBe(1024);
    expect(surfaces[0]!.height).toBe(1024);
    expect(PARTICLE_ATLAS_SIZE).toBe(1024);
    expect(PARTICLE_ATLAS_CELL_SIZE).toBe(128);

    const entries = Object.entries(PARTICLE_ATLAS_REGIONS);
    expect(entries).toHaveLength(64);
    const cells = new Set<string>();
    for (const [, reg] of entries) {
      expect(reg.w).toBe(128);
      expect(reg.h).toBe(128);
      expect(reg.x).toBeGreaterThanOrEqual(0);
      expect(reg.y).toBeGreaterThanOrEqual(0);
      expect(reg.x + reg.w).toBeLessThanOrEqual(1024);
      expect(reg.y + reg.h).toBeLessThanOrEqual(1024);
      cells.add(`${reg.x},${reg.y}`);
    }
    expect(cells.size).toBe(64);

    clearVfxSpriteCaches();
    expect(surfaces[0]!.width).toBe(0);
    expect(surfaces[0]!.height).toBe(0);
  });

  it('pre-resolves atlasSpriteId and float text style at spawn time and skips save/rotate/restore for non-rotating blits', () => {
    stubOffscreenCanvas();
    const ps = new ParticleSystem();
    ps.spawn('smoke', 10, 20, 3, '#CBD5E1');
    ps.spawn('flame', 30, 40, 2, '#F97316');
    ps.spawn('hearts', 50, 60, 2, '#FB7185');
    ps.spawn('confetti', 70, 80, 2, '#FF595E');
    ps.spawn('debris_glass', 90, 100, 2, '#67E8F9');
    ps.spawn('loot_fountain', 110, 120, 3, '#FACC15');
    ps.spawn('shockwave', 130, 140, 1, '#FFE14D');
    ps.spawn('ring', 150, 160, 1, '#38BDF8');

    for (const raw of ps.particles) {
      const p = raw as PooledParticle;
      expect(p.resolvedPreset).toBe(p.preset);
      expect(p.atlasSpriteId).not.toBeNull();
    }

    // Non-rotating sprites (hearts + smoke + flame) should blit directly without extra rotate calls
    const heartOnly: PooledParticle = {
      ...createBlankParticle(),
      preset: 'hearts',
      x: 10,
      y: 20,
      size: 12,
      color: '#FB7185',
      rotation: 0.75,
    };
    const render = createMockCtx();
    drawParticlesAndFloats(render.typedCtx, [heartOnly], []);
    expect(render.ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(render.ctx.rotate).not.toHaveBeenCalled();

    // Floating text classification runs once in pushFloat without per-frame RegExps
    ps.pushFloat('42', 0, 0);
    ps.pushFloat('+15G', 10, 0);
    ps.pushFloat('+25 HP', 20, 0);
    ps.pushFloat('COUNTER!', 30, 0);
    const styles = ps.floatingTexts.map((f) => (f as PooledFloatingText).floatStyle);
    expect(styles).toEqual(['damage', 'gold', 'heal', 'callout']);
    expect(classifyFloatTextStyle('-15% HEAL')).toBe('heal');
    expect(classifyFloatTextStyle('+20 金币')).toBe('gold');
  });

  it('pre-bakes 512x256 decal craters once, blits in 1 drawImage call, and clears cleanly via clearVfxSpriteCaches', () => {
    const surfaces = stubOffscreenCanvas();
    const sheet = getDecalSpriteSheet();
    expect(sheet).not.toBeNull();
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]!.width).toBe(DECAL_SHEET_WIDTH);
    expect(surfaces[0]!.height).toBe(DECAL_SHEET_HEIGHT);
    expect(DECAL_SHEET_WIDTH).toBe(512);
    expect(DECAL_SHEET_HEIGHT).toBe(256);
    expect(DECAL_CELL_SIZE).toBe(128);

    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1' })]);
    const pool = new GroundDecalPool();
    expect(pool.spawnOnSurface(snap.arena, 0, 120, 32, 'crack')).toBe(true);
    expect(pool.spawnOnSurface(snap.arena, 40, 120, 36, 'scorch')).toBe(true);

    const mock = createMockCtx();
    pool.draw(mock.typedCtx, undefined, true);
    expect(mock.ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(mock.ctx.ellipse).not.toHaveBeenCalled();

    clearVfxSpriteCaches();
    expect(surfaces[0]!.width).toBe(0);
    expect(surfaces[0]!.height).toBe(0);
  });

  it('staggers overlapping nearby PvP nameplates vertically with zero overlap and resets on next frame', () => {
    const mock = createMockCtx();
    const volt = makePlayer({ id: 'p1', name: 'VoltBot', x: 400, y: 100, isBot: true });
    const peachy = makePlayer({ id: 'p2', name: 'PeachyBot', x: 422, y: 100, isBot: true });
    const far = makePlayer({ id: 'p3', name: 'GoliathBot', x: -300, y: 100, isBot: true });

    const yVolt = resolveNameplateStaggerY(mock.typedCtx, volt, 22, 1.0, 0);
    const yPeachy = resolveNameplateStaggerY(mock.typedCtx, peachy, 22, 1.0, 0);
    const yFar = resolveNameplateStaggerY(mock.typedCtx, far, 22, 1.0, 0);

    expect(yVolt).toBe(0);
    expect(yPeachy).toBeLessThanOrEqual(-24);
    expect(yFar).toBe(0);

    // Next frame resets stagger cache cleanly
    expect(resolveNameplateStaggerY(mock.typedCtx, peachy, 22, 1.016, 0)).toBe(0);

    // Full front-overlay draw succeeds cleanly for stacked players
    drawAliveActorFrontOverlays(mock.typedCtx, volt, 22, 2.0, 10, false, 0);
    drawAliveActorFrontOverlays(mock.typedCtx, peachy, 22, 2.0, 10, false, 0);
    expect(mock.ctx.fillText).toHaveBeenCalledWith(
      'VoltBot',
      expect.any(Number),
      expect.any(Number),
    );
    expect(mock.ctx.fillText).toHaveBeenCalledWith(
      'PeachyBot',
      expect.any(Number),
      expect.any(Number),
    );
  });

  it('renders anti-circle combat/status overlays, unified slashes, zero-alloc local feedback, and single-pass death echo strobe', () => {
    const mock = createMockCtx();
    const springs = new MascotSpringStore();
    const player = makePlayer({
      id: 'hero-1',
      actionState: 'idle',
      vx: 320,
      vy: -40,
      damagePct: 130,
      chargeRatio: 0.8,
      shieldHp: 25,
      impulseImmune: true,
      invertControls: true,
      slippery: true,
    });

    // Zero-alloc LocalFeedbackController reuses the exact same scratch PackedPlayer across frames
    const feedback = new LocalFeedbackController();
    feedback.trigger('attack', 1, '#FFE14D');
    const ov1 = feedback.step(0.016, player, springs);
    const ov2 = feedback.step(0.016, player, springs);
    expect(ov1).not.toBeNull();
    expect(ov2).toBe(ov1);
    feedback.drawOverlay(mock.typedCtx, player, false);
    feedback.trigger('special', -1, '#38BDF8');
    feedback.drawOverlay(mock.typedCtx, player, false);
    feedback.trigger('ultimate', 1, '#F4C430');
    feedback.drawOverlay(mock.typedCtx, player, false);

    // Combat & status overlays draw zero plain circles (`arc` / `ellipse`)
    drawTaperedCelSlash(mock.typedCtx, {
      cx: 0,
      cy: 0,
      radius: 48,
      thickness: 18,
      baseAngle: 0,
      spread: 1.0,
      direction: 1,
      wakeColor: '#FFE14D',
      alpha: 1,
    });
    drawCombatSlashArc(mock.typedCtx, { ...player, actionState: 'side_smash', actionTick: 4 }, 22);
    drawCombatSlashArc(mock.typedCtx, { ...player, actionState: 'neutral_air', actionTick: 3 }, 22);
    drawMotionAfterimages(mock.typedCtx, player, 22);
    drawHighDamageKnockbackTrail(mock.typedCtx, player, 22, 1.5);
    drawSmashChargeAura(mock.typedCtx, player, 22, 1.5);
    drawSpecialBurstAura(mock.typedCtx, { ...player, actionState: 'special' }, 22, 1.5);
    drawShieldBubble(mock.typedCtx, player, 22);
    drawParryGoldRing(mock.typedCtx, player, 22, 1.5);
    drawDizzyStars(mock.typedCtx, player, 22, 1.5);
    drawStatusRings(mock.typedCtx, player, 22, 1.5);
    expect(mock.ctx.arc).not.toHaveBeenCalled();
    expect(mock.ctx.ellipse).not.toHaveBeenCalled();

    // Boss cataclysm strobe frame draws mascot body once into hit-flash scratch (not twice!)
    stubOffscreenCanvas();
    const echoMock = createMockCtx();
    const bossSlot: DeathEchoSlot = {
      active: true,
      mode: 'boss_cataclysm',
      fighterId: 'bramble',
      enemyKind: 'warden_crag',
      color: '#EF4444',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      rotation: 0,
      spin: 0,
      radius: 44,
      facing: 1,
      age: 0.01,
      duration: 1.2,
      freezeSec: 0.1,
      bounces: 0,
      resting: false,
      restTimer: 0,
      restDuration: 0.5,
      chainTimer: 0,
      detonated: false,
      groundY: 120,
    };
    drawDeathEchoSlots(echoMock.typedCtx, [bossSlot], 1000);
    expect(echoMock.ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(echoMock.ctx.arc).not.toHaveBeenCalled();
  });

  it('renders upgraded events/zones cleanly and extracts WebGL lights for epic pickups, ult_core, titan_tonic, and popped chests', () => {
    const mock = createMockCtx();
    const entities: PackedEntity[] = [
      {
        id: 'e-anvil',
        ownerModId: '__engine__',
        kind: 'anvil',
        visualKind: 'anvil',
        x: 0,
        y: 0,
        vx: 0,
        vy: 300,
        radius: 26,
        solid: true,
        color: '#64748B',
        emoji: null,
        ttl: 3,
      },
      {
        id: 'e-petal',
        ownerModId: '__engine__',
        kind: 'petal_bomb',
        visualKind: 'petal_bomb',
        x: 60,
        y: 0,
        vx: 100,
        vy: 0,
        radius: 22,
        solid: false,
        color: '#FB7185',
        emoji: null,
        ttl: 3,
      },
      {
        id: 'e-mortar',
        ownerModId: '__engine__',
        kind: 'citrus_mortar',
        visualKind: 'citrus_mortar',
        x: 120,
        y: 0,
        vx: 220,
        vy: -50,
        radius: 20,
        solid: false,
        color: '#84CC16',
        emoji: null,
        ttl: 3,
      },
    ];
    for (const ent of entities) {
      drawEventOrModEntity(mock.typedCtx, ent, 1200, 'en');
    }

    const honeyZone: PackedZone = {
      id: 'z-honey',
      ownerModId: '__engine__',
      visualKind: 'sticky_honey',
      x: 0,
      y: 40,
      radius: 80,
      effect: 'sticky',
      strength: 1,
      color: '#F59E0B',
      ttl: 4,
    };
    drawEventOrModZone(mock.typedCtx, honeyZone, 1200, 'en');
    expect(mock.ctx.quadraticCurveTo).toHaveBeenCalled();

    // WebGL dynamic light extraction for epic pickup, ult_core, titan_tonic, and popped treasure chest
    const lights: Array<{ wx: number; wy: number; inten: number }> = [];
    const collector: DynamicLightCollector = {
      hasLightCapacity: () => lights.length < 24,
      addLight(wx, wy, _rad, _r, _g, _b, intensity) {
        lights.push({ wx, wy, inten: intensity });
      },
    };
    const transform: WorldToUvTransform = {
      originX: 640,
      originY: 360,
      scale: 1,
      cssWidth: 1280,
      cssHeight: 720,
    };
    const base = makeTickSnapshot(5, [makePlayer({ id: 'p1' })]);
    const snap = {
      ...base,
      arena: {
        ...base.arena,
        lavaY: null,
        props: [
          {
            id: 'chest-pop',
            kind: 'treasure_chest' as const,
            x: 100,
            y: 50,
            z: 10,
            vx: 0,
            vy: 0,
            w: 44,
            h: 34,
            hp: 10,
            maxHp: 30,
            state: 'cracked' as const,
          },
        ],
      },
      entities: [
        {
          id: 'pick-ult',
          ownerModId: '__map__',
          kind: 'pickup',
          tag: 'ult_core',
          x: -80,
          y: 20,
          vx: 0,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#FACC15',
          emoji: null,
          ttl: 12,
        },
        {
          id: 'pick-epic',
          ownerModId: '__map__',
          kind: 'pickup',
          tag: 'railgun',
          x: -20,
          y: 20,
          vx: 0,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#38BDF8',
          emoji: null,
          ttl: 12,
        },
        {
          id: 'loot-titan',
          ownerModId: '__engine__',
          kind: 'loot',
          lootKind: 'titan_tonic' as const,
          x: 40,
          y: 20,
          z: 5,
          vx: 0,
          vy: 0,
          radius: 16,
          solid: false,
          color: '#4ADE80',
          emoji: null,
          ttl: 12,
        },
      ],
      zones: [],
    };
    extractSnapshotLights(snap, transform, 1000, new Float32Array(3), collector);
    expect(lights).toHaveLength(4);
    expect(lights.every((l) => l.inten > 0.3 && l.inten < 0.6)).toBe(true);
  });

  it('pre-warms particle atlas and decal sheet on CanvasArenaRenderer init and softens top-edge lightning columns', () => {
    const surfaces = stubOffscreenCanvas();
    const { ctx } = createMockCtx();
    const canvas = {
      width: 1280,
      height: 720,
      clientWidth: 1280,
      clientHeight: 720,
      getContext: vi.fn(() => ctx),
      getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 1280, height: 720 })),
    } as unknown as HTMLCanvasElement;

    const renderer = new CanvasArenaRenderer(canvas);
    // Both 1024x1024 particle atlas and 512x256 decal sheet are pre-baked during init
    expect(surfaces.some((s) => s.width === 1024 && s.height === 1024)).toBe(true);
    expect(surfaces.some((s) => s.width === 512 && s.height === 256)).toBe(true);
    renderer.dispose();

    // Sky lightning column extending into the top HUD band applies vertical top-edge taper gradients
    const beamMock = createMockCtx();
    const lightningCol: PackedEntity = {
      id: 'boss-col-1',
      ownerModId: '__engine__',
      kind: 'lightning_strike',
      visualKind: 'lightning_bolt',
      shape: 'column',
      x: 400,
      y: -20,
      w: 72,
      h: 640,
      vx: 0,
      vy: 0,
      radius: 36,
      solid: false,
      color: '#38BDF8',
      emoji: '⚡',
      ttl: 0.9,
      phase: 'telegraph',
      telegraphProgress: 0.5,
    };
    const viewport = { left: -400, right: 1200, top: -356, bottom: 720 };
    drawEventOrModEntity(beamMock.typedCtx, lightningCol, 1500, 'en', viewport, true);
    expect(beamMock.ctx.createLinearGradient).toHaveBeenCalled();
  });

  it('caches createTopEdgeTaperStyle gradients per context with 4px quantization and bounded <=64 eviction', () => {
    const createGradSpy = () => vi.fn(() => ({ addColorStop: vi.fn() }));
    const mockA = createMockCtx();
    mockA.ctx.createLinearGradient = createGradSpy();
    const mockB = createMockCtx();
    mockB.ctx.createLinearGradient = createGradSpy();

    // Degenerate span falls back to solidColor with zero gradient allocation
    expect(createTopEdgeTaperStyle(mockA.typedCtx, 100, 101, '#38BDF8')).toBe('#38BDF8');
    expect(mockA.ctx.createLinearGradient).not.toHaveBeenCalled();

    // Exact hit and same 4px quantization bucket reuse the identical CanvasGradient instance
    const g1 = createTopEdgeTaperStyle(mockA.typedCtx, -356, -272, '#38BDF8');
    const g2 = createTopEdgeTaperStyle(mockA.typedCtx, -356, -272, '#38BDF8');
    const g3 = createTopEdgeTaperStyle(mockA.typedCtx, -355.2, -271.4, '#38BDF8');
    expect(g2).toBe(g1);
    expect(g3).toBe(g1);
    expect(mockA.ctx.createLinearGradient).toHaveBeenCalledTimes(1);

    // Distinct color or distinct 4px bucket allocates and caches separately
    const gColor = createTopEdgeTaperStyle(mockA.typedCtx, -356, -272, '#FEF08A');
    const gBucket = createTopEdgeTaperStyle(mockA.typedCtx, -348, -264, '#38BDF8');
    expect(gColor).not.toBe(g1);
    expect(gBucket).not.toBe(g1);
    expect(mockA.ctx.createLinearGradient).toHaveBeenCalledTimes(3);

    // Separate CanvasRenderingContext2D has isolated WeakMap cache
    const gOtherCtx = createTopEdgeTaperStyle(mockB.typedCtx, -356, -272, '#38BDF8');
    expect(gOtherCtx).not.toBe(g1);
    expect(mockB.ctx.createLinearGradient).toHaveBeenCalledTimes(1);

    // Bounded cap (<= 64 entries) evicts oldest entry on the 65th unique key
    const mockCap = createMockCtx();
    mockCap.ctx.createLinearGradient = createGradSpy();
    const first = createTopEdgeTaperStyle(mockCap.typedCtx, 0, 84, '#38BDF8');
    for (let i = 1; i < 64; i++) {
      createTopEdgeTaperStyle(mockCap.typedCtx, i * 4, i * 4 + 84, '#38BDF8');
    }
    expect(mockCap.ctx.createLinearGradient).toHaveBeenCalledTimes(64);
    expect(createTopEdgeTaperStyle(mockCap.typedCtx, 0, 84, '#38BDF8')).toBe(first);
    expect(mockCap.ctx.createLinearGradient).toHaveBeenCalledTimes(64);

    // 65th unique key evicts key 0
    const latest = createTopEdgeTaperStyle(mockCap.typedCtx, 64 * 4, 64 * 4 + 84, '#38BDF8');
    expect(mockCap.ctx.createLinearGradient).toHaveBeenCalledTimes(65);
    expect(createTopEdgeTaperStyle(mockCap.typedCtx, 64 * 4, 64 * 4 + 84, '#38BDF8')).toBe(latest);
    expect(mockCap.ctx.createLinearGradient).toHaveBeenCalledTimes(65);
    const evictedRebuilt = createTopEdgeTaperStyle(mockCap.typedCtx, 0, 84, '#38BDF8');
    expect(evictedRebuilt).not.toBe(first);
    expect(mockCap.ctx.createLinearGradient).toHaveBeenCalledTimes(66);
  });
});
