import {
  MAGMA_GEYSER_GEOMETRY,
  getLightningStormColumnCenterY,
  getPlatformSurfaceYAtX,
} from '@monkeys-law/shared';
import type { PackedEntity, PackedPlatform, PackedZone, ServerSnapshot } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { drawDeathEchoSlots } from '../render/arena/deathEchoDraw.js';
import type { DeathEchoSlot } from '../render/arena/deathEchoPool.js';
import { GroundDecalPool } from '../render/arena/groundDecalPool.js';
import { LocalFeedbackController } from '../render/arena/localFeedbackFx.js';
import { classifyFloatTextStyle, drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import type { PooledFloatingText } from '../render/arena/particleDraw.js';
import { createBlankParticle } from '../render/arena/particlePresets.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import { drawTaperedCelSlash } from '../render/arena/slashFxDraw.js';
import { drawEventOrModEntity } from '../render/events/eventEntityDraw.js';
import { drawEventOrModZone } from '../render/events/eventZoneDraw.js';
import { clearHitFlashScratch } from '../render/mascot/hitFlashScratch.js';
import {
  drawActorPowerBack,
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
import { sortBackToFront } from '../render/depthOrder.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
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

describe('Combat VFX lifecycles, readability and render budgets', () => {
  afterEach(() => {
    clearHitFlashScratch();
    resetNameplateStaggerCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('animates visible flame contours and culls a flame outside the camera', () => {
    const surfaces = stubOffscreenCanvas();
    const flame = createBlankParticle();
    flame.preset = 'flame';
    flame.life = 1;
    flame.vx = 24;
    const mock = createMockCtx();
    const viewport = { left: -40, right: 40, top: -40, bottom: 40 };
    drawParticlesAndFloats(mock.typedCtx, [flame], [], viewport);
    const initial = mock.ctx.quadraticCurveTo.mock.calls;
    expect(initial.length).toBeGreaterThan(0);
    mock.ctx.quadraticCurveTo.mockClear();
    flame.age = 0.45;
    drawParticlesAndFloats(mock.typedCtx, [flame], [], viewport);
    expect(mock.ctx.quadraticCurveTo.mock.calls).not.toEqual(initial);
    mock.ctx.fill.mockClear();
    flame.x = 500;
    drawParticlesAndFloats(mock.typedCtx, [flame], [], viewport);
    expect(mock.ctx.fill).not.toHaveBeenCalled();
    expect(mock.ctx.drawImage).not.toHaveBeenCalled();
    expect(mock.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(surfaces).toHaveLength(0);
  });

  it('classifies floating text when it enters the pool', () => {
    const ps = new ParticleSystem();
    ps.pushFloat('42', 0, 0);
    ps.pushFloat('+15G', 10, 0);
    ps.pushFloat('+25 HP', 20, 0);
    ps.pushFloat('COUNTER!', 30, 0);
    const styles = ps.floatingTexts.map((f) => (f as PooledFloatingText).floatStyle);
    expect(styles).toEqual(['damage', 'gold', 'heal', 'callout']);
    expect(classifyFloatTextStyle('-15% HEAL')).toBe('heal');
    expect(classifyFloatTextStyle('+20 金币')).toBe('gold');
  });

  it('expands floor cracks after impact, culls them and releases expired slots', () => {
    const surfaces = stubOffscreenCanvas();
    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1' })]);
    const pool = new GroundDecalPool();
    expect(pool.spawnOnSurface(snap.arena, 0, 120, 32, 'crack')).toBe(true);
    expect(pool.spawnOnSurface(snap.arena, 40, 120, 36, 'scorch')).toBe(true);
    const mock = createMockCtx();
    pool.draw(mock.typedCtx, undefined, false);
    pool.draw(mock.typedCtx, { left: 800, right: 900, top: 0, bottom: 500 });
    expect(mock.ctx.stroke).not.toHaveBeenCalled();
    pool.draw(mock.typedCtx);
    expect(mock.ctx.stroke).toHaveBeenCalledTimes(2);
    const initial = mock.ctx.lineTo.mock.calls;
    expect(initial.length).toBeGreaterThan(0);
    mock.ctx.lineTo.mockClear();
    pool.step(0.12);
    pool.draw(mock.typedCtx);
    expect(mock.ctx.lineTo.mock.calls).not.toEqual(initial);
    expect(mock.ctx.drawImage).not.toHaveBeenCalled();
    expect(surfaces).toHaveLength(0);
    pool.step(3.8);
    expect(pool.getActiveCount()).toBe(1);
    pool.step(1);
    expect(pool.getActiveCount()).toBe(0);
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

  it('moves the Titan wake with the bearer and keeps a failing guard readable from either side', () => {
    const front = createMockCtx();
    const back = createMockCtx();
    const player = makePlayer({ x: 41, y: 50, titanTicks: 80, vx: 370, facing: 1 });
    drawActorPowerBack(front.typedCtx, player, 22, 1.5);
    drawActorPowerBack(back.typedCtx, { ...player, facing: -1, grounded: false }, 22, 1.8);
    // The body pass already supplies the actor's projection and pose.
    expect(front.ctx.translate).not.toHaveBeenCalled();
    expect(back.ctx.scale).not.toHaveBeenCalled();
    expect(front.ctx.quadraticCurveTo.mock.calls).not.toEqual(back.ctx.quadraticCurveTo.mock.calls);
    const inactive = createMockCtx();
    drawActorPowerBack(inactive.typedCtx, { ...player, titanTicks: 0 }, 22, 1.5);
    expect(inactive.ctx.fill).not.toHaveBeenCalled();

    const full = createMockCtx();
    const low = createMockCtx();
    drawShieldBubble(full.typedCtx, { ...player, shieldHp: 100 }, 22);
    drawShieldBubble(low.typedCtx, { ...player, facing: -1, shieldHp: 2 }, 22);
    expect(low.ctx.lineTo.mock.calls.length).toBeGreaterThan(full.ctx.lineTo.mock.calls.length);
  });

  it('keeps a front-lane fighter in front of a jumping boss even at fractional depth', () => {
    const front = { z: 0.1, y: -100 };
    const rear = { z: 0, y: 220 };
    const sameLane = { z: 0.1, y: 120 };
    const actors = [sameLane, front, rear];
    sortBackToFront(actors);
    expect(actors).toEqual([rear, front, sameLane]);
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

  it('anchors a column light to the floor while ordinary ground materials reflect the scene light', () => {
    const base = makeTickSnapshot(2, [makePlayer()]);
    const ent: PackedEntity = {
      id: 'geyser',
      ownerModId: '__engine__',
      kind: 'arena_geyser',
      visualKind: 'magma_geyser',
      x: 30,
      y: -80,
      z: 45,
      w: 96,
      h: 620,
      shape: 'column',
      phase: 'active',
      vx: 0,
      vy: 0,
      radius: 48,
      solid: false,
      color: '#EA580C',
      emoji: null,
      ttl: 4,
    };
    const ground: PackedZone = {
      id: 'mud',
      ownerModId: '__engine__',
      x: 62,
      y: 220,
      radius: 38,
      effect: 'sticky',
      strength: 1,
      color: '#E7C896',
      ttl: 5,
    };
    const collect = vi.fn();
    const sink = { hasLightCapacity: () => true, addLight: collect };
    const t = { originX: 0, originY: 0, cssWidth: 1000, cssHeight: 720, scale: 1 };
    const snap = {
      ...base,
      arena: {
        ...base.arena,
        props: [],
        lavaY: 340,
        beltPlane: { groundY: 220, minZ: -140, maxZ: 140 },
      },
      entities: [ent],
      zones: [ground],
    };
    extractSnapshotLights(snap, t, 1500, new Float32Array(3), sink);
    expect(collect).toHaveBeenCalledTimes(1);
    expect(collect.mock.calls[0]?.slice(0, 2)).toEqual([30, 265]);
    collect.mockClear();
    extractSnapshotLights(
      { ...snap, arena: { ...snap.arena, beltPlane: undefined } },
      t,
      1500,
      new Float32Array(3),
      sink,
    );
    expect(collect.mock.calls[0]?.slice(0, 2)).toEqual([30, 230]);
  });

  it('puts a storm or geyser contact and its light on the same live platform without stopping the column', () => {
    const base = makeTickSnapshot(1, []);
    const plank: PackedPlatform = {
      id: 'tilting-plank',
      kind: 'moving',
      passThrough: true,
      state: 'intact',
      x: 10,
      y: 170,
      w: 140,
      h: 20,
      tilt: 0.18,
      vx: 0,
      vy: 0,
    };
    const deck: PackedPlatform = {
      ...plank,
      id: 'lower',
      kind: 'solid',
      passThrough: false,
      tilt: 0,
      y: 300,
    };
    const x = 30;
    const surface = getPlatformSurfaceYAtX(plank, x);
    const lightning: PackedEntity = {
      id: 'storm',
      ownerModId: '__engine__',
      kind: 'lightning_strike',
      tag: 'lightning_storm',
      visualKind: 'lightning_bolt',
      phase: 'active',
      shape: 'column',
      w: 84,
      h: 1000,
      x,
      y: getLightningStormColumnCenterY(surface, 1000),
      vx: 0,
      vy: 0,
      radius: 42,
      solid: false,
      color: '#38BDF8',
      emoji: null,
      ttl: 1,
    };
    const stage: ServerSnapshot = {
      ...base,
      arena: {
        ...base.arena,
        beltPlane: undefined,
        props: [],
        platforms: [
          { ...deck, kind: 'spring', y: 318 },
          { ...deck, kind: 'breakable_wall', y: 317 },
          { ...deck, state: 'broken', y: 316 },
          { ...deck, x: 500, y: 319 },
          deck,
          { ...deck, y: surface + 38 },
          plank,
        ],
      },
      zones: [],
      entities: [lightning],
      arenaEvents: [
        {
          id: 'storm-focus',
          kind: 'lightning_storm',
          phase: 'active',
          progress: 0.4,
          timeLeftSec: 1,
          focusX: x,
          focusY: Math.round(surface * 10) / 10,
        },
      ],
    };
    function renderColumn(
      frame: ServerSnapshot,
      viewport = { left: -1000, right: 1000, top: -1500, bottom: 1000 },
    ) {
      const mock = createMockCtx();
      const colors: unknown[] = [];
      mock.ctx.fill.mockImplementation(() => colors.push(mock.ctx.fillStyle));
      const ent = frame.entities[0]!;
      drawPropOrEntity(
        mock.typedCtx,
        ent,
        1500,
        'en',
        viewport,
        frame.arena.beltPlane !== undefined,
        undefined,
        frame.arena.beltPlane?.groundY,
        frame,
      );
      const light = vi.fn();
      extractSnapshotLights(
        frame,
        { originX: 0, originY: 0, cssWidth: 800, cssHeight: 600, scale: 1 },
        1500,
        new Float32Array(3),
        { hasLightCapacity: () => true, addLight: light },
      );
      return {
        ctx: mock.ctx,
        colors,
        lightY: light.mock.calls[0]?.[1] as number,
        lightCalls: light.mock.calls,
      };
    }

    const hit = renderColumn(stage);
    expect(hit.ctx.translate).toHaveBeenCalledWith(0, surface - lightning.y);
    expect(hit.colors).toContain('#587384');
    expect(hit.lightY).toBeCloseTo(surface);
    expect(hit.ctx.quadraticCurveTo.mock.calls.some(([, , x, y]) => x === 0 && y === 500)).toBe(
      true,
    );

    const raised = {
      ...stage,
      arena: { ...stage.arena, beltPlane: { groundY: 290, minZ: -80, maxZ: 80 } },
      entities: [{ ...lightning, z: 44 }],
    };
    const onPlatform = renderColumn(raised);
    expect(onPlatform.lightY).toBeCloseTo(surface + 44);
    expect(onPlatform.ctx.translate).toHaveBeenCalledWith(0, surface - lightning.y);
    const lowerBolt = { ...lightning, y: getLightningStormColumnCenterY(290, lightning.h!) };
    const onRoad = renderColumn({
      ...raised,
      entities: [{ ...lowerBolt, z: 44 }],
      arenaEvents: [],
    });
    expect(onRoad.lightY).toBe(334);
    const radiusOnly = { ...lightning, ownerModId: 'custom', y: 286, w: undefined, h: undefined };
    const airEmitter = renderColumn({ ...raised, entities: [radiusOnly] });
    expect(airEmitter.lightY).toBe(286);
    expect(airEmitter.colors).not.toContain('#587384');
    const legacyHalfHeight = Math.max(240, radiusOnly.radius * 8) / 2;
    expect(airEmitter.ctx.translate).toHaveBeenCalledWith(0, -legacyHalfHeight);
    expect(
      airEmitter.ctx.quadraticCurveTo.mock.calls.some(
        ([, , x, y]) => x === 0 && y === legacyHalfHeight,
      ),
    ).toBe(true);

    const later = renderColumn({ ...stage, arenaEvents: [] });
    expect(later.lightY).toBeCloseTo(surface);
    expect(later.ctx.translate).toHaveBeenCalledWith(0, surface - lightning.y);
    const lower = renderColumn({ ...stage, entities: [lowerBolt] });
    expect(lower.lightY).toBeCloseTo(290);
    expect(lower.ctx.translate).toHaveBeenCalledWith(0, 290 - lowerBolt.y);

    const geyser: PackedEntity = {
      ...lightning,
      kind: 'arena_geyser',
      tag: 'magma_geyser',
      visualKind: 'magma_geyser',
      w: MAGMA_GEYSER_GEOMETRY.width,
      h: MAGMA_GEYSER_GEOMETRY.height,
      y: surface + MAGMA_GEYSER_GEOMETRY.columnOffsetY,
    };
    const oldGeyser = { ...geyser, shape: undefined, w: undefined, h: undefined, y: 286 };
    const oldPlume = renderColumn({ ...raised, entities: [oldGeyser] });
    expect(oldPlume.lightY).toBe(oldGeyser.y);
    expect(oldPlume.ctx.translate).toHaveBeenCalledWith(0, 0);
    const vent: PackedZone = {
      id: 'vent',
      ownerModId: '__engine__',
      x,
      y: surface + MAGMA_GEYSER_GEOMETRY.markerOffsetY,
      h: 34,
      w: 110,
      radius: 56,
      shape: 'rect',
      effect: 'custom',
      strength: 0,
      color: '#EA580C',
      ttl: 1,
      visualKind: 'magma_vent',
    };
    const ventScene = {
      ...stage,
      arena: { ...stage.arena, platforms: [{ ...deck, y: vent.y + deck.h / 2 }, plank] },
      entities: [geyser],
      zones: [{ ...vent, id: 'lower-vent', y: vent.y + 90 }, vent],
      arenaEvents: [],
    };
    const eruption = renderColumn(ventScene);
    expect(eruption.ctx.clip).not.toHaveBeenCalled();
    expect(eruption.lightY).toBeCloseTo(surface);
    expect(eruption.ctx.translate).toHaveBeenCalledWith(0, surface - geyser.y);
    expect(eruption.colors).toContain('#CE7047');
    // The actual marker shares the geyser's anchor even with a second vent at this x.
    expect(eruption.lightCalls[2]?.[1]).toBeCloseTo(surface);
    const marker = createMockCtx();
    drawEventOrModZone(marker.typedCtx, vent, 1500, 'en');
    expect(marker.ctx.translate).toHaveBeenCalledWith(0, -MAGMA_GEYSER_GEOMETRY.markerOffsetY);
    const lostSupport = renderColumn({
      ...ventScene,
      arena: {
        ...ventScene.arena,
        platforms: [ventScene.arena.platforms[0]!, { ...plank, state: 'broken' }],
      },
    });
    expect(lostSupport.lightY).toBeCloseTo(geyser.y + geyser.h! / 2);
    expect(lostSupport.colors).not.toContain('#CE7047');
    const croppedVent = renderColumn(ventScene, {
      left: -100,
      right: 120,
      top: surface - 45,
      bottom: surface + 20,
    });
    expect(croppedVent.ctx.clip).not.toHaveBeenCalled();
    expect(croppedVent.ctx.translate).toHaveBeenCalledWith(0, surface - geyser.y);
    expect(croppedVent.ctx.bezierCurveTo.mock.calls).toEqual(eruption.ctx.bezierCurveTo.mock.calls);
    expect(croppedVent.ctx.quadraticCurveTo.mock.calls).toEqual(
      eruption.ctx.quadraticCurveTo.mock.calls,
    );
    const belowVent = renderColumn(ventScene, {
      left: -100,
      right: 120,
      top: geyser.y + geyser.h! / 2 + 4,
      bottom: geyser.y + geyser.h! / 2 + 64,
    });
    expect(belowVent.ctx.fill).not.toHaveBeenCalled();

    for (const suspended of [
      { ...lightning, ownerModId: 'custom' },
      { ...lightning, y: -800, h: 120 },
    ]) {
      const air = renderColumn({ ...stage, entities: [suspended] });
      expect(air.lightY).toBe(suspended.y + suspended.h! * 0.5);
      expect(air.colors).not.toContain('#587384');
    }
  });

  it('charges a lightning column before discharge and places contact at the projected belt floor', () => {
    const ent: PackedEntity = {
      id: 'pve_boss_col_1',
      ownerModId: '__engine__',
      kind: 'lightning_strike',
      visualKind: 'lightning_bolt',
      shape: 'column',
      x: 400,
      y: -20,
      z: 70,
      w: 72,
      h: 640,
      vx: 0,
      vy: 0,
      radius: 36,
      solid: false,
      color: '#38BDF8',
      emoji: null,
      ttl: 0.9,
      phase: 'telegraph',
      telegraphProgress: 0.6,
    };
    const viewport = { left: -400, right: 1200, top: -356, bottom: 720 };
    const mock = createMockCtx();
    const colors: unknown[] = [];
    mock.ctx.fill.mockImplementation(() => colors.push(mock.ctx.fillStyle));
    drawEventOrModEntity(mock.typedCtx, ent, 1500, 'en', viewport, true, undefined, 180);
    expect(mock.ctx.translate).toHaveBeenCalledWith(400, 50);
    expect(mock.ctx.translate).toHaveBeenCalledWith(0, 200);
    expect(colors).not.toContain('#91D6E6');
    expect(mock.ctx.setLineDash).not.toHaveBeenCalled();
    expect(mock.ctx.strokeRect).not.toHaveBeenCalled();
    colors.length = 0;
    const active = { ...ent, phase: 'active' } as const;
    drawEventOrModEntity(mock.typedCtx, active, 1520, 'en', viewport, true, undefined, 180);
    expect(colors).toContain('#91D6E6');

    // Cropping through the discharge must not create an impact at the camera edge.
    colors.length = 0;
    mock.ctx.translate.mockClear();
    drawEventOrModEntity(
      mock.typedCtx,
      active,
      1540,
      'en',
      { ...viewport, bottom: 120 },
      true,
      undefined,
      180,
    );
    expect(mock.ctx.translate).not.toHaveBeenCalledWith(0, 200);
    expect(mock.ctx.translate).not.toHaveBeenCalledWith(0, 70);
    expect(colors).toContain('#91D6E6');
    expect(colors).not.toContain('#587384');
    expect(mock.ctx.createLinearGradient).not.toHaveBeenCalled();

    const offscreen = createMockCtx();
    drawEventOrModEntity(
      offscreen.typedCtx,
      active,
      1560,
      'en',
      { ...viewport, left: 1800, right: 2600 },
      true,
      undefined,
      180,
    );
    expect(offscreen.ctx.beginPath).not.toHaveBeenCalled();
    expect(offscreen.ctx.clip).not.toHaveBeenCalled();
  });

  it('marks the actual floor chord of a circular speed field only when they intersect', () => {
    const zone: PackedZone = {
      id: 'eng_ev_beacon_1',
      ownerModId: '__engine__',
      x: 320,
      y: 20,
      radius: 125,
      effect: 'speed',
      strength: 120,
      color: '#F4C430',
      ttl: 5,
      visualKind: 'overdrive_beacon',
      shape: 'circle',
      phase: 'active',
    };
    const mock = createMockCtx();
    drawEventOrModZone(mock.typedCtx, zone, 1200, 'en', undefined, 95);
    expect(mock.ctx.moveTo).toHaveBeenCalledWith(100, 75);
    expect(mock.ctx.moveTo).toHaveBeenCalledWith(-100, 75);
    mock.ctx.moveTo.mockClear();
    drawEventOrModZone(mock.typedCtx, zone, 1250, 'en', undefined, 160);
    expect(mock.ctx.moveTo).not.toHaveBeenCalledWith(100, 75);
    expect(mock.ctx.setLineDash).not.toHaveBeenCalled();
    expect(mock.ctx.createLinearGradient).not.toHaveBeenCalled();
  });

  it('keeps damage bounds and force directions in world space while rotating custom artwork', () => {
    function trackAngles() {
      const { ctx, typedCtx } = createMockCtx();
      let angle = 0;
      const stack: number[] = [];
      const rect = vi.fn();
      const move = vi.fn();
      const translate = vi.fn();
      const fill = vi.fn();
      ctx.save.mockImplementation(() => stack.push(angle));
      ctx.restore.mockImplementation(() => {
        angle = stack.pop()!;
      });
      ctx.rotate.mockImplementation((delta: number) => {
        angle += delta;
      });
      ctx.rect.mockImplementation((...box: number[]) => rect(angle, ...box));
      ctx.moveTo.mockImplementation((x: number, y: number) => move(angle, x, y));
      ctx.translate.mockImplementation((x: number, y: number) => translate(angle, x, y));
      ctx.fill.mockImplementation(() => fill(angle));
      return { typedCtx, rect, move, translate, fill, clip: ctx.clip };
    }
    const rotation = 0.73;
    const box = {
      id: 'rotated',
      ownerModId: 'mod',
      x: 80,
      y: 20,
      w: 320,
      h: 30,
      radius: 22,
      color: '#51B2B0',
      ttl: 4,
      rotation,
    };
    const force: PackedZone = {
      ...box,
      shape: 'rect',
      effect: 'repel',
      strength: -120,
      dirX: 0,
      dirY: 1,
      visualKind: 'wind_tunnel',
    };
    const beam: PackedEntity = {
      ...box,
      shape: 'beam',
      kind: 'rail_beam',
      visualKind: 'rail_beam',
      vx: 0,
      vy: 0,
      solid: false,
      emoji: null,
    };
    for (const phase of ['telegraph', 'active'] as const) {
      const wind = trackAngles();
      drawEventOrModZone(wind.typedCtx, { ...force, phase }, 0);
      expect(wind.rect).toHaveBeenCalledWith(0, -160, -15, 320, 30);
      expect(wind.fill).toHaveBeenCalledWith(-Math.PI / 2);
      expect(wind.fill).not.toHaveBeenCalledWith(rotation);
      expect(wind.clip).toHaveBeenCalledTimes(1);
      const still = trackAngles();
      drawEventOrModZone(still.typedCtx, { ...force, phase, strength: 0 }, 0);
      expect(still.clip).not.toHaveBeenCalled();
      expect(still.fill).not.toHaveBeenCalledWith(-Math.PI / 2);

      const rail = trackAngles();
      drawEventOrModEntity(rail.typedCtx, { ...beam, phase }, 0);
      expect(rail.move.mock.calls.some(([angle, x]) => angle === 0 && Math.abs(x) === 160)).toBe(
        true,
      );
      expect(rail.fill.mock.calls.every(([angle]) => angle === 0)).toBe(true);

      const bolt = trackAngles();
      drawEventOrModEntity(
        bolt.typedCtx,
        { ...beam, shape: 'column', visualKind: 'lightning_bolt', w: 72, h: 640, z: 35, phase },
        1000,
        'en',
        undefined,
        true,
        undefined,
        120,
      );
      expect(bolt.translate).toHaveBeenCalledWith(0, 80, 55);
      expect(bolt.translate).toHaveBeenCalledWith(0, 0, 100);
    }

    const emblem = trackAngles();
    drawEventOrModZone(
      emblem.typedCtx,
      { ...box, shape: 'rect', effect: 'custom', strength: 0 },
      0,
    );
    expect(emblem.rect).toHaveBeenCalledWith(0, -160, -15, 320, 30);
    expect(emblem.fill).toHaveBeenCalledWith(rotation);

    const spinner = trackAngles();
    drawEventOrModEntity(
      spinner.typedCtx,
      { ...beam, shape: 'circle', visualKind: 'boomerang' },
      0,
    );
    expect(spinner.fill).toHaveBeenCalledWith(rotation);
  });

  it('starts without particle or crater sheets and draws sky warnings without creating gradients', () => {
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
    expect(surfaces.some((s) => s.width === 1024 && s.height === 1024)).toBe(false);
    expect(surfaces.some((s) => s.width === 512 && s.height === 256)).toBe(false);
    renderer.dispose();

    const initialSurfaces = surfaces.length;
    const beamMock = createMockCtx();
    const createPattern = vi.fn();
    Object.assign(beamMock.ctx, { createPattern });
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
    const viewport = { left: -400, right: 1200, top: -700, bottom: 720 };
    for (const phase of ['telegraph', 'active', 'decay'] as const) {
      for (const bounds of [viewport, undefined]) {
        drawEventOrModEntity(
          beamMock.typedCtx,
          { ...lightningCol, phase },
          1500,
          'en',
          bounds,
          true,
        );
      }
    }
    expect(beamMock.ctx.fill).toHaveBeenCalled();
    expect(beamMock.ctx.stroke).toHaveBeenCalled();
    expect(beamMock.ctx.quadraticCurveTo).toHaveBeenCalled();
    expect(beamMock.ctx.clip).not.toHaveBeenCalled();
    expect(beamMock.ctx.drawImage).not.toHaveBeenCalled();
    expect(beamMock.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(beamMock.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(createPattern).not.toHaveBeenCalled();
    expect(surfaces).toHaveLength(initialSurfaces);
  });
});
