import { buildCanonicalSketchStrokes } from '@monkeys-law/shared';
import type { PackedPlatform, PackedProp, SketchVectorDef } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { resolveMapTheme } from '../render/arenaTheme.js';
import { ArenaAssetCache, arenaAssets } from '../render/arenaAssets.js';
import { createLoadedImageRecord, resolveReadyImage } from '../render/assetLoadHelpers.js';
import {
  clearBeltMidWallCache,
  getOrBakeBeltMidWallPair,
} from '../render/arena/beltBiomeMidWalls.js';
import { resolveBeltBiome } from '../render/arena/beltBiomePalettes.js';
import {
  clearBeltSkyVistaCache,
  getOrBakeBeltSkyVista,
} from '../render/arena/beltBiomeSkyCache.js';
import {
  MAX_FEATHERED_PARALLAX_CACHE,
  clearFeatheredParallaxCache,
  drawStageMidgroundParallax,
  getFeatheredParallaxCacheSize,
} from '../render/arena/beltScrollBackdrop.js';
import {
  clearBeltScrollRoadCache,
  getOrBakeRoadTileSurface,
} from '../render/arena/beltScrollRoadCache.js';
import { CanvasRectCache } from '../render/arena/canvasRectCache.js';
import { installCanvasRoundRectPolyfill, roundRectPolyfill } from '../render/canvasPolyfills.js';
import {
  CelSpriteLruCache,
  clearAllEntitySpriteCaches,
  quantizeEntityRasterScale,
} from '../render/celSpriteCacheUtils.js';
import { detectHardwareQualityTier, isMobileGraphicsDevice } from '../render/graphicsSettings.js';
import {
  HIT_FLASH_SCRATCH_SIZE,
  clearHitFlashScratch,
  drawExactSilhouetteHitFlash,
} from '../render/mascot/hitFlashScratch.js';
import {
  drawOrCachePveLootSprite,
  getPveLootSpriteCacheSize,
} from '../render/mascot/pveLootSpriteCache.js';
import {
  drawOrCacheDynamicPlatformSprite,
  drawOrCacheStaticPlatformSprite,
  getDynamicPlatformCacheSize,
  getStaticPlatformCacheSize,
  quantizePlatformRasterScale,
} from '../render/props/platformSpriteCache.js';
import { drawOrCachePropSprite, getPropSpriteCacheSize } from '../render/props/propSpriteCache.js';
import {
  clearSketchSpriteCache,
  drawHeldSketchWeapon,
  drawInkSketchPlatform,
  getSketchSpriteCacheSize,
} from '../render/sketch/sketchSpriteCache.js';
import { clearSketchRenderStore, registerDefinedSketch } from '../render/sketch/sketchStore.js';
import {
  BACKGROUND_PURGE_DELAY_MS,
  DESKTOP_MAX_OFFSCREEN_PIXEL_H,
  DESKTOP_MAX_OFFSCREEN_PIXEL_W,
  DESKTOP_VRAM_BUDGET_BYTES,
  MOBILE_MAX_OFFSCREEN_PIXEL_H,
  MOBILE_MAX_OFFSCREEN_PIXEL_W,
  MOBILE_VRAM_BUDGET_BYTES,
  beginVramFrame,
  endVramFrame,
  getVramLedgerStats,
  installBackgroundVramPurge,
  isMobileVramEnvironment,
  purgeAllVramCaches,
  registerVramSurface,
  resolveMaxOffscreenPixels,
  resolveVramBudgetBytes,
  touchVramSurface,
  type VisibilityDocumentLike,
} from '../render/vramBudget.js';
import {
  drawOrCacheWeaponSprite,
  getWeaponSpriteCacheSize,
} from '../render/weapons/weaponSpriteCache.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function createRichMockCtx(scale = 2) {
  const grad = { addColorStop: vi.fn() };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    clearRect: vi.fn(),
    getTransform: vi.fn(() => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 })),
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
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    setLineDash: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
  };
  return ctx;
}

class TrackingOffscreenCanvas {
  static instances: TrackingOffscreenCanvas[] = [];
  width: number;
  height: number;
  readonly ctx = createRichMockCtx(1);

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    TrackingOffscreenCanvas.instances.push(this);
  }

  getContext() {
    return this.ctx;
  }
}

function stubMobileDevice(
  opts: {
    maxTouchPoints?: number;
    width?: number;
    height?: number;
    coarse?: boolean;
    userAgent?: string;
    webglRenderer?: string;
  } = {},
) {
  const maxTouchPoints = opts.maxTouchPoints ?? 5;
  const width = opts.width ?? 390;
  const height = opts.height ?? 844;
  const coarse = opts.coarse ?? true;
  vi.stubGlobal('navigator', {
    maxTouchPoints,
    userAgent: opts.userAgent ?? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });
  vi.stubGlobal('window', {
    innerWidth: width,
    innerHeight: height,
    matchMedia: vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' ? coarse : false,
    })),
  });
  if (opts.webglRenderer !== undefined) {
    const rendererStr = opts.webglRenderer;
    const fakeGl = {
      RENDERER: 0x1f01,
      getExtension: vi.fn((name: string) =>
        name === 'WEBGL_debug_renderer_info'
          ? { UNMASKED_RENDERER_WEBGL: 0x9246 }
          : name === 'WEBGL_lose_context'
            ? { loseContext: vi.fn() }
            : null,
      ),
      getParameter: vi.fn(() => rendererStr),
    };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => ({
        getContext: vi.fn(() => fakeGl),
      })),
    });
  } else {
    vi.stubGlobal('document', undefined);
  }
}

function createFakeVisibilityDoc() {
  const listeners = new Map<string, Set<() => void>>();
  let hidden = false;
  const doc: VisibilityDocumentLike & {
    setHidden: (next: boolean) => void;
    listenerCount: (type: string) => number;
  } = {
    get hidden() {
      return hidden;
    },
    addEventListener(type, fn) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    setHidden(next: boolean) {
      hidden = next;
      const set = listeners.get('visibilitychange');
      if (!set) return;
      for (const fn of set) {
        fn();
      }
    },
    listenerCount(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
  };
  return doc;
}

describe('Per-context VRAM budget, mobile 1024x512 clamp, safe teardown, parallax LRU-2 & roundRect polyfill', () => {
  afterEach(() => {
    clearAllEntitySpriteCaches();
    clearFeatheredParallaxCache();
    clearSketchRenderStore();
    clearHitFlashScratch();
    purgeAllVramCaches(true);
    TrackingOffscreenCanvas.instances = [];
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('unifies mobile vs desktop VRAM classification with graphicsHardware.ts across Windows touch laptops, iPad Pro More Space, Android tablets, and macOS Safari', () => {
    // Headless Node default -> desktop
    expect(isMobileVramEnvironment()).toBe(false);
    expect(resolveVramBudgetBytes()).toBe(DESKTOP_VRAM_BUDGET_BYTES);
    expect(resolveMaxOffscreenPixels()).toEqual({
      maxWidth: DESKTOP_MAX_OFFSCREEN_PIXEL_W,
      maxHeight: DESKTOP_MAX_OFFSCREEN_PIXEL_H,
    });

    // Mobile phone (coarse pointer + touch) -> 40 MB / 1024x512
    stubMobileDevice({ maxTouchPoints: 5, width: 390, height: 844, coarse: true });
    expect(isMobileVramEnvironment()).toBe(true);
    expect(isMobileVramEnvironment()).toBe(isMobileGraphicsDevice());
    expect(resolveVramBudgetBytes()).toBe(MOBILE_VRAM_BUDGET_BYTES);
    expect(resolveMaxOffscreenPixels()).toEqual({
      maxWidth: MOBILE_MAX_OFFSCREEN_PIXEL_W,
      maxHeight: MOBILE_MAX_OFFSCREEN_PIXEL_H,
    });

    // Finding 1A: Windows touch laptops at 1280x720 (150% DPI), 1366x768, and 960x1040 split-screen
    // MUST stay desktop (128MB / 2048x1024 / maxStageCache=2) in agreement with graphicsHardware.ts
    for (const [w, h] of [
      [1280, 720],
      [1366, 768],
      [960, 1040],
      [1920, 1080],
    ] as const) {
      stubMobileDevice({
        maxTouchPoints: 10,
        width: w,
        height: h,
        coarse: false,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
        webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)',
      });
      expect(isMobileGraphicsDevice()).toBe(false);
      expect(isMobileVramEnvironment()).toBe(false);
      expect(resolveVramBudgetBytes()).toBe(DESKTOP_VRAM_BUDGET_BYTES);
      expect(resolveMaxOffscreenPixels()).toEqual({
        maxWidth: DESKTOP_MAX_OFFSCREEN_PIXEL_W,
        maxHeight: DESKTOP_MAX_OFFSCREEN_PIXEL_H,
      });
      expect(new ArenaAssetCache().getMaxStageCache()).toBe(2);
    }

    // Finding 1B: iPad Pro w/ Magic Keyboard in More Space (1590x1192, fine pointer, Macintosh UA, Apple GPU)
    // MUST classify as mobile (40MB / 1024x512 / maxStageCache=1) in agreement with graphicsHardware.ts
    stubMobileDevice({
      maxTouchPoints: 5,
      width: 1590,
      height: 1192,
      coarse: false,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      webglRenderer: 'Apple GPU',
    });
    expect(isMobileGraphicsDevice()).toBe(true);
    expect(isMobileVramEnvironment()).toBe(true);
    expect(resolveVramBudgetBytes()).toBe(MOBILE_VRAM_BUDGET_BYTES);
    expect(resolveMaxOffscreenPixels()).toEqual({
      maxWidth: MOBILE_MAX_OFFSCREEN_PIXEL_W,
      maxHeight: MOBILE_MAX_OFFSCREEN_PIXEL_H,
    });
    expect(new ArenaAssetCache().getMaxStageCache()).toBe(1);

    // Finding 1B: Large Android tablet (1480x924, fine pointer/mouse, Adreno/Mali GPU) -> mobile
    stubMobileDevice({
      maxTouchPoints: 10,
      width: 1480,
      height: 924,
      coarse: false,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0.0.0',
      webglRenderer: 'Adreno (TM) 740',
    });
    expect(isMobileGraphicsDevice()).toBe(true);
    expect(isMobileVramEnvironment()).toBe(true);
    expect(resolveVramBudgetBytes()).toBe(MOBILE_VRAM_BUDGET_BYTES);
    expect(new ArenaAssetCache().getMaxStageCache()).toBe(1);

    // M1-M4 macOS desktop Safari ("Apple GPU", maxTouchPoints=0) -> stays desktop 'high' + 128 MB
    const macSample = {
      hardwareConcurrency: 12,
      deviceMemory: 16,
      devicePixelRatio: 2,
      maxTouchPoints: 0,
      coarsePointer: false,
      viewportWidth: 1512,
      viewportHeight: 982,
      webglRenderer: 'Apple GPU',
    };
    expect(detectHardwareQualityTier(macSample)).toBe('high');
    expect(isMobileVramEnvironment(macSample)).toBe(false);
    expect(resolveVramBudgetBytes(macSample)).toBe(DESKTOP_VRAM_BUDGET_BYTES);

    // Desktop narrow window (maxTouchPoints === 0) -> stays desktop 128 MB
    stubMobileDevice({ maxTouchPoints: 0, width: 390, height: 844, coarse: true });
    expect(isMobileVramEnvironment()).toBe(false);
  });

  it('reclaims over-budget VRAM on frame close across 100% cache-hit frames (2A), advances frames inside CanvasArenaRenderer.render (2B), and protects CelSpriteLruCache entries mid-frame (2C)', async () => {
    stubMobileDevice();
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const MB = 1024 * 1024;
    const makeSurface = (w = 512, h = 512) =>
      ({ width: w, height: h }) as unknown as CanvasImageSource;

    // Finding 2A (microtask & endVramFrame): Frame 1 allocates 48MB (> 40MB mobile cap);
    // Frame 2 renders 100% from cache (only touchVramSurface on s2 & s3, ZERO registerVramSurface calls);
    // closing Frame 2 immediately evicts off-screen s1 down to 32MB <= 40MB!
    const ctx2A = createRichMockCtx(1);
    const s1 = makeSurface();
    const s2 = makeSurface();
    const s3 = makeSurface();
    const onEvictS1 = vi.fn();
    const onEvictS2 = vi.fn();
    const onEvictS3 = vi.fn();

    registerVramSurface(ctx2A, { id: 's1', surface: s1, bytes: 16 * MB, onEvict: onEvictS1 });
    registerVramSurface(ctx2A, { id: 's2', surface: s2, bytes: 16 * MB, onEvict: onEvictS2 });
    registerVramSurface(ctx2A, { id: 's3', surface: s3, bytes: 16 * MB, onEvict: onEvictS3 });
    expect(getVramLedgerStats(ctx2A).totalBytes).toBe(48 * MB);
    expect(onEvictS1).not.toHaveBeenCalled();

    // Microtask closes Frame 1 (active Frame-1 working set stays intact for Frame 2)
    await Promise.resolve();
    expect(onEvictS1).not.toHaveBeenCalled();

    // Frame 2: 100% cache hits on s2 & s3 only (s1 scrolled off-screen; zero registerVramSurface)
    expect(touchVramSurface(ctx2A, 's2')).toBe(true);
    expect(touchVramSurface(ctx2A, 's3')).toBe(true);
    // Closing Frame 2 via microtask immediately reclaims stale s1!
    await Promise.resolve();
    expect(onEvictS1).toHaveBeenCalledTimes(1);
    expect((s1 as unknown as { width: number; height: number }).width).toBe(0);
    expect((s1 as unknown as { width: number; height: number }).height).toBe(0);
    expect(onEvictS2).not.toHaveBeenCalled();
    expect(onEvictS3).not.toHaveBeenCalled();
    expect(getVramLedgerStats(ctx2A).totalBytes).toBe(32 * MB);

    // Finding 2B: Synchronous multi-frame CanvasArenaRenderer.render() advances frameSeq each call
    // and reclaims stale prior-frame over-budget entries without needing microtasks between renders.
    const renderCtx = createRichMockCtx(1);
    const canvas = {
      width: 844,
      height: 390,
      clientWidth: 844,
      clientHeight: 390,
      getContext: vi.fn(() => renderCtx),
      getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 844, height: 390 })),
    } as unknown as HTMLCanvasElement;
    const renderer = new CanvasArenaRenderer(canvas);
    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1', x: 0, y: 0 })]);

    const staleSurface = makeSurface();
    const onEvictStale = vi.fn();
    registerVramSurface(renderCtx, {
      id: 'stale:giant',
      surface: staleSurface,
      bytes: 45 * MB,
      onEvict: onEvictStale,
    });
    const frameBefore = getVramLedgerStats(renderCtx).currentFrame;

    // Two synchronous renders in the SAME JS turn advance frameSeq twice and reclaim staleSurface
    renderer.render(snap, 1000, 1 / 60, 'p1');
    const frameAfter1 = getVramLedgerStats(renderCtx).currentFrame;
    renderer.render(snap, 1016, 1 / 60, 'p1');
    const frameAfter2 = getVramLedgerStats(renderCtx).currentFrame;

    expect(frameAfter1).toBeGreaterThan(frameBefore);
    expect(frameAfter2).toBeGreaterThan(frameAfter1);
    expect(onEvictStale).toHaveBeenCalledTimes(1);
    expect((staleSurface as unknown as { width: number; height: number }).width).toBe(0);
    expect((staleSurface as unknown as { width: number; height: number }).height).toBe(0);
    const roomArt = makeSurface();
    const onRoomArtEvicted = vi.fn();
    const onPinnedEvicted = vi.fn();
    registerVramSurface(renderCtx, {
      id: 'room-art',
      surface: roomArt,
      bytes: 1024,
      onEvict: onRoomArtEvicted,
    });
    registerVramSurface(renderCtx, {
      id: 'pinned-art',
      surface: makeSurface(),
      bytes: 1024,
      pinned: true,
      onEvict: onPinnedEvicted,
    });
    renderer.clearEffects();
    expect(onRoomArtEvicted).toHaveBeenCalledOnce();
    expect(onPinnedEvicted).not.toHaveBeenCalled();
    expect(getVramLedgerStats(renderCtx).entryCount).toBe(1);
    renderer.dispose();

    // Finding 2C: CelSpriteLruCache.evictLru protects same-frame entries during an active render
    // pass and trims cleanly on frame close.
    const ctx2C = createRichMockCtx(1) as unknown as CanvasRenderingContext2D;
    const lruCache = new CelSpriteLruCache(4, 'same-frame-test');
    const spec = { width: 64, height: 64, originX: 32, originY: 32, rasterScale: 1 };

    beginVramFrame(ctx2C);
    const startIdx = TrackingOffscreenCanvas.instances.length;
    for (let i = 0; i < 4; i++) {
      expect(lruCache.drawOrBake(ctx2C, `k${i}`, spec, vi.fn())).toBe(true);
    }
    const k0Surface = TrackingOffscreenCanvas.instances[startIdx]!;
    expect(k0Surface.width).toBe(64);
    expect(lruCache.size(ctx2C)).toBe(4);

    // Baking a 5th entry in the SAME active render pass MUST NOT zero k0 mid-frame
    expect(lruCache.drawOrBake(ctx2C, 'k4', spec, vi.fn())).toBe(true);
    expect(k0Surface.width).toBe(64);
    expect(k0Surface.height).toBe(64);
    expect(lruCache.size(ctx2C)).toBe(5);

    // Closing the frame trims cleanly back to maxEntries (4) and zeroes evicted k0
    endVramFrame(ctx2C);
    expect(lruCache.size(ctx2C)).toBe(4);
    expect(k0Surface.width).toBe(0);
    expect(k0Surface.height).toBe(0);

    // On a subsequent frame, a prior-frame entry (k1) IS evicted immediately on overflow
    const k1Surface = TrackingOffscreenCanvas.instances[startIdx + 1]!;
    expect(k1Surface.width).toBe(64);
    beginVramFrame(ctx2C);
    expect(lruCache.drawOrBake(ctx2C, 'k5', spec, vi.fn())).toBe(true);
    expect(lruCache.size(ctx2C)).toBe(4);
    expect(k1Surface.width).toBe(0);
    expect(k1Surface.height).toBe(0);
    endVramFrame(ctx2C);
    lruCache.clear(ctx2C);
  });

  it('enforces per-ctx 40MB mobile / 128MB desktop eviction with width=0 zeroing, context isolation, global fallback, and same-frame guard', () => {
    stubMobileDevice();
    const ctxA = createRichMockCtx(1);
    const ctxB = createRichMockCtx(1);

    const makeSurface = (w = 1024, h = 512) =>
      ({ width: w, height: h }) as unknown as CanvasImageSource;
    const MB = 1024 * 1024;

    // Frame 1 on ctxA: allocate 25MB + 25MB = 50MB (> 40MB).
    // Same-frame guard MUST prevent mid-frame eviction of s1 before drawImage finishes.
    beginVramFrame(ctxA);
    const s1 = makeSurface();
    const s2 = makeSurface();
    const onEvict1 = vi.fn();
    const onEvict2 = vi.fn();
    registerVramSurface(ctxA, { id: 'a1', surface: s1, bytes: 25 * MB, onEvict: onEvict1 });
    registerVramSurface(ctxA, { id: 'a2', surface: s2, bytes: 25 * MB, onEvict: onEvict2 });
    expect(onEvict1).not.toHaveBeenCalled();
    expect((s1 as unknown as { width: number }).width).toBe(1024);
    expect(getVramLedgerStats(ctxA).totalBytes).toBe(50 * MB);

    // Register 30MB on isolated ctxB -> does not affect ctxA
    beginVramFrame(ctxB);
    const sb = makeSurface();
    const onEvictB = vi.fn();
    registerVramSurface(ctxB, { id: 'b1', surface: sb, bytes: 30 * MB, onEvict: onEvictB });
    expect(getVramLedgerStats(ctxB).totalBytes).toBe(30 * MB);

    // Frame 2 on ctxA: touch s1 (promotes it to frame 2), then allocate s3 (20MB) -> evicts s2 (frame 1), keeps s1!
    beginVramFrame(ctxA);
    expect(touchVramSurface(ctxA, 'a1')).toBe(true);
    const s3 = makeSurface();
    const onEvict3 = vi.fn();
    registerVramSurface(ctxA, { id: 'a3', surface: s3, bytes: 20 * MB, onEvict: onEvict3 });
    expect(onEvict2).toHaveBeenCalledTimes(1);
    expect((s2 as unknown as { width: number; height: number }).width).toBe(0);
    expect((s2 as unknown as { width: number; height: number }).height).toBe(0);
    // s1 was touched in frame 2 so same-frame guard keeps s1 + s3 alive (45MB) and ctxB untouched
    expect(onEvict1).not.toHaveBeenCalled();
    expect((s1 as unknown as { width: number }).width).toBe(1024);
    expect(onEvictB).not.toHaveBeenCalled();

    // Frame 3 on ctxA: allocate 10MB -> evicts s1 (oldest from frame 2) so total drops <= 40MB (20 + 10 = 30MB)
    beginVramFrame(ctxA);
    const s4 = makeSurface();
    registerVramSurface(ctxA, { id: 'a4', surface: s4, bytes: 10 * MB, onEvict: vi.fn() });
    expect(onEvict1).toHaveBeenCalledTimes(1);
    expect((s1 as unknown as { width: number; height: number }).width).toBe(0);
    expect((s1 as unknown as { width: number; height: number }).height).toBe(0);
    expect(getVramLedgerStats(ctxA).totalBytes).toBe(30 * MB);

    // Global fallback ledger (no ctx) also enforces mobile 40MB cap across frames
    beginVramFrame(undefined);
    const g1 = makeSurface();
    const onEvictG1 = vi.fn();
    registerVramSurface(undefined, { id: 'g1', surface: g1, bytes: 30 * MB, onEvict: onEvictG1 });
    beginVramFrame(undefined);
    const g2 = makeSurface();
    registerVramSurface(undefined, { id: 'g2', surface: g2, bytes: 20 * MB, onEvict: vi.fn() });
    expect(onEvictG1).toHaveBeenCalledTimes(1);
    expect((g1 as unknown as { width: number }).width).toBe(0);
    expect(getVramLedgerStats(undefined).totalBytes).toBe(20 * MB);

    // Desktop 128MB cap holds 100MB across frames without eviction, evicts at 140MB
    vi.unstubAllGlobals();
    const ctxD = createRichMockCtx(1);
    beginVramFrame(ctxD);
    const d1 = makeSurface(2048, 1024);
    const onEvictD1 = vi.fn();
    registerVramSurface(ctxD, { id: 'd1', surface: d1, bytes: 70 * MB, onEvict: onEvictD1 });
    beginVramFrame(ctxD);
    const d2 = makeSurface(2048, 1024);
    registerVramSurface(ctxD, { id: 'd2', surface: d2, bytes: 30 * MB, onEvict: vi.fn() });
    expect(onEvictD1).not.toHaveBeenCalled();
    expect(getVramLedgerStats(ctxD).totalBytes).toBe(100 * MB);

    beginVramFrame(ctxD);
    const d3 = makeSurface(2048, 1024);
    registerVramSurface(ctxD, { id: 'd3', surface: d3, bytes: 40 * MB, onEvict: vi.fn() });
    expect(onEvictD1).toHaveBeenCalledTimes(1);
    expect((d1 as unknown as { width: number }).width).toBe(0);
    expect(getVramLedgerStats(ctxD).totalBytes).toBe(70 * MB);
  });

  it('clamps all 6 CelSpriteLruCaches and 3 belt caches to 1024x512 on mobile vs 2048x1024 on desktop and wires sketch quantizeEntityRasterScale', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);

    // Quantizer checks: desktop 2048x1024 allows 2x for 900x400, mobile 1024x512 drops to 1x
    expect(quantizeEntityRasterScale(2, 900, 400, 2)).toBe(2);
    expect(quantizePlatformRasterScale(2.5, 900, 400, 2)).toBe(2);

    stubMobileDevice();
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    expect(quantizeEntityRasterScale(2, 900, 400, 2)).toBe(1);
    expect(quantizePlatformRasterScale(2.5, 900, 400, 2)).toBe(1);

    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('crownhold_keep');
    const biome = resolveBeltBiome('keep', 'keep');

    // 1) Static platform oversized (1400x300) -> hard clamped <= 1024x512 on mobile
    const giantPlatform: PackedPlatform = {
      id: 'giant',
      x: 0,
      y: 0,
      w: 1400,
      h: 300,
      kind: 'solid',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
      material: 'stone',
    };
    expect(
      drawOrCacheStaticPlatformSprite(typedCtx, giantPlatform, 'stone', theme, vi.fn(), 2, {
        maxScale: 2,
      }),
    ).toBe(true);
    expect(getStaticPlatformCacheSize(typedCtx)).toBe(1);

    // 2) Dynamic platform oversized (1400x400) -> clamped <= 1024x512
    expect(
      drawOrCacheDynamicPlatformSprite(typedCtx, 'dyn:giant', 1400, 400, 700, 200, vi.fn(), 2, 2),
    ).toBe(true);
    expect(getDynamicPlatformCacheSize(typedCtx)).toBe(1);

    // 3) Prop, 4) Weapon, 5) PvE Loot
    const prop: PackedProp = {
      id: 'crate1',
      kind: 'crate',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      w: 64,
      h: 64,
      hp: 30,
      maxHp: 30,
      state: 'intact',
    };
    expect(
      drawOrCachePropSprite(typedCtx, prop, { themeId: 'keep', damageBucket: 0 }, vi.fn()),
    ).toBe(true);
    expect(getPropSpriteCacheSize(typedCtx)).toBe(1);

    expect(drawOrCacheWeaponSprite(typedCtx, 'hammer', 'held', 24, vi.fn(), 2, 2)).toBe(true);
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(1);

    expect(drawOrCachePveLootSprite(typedCtx, 'gold_coin', 16, vi.fn(), 2, 2)).toBe(true);
    expect(getPveLootSpriteCacheSize(typedCtx)).toBe(1);

    // 6) Sketch sprite cache: oversized ink platform clamped <= 1024x512 + quantizes to ctx scale
    const sketchDef: SketchVectorDef = {
      id: 'sk_huge',
      ownerId: 'p1',
      kind: 'platform',
      attachment: 'none',
      weaponKind: null,
      color: '#FDE047',
      accentColor: '#F97316',
      sizeRatio: 0.5,
      aspectRatio: 4,
      peeledFromWall: false,
      strokes: buildCanonicalSketchStrokes('platform', 'none'),
    };
    registerDefinedSketch(sketchDef, 0, 0, 1000);
    drawInkSketchPlatform(
      typedCtx,
      { ...giantPlatform, id: 'skp_sk_huge', w: 1200, h: 80, styleTag: 'ink_platform' },
      1.0,
      2,
    );
    expect(getSketchSpriteCacheSize(typedCtx)).toBe(1);

    // Also verify sketch respects 1x ctx transform (no 2x oversampling when ctx transform is 1x)
    const ctx1x = createRichMockCtx(1) as unknown as CanvasRenderingContext2D;
    const before1x = TrackingOffscreenCanvas.instances.length;
    expect(
      drawHeldSketchWeapon(
        ctx1x,
        'sk_huge',
        20,
        {
          back: { x: 0, y: 0, angle: 0, scale: 1, style: 'grip' },
          front: { x: 0, y: 0, angle: 0, scale: 1, style: 'grip' },
          weaponAnchorX: 0,
          weaponAnchorY: 0,
          weaponAngle: 0,
          weaponSwingActive: false,
          weaponSwingFade: 0,
        },
        1.0,
        2,
      ),
    ).toBe(true);
    const sketch1xSurface = TrackingOffscreenCanvas.instances[before1x]!;
    expect(sketch1xSurface.ctx.scale).not.toHaveBeenCalled();

    // 7-9) Belt sky, road, midwall all clamped <= 1024x512 on mobile and tracked in vramBudget
    expect(getOrBakeBeltSkyVista(typedCtx, biome, 1600, 600, 2)).not.toBeNull();
    expect(getOrBakeRoadTileSurface(typedCtx, theme, 420, 'keep', 280, 2)).not.toBeNull();
    expect(getOrBakeBeltMidWallPair(typedCtx, biome, 2)).not.toBeNull();

    // Every single mobile surface created across all 9 caches MUST obey <= 1024x512
    expect(TrackingOffscreenCanvas.instances.length).toBeGreaterThanOrEqual(11);
    for (const surface of TrackingOffscreenCanvas.instances) {
      expect(surface.width).toBeLessThanOrEqual(MOBILE_MAX_OFFSCREEN_PIXEL_W);
      expect(surface.height).toBeLessThanOrEqual(MOBILE_MAX_OFFSCREEN_PIXEL_H);
    }

    // VRAM ledger tracks all entries for typedCtx
    expect(getVramLedgerStats(typedCtx).entryCount).toBe(9);
    expect(getVramLedgerStats(typedCtx).totalBytes).toBeGreaterThan(0);

    // Cleanup via clearers zeroes VRAM ledger to 0
    clearAllEntitySpriteCaches(typedCtx);
    clearBeltSkyVistaCache(typedCtx);
    clearBeltMidWallCache(typedCtx);
    clearBeltScrollRoadCache(typedCtx);
    clearSketchSpriteCache(ctx1x);
    expect(getVramLedgerStats(typedCtx).entryCount).toBe(0);
    expect(getVramLedgerStats(typedCtx).totalBytes).toBe(0);
  });

  it('safely detaches HTMLImageElement after ImageBitmap decode without assigning img.src="" (rec.failed stays false) and caps mobile maxStageCache=1', async () => {
    const removeAttributeCalls: string[] = [];
    const srcAssignments: string[] = [];
    class DomLikeImage {
      private currentSrc = '';
      decoding = '';
      crossOrigin = '';
      naturalWidth = 1920;
      naturalHeight = 1080;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      get src(): string {
        return this.currentSrc;
      }

      set src(val: string) {
        srcAssignments.push(val);
        this.currentSrc = val;
        // Simulate real browser behavior where assigning img.src = '' fires onerror
        if (val === '') {
          this.onerror?.();
        }
      }

      removeAttribute(attr: string): void {
        removeAttributeCalls.push(attr);
        if (attr === 'src') {
          this.currentSrc = '';
        }
      }
    }

    const fakeBmp = { width: 1920, height: 1080, close: vi.fn() };
    vi.stubGlobal('Image', DomLikeImage);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => fakeBmp),
    );

    const rec = createLoadedImageRecord('/art/stages/stage-keep.webp')!;
    expect(rec).not.toBeNull();
    const rawImg = rec.img as unknown as DomLikeImage;
    expect(rawImg).not.toBeNull();

    rawImg.onload?.();
    await Promise.resolve();
    await Promise.resolve();

    // Never assigned src = ''; detached via onload/onerror null + removeAttribute('src') + rec.img = null
    expect(srcAssignments).toEqual(['/art/stages/stage-keep.webp']);
    expect(removeAttributeCalls).toContain('src');
    expect(rawImg.onload).toBeNull();
    expect(rawImg.onerror).toBeNull();
    expect(rec.img).toBeNull();
    expect(rec.bitmap).toBe(fakeBmp);
    expect(rec.failed).toBe(false);
    expect(resolveReadyImage(rec)).toBe(fakeBmp);

    // Mobile maxStageCache defaults to 1 (vs desktop 2)
    const desktopCache = new ArenaAssetCache();
    expect(desktopCache.getMaxStageCache()).toBe(2);

    stubMobileDevice();
    vi.stubGlobal('Image', DomLikeImage);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 1920, height: 1080, close: vi.fn() })),
    );
    const mobileCache = new ArenaAssetCache();
    expect(mobileCache.getMaxStageCache()).toBe(1);
    mobileCache.getStageImage('crownhold_keep');
    expect(mobileCache.getCachedStageCount()).toBe(1);
    mobileCache.getStageImage('magma_foundry');
    expect(mobileCache.getCachedStageCount()).toBe(1);
    mobileCache.dispose();
  });

  it('purges non-pinned offscreen caches & hitFlashScratch after >=15s hidden via visibilitychange with clean listener teardown', () => {
    vi.useFakeTimers();
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const doc = createFakeVisibilityDoc();
    let now = 1_000;

    const ctx = createRichMockCtx(1);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('crownhold_keep');
    const biome = resolveBeltBiome('keep', 'keep');

    // Populate entity cache, belt cache, pinned surface, and hitFlashScratch
    expect(drawOrCacheWeaponSprite(typedCtx, 'katana', 'icon', 20, vi.fn(), 1, 1)).toBe(true);
    expect(getOrBakeBeltSkyVista(typedCtx, biome, 640, 240, 1)).not.toBeNull();
    const pinnedSurface = { width: 64, height: 64 } as unknown as CanvasImageSource;
    const onPinnedEvict = vi.fn();
    registerVramSurface(typedCtx, {
      id: 'pinned:test',
      surface: pinnedSurface,
      bytes: 64 * 64 * 4,
      pinned: true,
      onEvict: onPinnedEvict,
    });
    expect(drawExactSilhouetteHitFlash(typedCtx, 20, 0.8, vi.fn())).toBe(true);
    const scratchSurface = TrackingOffscreenCanvas.instances.find(
      (s) => s.width === HIT_FLASH_SCRATCH_SIZE && s.height === HIT_FLASH_SCRATCH_SIZE,
    )!;
    expect(scratchSurface).toBeDefined();

    const onPurge = vi.fn();
    const disposePurge = installBackgroundVramPurge({
      doc,
      delayMs: BACKGROUND_PURGE_DELAY_MS,
      nowMs: () => now,
      onPurge,
    });
    expect(doc.listenerCount('visibilitychange')).toBe(1);

    // Short background (5s < 15s) -> does NOT purge
    doc.setHidden(true);
    now += 5_000;
    vi.advanceTimersByTime(5_000);
    doc.setHidden(false);
    expect(onPurge).not.toHaveBeenCalled();
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(1);
    expect(scratchSurface.width).toBe(HIT_FLASH_SCRATCH_SIZE);

    // Long background (>= 15s) -> purges non-pinned caches + hitFlashScratch, preserves pinned
    doc.setHidden(true);
    now += BACKGROUND_PURGE_DELAY_MS;
    vi.advanceTimersByTime(BACKGROUND_PURGE_DELAY_MS);
    expect(onPurge).toHaveBeenCalledTimes(1);
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(0);
    expect(scratchSurface.width).toBe(0);
    expect(scratchSurface.height).toBe(0);
    expect(onPinnedEvict).not.toHaveBeenCalled();
    expect((pinnedSurface as unknown as { width: number }).width).toBe(64);
    expect(getVramLedgerStats(typedCtx).entryCount).toBe(1);

    // Returning visible after already-purged hide does not double-purge
    doc.setHidden(false);
    expect(onPurge).toHaveBeenCalledTimes(1);

    // Teardown cleanly detaches listener
    disposePurge();
    expect(doc.listenerCount('visibilitychange')).toBe(0);
    doc.setHidden(true);
    now += BACKGROUND_PURGE_DELAY_MS * 2;
    vi.advanceTimersByTime(BACKGROUND_PURGE_DELAY_MS * 2);
    expect(onPurge).toHaveBeenCalledTimes(1);

    // Verify ArenaAssetCache.registerBackgroundPurge + dispose() tears down listener cleanly
    const assetCache = new ArenaAssetCache();
    assetCache.registerBackgroundPurge({ doc, delayMs: BACKGROUND_PURGE_DELAY_MS });
    expect(doc.listenerCount('visibilitychange')).toBe(1);
    assetCache.dispose();
    expect(doc.listenerCount('visibilitychange')).toBe(0);

    // Keep unused theme lint-clean by referencing sky/road clearing
    clearBeltScrollRoadCache(typedCtx);
    expect(theme.id).toBe('crownhold_keep');
  });

  it('keys featheredParallaxCache by string asset path with LRU-2 eviction and surface zeroing', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(1) as unknown as CanvasRenderingContext2D;

    // Two distinct image objects (e.g. HTMLImageElement -> ImageBitmap upgrade or two maps sharing the same path)
    const imgObj1 = { naturalWidth: 1280, naturalHeight: 360 } as unknown as HTMLImageElement;
    const imgObj2 = { width: 1280, height: 360 } as unknown as ImageBitmap;
    const spy = vi.spyOn(arenaAssets, 'getStageParallaxMid');

    // 1) crownhold_keep -> parallax-ramparts.webp (bakes surface #0)
    spy.mockReturnValue(imgObj1);
    drawStageMidgroundParallax(ctx, 'crownhold_keep', 1280, 720, 0, 0, 0);
    expect(getFeatheredParallaxCacheSize()).toBe(1);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(1);
    const rampartsSurface = TrackingOffscreenCanvas.instances[0]!;

    // 2) Same path via different map (sunspire_bazaar) and different object ref (ImageBitmap) -> cache HIT (zero rebake!)
    spy.mockReturnValue(imgObj2);
    drawStageMidgroundParallax(ctx, 'sunspire_bazaar', 1280, 720, 0, 0, 0);
    expect(getFeatheredParallaxCacheSize()).toBe(1);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(1);

    // 3) emerald_canopy -> parallax-wilds.webp (bakes surface #1)
    drawStageMidgroundParallax(ctx, 'emerald_canopy', 1280, 720, 0, 0, 0);
    expect(getFeatheredParallaxCacheSize()).toBe(MAX_FEATHERED_PARALLAX_CACHE);
    expect(TrackingOffscreenCanvas.instances).toHaveLength(2);
    const wildsSurface = TrackingOffscreenCanvas.instances[1]!;

    // Touch ramparts again so wilds becomes LRU oldest
    drawStageMidgroundParallax(ctx, 'crownhold_keep', 1280, 720, 0, 0, 0);

    // 4) magma_foundry -> parallax-foundry.webp evicts wilds (NOT ramparts) and zeroes wilds surface
    drawStageMidgroundParallax(ctx, 'magma_foundry', 1280, 720, 0, 0, 0);
    expect(getFeatheredParallaxCacheSize()).toBe(MAX_FEATHERED_PARALLAX_CACHE);
    expect(wildsSurface.width).toBe(0);
    expect(wildsSurface.height).toBe(0);
    expect(rampartsSurface.width).toBe(1280);
    expect(rampartsSurface.height).toBe(360);
  });

  it('invalidates CanvasRectCache on visualViewport resize/scroll and removes listeners on dispose()', () => {
    const winListeners = new Map<string, Set<() => void>>();
    const vvListeners = new Map<string, Set<() => void>>();
    const makeEmitter = (map: Map<string, Set<() => void>>) => ({
      addEventListener: vi.fn((type: string, fn: () => void) => {
        let set = map.get(type);
        if (!set) {
          set = new Set();
          map.set(type, set);
        }
        set.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        map.get(type)?.delete(fn);
      }),
      emit: (type: string) => {
        const set = map.get(type);
        if (!set) return;
        for (const fn of set) fn();
      },
    });
    const vv = makeEmitter(vvListeners);
    const win = makeEmitter(winListeners);
    vi.stubGlobal('window', {
      addEventListener: win.addEventListener,
      removeEventListener: win.removeEventListener,
      visualViewport: vv,
    });

    let rectTop = 0;
    const getBoundingClientRect = vi.fn(() => ({ left: 0, top: rectTop, width: 844, height: 390 }));
    const canvas = { getBoundingClientRect } as unknown as HTMLCanvasElement;

    const cache = new CanvasRectCache(canvas);
    expect(cache.get(844, 390).top).toBe(0);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(1);

    // Cached hit avoids reflow
    expect(cache.get(844, 390).top).toBe(0);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(1);

    // visualViewport resize invalidates immediately
    rectTop = 44;
    vv.emit('resize');
    expect(cache.get(844, 390).top).toBe(44);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(2);

    // visualViewport scroll invalidates immediately
    rectTop = 88;
    vv.emit('scroll');
    expect(cache.get(844, 390).top).toBe(88);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(3);

    // dispose() removes visualViewport and window listeners symmetrically
    cache.dispose();
    expect(vvListeners.get('resize')?.size ?? 0).toBe(0);
    expect(vvListeners.get('scroll')?.size ?? 0).toBe(0);
    expect(winListeners.get('resize')?.size ?? 0).toBe(0);
    expect(winListeners.get('scroll')?.size ?? 0).toBe(0);
  });

  it('installs spec-compliant roundRect polyfill on CanvasRenderingContext2D and OffscreenCanvasRenderingContext2D', () => {
    // Dual-context installation without clobbering existing native implementations
    class FakeCanvas2D {}
    class FakeOffscreen2D {}
    const existingNative = vi.fn();
    class FakeAlreadySupported {
      roundRect = existingNative;
    }

    installCanvasRoundRectPolyfill({
      CanvasRenderingContext2D: FakeCanvas2D as unknown as { prototype: Record<string, unknown> },
      OffscreenCanvasRenderingContext2D: FakeOffscreen2D as unknown as {
        prototype: Record<string, unknown>;
      },
    });
    expect(typeof (FakeCanvas2D.prototype as Record<string, unknown>).roundRect).toBe('function');
    expect(typeof (FakeOffscreen2D.prototype as Record<string, unknown>).roundRect).toBe(
      'function',
    );

    installCanvasRoundRectPolyfill({
      CanvasRenderingContext2D: FakeAlreadySupported as unknown as {
        prototype: Record<string, unknown>;
      },
    });
    expect(new FakeAlreadySupported().roundRect).toBe(existingNative);

    // Helper recorder for path commands
    const makePathRecorder = () => ({
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      ellipse: vi.fn(),
      closePath: vi.fn(),
    });

    // 1) Multi-subpath preservation: calling roundRect twice never calls beginPath
    const multi = makePathRecorder();
    roundRectPolyfill.call(multi, 0, 0, 100, 40, 8);
    roundRectPolyfill.call(multi, 120, 0, 80, 40, [0, 0, 6, 6]);
    expect(multi.beginPath).not.toHaveBeenCalled();
    expect(multi.moveTo).toHaveBeenCalledTimes(2);
    expect(multi.closePath).toHaveBeenCalledTimes(2);
    // First rect has 4 rounded corners, second has 2 sharp top corners + 2 rounded bottom corners
    expect(multi.ellipse).toHaveBeenCalledTimes(6);

    // 2) 1..4 array radii & DOMPointInit & proportional corner clamping
    const clamped = makePathRecorder();
    // 20x10 rect with [15, 15, 15, 15]: scale = min(20/30, 10/30) = 1/3 -> clamped radii = 5
    roundRectPolyfill.call(clamped, 0, 0, 20, 10, [15, 15, 15, 15]);
    expect(clamped.ellipse).toHaveBeenCalledTimes(4);
    for (const call of clamped.ellipse.mock.calls) {
      expect(call[2]).toBeCloseTo(5, 5);
      expect(call[3]).toBeCloseTo(5, 5);
    }

    const threeRadii = makePathRecorder();
    roundRectPolyfill.call(threeRadii, 0, 0, 100, 60, [4, { x: 10, y: 6 }, 8]);
    // 3-element radii [a, b, c] => UL=4, UR=(10,6), LR=8, LL=(10,6)
    expect(threeRadii.ellipse.mock.calls[0]?.[2]).toBe(10); // UR rx
    expect(threeRadii.ellipse.mock.calls[0]?.[3]).toBe(6); // UR ry
    expect(threeRadii.ellipse.mock.calls[1]?.[2]).toBe(8); // LR rx
    expect(threeRadii.ellipse.mock.calls[2]?.[2]).toBe(10); // LL rx
    expect(threeRadii.ellipse.mock.calls[3]?.[2]).toBe(4); // UL rx

    // 3) Negative width swaps left/right corners and winds CCW
    const negW = makePathRecorder();
    roundRectPolyfill.call(negW, 100, 10, -100, 40, [10, 0, 0, 0]);
    // Swapping left/right moves UL=10 to UR=10; CCW path visits LL -> LR -> UR -> UL
    expect(negW.ellipse).toHaveBeenCalledTimes(1);
    expect(negW.ellipse.mock.calls[0]?.[0]).toBe(90); // x1(100) - ur.x(10)
    expect(negW.ellipse.mock.calls[0]?.[1]).toBe(20); // y0(10) + ur.y(10)
    expect(negW.ellipse.mock.calls[0]?.[7]).toBe(true); // counterclockwise

    // 4) Negative height swaps top/bottom corners and winds CCW
    const negH = makePathRecorder();
    roundRectPolyfill.call(negH, 0, 50, 100, -40, [10, 0, 0, 0]);
    // Swapping top/bottom moves UL=10 to LL=10
    expect(negH.ellipse).toHaveBeenCalledTimes(1);
    expect(negH.ellipse.mock.calls[0]?.[0]).toBe(10); // x0(0) + ll.x(10)
    expect(negH.ellipse.mock.calls[0]?.[1]).toBe(40); // y1(50) - ll.y(10)
    expect(negH.ellipse.mock.calls[0]?.[7]).toBe(true);

    // 5) Validation: RangeError on negative/empty/>4 radii; no-op on non-finite args
    const invalid = makePathRecorder();
    expect(() => roundRectPolyfill.call(invalid, 0, 0, 40, 20, -2)).toThrow(RangeError);
    expect(() => roundRectPolyfill.call(invalid, 0, 0, 40, 20, [])).toThrow(RangeError);
    expect(() => roundRectPolyfill.call(invalid, 0, 0, 40, 20, [1, 2, 3, 4, 5])).toThrow(
      RangeError,
    );
    roundRectPolyfill.call(invalid, Number.NaN, 0, 40, 20, 4);
    roundRectPolyfill.call(invalid, 0, 0, 40, 20, Number.POSITIVE_INFINITY);
    expect(invalid.moveTo).not.toHaveBeenCalled();
  });
});
