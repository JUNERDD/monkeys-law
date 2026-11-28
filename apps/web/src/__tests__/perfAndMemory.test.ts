import type { ServerSnapshot } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SfxEngine } from '../audio/sfxEngine.js';
import type { MediaAudioElementLike } from '../audio/sfxEngine.js';
import { getMessages } from '../i18n/index.js';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { ArenaAssetCache } from '../render/arenaAssets.js';
import { LOCAL_PLAYER_INTERP_DELAY_MS, SnapshotInterpolator } from '../render/interpolator.js';
import { isFastValidInputMessage, parseServerFrame } from '../transport/wsProtocol.js';
import { handleIncomingSnapshot } from '../ui/app/snapshotEventHandler.js';
import type { TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

const makeSnapshot = makeTickSnapshot;

function createMockCanvas() {
  const grad = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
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
  const getBoundingClientRect = vi.fn(() => ({
    left: 10,
    top: 20,
    width: 1280,
    height: 720,
  }));
  const canvas = {
    width: 1280,
    height: 720,
    clientWidth: 1280,
    clientHeight: 720,
    getContext: vi.fn(() => ctx),
    getBoundingClientRect,
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx, getBoundingClientRect };
}

class TrackingMediaAudio implements MediaAudioElementLike {
  src: string;
  loop = false;
  volume = 1;
  currentTime = 0;
  preload = 'none';
  paused = true;
  loadCount = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(src: string) {
    this.src = src;
  }

  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
  }

  load(): void {
    this.loadCount += 1;
  }
}

describe('Client Performance, Memory & Responsiveness Guarantees', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('caches canvas DOMRect across worldToScreen/screenToWorld and invalidates on resize()', () => {
    const { canvas, getBoundingClientRect } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(0);

    for (let i = 0; i < 25; i++) {
      const sc = renderer.worldToScreen(i * 10, -i * 5);
      renderer.screenToWorld(sc.x, sc.y);
    }
    expect(getBoundingClientRect).toHaveBeenCalledTimes(1);

    renderer.resize(1600, 900, 1);
    renderer.worldToScreen(0, 0);
    renderer.screenToWorld(400, 300);
    expect(getBoundingClientRect).toHaveBeenCalledTimes(2);
    renderer.dispose();
  });

  it('renders 0ms local action feedback differentially without particles and clears pulse on jab_1, KO, and hitstun', () => {
    const snap = makeSnapshot(1, [makePlayer({ id: 'local', x: 0, y: 0, actionState: 'idle' })]);

    // 1) Baseline un-triggered render at identical timestamp to measure exact tapered-slash delta
    const baselineCanvas = createMockCanvas();
    const baselineRenderer = new CanvasArenaRenderer(baselineCanvas.canvas);
    baselineRenderer.render(snap, 1000, 1 / 60, 'local');
    baselineCanvas.ctx.quadraticCurveTo.mockClear();
    baselineRenderer.render(snap, 1016, 1 / 60, 'local');
    const baselineQuadCount = baselineCanvas.ctx.quadraticCurveTo.mock.calls.length;
    baselineRenderer.dispose();

    // 2) Triggered attack feedback draws tapered cel slash smear curves with zero particle spam
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.render(snap, 1000, 1 / 60, 'local');

    renderer.triggerLocalAttackFeedback(1, '#FF595E');
    const internal = renderer as unknown as { particles: unknown[] };
    expect(internal.particles.length).toBe(0);

    ctx.quadraticCurveTo.mockClear();
    renderer.render(snap, 1016, 1 / 60, 'local');
    expect(ctx.quadraticCurveTo.mock.calls.length).toBeGreaterThan(baselineQuadCount + 4);

    // 3) Authoritative jab_1 permanently cancels the pulse so returning to idle within 115ms draws 0 extra curves
    const authAttack = makeSnapshot(2, [
      makePlayer({ id: 'local', x: 0, y: 0, actionState: 'jab_1', actionTick: 1 }),
    ]);
    renderer.render(authAttack, 1033, 1 / 60, 'local');

    ctx.quadraticCurveTo.mockClear();
    renderer.render(snap, 1049, 1 / 60, 'local');
    expect(ctx.quadraticCurveTo.mock.calls.length).toBe(baselineQuadCount);

    // 4) B12: KO (ELIMINATED) and locked states (hitstun) permanently clear active pulses
    const localFeedback = (
      renderer as unknown as {
        localFeedback: {
          drawOverlay: (c: CanvasRenderingContext2D, p: unknown) => void;
        };
      }
    ).localFeedback;
    for (const lockedSnap of [
      makeSnapshot(3, [makePlayer({ id: 'local', x: 0, y: 0, lifecycle: 'ELIMINATED' })]),
      makeSnapshot(4, [makePlayer({ id: 'local', x: 0, y: 0, actionState: 'hitstun' })]),
    ]) {
      renderer.triggerLocalAttackFeedback(1, '#FF595E');
      renderer.render(lockedSnap, 1100, 1 / 60, 'local');
      const probe = createMockCanvas();
      localFeedback.drawOverlay(probe.ctx as unknown as CanvasRenderingContext2D, snap.players[0]!);
      expect(probe.ctx.quadraticCurveTo).not.toHaveBeenCalled();
    }

    renderer.dispose();
  });

  it('lazy-loads stage backdrops on demand and evicts LRU stages clearing img.src', () => {
    const createdImages: Array<{
      src: string;
      decoding: string;
      naturalWidth: number;
      onload: (() => void) | null;
      onerror: (() => void) | null;
    }> = [];

    class FakeImage {
      src = '';
      decoding = '';
      naturalWidth = 2560;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        createdImages.push(this);
      }
    }
    vi.stubGlobal('Image', FakeImage);

    const cache = new ArenaAssetCache({ maxStageCache: 2, maxBossCache: 2 });
    cache.preloadAll();
    // Preload warms fighter portraits only; zero stages loaded at startup
    expect(cache.getCachedStageCount()).toBe(0);

    cache.getStageImage('crownhold_keep');
    const keepImg = createdImages[createdImages.length - 1]!;
    keepImg.onload?.();
    expect(cache.getStageImage('crownhold_keep')).toBe(keepImg);

    cache.getStageImage('magma_foundry');
    const magmaImg = createdImages[createdImages.length - 1]!;
    magmaImg.onload?.();
    expect(cache.getCachedStageCount()).toBe(2);

    // Touch crownhold_keep to make magma_foundry the LRU entry, then load a 3rd stage
    expect(cache.getStageImage('crownhold_keep')).toBe(keepImg);
    cache.getStageImage('astral_colosseum');
    expect(cache.getCachedStageCount()).toBe(2);
    expect(magmaImg.src).toBe('');
    expect(keepImg.src).not.toBe('');

    cache.clear();
    expect(cache.getCachedStageCount()).toBe(0);
    expect(keepImg.src).toBe('');
  });

  it('decodes async ImageBitmap portraits/backdrops, resolves midground parallax paths, and closes bitmaps on LRU eviction & clear', async () => {
    const createdImages: Array<{
      src: string;
      decoding: string;
      naturalWidth: number;
      naturalHeight: number;
      onload: (() => void) | null;
      onerror: (() => void) | null;
    }> = [];
    const createdBitmaps: Array<{
      width: number;
      height: number;
      close: ReturnType<typeof vi.fn>;
    }> = [];

    class FakeImage {
      src = '';
      decoding = '';
      naturalWidth = 256;
      naturalHeight = 256;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        createdImages.push(this);
      }
    }

    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (img: { naturalWidth: number; naturalHeight: number }) => {
        const bmp = { width: img.naturalWidth, height: img.naturalHeight, close: vi.fn() };
        createdBitmaps.push(bmp);
        return bmp;
      }),
    );

    const cache = new ArenaAssetCache({
      maxStageCache: 2,
      maxBossCache: 2,
    });

    // Load 2 boss portraits using canonical ENEMY_ARCHETYPE_CATALOG paths
    cache.getBossPortrait('warden_crag');
    const cragImg = createdImages[createdImages.length - 1]!;
    expect(cragImg.src).toBe('/art/bosses/boss-warden-crag.webp');
    cragImg.onload?.();

    cache.getBossPortrait('archon_null');
    const archonImg = createdImages[createdImages.length - 1]!;
    expect(archonImg.src).toBe('/art/bosses/boss-archon-null.webp');
    archonImg.onload?.();

    await Promise.resolve();
    await Promise.resolve();

    expect(createdBitmaps).toHaveLength(2);
    expect(cache.getBossPortrait('warden_crag')).toBe(createdBitmaps[0]);

    // Load a 3rd boss portrait -> evicts LRU (archon_null, since warden_crag was touched above)
    cache.getBossPortrait('cinder_ignis');
    expect(createdImages[createdImages.length - 1]!.src).toBe('/art/bosses/boss-cinder-ignis.webp');
    expect(createdBitmaps[1]!.close).toHaveBeenCalledTimes(1);

    // Midground PvP parallax resolves canonical biome paths
    cache.getStageParallaxMid('crownhold_keep');
    expect(createdImages[createdImages.length - 1]!.src).toBe('/art/stages/parallax-ramparts.webp');
    cache.getStageParallaxMid('emerald_canopy');
    expect(createdImages[createdImages.length - 1]!.src).toBe('/art/stages/parallax-wilds.webp');

    // Clear releases remaining decoded ImageBitmaps
    cache.clear();
    expect(createdBitmaps[0]!.close).toHaveBeenCalledTimes(1);
  });

  it('detaches HTMLImageElement via removeAttribute("src") after ImageBitmap decode without triggering onerror', async () => {
    const removedAttrs: string[] = [];
    const created: Array<{
      src: string;
      onload: (() => void) | null;
      onerror: (() => void) | null;
      srcSetToEmpty: boolean;
    }> = [];

    class SafeTeardownFakeImage {
      private _src = '';
      decoding = '';
      naturalWidth = 512;
      naturalHeight = 512;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      srcSetToEmpty = false;

      constructor() {
        created.push(this);
      }

      get src(): string {
        return this._src;
      }

      set src(v: string) {
        this._src = v;
        if (v === '') {
          this.srcSetToEmpty = true;
          this.onerror?.();
        }
      }

      removeAttribute(name: string): void {
        removedAttrs.push(name);
        if (name === 'src') this._src = '';
      }
    }

    const fakeBmp = { width: 512, height: 512, close: vi.fn() };
    vi.stubGlobal('Image', SafeTeardownFakeImage);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => fakeBmp),
    );

    const cache = new ArenaAssetCache({ maxStageCache: 1, maxBossCache: 1 });
    cache.getStageImage('crownhold_keep');
    const img = created[0]!;
    img.onload?.();
    await Promise.resolve();
    await Promise.resolve();

    expect(img.srcSetToEmpty).toBe(false);
    expect(img.onload).toBeNull();
    expect(img.onerror).toBeNull();
    expect(removedAttrs).toContain('src');
    // Texture remains valid & unpoisoned after img detachment
    expect(cache.getStageImage('crownhold_keep')).toBe(fakeBmp);
    cache.dispose();
    expect(fakeBmp.close).toHaveBeenCalledTimes(1);
  });

  it('evicts prior-locale announcer audio on setLocale, bounds story pool, and releases src on dispose', () => {
    const created: TrackingMediaAudio[] = [];
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => null,
      createMediaAudio: (src) => {
        const el = new TrackingMediaAudio(src);
        created.push(el);
        return el;
      },
      nowMs: () => now,
    });

    engine.unlock();
    // No eager 19-announcer explosion on unlock
    const announcerCountAfterUnlock = created.filter((e) => e.src.includes('/announcer/')).length;
    expect(announcerCountAfterUnlock).toBe(0);

    expect(engine.playAnnouncer('announce_ko')).toBe(true);
    const enKo = created.find((e) => e.src.endsWith('/announcer/ko.mp3'))!;
    expect(enKo).toBeDefined();

    // Switching locale releases old-locale announcer buffers immediately
    engine.setLocale('zh-CN');
    expect(enKo.paused).toBe(true);
    expect(enKo.src).toBe('');
    expect(enKo.loadCount).toBeGreaterThanOrEqual(1);

    // Story narration pool is bounded (evicts oldest beyond cache limit of 2)
    engine.playStoryNarration('ch1-intro', 'en');
    const ch1 = created.find((e) => e.src.endsWith('/story/ch1-intro.mp3'))!;
    ch1.onended?.();
    engine.playStoryNarration('ch2-intro', 'en');
    const ch2 = created.find((e) => e.src.endsWith('/story/ch2-intro.mp3'))!;
    ch2.onended?.();
    engine.playStoryNarration('ch3-intro', 'en');
    expect(ch1.src).toBe('');
    expect(ch1.loadCount).toBeGreaterThanOrEqual(1);

    // Dispose releases remaining BGM & voice elements cleanly
    now += 400;
    engine.playAnnouncer('announce_fight');
    const zhFight = created.find((e) => e.src.endsWith('/announcer/zh/fight.mp3'))!;
    engine.dispose();
    expect(zhFight.src).toBe('');
    expect(zhFight.loadCount).toBeGreaterThanOrEqual(1);
    expect(created.every((e) => e.src === '')).toBe(true);
  });

  it('reuses static platform/prop refs and samples local player with reduced latency vs remote players', () => {
    const interp = new SnapshotInterpolator(20, 75);
    const s1 = makeSnapshot(1, [
      makePlayer({ id: 'local', x: 0, y: 0 }),
      makePlayer({ id: 'remote', x: 0, y: 0 }),
    ]);
    const s2 = makeSnapshot(2, [
      makePlayer({ id: 'local', x: 100, y: 0 }),
      makePlayer({ id: 'remote', x: 100, y: 0 }),
    ]);

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    // At nowMs=1125: remote renderTime=1050 (t=0.5 -> x=50); local renderTime=1125-28=1097 (t=0.97 -> x=97)
    const frame = interp.sample(1125, {
      playerId: 'local',
      aimX: 0,
      aimY: -1,
      hasAim: true,
      localDashing: true,
      localFacing: -1,
    });
    expect(frame).not.toBeNull();
    const local = frame!.snapshot.players.find((p) => p.id === 'local')!;
    const remote = frame!.snapshot.players.find((p) => p.id === 'remote')!;
    expect(remote.x).toBeCloseTo(50, 3);
    expect(local.x).toBeCloseTo(100 - LOCAL_PLAYER_INTERP_DELAY_MS + 25, 3);
    expect(local.x).toBeGreaterThan(remote.x);
    expect(local.dashing).toBe(true);
    expect(local.facing).toBe(-1);

    // Unchanged static platform & prop keep exact object references without clone churn
    expect(frame!.snapshot.arena.platforms[0]).toBe(s2.arena.platforms[0]);
    expect(frame!.snapshot.arena.props[0]).toBe(s2.arena.props[0]);
  });

  it('validates fast SNAPSHOT & INPUT frames while rejecting malformed payloads cleanly', () => {
    const onProtocolError = vi.fn();
    const validSnap = makeSnapshot(5, [makePlayer({ id: 'p1' })]);
    const okMsg = parseServerFrame(
      JSON.stringify({ type: 'SNAPSHOT', snapshot: validSnap }),
      onProtocolError,
    );
    expect(okMsg?.type).toBe('SNAPSHOT');
    expect(onProtocolError).not.toHaveBeenCalled();

    // Malformed snapshots are rejected with PROTOCOL_ERROR
    const badPayloads = [
      { type: 'SNAPSHOT', snapshot: null },
      { type: 'SNAPSHOT', snapshot: { ...validSnap, phase: 'BOGUS_PHASE' } },
      {
        type: 'SNAPSHOT',
        snapshot: { ...validSnap, arena: { ...validSnap.arena, mapId: 'unknown_map' } },
      },
      {
        type: 'SNAPSHOT',
        snapshot: { ...validSnap, players: [{ ...makePlayer(), fighterId: 'not_a_fighter' }] },
      },
      {
        type: 'SNAPSHOT',
        snapshot: { ...validSnap, players: [{ ...makePlayer(), x: Number.NaN }] },
      },
    ];
    for (const bad of badPayloads) {
      expect(parseServerFrame(JSON.stringify(bad), onProtocolError)).toBeNull();
    }
    expect(onProtocolError).toHaveBeenCalledTimes(badPayloads.length);

    expect(
      isFastValidInputMessage({
        type: 'INPUT',
        seq: 1,
        moveX: 0.5,
        moveY: -1,
        jump: true,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    expect(
      isFastValidInputMessage({
        type: 'INPUT',
        seq: -1,
        moveX: 2,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(false);
  });

  it('throttles smooth boss HP updates to 10Hz while still dispatching boss phase/enrage/KO immediately', () => {
    let currentHud: ServerSnapshot | null = null;
    const setHudSnapshot = vi.fn(
      (updater: (prev: ServerSnapshot | null) => ServerSnapshot | null) => {
        currentHud = updater(currentHud);
      },
    );
    const deps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: null },
        sampledLocalPlayerRef: { current: null },
        lastProcessedEventTickRef: { current: -1 },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'ROUND_ACTIVE' as const },
        isPveModeRef: { current: true },
        rendererRef: { current: null },
        localeRef: { current: 'en' as const },
        messagesRef: { current: getMessages('en') },
      },
      sfx: { play: vi.fn(), playAnnouncer: vi.fn() },
      interpolator: { push: vi.fn() },
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setRevealCards: vi.fn(),
      setHudSnapshot,
    } as unknown as TransportCallbackDeps;

    const tick3 = makeSnapshot(3, [
      makePlayer({ id: 'p1' }),
      makePlayer({ id: 'boss1', role: 'boss', team: 'enemies', hp: 500, maxHp: 500, bossPhase: 1 }),
    ]);
    handleIncomingSnapshot(deps, tick3);
    expect(currentHud).toBe(tick3);

    // Tick 4: only boss HP ticks down -> stays on tick3 (throttled to 10Hz)
    const tick4 = makeSnapshot(4, [
      makePlayer({ id: 'p1' }),
      makePlayer({ id: 'boss1', role: 'boss', team: 'enemies', hp: 485, maxHp: 500, bossPhase: 1 }),
    ]);
    handleIncomingSnapshot(deps, tick4);
    expect(currentHud).toBe(tick3);

    // Tick 5: boss phase shifts -> immediately updates HUD without waiting for tick 6
    const tick5 = makeSnapshot(5, [
      makePlayer({ id: 'p1' }),
      makePlayer({ id: 'boss1', role: 'boss', team: 'enemies', hp: 300, maxHp: 500, bossPhase: 2 }),
    ]);
    handleIncomingSnapshot(deps, tick5);
    expect(currentHud).toBe(tick5);
  });
});
