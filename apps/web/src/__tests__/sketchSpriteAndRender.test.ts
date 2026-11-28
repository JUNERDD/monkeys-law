import {
  SKETCH_ATTACHMENT_LABELS,
  SKETCH_KINDS,
  SKETCH_KIND_LABELS,
  buildCanonicalSketchStrokes,
  recognizeSketchStrokes,
  synthesizeSketchStats,
} from '@monkeys-law/shared';
import type { PackedPlatform, PackedPlayer, SketchVectorDef } from '@monkeys-law/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { LocalFeedbackController } from '../render/arena/localFeedbackFx.js';
import { clearAllEntitySpriteCaches } from '../render/celSpriteCacheUtils.js';
import { DEFAULT_GRAPHICS_SETTINGS, resolveGraphicsProfile } from '../render/graphicsSettings.js';
import { MascotSpringStore } from '../render/mascot/mascotSprings.js';
import type { FighterHandRig } from '../render/mascot/mascotTypes.js';
import {
  WHEEL_RADIUS,
  WHEEL_SECTORS,
  getCachedCanonicalStrokes,
  getFreehandBadgeText,
  getWheelBadgeText,
  getWheelTintColor,
  measureCachedTextWidth,
} from '../render/sketch/sketchOverlayCache.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
import {
  MAX_SPRITE_CACHE_ENTRIES,
  clearSketchSpriteCache,
  drawHeldSketchWeapon,
  drawInkSketchPlatform,
  getSketchSpriteCacheSize,
} from '../render/sketch/sketchSpriteCache.js';
import {
  clearSketchRenderStore,
  getSketchDefById,
  getSketchDefForPlatformId,
  getSketchDisplayMode,
  registerDefinedSketch,
  setActiveSketchDraft,
  setSketchDisplayMode,
  syncRoomSketches,
  type ActiveFreehandSketchDraft,
  type ActiveGamepadWheelDraft,
} from '../render/sketch/sketchStore.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

interface RecordedMockCtx {
  readonly strokeColors: string[];
  readonly fillColors: string[];
  readonly fillTexts: string[];
  readonly lineDashes: number[][];
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  translate: ReturnType<typeof vi.fn>;
  rotate: ReturnType<typeof vi.fn>;
  scale: ReturnType<typeof vi.fn>;
  transform: ReturnType<typeof vi.fn>;
  getTransform: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  closePath: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  quadraticCurveTo: ReturnType<typeof vi.fn>;
  bezierCurveTo: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  ellipse: ReturnType<typeof vi.fn>;
  roundRect: ReturnType<typeof vi.fn>;
  rect: ReturnType<typeof vi.fn>;
  clip: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  setLineDash: ReturnType<typeof vi.fn>;
  drawImage: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
}

function createTrackingCtx(): RecordedMockCtx {
  const strokeColors: string[] = [];
  const fillColors: string[] = [];
  const fillTexts: string[] = [];
  const lineDashes: number[][] = [];
  const ctx: RecordedMockCtx = {
    strokeColors,
    fillColors,
    fillTexts,
    lineDashes,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    transform: vi.fn(),
    getTransform: vi.fn(() => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 })),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(() => {
      fillColors.push(ctx.fillStyle);
    }),
    stroke: vi.fn(() => {
      strokeColors.push(ctx.strokeStyle);
    }),
    fillRect: vi.fn(() => {
      fillColors.push(ctx.fillStyle);
    }),
    strokeRect: vi.fn(() => {
      strokeColors.push(ctx.strokeStyle);
    }),
    setLineDash: vi.fn((dash: number[]) => {
      lineDashes.push(dash);
    }),
    drawImage: vi.fn(),
    fillText: vi.fn((text: string) => {
      fillTexts.push(text);
    }),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
  };
  return ctx;
}

class TrackingOffscreenCanvas {
  static instances: TrackingOffscreenCanvas[] = [];
  width: number;
  height: number;
  readonly ctx = createTrackingCtx();

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    TrackingOffscreenCanvas.instances.push(this);
  }

  getContext(type: string) {
    return type === '2d' ? this.ctx : null;
  }
}

const DEFAULT_HAND_RIG: FighterHandRig = {
  back: { x: -10, y: 0, angle: 0, scale: 1, style: 'grip' },
  front: { x: 10, y: 0, angle: 0, scale: 1, style: 'grip' },
  weaponAnchorX: 12,
  weaponAnchorY: 2,
  weaponAngle: 0,
  weaponSwingActive: false,
  weaponSwingFade: 0,
};

function makeSketchDef(overrides: Partial<SketchVectorDef> = {}): SketchVectorDef {
  const kind = overrides.kind ?? 'melee';
  const attachment = overrides.attachment ?? 'none';
  return {
    id: 'sk_1',
    ownerId: 'p1',
    kind,
    attachment,
    weaponKind: kind === 'melee' ? 'hammer' : kind === 'ranged' ? 'railgun' : null,
    color: '#FDE047',
    accentColor: '#F97316',
    sizeRatio: 0.5,
    aspectRatio: 1.44,
    peeledFromWall: false,
    strokes: buildCanonicalSketchStrokes(kind, attachment),
    ...overrides,
  };
}

function makeInkPlatform(overrides: Partial<PackedPlatform> = {}): PackedPlatform {
  return {
    id: 'skp_sk_1',
    x: 0,
    y: 120,
    w: 140,
    h: 18,
    kind: 'passthrough',
    passThrough: true,
    vx: 0,
    vy: 0,
    state: 'intact',
    styleTag: 'ink_platform',
    destructible: true,
    hp: 30,
    maxHp: 30,
    ...overrides,
  };
}

function makeTestPlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return makePlayer({
    id: 'p1',
    name: 'Inker',
    lifecycle: 'ALIVE',
    x: 40,
    y: -20,
    radius: 20,
    chalk: 80,
    ...overrides,
  });
}

describe('sketch sprite cache (B6/BC-2/PM-1), displayMode isolation (B11), and overlay lifecycle (B14/PM-2)', () => {
  beforeEach(() => {
    TrackingOffscreenCanvas.instances = [];
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    clearSketchRenderStore();
    clearSketchSpriteCache();
  });

  afterEach(() => {
    clearSketchRenderStore();
    clearAllEntitySpriteCaches();
    TrackingOffscreenCanvas.instances = [];
    vi.unstubAllGlobals();
  });

  it('hits cache without rebake and prevents sk_1 collisions across rounds/rooms with identical quantized dimensions', () => {
    const ctx = createTrackingCtx();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;

    const round1Weapon = makeSketchDef({
      id: 'sk_1',
      kind: 'melee',
      color: '#FDE047',
      accentColor: '#F97316',
      sizeRatio: 0.5,
      aspectRatio: 1.44,
    });
    registerDefinedSketch(round1Weapon, 0, 0, 1000);

    // Frame 1 bakes once; frame 2 hits cache with zero new OffscreenCanvas allocations
    expect(drawHeldSketchWeapon(typedCtx, 'sk_1', 20, DEFAULT_HAND_RIG, 1.0, 2)).toBe(true);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(1);
    const round1Surface = TrackingOffscreenCanvas.instances[0]!;
    expect(round1Surface.ctx.strokeColors).toContain('#FDE047');

    expect(drawHeldSketchWeapon(typedCtx, 'sk_1', 20, DEFAULT_HAND_RIG, 1.1, 2)).toBe(true);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(1);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(ctx.drawImage.mock.calls[1]?.[0]).toBe(round1Surface);

    // Round 2 / Room 2 registers a brand-new sk_1 with identical (qw, qh) and different kind/color
    const round2Weapon = makeSketchDef({
      id: 'sk_1',
      kind: 'ranged',
      color: '#FF595E',
      accentColor: '#EF4444',
      sizeRatio: 0.5,
      aspectRatio: 1.44,
    });
    registerDefinedSketch(round2Weapon, 10, 0, 2000);

    expect(drawHeldSketchWeapon(typedCtx, 'sk_1', 20, DEFAULT_HAND_RIG, 2.0, 2)).toBe(true);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(2);
    const round2Surface = TrackingOffscreenCanvas.instances[1]!;
    expect(round2Surface).not.toBe(round1Surface);
    expect(round2Surface.ctx.strokeColors).toContain('#FF595E');
    expect(round2Surface.ctx.strokeColors).not.toContain('#FDE047');
    expect(ctx.drawImage.mock.calls[2]?.[0]).toBe(round2Surface);

    // Platform lookup uses secondary skp_* map directly and also prevents skp_sk_1 collision
    const round1Plat = makeSketchDef({
      id: 'sk_1',
      kind: 'platform',
      color: '#FDE047',
      accentColor: '#F97316',
    });
    registerDefinedSketch(round1Plat, 0, 120, 3000);
    expect(getSketchDefForPlatformId('skp_sk_1')).toBe(round1Plat);
    drawInkSketchPlatform(typedCtx, makeInkPlatform({ id: 'skp_sk_1' }), 1.0, 2);
    const platSurface1 = TrackingOffscreenCanvas.instances.at(-1)!;
    expect(platSurface1.ctx.fillColors).toContain('#FDE047');

    const round2Plat = makeSketchDef({
      id: 'sk_1',
      kind: 'platform',
      color: '#00BBF9',
      accentColor: '#0284C7',
    });
    registerDefinedSketch(round2Plat, 0, 120, 4000);
    expect(getSketchDefForPlatformId('skp_sk_1')).toBe(round2Plat);
    drawInkSketchPlatform(typedCtx, makeInkPlatform({ id: 'skp_sk_1' }), 2.0, 2);
    const platSurface2 = TrackingOffscreenCanvas.instances.at(-1)!;
    expect(platSurface2).not.toBe(platSurface1);
    expect(platSurface2.ctx.fillColors).toContain('#00BBF9');

    // Missing def falls back to frozen module constants cleanly and caches across frames
    const countBeforeFallback = TrackingOffscreenCanvas.instances.length;
    drawInkSketchPlatform(
      typedCtx,
      makeInkPlatform({ id: 'skp_missing', styleTag: 'ink_wall', w: 24, h: 140 }),
      1.0,
      2,
    );
    drawInkSketchPlatform(
      typedCtx,
      makeInkPlatform({ id: 'skp_missing_2', styleTag: 'ink_wall', w: 24, h: 140 }),
      1.2,
      2,
    );
    expect(TrackingOffscreenCanvas.instances).toHaveLength(countBeforeFallback + 1);
  });

  it('evicts least-recently-used sprite past 64 entries, promotes recent hits, and zeroes evicted VRAM surfaces', () => {
    const ctx = createTrackingCtx();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;

    for (let i = 0; i < MAX_SPRITE_CACHE_ENTRIES; i++) {
      const def = makeSketchDef({
        id: `sk_${i}`,
        kind: 'melee',
        color: `#${String(i).padStart(6, 'a')}`,
      });
      registerDefinedSketch(def, 0, 0, 1000 + i);
      expect(drawHeldSketchWeapon(typedCtx, `sk_${i}`, 20, DEFAULT_HAND_RIG, i * 0.1, 2)).toBe(
        true,
      );
    }

    expect(getSketchSpriteCacheSize(typedCtx)).toBe(MAX_SPRITE_CACHE_ENTRIES);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(MAX_SPRITE_CACHE_ENTRIES);

    const surface0 = TrackingOffscreenCanvas.instances[0]!;
    const surface1 = TrackingOffscreenCanvas.instances[1]!;
    expect(surface0.width).toBeGreaterThan(0);
    expect(surface0.height).toBeGreaterThan(0);
    expect(surface1.width).toBeGreaterThan(0);
    expect(surface1.height).toBeGreaterThan(0);

    // Promote sk_0 via cache hit (zero new OffscreenCanvas allocations)
    expect(drawHeldSketchWeapon(typedCtx, 'sk_0', 20, DEFAULT_HAND_RIG, 9.9, 2)).toBe(true);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(MAX_SPRITE_CACHE_ENTRIES);

    // Baking a 65th sprite must evict sk_1 (the true LRU), NOT promoted sk_0
    const def64 = makeSketchDef({ id: 'sk_64', kind: 'ranged', color: '#38BDF8' });
    registerDefinedSketch(def64, 0, 0, 2000);
    expect(drawHeldSketchWeapon(typedCtx, 'sk_64', 20, DEFAULT_HAND_RIG, 10.0, 2)).toBe(true);

    expect(getSketchSpriteCacheSize(typedCtx)).toBe(MAX_SPRITE_CACHE_ENTRIES);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(MAX_SPRITE_CACHE_ENTRIES + 1);
    expect(surface1.width).toBe(0);
    expect(surface1.height).toBe(0);
    expect(surface0.width).toBeGreaterThan(0);
    expect(surface0.height).toBeGreaterThan(0);

    // Re-drawing promoted sk_0 is still a cache hit
    const instancesBeforeRecheck = TrackingOffscreenCanvas.instances.length;
    expect(drawHeldSketchWeapon(typedCtx, 'sk_0', 20, DEFAULT_HAND_RIG, 10.5, 2)).toBe(true);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(instancesBeforeRecheck);
  });

  it('clears cached VRAM surfaces and resets raw displayMode to stylized on store clear, room sync, graphics profile change, and renderer clearEffects', () => {
    const ctx = createTrackingCtx();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;

    const def = makeSketchDef({ id: 'sk_raw_1', kind: 'ranged', attachment: 'scope' });
    syncRoomSketches([def], 'raw');
    expect(getSketchDisplayMode()).toBe('raw');
    expect(drawHeldSketchWeapon(typedCtx, 'sk_raw_1', 20, DEFAULT_HAND_RIG, 0.5, 2)).toBe(true);
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(1);
    const surface1 = TrackingOffscreenCanvas.instances[0]!;
    expect(surface1.width).toBeGreaterThan(0);
    expect(surface1.height).toBeGreaterThan(0);

    // clearSketchRenderStore() resets 'raw' -> 'stylized' (B11) AND frees VRAM (B6)
    clearSketchRenderStore();
    expect(getSketchDisplayMode()).toBe('stylized');
    expect(getSketchDefById('sk_raw_1')).toBeNull();
    expect(getSketchDefForPlatformId('skp_sk_raw_1')).toBeNull();
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(0);
    expect(surface1.width).toBe(0);
    expect(surface1.height).toBe(0);

    // B11: syncRoomSketches(undefined, undefined) resets 'raw' -> 'stylized' and clears cached VRAM
    setSketchDisplayMode('raw');
    registerDefinedSketch(def, 0, 0, 1000);
    expect(drawHeldSketchWeapon(typedCtx, 'sk_raw_1', 20, DEFAULT_HAND_RIG, 0.5, 2)).toBe(true);
    const surface2 = TrackingOffscreenCanvas.instances.at(-1)!;
    expect(surface2.width).toBeGreaterThan(0);

    syncRoomSketches(undefined, undefined);
    expect(getSketchDisplayMode()).toBe('stylized');
    expect(getSketchDefById('sk_raw_1')).toBeNull();
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(0);
    expect(surface2.width).toBe(0);
    expect(surface2.height).toBe(0);

    // syncRoomSketches([], undefined) also clears defs & VRAM
    setSketchDisplayMode('raw');
    registerDefinedSketch(def, 0, 0, 2000);
    expect(drawHeldSketchWeapon(typedCtx, 'sk_raw_1', 20, DEFAULT_HAND_RIG, 0.5, 2)).toBe(true);
    const surface3 = TrackingOffscreenCanvas.instances.at(-1)!;
    syncRoomSketches([], undefined);
    expect(getSketchDisplayMode()).toBe('stylized');
    expect(getSketchDefById('sk_raw_1')).toBeNull();
    expect(surface3.width).toBe(0);
    expect(surface3.height).toBe(0);

    // CanvasArenaRenderer setGraphicsProfile() and clearEffects() flush sketch VRAM via CelSpriteLruCache
    const mockCanvas = {
      width: 1280,
      height: 720,
      clientWidth: 1280,
      clientHeight: 720,
      getContext: vi.fn(() => ctx),
      getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 1280, height: 720 })),
    } as unknown as HTMLCanvasElement;
    const renderer = new CanvasArenaRenderer(mockCanvas);

    registerDefinedSketch(def, 0, 0, 3000);
    expect(drawHeldSketchWeapon(typedCtx, 'sk_raw_1', 20, DEFAULT_HAND_RIG, 0.5, 2)).toBe(true);
    const surface4 = TrackingOffscreenCanvas.instances.at(-1)!;
    expect(surface4.width).toBeGreaterThan(0);
    renderer.setGraphicsProfile(resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'low'));
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(0);
    expect(surface4.width).toBe(0);
    expect(surface4.height).toBe(0);

    expect(drawHeldSketchWeapon(typedCtx, 'sk_raw_1', 20, DEFAULT_HAND_RIG, 0.5, 1)).toBe(true);
    const surface5 = TrackingOffscreenCanvas.instances.at(-1)!;
    expect(surface5.width).toBeGreaterThan(0);
    renderer.clearEffects();
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(0);
    expect(surface5.width).toBe(0);
    expect(surface5.height).toBe(0);
    renderer.dispose();
  });

  it('guards freehand and gamepad wheel overlays on localPlayer ALIVE (B14) and memoizes measureText across steady frames (PM-2)', () => {
    const freehandStrokes = [
      [
        { x: -60, y: 20 },
        { x: 60, y: 20 },
      ],
    ] as const;
    const recognition = recognizeSketchStrokes(freehandStrokes)!;
    const previewStats = synthesizeSketchStats(recognition, false);
    const freehandDraft: ActiveFreehandSketchDraft = {
      mode: 'freehand',
      strokes: freehandStrokes,
      color: '#FDE047',
      accentColor: '#F97316',
      recognition,
      previewStats,
      awaitingSecondStroke: false,
      secondStrokeTimeLeftRatio: 0,
      canAfford: true,
    };

    const wheelDraft: ActiveGamepadWheelDraft = {
      mode: 'wheel',
      selectedIndex: 3,
      kind: 'ranged',
      attachment: 'scope',
      sizeRatio: 0.6,
      angleRad: 0,
      offsetX: 60,
      offsetY: -10,
      color: '#67E8F9',
      accentColor: '#0EA5E9',
      chalkCost: 38,
      peeledFromWall: false,
      canAfford: true,
    };

    // 1) ALIVE renders freehand draft + aura, and steady frames reuse measureText cache (PM-2)
    setActiveSketchDraft(freehandDraft);
    const aliveCtx = createTrackingCtx();
    const alivePlayer = makeTestPlayer({ lifecycle: 'ALIVE' });
    drawSketchWorldOverlays(
      aliveCtx as unknown as CanvasRenderingContext2D,
      alivePlayer,
      1000,
      'en',
    );
    expect(aliveCtx.strokeRect).toHaveBeenCalledTimes(1);
    expect(aliveCtx.fillTexts.length).toBeGreaterThan(0);
    expect(aliveCtx.measureText).toHaveBeenCalledTimes(1);

    for (let f = 0; f < 5; f++) {
      drawSketchWorldOverlays(
        aliveCtx as unknown as CanvasRenderingContext2D,
        alivePlayer,
        1016 + f * 16,
        'en',
      );
    }
    expect(aliveCtx.measureText).toHaveBeenCalledTimes(1);

    // 2) null, FALLING, and ELIMINATED render neither freehand draft nor aura
    for (const nonAlive of [
      null,
      makeTestPlayer({ lifecycle: 'FALLING' }),
      makeTestPlayer({ lifecycle: 'ELIMINATED' }),
    ]) {
      const ctx = createTrackingCtx();
      drawSketchWorldOverlays(ctx as unknown as CanvasRenderingContext2D, nonAlive, 1200, 'en');
      expect(ctx.stroke).not.toHaveBeenCalled();
      expect(ctx.strokeRect).not.toHaveBeenCalled();
      expect(ctx.arc).not.toHaveBeenCalled();
      expect(ctx.fillText).not.toHaveBeenCalled();
    }

    // 3) ALIVE renders gamepad wheel + aura, and steady frames reuse measureText cache
    setActiveSketchDraft(wheelDraft);
    const wheelAliveCtx = createTrackingCtx();
    drawSketchWorldOverlays(
      wheelAliveCtx as unknown as CanvasRenderingContext2D,
      alivePlayer,
      1500,
      'en',
    );
    expect(wheelAliveCtx.arc).toHaveBeenCalled();
    expect(wheelAliveCtx.fillTexts.length).toBeGreaterThan(1);
    expect(wheelAliveCtx.measureText).toHaveBeenCalledTimes(1);

    for (let f = 0; f < 5; f++) {
      drawSketchWorldOverlays(
        wheelAliveCtx as unknown as CanvasRenderingContext2D,
        alivePlayer,
        1516 + f * 16,
        'en',
      );
    }
    expect(wheelAliveCtx.measureText).toHaveBeenCalledTimes(1);

    // 4) null, FALLING, and ELIMINATED render neither gamepad wheel nor aura
    for (const nonAlive of [
      null,
      makeTestPlayer({ lifecycle: 'FALLING' }),
      makeTestPlayer({ lifecycle: 'ELIMINATED' }),
    ]) {
      const ctx = createTrackingCtx();
      drawSketchWorldOverlays(ctx as unknown as CanvasRenderingContext2D, nonAlive, 1700, 'en');
      expect(ctx.stroke).not.toHaveBeenCalled();
      expect(ctx.arc).not.toHaveBeenCalled();
      expect(ctx.fillText).not.toHaveBeenCalled();
    }
  });

  it('clears stale heldSketchId and chalk on LocalFeedbackController scratchOverride when switching from sketched weapon to stage weapon', () => {
    const controller = new LocalFeedbackController();
    const springs = new MascotSpringStore();

    // 1) Local attack with sketched weapon populates scratchOverride.heldSketchId and chalk
    const sketchedPlayer = makeTestPlayer({
      heldItem: 'hammer',
      heldItemUses: 3,
      heldSketchId: 'sk_1',
      chalk: 72,
      actionState: 'idle',
    });
    controller.trigger('attack', 1, '#FDE047');
    const sketchedOverride = controller.step(0.016, sketchedPlayer, springs);
    expect(sketchedOverride).not.toBeNull();
    expect(sketchedOverride?.actionState).toBe('item_use');
    expect(sketchedOverride?.activeWeaponKind).toBe('hammer');
    expect(sketchedOverride?.heldSketchId).toBe('sk_1');
    expect(sketchedOverride?.chalk).toBe(72);

    // 2) Subsequent local attack with a non-sketched stage hammer (optional heldSketchId/chalk omitted)
    // must NOT inherit stale heldSketchId: 'sk_1' or chalk: 72 from the reused scratchOverride
    const stageHammerPlayer = makePlayer({
      id: 'p1',
      name: 'Inker',
      lifecycle: 'ALIVE',
      heldItem: 'hammer',
      heldItemUses: 3,
      actionState: 'idle',
    });
    expect('heldSketchId' in stageHammerPlayer).toBe(false);
    expect('chalk' in stageHammerPlayer).toBe(false);

    controller.trigger('attack', -1, '#FFFFFF');
    const stageOverride = controller.step(0.016, stageHammerPlayer, springs);
    expect(stageOverride).not.toBeNull();
    expect(stageOverride?.actionState).toBe('item_use');
    expect(stageOverride?.activeWeaponKind).toBe('hammer');
    expect(stageOverride?.heldSketchId).toBeUndefined();
    expect(stageOverride?.chalk).toBeUndefined();
  });

  it('Direct coverage: sketchOverlayCache text-width LRU/eviction (>64), wheel tint cache (>32), badge memoization (en/zh-CN), canonical strokes, and 6-sector WHEEL_SECTORS geometry', () => {
    // 1. measureCachedTextWidth: cache hit on same font+text, miss on font change, eviction past 64 entries
    const ctx = createTrackingCtx();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    ctx.font = '900 12px sans-serif';

    for (let i = 0; i < 64; i++) {
      expect(measureCachedTextWidth(typedCtx, `badge_${i}`)).toBe(`badge_${i}`.length * 7);
    }
    expect(ctx.measureText).toHaveBeenCalledTimes(64);

    // Querying cached entry 0 hits cache with 0 new measureText calls
    expect(measureCachedTextWidth(typedCtx, 'badge_0')).toBe('badge_0'.length * 7);
    expect(ctx.measureText).toHaveBeenCalledTimes(64);

    // Inserting 65th entry evicts the oldest entry (badge_0), while keeping badge_1 cached
    expect(measureCachedTextWidth(typedCtx, 'badge_64')).toBe('badge_64'.length * 7);
    expect(ctx.measureText).toHaveBeenCalledTimes(65);
    expect(measureCachedTextWidth(typedCtx, 'badge_1')).toBe('badge_1'.length * 7);
    expect(ctx.measureText).toHaveBeenCalledTimes(65);
    expect(measureCachedTextWidth(typedCtx, 'badge_0')).toBe('badge_0'.length * 7);
    expect(ctx.measureText).toHaveBeenCalledTimes(66);

    // Changing ctx.font creates a distinct cache key and triggers re-measure
    ctx.font = '700 10px sans-serif';
    expect(measureCachedTextWidth(typedCtx, 'badge_1')).toBe('badge_1'.length * 7);
    expect(ctx.measureText).toHaveBeenCalledTimes(67);

    // 2. getWheelTintColor: >32 distinct entries triggers cache clear cleanly and preserves 40 alpha suffix
    expect(getWheelTintColor('#67E8F9')).toBe('#67E8F940');
    expect(getWheelTintColor('#67E8F9')).toBe('#67E8F940');
    for (let i = 0; i < 40; i++) {
      const hex = `#${i.toString(16).padStart(6, '0')}`;
      expect(getWheelTintColor(hex)).toBe(`${hex}40`);
    }
    // Re-querying earlier entry after >32 clear still computes accurately
    expect(getWheelTintColor('#67E8F9')).toBe('#67E8F940');

    // 3. getFreehandBadgeText & getWheelBadgeText: en vs zh-CN, wall peel, attachment, low ink, memo hit vs miss
    const enFreehand = getFreehandBadgeText('ranged', 'scope', 35, true, true, 'en');
    expect(enFreehand).toBe(
      `${SKETCH_KIND_LABELS.ranged.en} · ${SKETCH_ATTACHMENT_LABELS.scope.en} · 35 -25%`,
    );
    expect(getFreehandBadgeText('ranged', 'scope', 35, true, true, 'en')).toBe(enFreehand);

    const zhFreehand = getFreehandBadgeText('ranged', 'scope', 35, true, true, 'zh-CN');
    expect(zhFreehand).toBe(
      `${SKETCH_KIND_LABELS.ranged['zh-CN']} · ${SKETCH_ATTACHMENT_LABELS.scope['zh-CN']} · 35 -25%`,
    );
    expect(zhFreehand).not.toBe(enFreehand);

    expect(getFreehandBadgeText('platform', 'none', 24, false, true, 'en')).toBe(
      `${SKETCH_KIND_LABELS.platform.en} · 24`,
    );
    expect(getFreehandBadgeText('platform', 'none', 24, false, false, 'en')).toBe('LOW INK (24)');
    expect(getFreehandBadgeText('platform', 'none', 24, false, false, 'zh-CN')).toBe(
      '灵墨不足 (24)',
    );

    const enWheel = getWheelBadgeText('melee', 'heavy_head', 32, 'en');
    expect(enWheel).toBe(
      `${SKETCH_KIND_LABELS.melee.en} · ${SKETCH_ATTACHMENT_LABELS.heavy_head.en} · 32`,
    );
    expect(getWheelBadgeText('melee', 'heavy_head', 32, 'en')).toBe(enWheel);

    const zhWheel = getWheelBadgeText('melee', 'heavy_head', 32, 'zh-CN');
    expect(zhWheel).toBe(
      `${SKETCH_KIND_LABELS.melee['zh-CN']} · ${SKETCH_ATTACHMENT_LABELS.heavy_head['zh-CN']} · 32`,
    );
    expect(getWheelBadgeText('wall', 'none', 20, 'en')).toBe(`${SKETCH_KIND_LABELS.wall.en} · 20`);

    // 4. getCachedCanonicalStrokes: reference stability on cache hit & distinct per (kind, attachment)
    const strokesA = getCachedCanonicalStrokes('ranged', 'scope');
    const strokesB = getCachedCanonicalStrokes('ranged', 'scope');
    const strokesC = getCachedCanonicalStrokes('ranged', 'none');
    expect(strokesB).toBe(strokesA);
    expect(strokesC).not.toBe(strokesA);

    // 5. WHEEL_SECTORS: 6 contiguous 60° sectors centered at top (-π/2) with exact edge/label radii
    expect(WHEEL_SECTORS).toHaveLength(SKETCH_KINDS.length);
    expect(WHEEL_SECTORS).toHaveLength(6);
    const expectedStep = (Math.PI * 2) / 6;
    const expectedLabelRadius = WHEEL_RADIUS * 0.62;
    for (let i = 0; i < WHEEL_SECTORS.length; i++) {
      const sector = WHEEL_SECTORS[i]!;
      expect(sector.endA - sector.startA).toBeCloseTo(expectedStep, 6);
      expect(Math.hypot(sector.edgeX, sector.edgeY)).toBeCloseTo(WHEEL_RADIUS, 6);
      expect(Math.hypot(sector.labelX, sector.labelY)).toBeCloseTo(expectedLabelRadius, 6);
      if (i + 1 < WHEEL_SECTORS.length) {
        expect(sector.endA).toBeCloseTo(WHEEL_SECTORS[i + 1]!.startA, 6);
      }
    }
    const sector0Mid = (WHEEL_SECTORS[0]!.startA + WHEEL_SECTORS[0]!.endA) * 0.5;
    expect(sector0Mid).toBeCloseTo(-Math.PI * 0.5, 6);
  });
});
