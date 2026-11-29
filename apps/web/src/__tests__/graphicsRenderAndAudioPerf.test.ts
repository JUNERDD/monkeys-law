import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { SFX_IDS } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_ACTIVE_VOICES, SfxEngine } from '../audio/sfxEngine.js';
import type { AudioContextLike, AudioParamLike } from '../audio/sfxEngine.js';
import {
  drawLayer0StageBackdrop,
  drawLayer8EdgeVignette,
} from '../render/arena/arenaBackdropLayers.js';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { resolveCanvasFpsBadgeRect } from '../render/arena/fpsBadgeDraw.js';
import { GroundDecalPool, MAX_GROUND_DECALS } from '../render/arena/groundDecalPool.js';
import { drawOffScreenMagnifiers } from '../render/arena/offscreenMagnifiers.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import {
  KO_RESERVE_HIGH,
  KO_RESERVE_LOW,
  KO_RESERVE_MEDIUM,
} from '../render/arena/particleSpawner.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { arenaAssets, resolveMapTheme } from '../render/arenaTheme.js';
import { DEFAULT_GRAPHICS_SETTINGS, resolveGraphicsProfile } from '../render/graphicsSettings.js';
import { SnapshotInterpolator } from '../render/interpolator.js';
import { MascotSpringStore, drawPlayersLayer } from '../render/mascotDraw.js';
import { drawLavaHazard } from '../render/props/destructiblePropDraw.js';
import { drawPlatformsLayer } from '../render/props/platformDraw.js';
import {
  MAX_STATIC_PLATFORM_CACHE,
  clearStaticPlatformCache,
  drawOrCacheStaticPlatformSprite,
  getStaticPlatformCacheSize,
  quantizePlatformRasterScale,
} from '../render/props/platformSpriteCache.js';
import { drawSteelVentPulse } from '../render/props/platformUndersides.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function createMockCanvas2d(opts?: { rejectOpaque?: boolean }) {
  const grad = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn<(x: number, y: number) => void>(),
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
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  const getContextCalls: Array<[string, unknown]> = [];
  const canvas = {
    width: 1280,
    height: 720,
    clientWidth: 1280,
    clientHeight: 720,
    getContext: vi.fn((type: string, options?: unknown) => {
      getContextCalls.push([type, options]);
      if (opts?.rejectOpaque && options !== undefined) {
        return null;
      }
      return ctx;
    }),
    getBoundingClientRect: vi.fn(() => ({
      left: 20,
      top: 30,
      width: 1280,
      height: 720,
    })),
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx, getContextCalls };
}

function createTrackingAudioContext() {
  const oscillators: Array<{
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const bufferSources: Array<{
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const gains: Array<{ disconnect: ReturnType<typeof vi.fn> }> = [];
  const filters: Array<{
    disconnect: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
  }> = [];

  const makeParam = (): AudioParamLike => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  const ctx: AudioContextLike = {
    currentTime: 1.0,
    sampleRate: 44100,
    state: 'running',
    destination: { connect: vi.fn() },
    resume: vi.fn(async () => {}),
    createOscillator: () => {
      const node = {
        type: 'sine' as OscillatorType,
        frequency: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      oscillators.push(node);
      return node;
    },
    createGain: () => {
      const node = {
        gain: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(node);
      return node;
    },
    createBiquadFilter: () => {
      const node = {
        type: 'bandpass' as BiquadFilterType,
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    },
    createBuffer: (_c, length, sampleRate) => ({
      length,
      sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const node = {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      bufferSources.push(node);
      return node;
    },
  };

  return { ctx, oscillators, bufferSources, gains, filters };
}

describe('Graphics Quality Scaling, Render Culling/Caching & Audio Lifecycle', () => {
  afterEach(() => {
    clearStaticPlatformCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('acquires opaque 2D context with { alpha: false } and safely falls back when rejected', () => {
    const first = createMockCanvas2d();
    const r1 = new CanvasArenaRenderer(first.canvas);
    expect(first.getContextCalls).toEqual([['2d', { alpha: false }]]);
    r1.dispose();

    const fallback = createMockCanvas2d({ rejectOpaque: true });
    const r2 = new CanvasArenaRenderer(fallback.canvas);
    expect(fallback.getContextCalls).toEqual([
      ['2d', { alpha: false }],
      ['2d', undefined],
    ]);
    r2.dispose();
  });

  it('scales backing canvas by maxDpr * resolutionScale while preserving exact screenToWorld/worldToScreen', () => {
    const { canvas } = createMockCanvas2d();
    const renderer = new CanvasArenaRenderer(canvas);
    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1', x: 120, y: -40 })]);
    renderer.resize(1280, 720, 2);
    renderer.render(snap, 1000, 1 / 60, 'p1');

    // High tier: maxDpr=2, resolutionScale=1 -> 2560x1440
    expect(canvas.width).toBe(2560);
    expect(canvas.height).toBe(1440);
    const baselineScreen = renderer.worldToScreen(120, -40);
    const baselineWorld = renderer.screenToWorld(baselineScreen.x, baselineScreen.y);
    expect(baselineWorld.x).toBeCloseTo(120, 5);
    expect(baselineWorld.y).toBeCloseTo(-40, 5);

    // Switch to medium: maxDpr=1.25, resolutionScale=0.9 -> effective scale 1.125
    const mediumProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
      'medium',
    );
    renderer.setGraphicsProfile(mediumProfile);
    expect(renderer.getGraphicsProfile()).toEqual(mediumProfile);
    expect(canvas.width).toBe(Math.round(1280 * 1.25 * 0.9));
    expect(canvas.height).toBe(Math.round(720 * 1.25 * 0.9));

    // Switch to low: maxDpr=1, resolutionScale=0.78 -> effective scale 0.78
    const lowProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'low' },
      'low',
    );
    renderer.setGraphicsProfile(lowProfile);
    expect(canvas.width).toBe(Math.round(1280 * 0.78));
    expect(canvas.height).toBe(Math.round(720 * 0.78));

    // Coordinate transforms stay 100% identical regardless of backing resolution scale
    const lowScreen = renderer.worldToScreen(120, -40);
    expect(lowScreen.x).toBeCloseTo(baselineScreen.x, 5);
    expect(lowScreen.y).toBeCloseTo(baselineScreen.y, 5);
    const lowWorld = renderer.screenToWorld(lowScreen.x, lowScreen.y);
    expect(lowWorld.x).toBeCloseTo(120, 5);
    expect(lowWorld.y).toBeCloseTo(-40, 5);
    renderer.dispose();
  });

  it('gates shadows, screen shake, minimap, backdrop overdraw, magnifier clip, and draws Canvas FPS badge', () => {
    const { canvas, ctx } = createMockCanvas2d();
    const renderer = new CanvasArenaRenderer(canvas);
    const snap = makeTickSnapshot(1, [
      makePlayer({ id: 'p1', x: 0, y: 0, damagePct: 140 }),
      makePlayer({ id: 'far', x: 3200, y: 0 }),
    ]);

    // Trigger trauma shake & disable screen shake + shadows + minimap + show FPS & Packet Loss badge
    renderer.ingestSensoryEvents([{ k: 'shake', intensity: 1.0, ms: 200 }]);
    const lowWithFps = resolveGraphicsProfile(
      {
        preset: 'low',
        particles: false,
        backdropEffects: false,
        screenShake: false,
        showMinimap: false,
        showFps: true,
        showPacketLoss: true,
      },
      'low',
    );
    renderer.setGraphicsProfile(lowWithFps);
    renderer.setCurrentFps(59.6);
    renderer.setPacketLossPct(2.4);
    ctx.fillText.mockClear();
    ctx.ellipse.mockClear();
    ctx.translate.mockClear();
    renderer.render(snap, 1000, 1 / 60, 'p1');

    // FPS & Packet Loss telemetry plaque rendered cleanly on Canvas
    const fpsCalls = ctx.fillText.mock.calls.filter((c) => String(c[0]).includes('60 FPS · LOW'));
    expect(fpsCalls).toHaveLength(1);
    const lossCalls = ctx.fillText.mock.calls.filter((c) => String(c[0]).includes('LOSS 2.4%'));
    expect(lossCalls).toHaveLength(1);
    // Screen shake disabled -> first world translate uses exact camera center without shake offset
    const firstWorldTranslate = ctx.translate.mock.calls[0];
    expect(firstWorldTranslate?.[0]).toBe(640);
    expect(firstWorldTranslate?.[1]).toBe(360);

    // Clearing FPS and live packet loss (e.g. offline Local Solo) hides both segments cleanly
    renderer.setCurrentFps(null);
    renderer.setPacketLossPct(null);
    renderer.setLocale('zh-CN');
    ctx.fillText.mockClear();
    renderer.render(snap, 1016, 1 / 60, 'p1');
    expect(ctx.fillText.mock.calls.some((c) => String(c[0]).includes('FPS'))).toBe(false);
    expect(ctx.fillText.mock.calls.some((c) => String(c[0]).includes('丢包'))).toBe(false);

    // Providing live 0% packet loss renders localized zh-CN Packet Loss segment while FPS stays hidden
    renderer.setPacketLossPct(0);
    ctx.fillText.mockClear();
    renderer.render(snap, 1024, 1 / 60, 'p1');
    expect(ctx.fillText.mock.calls.some((c) => String(c[0]).includes('FPS'))).toBe(false);
    expect(ctx.fillText.mock.calls.some((c) => String(c[0]).includes('丢包 0.0%'))).toBe(true);

    // Disabling showPacketLoss hides the loss segment too
    renderer.setGraphicsProfile({ ...lowWithFps, showPacketLoss: false });
    ctx.fillText.mockClear();
    renderer.render(snap, 1032, 1 / 60, 'p1');
    expect(ctx.fillText.mock.calls.some((c) => String(c[0]).includes('丢包'))).toBe(false);

    // Zero-collision telemetry plaque anchors bottom-right on desktop (>=960x500), clear of top bars/party cards
    renderer.setSafeInsets({ top: 108, bottom: 24, left: 16, right: 16 });
    renderer.setGraphicsProfile(lowWithFps);
    renderer.setCurrentFps(60);
    renderer.setPacketLossPct(0);
    renderer.setLocale('en');
    ctx.roundRect.mockClear();
    renderer.render(snap, 1048, 1 / 60, 'p1');
    const plaqueRoundRects = ctx.roundRect.mock.calls.filter(
      (c) => Number(c[3]) === 24 && Number(c[0]) > 800,
    );
    expect(plaqueRoundRects.map((c) => Number(c[1]))).toEqual([688, 686]);
    renderer.dispose();

    // Zero-collision FPS badge placement across desktop lobby/town and mobile 844x390 lobby/town/cutscene
    const desktopLobbyRect = resolveCanvasFpsBadgeRect(
      { width: 1280, height: 720, safeInsets: { top: 56, bottom: 130, left: 16, right: 16 } },
      180,
      24,
    );
    expect(desktopLobbyRect.x).toBe(1072);
    expect(desktopLobbyRect.y).toBe(618);
    const mobileLobbyRect = resolveCanvasFpsBadgeRect(
      { width: 844, height: 390, safeInsets: { top: 100, bottom: 64, left: 12, right: 12 } },
      180,
      24,
    );
    expect(mobileLobbyRect.y).toBe(106);
    const mobileCutsceneRect = resolveCanvasFpsBadgeRect(
      { width: 844, height: 390, safeInsets: { top: 44, bottom: 16, left: 12, right: 12 } },
      180,
      24,
    );
    expect(mobileCutsceneRect.x).toBe(332);
    expect(mobileCutsceneRect.y).toBe(350);

    // Backdrop overdraw elimination: loaded stageImg skips sky gradient fillRect & motes/vignette gate
    const bgCanvas = createMockCanvas2d();
    const cam = new ArenaCamera();
    cam.resize(1280, 720);
    const theme = resolveMapTheme('crownhold_keep');
    const fakeStageImg = { naturalWidth: 2560, naturalHeight: 1086 } as unknown as HTMLImageElement;
    vi.spyOn(arenaAssets, 'getStageImage').mockReturnValue(fakeStageImg);

    const lowProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'low' },
      'low',
    );
    drawLayer0StageBackdrop(
      bgCanvas.ctx as unknown as CanvasRenderingContext2D,
      cam,
      snap.arena,
      theme,
      1000,
      false,
      lowProfile,
    );
    expect(bgCanvas.ctx.drawImage).toHaveBeenCalledTimes(1);
    expect(bgCanvas.ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(bgCanvas.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(bgCanvas.ctx.arc).not.toHaveBeenCalled();

    // Layer 8 danger vignette falls back to flat strokeRect when enableVignette=false
    drawLayer8EdgeVignette(
      bgCanvas.ctx as unknown as CanvasRenderingContext2D,
      1280,
      720,
      { ...snap.arena, suddenDeath: true },
      snap.players[0] ?? null,
      1000,
      false,
    );
    expect(bgCanvas.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(bgCanvas.ctx.strokeRect).toHaveBeenCalledTimes(1);

    // Offscreen magnifier skips ctx.clip() when simplifyClip=true (low tier)
    const magCanvas = createMockCanvas2d();
    drawOffScreenMagnifiers(
      magCanvas.ctx as unknown as CanvasRenderingContext2D,
      cam,
      [makePlayer({ id: 'off', x: 5000, y: 0 })],
      1000,
      false,
      true,
    );
    expect(magCanvas.ctx.clip).not.toHaveBeenCalled();
  });

  it('expands static platform sprite cache across materials/types, caps raster scale, and zeroes evicted canvases', () => {
    const createdSurfaces: Array<{ width: number; height: number; scaleCalls: number[] }> = [];
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      scaleCalls: number[] = [];
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        createdSurfaces.push(this);
      }
      getContext() {
        const inner = createMockCanvas2d().ctx;
        return {
          ...inner,
          scale: (sx: number) => {
            this.scaleCalls.push(sx);
          },
        };
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    // Raster scale strictly capped by profile.spriteCacheMaxScale
    expect(quantizePlatformRasterScale(2.8, 240, 120, 2)).toBe(2);
    expect(quantizePlatformRasterScale(2.8, 240, 120, 1.35)).toBe(1.35);
    expect(quantizePlatformRasterScale(2.8, 240, 120, 1)).toBe(1);

    const { ctx } = createMockCanvas2d();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('crownhold_keep');

    const materials: PlatformMaterial[] = ['stone', 'wood', 'earth', 'steel', 'glass', 'crystal'];
    const platforms: PackedPlatform[] = [
      ...materials.map((material, i) => ({
        id: `solid:${material}`,
        x: i * 250,
        y: 0,
        w: 200,
        h: 28,
        kind: 'solid' as const,
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact' as const,
        material,
      })),
      {
        id: 'solid:island',
        x: 0,
        y: 120,
        w: 220,
        h: 32,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'earth',
        styleTag: 'island',
      },
      {
        id: 'pass:wood',
        x: 300,
        y: 120,
        w: 180,
        h: 16,
        kind: 'passthrough',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'wood',
      },
      {
        id: 'break:floor:intact',
        x: 500,
        y: 120,
        w: 160,
        h: 20,
        kind: 'breakable_floor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 100,
        maxHp: 100,
        material: 'stone',
      },
      {
        id: 'break:wall:intact',
        x: 700,
        y: 120,
        w: 24,
        h: 140,
        kind: 'breakable_wall',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 100,
        maxHp: 100,
        material: 'steel',
      },
      {
        id: 'break:floor:damaged',
        x: 900,
        y: 120,
        w: 160,
        h: 20,
        kind: 'breakable_floor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 50,
        maxHp: 100,
        material: 'stone',
      },
    ];

    // Frame 1 builds sprites for all 10 static platforms (damaged breakable_floor excluded)
    drawPlatformsLayer(typedCtx, platforms, theme, 1000, undefined, 2.5, 1.35);
    expect(getStaticPlatformCacheSize(typedCtx)).toBe(10);
    expect(createdSurfaces).toHaveLength(10);
    expect(createdSurfaces.every((s) => s.scaleCalls[0] === 1.35)).toBe(true);

    // Frame 2 hits cache cleanly without creating new offscreen canvases or calling clip() on cached platforms
    ctx.clip.mockClear();
    ctx.drawImage.mockClear();
    drawPlatformsLayer(typedCtx, platforms, theme, 1016, undefined, 2.5, 1.35);
    expect(createdSurfaces).toHaveLength(10);
    expect(ctx.drawImage).toHaveBeenCalledTimes(10);
    // Only the 1 damaged breakable_floor runs live clip()
    expect(ctx.clip).toHaveBeenCalledTimes(1);

    // Fill beyond MAX_STATIC_PLATFORM_CACHE -> evicted surfaces are zeroed (width=0, height=0)
    const firstSurface = createdSurfaces[0]!;
    expect(firstSurface.width).toBeGreaterThan(0);
    for (let i = 0; i < MAX_STATIC_PLATFORM_CACHE + 4; i++) {
      const p: PackedPlatform = {
        id: `evict:${i}`,
        x: 0,
        y: 0,
        w: 110 + i * 2,
        h: 24,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'stone',
      };
      drawOrCacheStaticPlatformSprite(typedCtx, p, 'stone', theme, vi.fn(), 1, { maxScale: 1 });
    }
    expect(getStaticPlatformCacheSize(typedCtx)).toBe(MAX_STATIC_PLATFORM_CACHE);
    expect(firstSurface.width).toBe(0);
    expect(firstSurface.height).toBe(0);

    // Clearing cache zeroes remaining active surfaces
    const latestSurface = createdSurfaces[createdSurfaces.length - 1]!;
    expect(latestSurface.width).toBeGreaterThan(0);
    clearStaticPlatformCache(typedCtx);
    expect(getStaticPlatformCacheSize(typedCtx)).toBe(0);
    expect(latestSurface.width).toBe(0);
    expect(latestSurface.height).toBe(0);
  });

  it('culls off-screen fighters & lava, enforces particleCap/density, and avoids save/restore on simple particles', () => {
    const snap = makeTickSnapshot(1, [
      makePlayer({ id: 'visible', x: 0, y: 0 }),
      makePlayer({ id: 'far-minion', x: 2600, y: 0, team: 'enemies' }),
    ]);
    const springs = new MascotSpringStore();
    const viewport = { left: -400, right: 400, top: -300, bottom: 300 };

    const onlyVisible = createMockCanvas2d();
    drawPlayersLayer(
      onlyVisible.ctx as unknown as CanvasRenderingContext2D,
      [snap.players[0]!],
      snap.arena,
      springs,
      1000,
      null,
      viewport,
    );
    const withOffscreen = createMockCanvas2d();
    drawPlayersLayer(
      withOffscreen.ctx as unknown as CanvasRenderingContext2D,
      snap.players,
      snap.arena,
      springs,
      1000,
      null,
      viewport,
    );
    // Off-screen minion produces zero additional draw calls
    expect(withOffscreen.ctx.arc.mock.calls.length).toBe(onlyVisible.ctx.arc.mock.calls.length);
    expect(withOffscreen.ctx.fillText.mock.calls.length).toBe(
      onlyVisible.ctx.fillText.mock.calls.length,
    );

    // The animated material tracks the collision plane and samples the same world positions
    // with a cropped camera. A rising level does not allocate a fresh brush.
    const lavaCanvas = createMockCanvas2d().ctx;
    const lavaCtx = lavaCanvas as unknown as CanvasRenderingContext2D;
    const megaBz = { left: -4000, right: 4000, top: -1200, bottom: 1200 };
    drawLavaHazard(lavaCtx, 200, megaBz, 1000, viewport);
    expect(lavaCanvas.translate).toHaveBeenCalledWith(0, 200);
    const crest = lavaCanvas.quadraticCurveTo.mock.calls.find(
      ([, , x, y]) => x === 0 && Math.abs(y as number) < 5,
    );
    expect(crest).toBeDefined();
    const whole = createMockCanvas2d().ctx;
    drawLavaHazard(whole as unknown as CanvasRenderingContext2D, 200, megaBz, 1000);
    expect(whole.quadraticCurveTo.mock.calls).toContainEqual(crest);
    expect(lavaCanvas.quadraticCurveTo.mock.calls.length).toBeLessThan(
      whole.quadraticCurveTo.mock.calls.length * 0.25,
    );
    expect(lavaCanvas.lineTo.mock.calls.length).toBeLessThan(80);
    lavaCanvas.quadraticCurveTo.mockClear();
    drawLavaHazard(lavaCtx, 181.5, megaBz, 1064, viewport);
    expect(lavaCanvas.translate).toHaveBeenCalledWith(0, 181.5);
    expect(lavaCanvas.quadraticCurveTo.mock.calls).not.toContainEqual(crest);
    expect(lavaCanvas.createLinearGradient).not.toHaveBeenCalled();
    expect(lavaCanvas.createRadialGradient).not.toHaveBeenCalled();
    const outside = createMockCanvas2d().ctx;
    drawLavaHazard(outside as unknown as CanvasRenderingContext2D, 480, megaBz, 1200, viewport);
    expect(outside.save).not.toHaveBeenCalled();

    // ParticleSystem cap=0 disables cleanly; low density keeps >=1 critical sparks & O(1) bounds
    const ps = new ParticleSystem();
    ps.setQualityProfile(0, 0);
    ps.spawn('sparks', 0, 0, 10, '#FFF');
    expect(ps.particles).toHaveLength(0);

    ps.setQualityProfile(6, 0.25);
    ps.spawn('sparks', 0, 0, 1, '#FFF');
    expect(ps.particles).toHaveLength(1);
    for (let i = 0; i < 20; i++) {
      ps.spawn('sparks', i * 10, 0, 10, '#FFF');
    }
    expect(ps.particles).toHaveLength(6);

    // Untransformed particles (sparks) use only 1 outer save/restore for the whole batch & cull off-screen
    ps.clear();
    ps.setQualityProfile(20, 1);
    ps.spawn('sparks', 0, 0, 5, '#FFF');
    ps.spawn('sparks', 5000, 0, 5, '#FFF');
    const pCanvas = createMockCanvas2d();
    drawParticlesAndFloats(
      pCanvas.ctx as unknown as CanvasRenderingContext2D,
      ps.particles,
      ps.floatingTexts,
      viewport,
    );
    expect(pCanvas.ctx.save).toHaveBeenCalledTimes(1);
    expect(pCanvas.ctx.restore).toHaveBeenCalledTimes(1);
    expect(pCanvas.ctx.beginPath).toHaveBeenCalledTimes(5);
    expect(pCanvas.ctx.fill).toHaveBeenCalledTimes(5);
    expect(pCanvas.ctx.arc).not.toHaveBeenCalled();

    // O(1) swap-pop expiry cleans all expired particles cleanly
    ps.stepParticles(1.0);
    expect(ps.particles).toHaveLength(0);
  });

  it('reuses SnapshotInterpolator bracket lookup Maps across 60Hz frames and preserves static array refs', () => {
    const interp = new SnapshotInterpolator(20, 75);
    const s1 = makeTickSnapshot(10, [makePlayer({ id: 'p1', x: 0, y: 0 })]);
    const s2 = makeTickSnapshot(11, [makePlayer({ id: 'p1', x: 100, y: 0 })]);
    const s3 = makeTickSnapshot(12, [makePlayer({ id: 'p1', x: 200, y: 0 })]);

    interp.push(s1, 1000);
    interp.push(s2, 1033);
    interp.push(s3, 1066);

    // 3 consecutive 60Hz samples inside the same (tick 10 -> tick 11) bracket
    const f1 = interp.sample(1080); // renderTime = 1005
    const f2 = interp.sample(1090); // renderTime = 1015
    const f3 = interp.sample(1100); // renderTime = 1025
    expect(interp.getBracketReindexCount()).toBe(1);
    expect(f1!.snapshot.arena.platforms).toBe(s2.arena.platforms);
    expect(f1!.snapshot.arena.props).toBe(s2.arena.props);
    expect(f2!.snapshot.entities).toBe(s2.entities);
    expect(f3!.snapshot.zones).toBe(s2.zones);

    // Advance into the next bracket (tick 11 -> tick 12) -> reindexes exactly once more
    const f4 = interp.sample(1120); // renderTime = 1045
    expect(f4!.snapshot.players[0]!.x).toBeGreaterThan(100);
    expect(interp.getBracketReindexCount()).toBe(2);
  });

  it('disconnects Web Audio nodes on onended (including honk BiquadFilterNode) and enforces MAX_ACTIVE_VOICES cap', () => {
    const audio = createTrackingAudioContext();
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });

    // 1) honk connects 1 shared BiquadFilterNode + 2 oscillators; filter disconnects only after BOTH end
    expect(engine.play('honk')).toBe(true);
    expect(audio.filters).toHaveLength(1);
    expect(audio.oscillators).toHaveLength(2);
    const honkFilter = audio.filters[0]!;
    const [osc1, osc2] = audio.oscillators;

    osc1!.onended?.();
    expect(osc1!.disconnect).toHaveBeenCalledTimes(1);
    expect(honkFilter.disconnect).not.toHaveBeenCalled();

    osc2!.onended?.();
    expect(osc2!.disconnect).toHaveBeenCalledTimes(1);
    expect(honkFilter.disconnect).toHaveBeenCalledTimes(1);
    expect(engine.getActiveVoiceCount()).toBe(0);

    // 2) Noise burst disconnects buffer source, filter, and envelope gain on onended
    const gainsBefore = audio.gains.length;
    const filtersBefore = audio.filters.length;
    expect(engine.play('whoosh')).toBe(true);
    const noiseSrc = audio.bufferSources[audio.bufferSources.length - 1]!;
    const noiseFilter = audio.filters[filtersBefore]!;
    const noiseGain = audio.gains[gainsBefore]!;
    noiseSrc.onended?.();
    expect(noiseSrc.disconnect).toHaveBeenCalledTimes(1);
    expect(noiseFilter.disconnect).toHaveBeenCalledTimes(1);
    expect(noiseGain.disconnect).toHaveBeenCalledTimes(1);

    // 3) Global polyphony cap: firing many distinct SFX on the same tick caps active voices <= MAX_ACTIVE_VOICES
    const oscBeforeBurst = audio.oscillators.length;
    const noiseBeforeBurst = audio.bufferSources.length;
    let rejectedCount = 0;
    for (const id of SFX_IDS) {
      if (!engine.play(id)) {
        rejectedCount += 1;
      }
    }
    const spawnedVoices =
      audio.oscillators.length - oscBeforeBurst + (audio.bufferSources.length - noiseBeforeBurst);
    expect(spawnedVoices).toBeLessThanOrEqual(MAX_ACTIVE_VOICES);
    expect(engine.getActiveVoiceCount()).toBeLessThanOrEqual(MAX_ACTIVE_VOICES);
    expect(rejectedCount).toBeGreaterThan(0);

    // Advancing clock beyond voice durations frees slots so playback resumes cleanly
    now += 2000;
    expect(engine.getActiveVoiceCount()).toBe(0);
    expect(engine.play('pop')).toBe(true);
    engine.dispose();
  });

  it('releases VoiceBudget slots and disconnects nodes immediately when Web Audio start/setup throws', () => {
    const audio = createTrackingAudioContext();
    const throwingCtx: AudioContextLike = {
      ...audio.ctx,
      createOscillator: () => {
        const node = audio.ctx.createOscillator();
        node.start = vi.fn(() => {
          throw new Error('InvalidStateError: oscillator start failed');
        });
        return node;
      },
      createBufferSource: () => {
        const node = audio.ctx.createBufferSource();
        node.start = vi.fn(() => {
          throw new Error('InvalidStateError: buffer source start failed');
        });
        return node;
      },
    };

    const now = 5000;
    const engine = new SfxEngine({
      createAudioContext: () => throwingCtx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });

    // 1. Single-oscillator tone throws on osc.start() -> voice released, osc & gain disconnected, play does not throw
    expect(() => engine.play('pop')).not.toThrow();
    expect(engine.getActiveVoiceCount()).toBe(0);
    expect(audio.oscillators[0]?.disconnect).toHaveBeenCalledTimes(1);
    expect(audio.gains[audio.gains.length - 1]?.disconnect).toHaveBeenCalledTimes(1);

    // 2. Shared-filter honk throws on osc.start() -> voice released, shared BiquadFilterNode disconnected
    const filtersBeforeHonk = audio.filters.length;
    expect(() => engine.play('honk')).not.toThrow();
    expect(engine.getActiveVoiceCount()).toBe(0);
    expect(audio.filters[filtersBeforeHonk]?.disconnect).toHaveBeenCalledTimes(1);

    // 3. Noise burst throws on src.start() -> voice released, src, filter & gain all disconnected
    const filtersBeforeNoise = audio.filters.length;
    const gainsBeforeNoise = audio.gains.length;
    expect(() => engine.play('whoosh')).not.toThrow();
    expect(engine.getActiveVoiceCount()).toBe(0);
    expect(audio.bufferSources[audio.bufferSources.length - 1]?.disconnect).toHaveBeenCalledTimes(
      1,
    );
    expect(audio.filters[filtersBeforeNoise]?.disconnect).toHaveBeenCalledTimes(1);
    expect(audio.gains[gainsBeforeNoise]?.disconnect).toHaveBeenCalledTimes(1);

    // 4. ensureContext() closes created AudioContext when createGain() throws, and unlock() never throws if factory throws
    const closeSpy = vi.fn(async () => {});
    const brokenEngine = new SfxEngine({
      createAudioContext: () => ({
        ...audio.ctx,
        close: closeSpy,
        createGain: () => {
          throw new Error('InvalidStateError: closed context');
        },
      }),
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(brokenEngine.play('pop')).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(brokenEngine.getActiveVoiceCount()).toBe(0);

    const throwingFactoryEngine = new SfxEngine({
      createAudioContext: () => {
        throw new Error('NotAllowedError: AudioContext blocked');
      },
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(() => throwingFactoryEngine.unlock()).not.toThrow();
    expect(throwingFactoryEngine.unlock()).toBe(false);
    expect(throwingFactoryEngine.play('pop')).toBe(false);

    // 5. Suspended/closed AudioContext drops play() with 0 nodes created (prevents t=0 node pileup before user gesture)
    const suspendedAudio = createTrackingAudioContext();
    const suspendedResume = vi.fn(async () => {});
    const suspendedCtx: AudioContextLike = {
      ...suspendedAudio.ctx,
      state: 'suspended',
      resume: suspendedResume,
    };
    const suspendedEngine = new SfxEngine({
      createAudioContext: () => suspendedCtx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(suspendedEngine.play('pop')).toBe(false);
    expect(suspendedResume).not.toHaveBeenCalled();
    expect(suspendedAudio.oscillators).toHaveLength(0);
    expect(suspendedAudio.bufferSources).toHaveLength(0);
    expect(suspendedEngine.unlock()).toBe(true);
    expect(suspendedResume).toHaveBeenCalledTimes(1);
    expect(suspendedEngine.play('pop')).toBe(false);
    expect(suspendedResume).toHaveBeenCalledTimes(2);
    expect(suspendedAudio.oscillators).toHaveLength(0);

    // 5b. iOS 'interrupted' AudioContext also drops play() with 0 nodes created and attempts resume once unlocked
    const interruptedAudio = createTrackingAudioContext();
    const interruptedResume = vi.fn(async () => {});
    const interruptedEngine = new SfxEngine({
      createAudioContext: () => ({
        ...interruptedAudio.ctx,
        state: 'interrupted',
        resume: interruptedResume,
      }),
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(interruptedEngine.play('pop')).toBe(false);
    expect(interruptedResume).not.toHaveBeenCalled();
    expect(interruptedAudio.oscillators).toHaveLength(0);
    expect(interruptedEngine.unlock()).toBe(true);
    expect(interruptedResume).toHaveBeenCalledTimes(1);
    expect(interruptedEngine.play('pop')).toBe(false);
    expect(interruptedResume).toHaveBeenCalledTimes(2);
    expect(interruptedAudio.oscillators).toHaveLength(0);
    interruptedEngine.dispose();

    const closedAudio = createTrackingAudioContext();
    const closedEngine = new SfxEngine({
      createAudioContext: () => ({ ...closedAudio.ctx, state: 'closed' }),
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(closedEngine.play('pop')).toBe(false);
    expect(closedAudio.oscillators).toHaveLength(0);

    // 6. Outer SfxEngine.play() catch swallows unexpected runtime throws after ensureContext() succeeds
    const outerCatchEngine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => {
        throw new Error('Unexpected RNG failure');
      },
    });
    expect(outerCatchEngine.play('pop')).toBe(false);
    expect(outerCatchEngine.getActiveVoiceCount()).toBe(0);

    engine.dispose();
    brokenEngine.dispose();
    throwingFactoryEngine.dispose();
    suspendedEngine.dispose();
    closedEngine.dispose();
    outerCatchEngine.dispose();
  });

  it('renders live steel vent and glass/crystal LED pulse overlays on high tier and skips them on low tier', () => {
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return createMockCanvas2d().ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    const { ctx } = createMockCanvas2d();
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('neon_rooftop');

    const platforms: PackedPlatform[] = [
      {
        id: 'solid:steel',
        x: 0,
        y: 0,
        w: 220,
        h: 28,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'steel',
      },
      {
        id: 'solid:steel:thin',
        x: 150,
        y: 80,
        w: 160,
        h: 24,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'steel',
      },
      {
        id: 'pass:glass',
        x: 300,
        y: 0,
        w: 180,
        h: 16,
        kind: 'passthrough',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'glass',
      },
      {
        id: 'break:crystal',
        x: 560,
        y: 0,
        w: 160,
        h: 20,
        kind: 'breakable_floor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 100,
        maxHp: 100,
        material: 'crystal',
      },
      {
        id: 'break:wall:crystal',
        x: 740,
        y: 0,
        w: 24,
        h: 120,
        kind: 'breakable_wall',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        hp: 100,
        maxHp: 100,
        material: 'crystal',
      },
    ];

    // High tier (enableLiveOverlays = true): prime cache, then check live overlay draws without clip() or gradients
    drawPlatformsLayer(typedCtx, platforms, theme, 200, undefined, 1, 2, true);
    const fillAlphasOnFillRect: number[] = [];
    const ledFillStyles: string[] = [];
    ctx.fillRect.mockImplementation(() => {
      fillAlphasOnFillRect.push(ctx.globalAlpha);
    });
    ctx.arc.mockImplementation(() => {
      ledFillStyles.push(String(ctx.fillStyle));
    });

    ctx.clip.mockClear();
    ctx.createLinearGradient.mockClear();
    ctx.drawImage.mockClear();
    ctx.fillRect.mockClear();
    ctx.arc.mockClear();

    // Direct check: drawSteelVentPulse preserves and restores non-1 ctx.globalAlpha and skips h <= 24
    ctx.globalAlpha = 0.5;
    drawSteelVentPulse(typedCtx, 220, 28, theme, 0.2);
    expect(ctx.globalAlpha).toBe(0.5);
    expect(fillAlphasOnFillRect.length).toBeGreaterThan(0);
    expect(fillAlphasOnFillRect[0]).toBeCloseTo(0.5 * (0.45 + Math.sin(0.2 * 4.5) * 0.15), 5);
    fillAlphasOnFillRect.length = 0;
    drawSteelVentPulse(typedCtx, 220, 24, theme, 0.2);
    expect(fillAlphasOnFillRect).toHaveLength(0);
    ctx.globalAlpha = 1;
    ctx.fillRect.mockClear();

    // t = 0.2s -> sin(1.4) ≈ 0.985 -> LED pulse > 0.75 (#FFFFFF) & steel vent alpha ≈ 0.567
    drawPlatformsLayer(typedCtx, platforms, theme, 200, undefined, 1, 2, true);
    expect(ctx.clip).not.toHaveBeenCalled();
    expect(ctx.createLinearGradient).not.toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(5);
    // Only solid:steel (h=28 > 24) emits live steel vents; thin solid:steel:thin (h=24) skips vents
    expect(fillAlphasOnFillRect.length).toBeGreaterThan(0);
    expect(fillAlphasOnFillRect[0]).toBeGreaterThan(0.5);
    // Only break:wall:crystal (h=120 >= 22) emits 4 live LEDs (thin pass:glass h=16 & break:crystal h=20 skip LEDs)
    // Solid platforms omit legacy yellow corner ledge dots in Wave-7 vector-cel style -> 4 total arcs
    expect(ctx.arc).toHaveBeenCalledTimes(4);
    expect(ledFillStyles).toContain('#FFFFFF');

    // t = 0.68s -> sin(4.76) ≈ -0.999 -> LED pulse <= 0.75 (not #FFFFFF) & steel vent alpha changes
    fillAlphasOnFillRect.length = 0;
    ledFillStyles.length = 0;
    drawPlatformsLayer(typedCtx, platforms, theme, 680, undefined, 1, 2, true);
    expect(fillAlphasOnFillRect[0]).not.toBeCloseTo(0.567, 2);
    expect(ledFillStyles).not.toContain('#FFFFFF');

    // Low tier (enableLiveOverlays = false): prime static cache, then verify 0 live steel vent fillRects & 0 glass/crystal LED arcs
    clearStaticPlatformCache(typedCtx);
    drawPlatformsLayer(typedCtx, platforms, theme, 200, undefined, 1, 1, false);
    ctx.fillRect.mockClear();
    ctx.arc.mockClear();
    ctx.drawImage.mockClear();
    drawPlatformsLayer(typedCtx, platforms, theme, 680, undefined, 1, 1, false);
    expect(ctx.drawImage).toHaveBeenCalledTimes(5);
    expect(ctx.fillRect).not.toHaveBeenCalled();
    // Zero live LEDs and zero legacy solid corner ledge dots on low tier
    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it('keeps a projected impact on its road lane and can land marks on a real raised platform', () => {
    const base = makeTickSnapshot(1, []).arena;
    const platform = base.platforms[0]!;
    const arena = {
      ...base,
      beltPlane: { groundY: 220, minZ: -120, maxZ: 120 },
      platforms: [
        { ...platform, id: 'belt_road_floor', x: 0, y: 252, w: 2000, h: 64 },
        { ...platform, id: 'ledge', x: 420, y: 90, w: 130, h: 16 },
      ],
    };
    for (const [x, y, expected] of [
      [0, 120, 120],
      [0, 245, 245],
      [420, 86, 82],
    ] as const) {
      const pool = new GroundDecalPool();
      expect(pool.spawnOnSurface(arena, x, y, 15, 'crack')).toBe(true);
      const mock = createMockCanvas2d();
      pool.draw(mock.ctx as unknown as CanvasRenderingContext2D);
      const rimY = mock.ctx.moveTo.mock.calls[0]?.[1];
      expect(Math.abs((rimY ?? Infinity) - expected)).toBeLessThan(6);
    }
  });

  it('reuses pre-allocated Particle objects (zero GC), guarantees reserved KO slots (36/18/10), and bounds GroundDecalPool cleanly', () => {
    const ps = new ParticleSystem();
    ps.setQualityProfile(120, 1, 'high');
    expect(ps.getKoReserveCap()).toBe(KO_RESERVE_HIGH);

    // Capture exact pooled object reference, expire it, then respawn and verify reuse (zero allocation!)
    ps.spawn('sparks', 0, 0, 1, '#FFF');
    const firstObjRef = ps.particles[0]!;
    ps.stepParticles(1.0);
    expect(ps.particles).toHaveLength(0);
    ps.spawn('sparks', 10, 20, 1, '#FACC15');
    expect(ps.particles[0]).toBe(firstObjRef);

    // Saturate normal pool to 120 -> KO bursts MUST still spawn cleanly into reserved KO slots
    for (let i = 0; i < 20; i++) {
      ps.spawn('sparks', i * 5, 0, 10, '#FFF');
    }
    expect(ps.particles).toHaveLength(120);
    ps.spawnKo('ko_blast_cannon', -1800, 0, 1, '#EF4444', 0, 1);
    ps.spawnKo('sparks', -1800, 0, 18, '#FEF08A', 0, 18);
    expect(ps.koParticles.length).toBe(19);
    expect(ps.particles).toHaveLength(120);

    // Stepping down to medium (18) and low (10) trims reserved KO slots cleanly
    ps.setQualityProfile(56, 0.55, 'medium');
    expect(ps.getKoReserveCap()).toBe(KO_RESERVE_MEDIUM);
    expect(ps.koParticles.length).toBeLessThanOrEqual(KO_RESERVE_MEDIUM);

    ps.setQualityProfile(20, 0.25, 'low');
    expect(ps.getKoReserveCap()).toBe(KO_RESERVE_LOW);
    expect(ps.koParticles.length).toBeLessThanOrEqual(KO_RESERVE_LOW);

    // GroundDecalPool clamps cleanly at MAX_GROUND_DECALS (12), skips on low tier, and fades out
    const snap = makeTickSnapshot(1, [makePlayer({ id: 'p1' })]);
    const decals = new GroundDecalPool();
    for (let i = 0; i < MAX_GROUND_DECALS + 5; i++) {
      expect(decals.spawnOnSurface(snap.arena, -120 + i * 15, 110, 28, 'scorch')).toBe(true);
    }
    expect(decals.getActiveCount()).toBe(MAX_GROUND_DECALS);

    const lowCanvas = createMockCanvas2d();
    decals.draw(lowCanvas.ctx as unknown as CanvasRenderingContext2D, undefined, false);
    expect(lowCanvas.ctx.fill).not.toHaveBeenCalled();
    expect(lowCanvas.ctx.drawImage).not.toHaveBeenCalled();

    const highCanvas = createMockCanvas2d();
    decals.draw(highCanvas.ctx as unknown as CanvasRenderingContext2D, undefined, true);
    expect(highCanvas.ctx.fill).toHaveBeenCalledTimes(MAX_GROUND_DECALS);
    expect(highCanvas.ctx.ellipse).not.toHaveBeenCalled();

    decals.setEnabled(false);
    expect(decals.getActiveCount()).toBe(0);
    expect(decals.spawnOnSurface(snap.arena, 0, 110, 28, 'scorch')).toBe(false);
    decals.setEnabled(true);
    expect(decals.spawnOnSurface(snap.arena, 0, 110, 28, 'scorch')).toBe(true);
    decals.step(6.0);
    expect(decals.getActiveCount()).toBe(0);
  });
});
