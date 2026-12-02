import { PLAYER_BASE_RADIUS, getMapCatalogEntry } from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  PackedArena,
  PackedArenaEvent,
  PackedPlayer,
  PackedPveState,
} from '@monkeys-law/shared';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import {
  CANONICAL_FIGHTER_WORLD_HEIGHT,
  COMPACT_AUTO_MIN_ZOOM,
  MIN_COMPACT_FIGHTER_CSS_PX,
} from '../render/arena/arenaCameraFraming.js';
import { computeMagnifierLayoutBounds } from '../render/arena/offscreenMagnifierLayout.js';
import { drawOffScreenMagnifiers } from '../render/arena/offscreenMagnifiers.js';
import {
  computeArenaSafeInsets,
  invalidateSafeAreaInsetsCache,
  readSafeAreaInsetsFromDom,
  resetSafeAreaProbeForTests,
} from '../ui/app/arenaSafeInsets.js';
import {
  resetTouchHudBridgeForTests,
  retainTouchHudHeaderMount,
  shouldActivateTouchHudHeader,
} from '../ui/mobile/touchHudMode.js';
import { PhaseBanners } from '../ui/PhaseBanners.js';
import type { AnnouncementToast } from '../ui/PhaseBanners.js';
import { TopRuleBar } from '../ui/TopRuleBar.js';
import { captureElementTree, findElements, renderWithLocale } from './uiTestUtils.js';

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Alice',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 120,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: PLAYER_BASE_RADIUS,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 2,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 54,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: 'katana',
    heldItemUses: 4,
    heldItemMaxUses: 6,
    koType: null,
    upSpecialCooldownRatio: 0.35,
    downSpecialCooldownRatio: 0,
    ultimateCharge: 78,
    ultimateActiveTicks: 0,
    comboCount: 2,
    comboDamage: 18,
    activeWeaponKind: null,
    ...overrides,
  };
}

function makeWideArena(overrides: Partial<PackedArena> = {}): PackedArena {
  const colossal = getMapCatalogEntry('astral_colosseum');
  return {
    mapId: 'astral_colosseum',
    radius: 2500,
    baseRadius: 2500,
    minRadius: 480,
    shrinkWarning: false,
    suddenDeath: false,
    bumpBorder: false,
    gravityX: 0,
    gravityY: 1500,
    frictionMult: 1,
    themeTint: null,
    lavaY: null,
    blastZone: { left: -2800, right: 2800, top: -1400, bottom: 1200 },
    playableBounds: { left: -2500, right: 2500, top: -500, bottom: 560 },
    worldBounds: { ...colossal.worldBounds },
    platforms: [
      {
        id: 'main_deck',
        x: 0,
        y: 220,
        vx: 0,
        vy: 0,
        w: 960,
        h: 36,
        passThrough: false,
        kind: 'solid',
        material: 'stone',
        state: 'intact',
      },
    ],
    props: [],
    ...overrides,
  };
}

function makeSampleRule(slotIndex = 0): ActiveRuleSlot {
  return {
    slotIndex,
    activatedAtRound: 1,
    status: 'ACTIVE',
    evictVotes: 0,
    rule: {
      id: `mod_rule_${slotIndex}`,
      title: 'Moon Gravity',
      titleZh: '月球重力',
      monkeyPawNote: 'Higher jumps, slower landings.',
      monkeyPawNoteZh: '跳得更高，落地更慢。',
      category: 'physics',
      iconEmoji: '🌙',
      fairnessMode: 'monkey_paw_twist',
      origin: 'compiled',
    },
  };
}

function createMockCanvasCtx() {
  const translates: Array<[number, number]> = [];
  const texts: string[] = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn((x: number, y: number) => {
      translates.push([x, y]);
    }),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn((t: string) => {
      texts.push(t);
    }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, translates, texts };
}

function stubViewport(options: {
  readonly width: number;
  readonly height: number;
  readonly coarse: boolean;
}) {
  const prevWindow = globalThis.window;
  vi.stubGlobal('window', {
    innerWidth: options.width,
    innerHeight: options.height,
    visualViewport: {
      width: options.width,
      height: options.height,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    matchMedia: vi.fn((q: string) => ({
      matches: q.includes('coarse') ? options.coarse : !options.coarse,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  return () => {
    vi.unstubAllGlobals();
    if (prevWindow !== undefined) {
      globalThis.window = prevWindow;
    }
  };
}

afterEach(() => {
  resetSafeAreaProbeForTests();
  resetTouchHudBridgeForTests();
  vi.unstubAllGlobals();
});

describe('DOM-probe arenaSafeInsets & compact landscape / portrait escape readability', () => {
  it('measures safe-area insets strictly via DOM layout probe without NaN and refreshes on cache invalidation', () => {
    let probeRect = { top: 0, left: 47, width: 47, height: 21 };
    const getComputedStyleSpy = vi.fn(() => ({
      getPropertyValue: () => 'env(safe-area-inset-top, 0px)',
    }));
    vi.stubGlobal('getComputedStyle', getComputedStyleSpy);

    const createdNodes: Array<Record<string, unknown>> = [];
    const fakeDoc = {
      querySelector: vi.fn(() => null),
      body: {
        appendChild: vi.fn((node: Record<string, unknown>) => {
          node['parentNode'] = fakeDoc.body;
          node['isConnected'] = true;
          createdNodes.push(node);
          return node;
        }),
      },
      createElement: vi.fn(() => ({
        style: { cssText: '' },
        parentNode: null,
        isConnected: false,
        offsetTop: 0,
        offsetLeft: 0,
        offsetWidth: 0,
        offsetHeight: 0,
        setAttribute: vi.fn(),
        remove: vi.fn(),
        getBoundingClientRect: () => ({ ...probeRect }),
      })),
    } as unknown as Document;

    const first = readSafeAreaInsetsFromDom(fakeDoc);
    expect(first).toEqual({ top: 0, bottom: 21, left: 47, right: 47 });
    expect(getComputedStyleSpy).not.toHaveBeenCalled();

    // Cached until invalidated
    probeRect = { top: 47, left: 0, width: 0, height: 34 };
    expect(readSafeAreaInsetsFromDom(fakeDoc)).toEqual({ top: 0, bottom: 21, left: 47, right: 47 });

    invalidateSafeAreaInsetsCache();
    const rotated = readSafeAreaInsetsFromDom(fakeDoc);
    expect(rotated).toEqual({ top: 47, bottom: 34, left: 0, right: 0 });
    expect(Object.values(rotated).every((n) => Number.isFinite(n) && n >= 0)).toBe(true);
    expect(createdNodes).toHaveLength(1);
  });

  it('computes exact compact landscape & portrait-escape insets (zero joystick/button height) and guarantees >= 28 CSS px fighter height', () => {
    // 1) Compact landscape (844x390 notch phone): never subtracts 180px buttons or joystick width
    const landscapeNoBoss = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 844,
      viewportHeight: 390,
      isTouchHud: true,
      safeAreaInsets: { top: 0, bottom: 21, left: 47, right: 47 },
    });
    expect(landscapeNoBoss).toEqual({ top: 42, bottom: 12, left: 47, right: 47 });

    const landscapeWithBoss = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: true,
      isBeltScrollCombat: true,
      viewportWidth: 844,
      viewportHeight: 390,
      isTouchHud: true,
      safeAreaInsets: { top: 0, bottom: 34, left: 47, right: 47 },
    });
    expect(landscapeWithBoss).toEqual({ top: 58, bottom: 17, left: 47, right: 47 });

    // 2) Compact portrait escape mode (375x667 "Continue in Portrait")
    const portraitEscape = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 375,
      viewportHeight: 667,
      isTouchHud: true,
      safeAreaInsets: { top: 20, bottom: 0, left: 0, right: 0 },
    });
    expect(portraitEscape).toEqual({ top: 66, bottom: 12, left: 8, right: 8 });

    // 3) Verify default new ArenaCamera() rendered fighter height >= 28 CSS px across compact
    //    landscape & portrait viewports in BOTH PvP (personal default) and PvE (auto default)
    const landscapeSmall = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 667,
      viewportHeight: 375,
      isTouchHud: true,
      safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    const portraitSmall = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 360,
      viewportHeight: 640,
      isTouchHud: true,
      safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    const arena = makeWideArena();
    const dispersed = [
      makePlayer({ id: 'p1', x: -2100, y: 120, facing: 1 }),
      makePlayer({ id: 'p2', x: 2100, y: -320, facing: -1 }),
    ];

    for (const scenario of [
      { w: 844, h: 390, insets: landscapeNoBoss },
      { w: 844, h: 390, insets: landscapeWithBoss },
      { w: 667, h: 375, insets: landscapeSmall },
      { w: 375, h: 667, insets: portraitEscape },
      { w: 360, h: 640, insets: portraitSmall },
    ]) {
      for (const isPve of [false, true] as const) {
        const cam = new ArenaCamera();
        cam.resize(scenario.w, scenario.h);
        cam.setSafeInsets(scenario.insets);
        cam.update(arena, dispersed, false, isPve, 'p1', 0);

        const fighterHeightPx = cam.activeScale * CANONICAL_FIGHTER_WORLD_HEIGHT;
        expect(cam.camZoom).toBeGreaterThanOrEqual(COMPACT_AUTO_MIN_ZOOM);
        expect(fighterHeightPx).toBeGreaterThanOrEqual(MIN_COMPACT_FIGHTER_CSS_PX - 0.01);
      }
    }
  });
});

describe('Camera minZoom >= 0.58, Local-Player Viewport Tethering, Belt-Scroll Stages & Offscreen Magnifiers', () => {
  it('tethers local player inside safe viewport on 5000w dispersed PvP while keeping manual global unclamped and enforcing compact readability in personal mode', () => {
    const arena = makeWideArena();
    const localLeft = makePlayer({ id: 'p1', x: -2200, y: 140, facing: -1 });
    const farRight = makePlayer({ id: 'p2', x: 2200, y: -420, facing: -1 });
    const insets = computeArenaSafeInsets({
      isInRoom: true,
      activePhase: 'ROUND_ACTIVE',
      hasBossBar: false,
      isBeltScrollCombat: false,
      viewportWidth: 844,
      viewportHeight: 390,
      isTouchHud: true,
      safeAreaInsets: { top: 0, bottom: 21, left: 47, right: 47 },
    });

    const cam = new ArenaCamera();
    cam.resize(844, 390);
    cam.setSafeInsets(insets);
    cam.cameraMode = 'auto';
    cam.update(arena, [localLeft, farRight], false, false, 'p1', 0);

    expect(cam.camZoom).toBeGreaterThanOrEqual(COMPACT_AUTO_MIN_ZOOM);
    const screenLocal = cam.worldToScreen(localLeft.x, localLeft.y, { left: 0, top: 0 });
    expect(screenLocal.x).toBeGreaterThanOrEqual(insets.left + 20);
    expect(screenLocal.x).toBeLessThanOrEqual(844 - insets.right - 20);
    expect(screenLocal.y).toBeGreaterThanOrEqual(insets.top + 16);
    expect(screenLocal.y).toBeLessThanOrEqual(390 - insets.bottom - 16);

    // Manual 'global' mode must NEVER be clamped by compact minZoom
    cam.reset();
    cam.cameraMode = 'global';
    cam.update(arena, [localLeft, farRight], false, false, 'p1', 0);
    expect(cam.camZoom).toBeLessThan(COMPACT_AUTO_MIN_ZOOM);

    // Manual 'personal' mode on compact 844x390 lifts zoom to guarantee >= 28 CSS px readability
    cam.reset();
    cam.cameraMode = 'personal';
    cam.update(arena, [localLeft, farRight], false, false, 'p1', 0);
    expect(cam.camZoom).toBeGreaterThanOrEqual(COMPACT_AUTO_MIN_ZOOM);
    expect(cam.activeScale * CANONICAL_FIGHTER_WORLD_HEIGHT).toBeGreaterThanOrEqual(
      MIN_COMPACT_FIGHTER_CSS_PX - 0.01,
    );

    // Manual 'personal' mode on desktop 1280x720 stays at 0.92
    const desktopCam = new ArenaCamera();
    desktopCam.resize(1280, 720);
    desktopCam.cameraMode = 'personal';
    desktopCam.update(arena, [localLeft, farRight], false, false, 'p1', 0);
    expect(desktopCam.camZoom).toBeCloseTo(0.92, 2);
  });

  it('never zooms PvE belt-scroll personal mode wider than auto on desktop or compact viewports', () => {
    const beltArena = makeWideArena({
      mapId: 'crownhold_keep',
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220 },
      blastZone: { left: 0, right: 5400, top: -900, bottom: 900 },
      playableBounds: { left: 200, right: 5200, top: -300, bottom: 500 },
    });
    const hero = makePlayer({ id: 'h1', team: 'heroes', x: 960, y: 198, z: 0 });
    const boss = makePlayer({
      id: 'e_boss',
      team: 'enemies',
      role: 'boss',
      x: 1620,
      y: 198,
      z: 0,
    });

    const viewports = [
      { w: 1280, h: 720, hasBossBar: false, isTouchHud: false },
      { w: 1280, h: 720, hasBossBar: true, isTouchHud: false },
      { w: 844, h: 390, hasBossBar: false, isTouchHud: true },
      { w: 844, h: 390, hasBossBar: true, isTouchHud: true },
    ];

    for (const vp of viewports) {
      const insets = computeArenaSafeInsets({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        hasBossBar: vp.hasBossBar,
        isBeltScrollCombat: true,
        viewportWidth: vp.w,
        viewportHeight: vp.h,
        isTouchHud: vp.isTouchHud,
        safeAreaInsets:
          vp.w === 844
            ? { top: 0, bottom: vp.hasBossBar ? 34 : 21, left: 47, right: 47 }
            : { top: 0, bottom: 0, left: 0, right: 0 },
      });

      const camAuto = new ArenaCamera();
      camAuto.resize(vp.w, vp.h);
      camAuto.setSafeInsets(insets);
      camAuto.cameraMode = 'auto';
      camAuto.update(beltArena, [hero, boss], false, true, 'h1', 0);

      const camPersonal = new ArenaCamera();
      camPersonal.resize(vp.w, vp.h);
      camPersonal.setSafeInsets(insets);
      camPersonal.cameraMode = 'personal';
      camPersonal.update(beltArena, [hero, boss], false, true, 'h1', 0);

      expect(camPersonal.camZoom).toBeGreaterThanOrEqual(camAuto.camZoom - 1e-6);
      if (vp.w === 844) {
        expect(camAuto.activeScale * CANONICAL_FIGHTER_WORLD_HEIGHT).toBeGreaterThanOrEqual(
          MIN_COMPACT_FIGHTER_CSS_PX - 0.01,
        );
        expect(camPersonal.activeScale * CANONICAL_FIGHTER_WORLD_HEIGHT).toBeGreaterThanOrEqual(
          MIN_COMPACT_FIGHTER_CSS_PX - 0.01,
        );
      }
    }
  });

  it('defaults un-overridden ArenaCamera to auto squad+boss framing in non-belt PvE and falls back PvE spectators from personal to auto while downed co-op heroes follow nearest teammate', () => {
    const arena = makeWideArena({ mapId: 'neon_arcade' });
    const heroLeft = makePlayer({ id: 'h1', team: 'heroes', role: 'hero', x: -640, y: 120 });
    const heroRight = makePlayer({ id: 'h2', team: 'heroes', role: 'hero', x: 180, y: 120 });
    const boss = makePlayer({
      id: 'e_boss',
      team: 'enemies',
      role: 'boss',
      x: 740,
      y: 80,
    });
    const farMinion = makePlayer({
      id: 'e_minion',
      team: 'enemies',
      role: 'minion',
      x: 2350,
      y: 120,
    });
    const actors = [heroLeft, heroRight, boss, farMinion];

    // 1) Un-overridden new ArenaCamera() uses 'auto' squad+boss framing when isPve = true
    const defaultPveCam = new ArenaCamera();
    defaultPveCam.resize(1280, 720);
    defaultPveCam.update(arena, actors, false, true, 'h1', 0);

    const explicitAutoCam = new ArenaCamera();
    explicitAutoCam.resize(1280, 720);
    explicitAutoCam.cameraMode = 'auto';
    explicitAutoCam.update(arena, actors, false, true, 'h1', 0);

    const explicitPersonalCam = new ArenaCamera();
    explicitPersonalCam.resize(1280, 720);
    explicitPersonalCam.cameraMode = 'personal';
    explicitPersonalCam.update(arena, actors, false, true, 'h1', 0);

    expect(defaultPveCam.camWorldX).toBeCloseTo(explicitAutoCam.camWorldX, 6);
    expect(defaultPveCam.camWorldY).toBeCloseTo(explicitAutoCam.camWorldY, 6);
    expect(defaultPveCam.camZoom).toBeCloseTo(explicitAutoCam.camZoom, 6);
    expect(Math.abs(defaultPveCam.camWorldX - explicitPersonalCam.camWorldX)).toBeGreaterThan(200);
    expect(explicitPersonalCam.camZoom).toBeCloseTo(0.92, 2);

    // 2) PvE spectators (localPlayerId = null or SPECTATOR_QUEUED) fall back to 'auto' squad+boss framing even in 'personal' mode
    const nullSpecCam = new ArenaCamera();
    nullSpecCam.resize(1280, 720);
    nullSpecCam.cameraMode = 'personal';
    nullSpecCam.update(arena, actors, false, true, null, 0);
    expect(nullSpecCam.camWorldX).toBeCloseTo(explicitAutoCam.camWorldX, 6);
    expect(nullSpecCam.camWorldY).toBeCloseTo(explicitAutoCam.camWorldY, 6);
    expect(nullSpecCam.camZoom).toBeCloseTo(explicitAutoCam.camZoom, 6);

    const queuedSpec = makePlayer({
      id: 'spec_q',
      team: 'heroes',
      lifecycle: 'SPECTATOR_QUEUED',
      stocks: 0,
      x: -640,
      y: 120,
    });
    const queuedSpecCam = new ArenaCamera();
    queuedSpecCam.resize(1280, 720);
    queuedSpecCam.cameraMode = 'personal';
    queuedSpecCam.update(arena, [...actors, queuedSpec], false, true, 'spec_q', 0);
    expect(queuedSpecCam.camWorldX).toBeCloseTo(explicitAutoCam.camWorldX, 6);
    expect(queuedSpecCam.camWorldY).toBeCloseTo(explicitAutoCam.camWorldY, 6);
    expect(queuedSpecCam.camZoom).toBeCloseTo(explicitAutoCam.camZoom, 6);

    // 3) Downed/eliminated co-op hero (localRecord !== null) who explicitly chose 'personal' still follows nearest living teammate
    const downedHero = makePlayer({
      id: 'h_down',
      team: 'heroes',
      role: 'hero',
      lifecycle: 'ELIMINATED',
      stocks: 0,
      x: -600,
      y: 120,
    });
    const downedCam = new ArenaCamera();
    downedCam.resize(1280, 720);
    downedCam.cameraMode = 'personal';
    downedCam.update(arena, [...actors, downedHero], false, true, 'h_down', 0);
    expect(downedCam.camWorldX).toBeCloseTo(heroLeft.x, 1);
    expect(downedCam.camZoom).toBeCloseTo(0.92, 2);

    // 4) Belt-scroll PvE spectator in 'personal' mode falls back to living squad centroid
    const beltArena = makeWideArena({
      mapId: 'crownhold_keep',
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220 },
      blastZone: { left: 0, right: 5400, top: -900, bottom: 900 },
      playableBounds: { left: 200, right: 5200, top: -300, bottom: 500 },
    });
    const beltH1 = makePlayer({ id: 'bh1', team: 'heroes', x: 1400, y: 198, z: 0 });
    const beltH2 = makePlayer({ id: 'bh2', team: 'heroes', x: 2200, y: 198, z: 0 });
    const beltSpec = makePlayer({
      id: 'bspec',
      team: 'heroes',
      lifecycle: 'SPECTATOR_QUEUED',
      stocks: 0,
      x: 1400,
      y: 198,
      z: 0,
    });
    const beltSpecCam = new ArenaCamera();
    beltSpecCam.resize(1280, 720);
    beltSpecCam.cameraMode = 'personal';
    beltSpecCam.update(beltArena, [beltH1, beltH2, beltSpec], false, true, 'bspec', 0);
    expect(beltSpecCam.camWorldX).toBeCloseTo(1800, 1);
  });

  it.each(['auto', 'personal'] as const)(
    'tracks the living local hero across the whole road in %s mode',
    (mode) => {
      const beltArena = makeWideArena({
        mapId: 'crownhold_keep',
        beltPlane: { minZ: -140, maxZ: 140, groundY: 220 },
        blastZone: { left: 0, right: 5400, top: -900, bottom: 900 },
        playableBounds: { left: 200, right: 5200, top: -300, bottom: 500 },
      });
      const cam = new ArenaCamera();
      cam.resize(844, 390);
      cam.setSafeInsets({ top: 42, bottom: 12, left: 47, right: 47 });
      cam.cameraMode = mode;

      // At the west end, keep the whole view on the authored road.
      const heroLeft = makePlayer({ id: 'h1', team: 'heroes', x: 520, y: 198, z: 0 });
      const bossRight = makePlayer({
        id: 'e_boss',
        team: 'enemies',
        role: 'boss',
        x: 2100,
        y: 198,
        z: 0,
      });
      cam.update(beltArena, [heroLeft, bossRight], false, true, 'h1', 0);

      const halfVisW = (750 * 0.5) / cam.activeScale;
      expect(halfVisW * 2).toBeLessThan(1880);
      expect(cam.camWorldX).toBeLessThan(1340 - 150);
      expect(cam.camWorldX).toBeGreaterThanOrEqual(200 + halfVisW - 1);

      // A far-away boss never pulls the camera off the player.
      const heroRight = makePlayer({ id: 'h1', team: 'heroes', x: 4100, y: 198, z: 0 });
      cam.update(beltArena, [heroRight, bossRight], false, true, 'h1', 1 / 30);
      expect(cam.worldToScreen(heroRight.x, heroRight.y, { left: 0, top: 0 }).x).toBeLessThan(
        844 - 47,
      );
      for (let i = 0; i < 60; i++) {
        cam.update(beltArena, [heroRight, bossRight], false, true, 'h1', 1 / 30);
      }
      expect(cam.camWorldX).toBeGreaterThan(3500);
      expect(cam.camWorldX).toBeLessThanOrEqual(5200 - halfVisW + 1);
    },
  );

  it('shifts offscreen magnifiers clear of mobile bottom touch corners, scales top-left PvE offset proportionally, and shows PvE enemy/ledge/hazard cues when minimap is hidden', () => {
    const cam = new ArenaCamera();
    cam.resize(844, 390);
    cam.setSafeInsets({ top: 42, bottom: 12, left: 47, right: 47 });
    const arena = makeWideArena({
      lavaY: 420,
      props: [
        {
          id: 'barrel_1',
          kind: 'barrel',
          x: 1900,
          y: 100,
          vx: 0,
          vy: 0,
          w: 36,
          h: 44,
          hp: 20,
          maxHp: 20,
          state: 'ignited',
        },
      ],
    });
    const localOffStage = makePlayer({ id: 'h1', team: 'heroes', x: -1600, y: 120 });
    const botLeftAlly = makePlayer({ id: 'h2', team: 'heroes', x: -2400, y: 800 });
    const botRightBoss = makePlayer({
      id: 'b1',
      team: 'enemies',
      role: 'boss',
      x: 1800,
      y: 800,
      hp: 300,
      maxHp: 500,
    });
    const offscreenMinion = makePlayer({
      id: 'm1',
      team: 'enemies',
      role: 'minion',
      x: 1600,
      y: 0,
      hp: 40,
      maxHp: 60,
    });

    cam.update(
      arena,
      [localOffStage, botLeftAlly, botRightBoss, offscreenMinion],
      false,
      true,
      'h1',
      0,
    );

    const bounds = computeMagnifierLayoutBounds(cam, true);
    // Top-left avoidance scales proportionally (~203px on 844w instead of hardcoded 296px)
    expect(bounds.topLeftAvoidX).toBeLessThan(240);
    expect(bounds.topLeftAvoidX).toBeGreaterThanOrEqual(132);

    const { ctx, translates, texts } = createMockCanvasCtx();
    drawOffScreenMagnifiers(
      ctx,
      cam,
      [localOffStage, botLeftAlly, botRightBoss, offscreenMinion],
      1000,
      true,
      true,
      false,
      { showMinimap: false, arena, touchSafeZones: true, localPlayerId: 'h1' },
    );

    // Every indicator must stay outside bottom-left & bottom-right touch control corners
    expect(translates.length).toBeGreaterThanOrEqual(4);
    for (const [bx, by] of translates) {
      const inBottomLeftTouch = bx < bounds.touchLeftEdge - 0.5 && by > bounds.touchTopY + 0.5;
      const inBottomRightTouch = bx > bounds.touchRightEdge + 0.5 && by > bounds.touchTopY + 0.5;
      expect(inBottomLeftTouch).toBe(false);
      expect(inBottomRightTouch).toBe(false);
    }

    // Off-screen recovery ledge ('▲') and PvE enemy / hazard ('!') cues drawn when minimap is hidden
    expect(texts).toContain('▲');
    expect(texts).toContain('!');
  });
});

describe('Mode-Aware TouchHudHeader, Activation Gate, TopRuleBar Coordination & Short-Screen Alert Compression', () => {
  it('activates TouchHudHeader for 840x690 foldable, 960x540 phone, and touch inputMode while sparing split-screen Windows touch laptops', () => {
    expect(
      shouldActivateTouchHudHeader({
        inputMode: 'keyboard',
        isTouchPrimary: true,
        viewportWidth: 840,
      }),
    ).toBe(true);
    expect(
      shouldActivateTouchHudHeader({
        inputMode: 'keyboard',
        isTouchPrimary: true,
        viewportWidth: 960,
      }),
    ).toBe(true);
    expect(
      shouldActivateTouchHudHeader({
        inputMode: 'touch',
        isTouchPrimary: false,
        viewportWidth: 1280,
      }),
    ).toBe(true);
    // Split-screen Windows touch laptop: fine pointer (`isTouchPrimary: false`), keyboard mode -> MUST stay desktop HUD!
    expect(
      shouldActivateTouchHudHeader({
        inputMode: 'keyboard',
        isTouchPrimary: false,
        viewportWidth: 900,
      }),
    ).toBe(false);
    // iPad >= 1024px using keyboard/gamepad -> desktop HUD
    expect(
      shouldActivateTouchHudHeader({
        inputMode: 'gamepad',
        isTouchPrimary: true,
        viewportWidth: 1024,
      }),
    ).toBe(false);
  });

  it('renders PvP TouchHudHeader with stocks, damage%, 0-99% ult, weapon ammo, Ink Forge chalk meter, rules badge, and hides bottom rails', () => {
    const cleanup = stubViewport({ width: 844, height: 390, coarse: true });
    try {
      const local = makePlayer({
        id: 'p1',
        name: 'Alice',
        damagePct: 62,
        stocks: 2,
        ultimateCharge: 84,
        chalk: 73,
        heldItem: 'katana',
        heldItemUses: 3,
        heldItemMaxUses: 6,
      });
      const rival = makePlayer({
        id: 'p2',
        name: 'Bob',
        damagePct: 118,
        stocks: 1,
        ultimateCharge: 40,
      });
      const rules = [makeSampleRule(0), makeSampleRule(1)];

      const html = renderWithLocale(
        'en',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 55,
          round: 2,
          totalRounds: 5,
          shrinkWarning: false,
          suddenDeath: false,
          maxStocks: 3,
          activeMapId: 'astral_colosseum',
          localPlayer: local,
          localPlayerId: 'p1',
          players: [local, rival],
          packedPlayers: [local, rival],
          arenaEvents: [],
          pveState: null,
          wishSlots: [],
          toasts: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          cameraMode: 'auto',
          activeRules: rules,
          sketchEnabled: true,
          inputMode: 'touch',
          onChangeCameraMode: () => {},
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
          onOpenMatchMenu: () => {},
        }),
      );

      expect(html).toContain('data-testid="touch-hud-header"');
      expect(html).toContain('data-testid="touch-hud-menu-btn"');
      expect(html).toContain('data-testid="touch-hud-local-stats"');
      expect(html).toContain('62%');
      expect(html).toContain('data-testid="touch-hud-ult-badge"');
      expect(html).toContain('ULT 84%');
      expect(html).toContain('data-testid="touch-hud-weapon-ammo"');
      expect(html).toContain('3/6');
      expect(html).toContain('data-testid="touch-hud-skill-cds"');
      expect(html).toContain('data-testid="touch-hud-opponent-p2"');
      expect(html).toContain('118%');
      expect(html).toContain('data-testid="touch-hud-chalk-meter"');
      expect(html).toContain('73/100');
      expect(html).toContain('data-testid="touch-hud-rules-btn"');
      expect(html).toContain('Rules 2');

      // Bottom-corner fighter dock & bottom utility rail MUST be hidden on touch combat
      expect(html).not.toContain('data-testid="pvp-fighter-dock"');
      expect(html).not.toContain('data-testid="bottom-utility-rail"');

      // TopRuleBar collapses into compact badge standalone on touch, and yields completely when TouchHudHeader is mounted
      const compactStandaloneRuleBar = renderWithLocale(
        'en',
        createElement(TopRuleBar, { activeRules: rules, isPve: false }),
      );
      expect(compactStandaloneRuleBar).toContain('data-testid="top-rule-bar-compact-badge"');
      expect(compactStandaloneRuleBar).toContain('Rules 2');

      const release = retainTouchHudHeaderMount();
      try {
        const suppressedRuleBar = renderWithLocale(
          'en',
          createElement(TopRuleBar, { activeRules: rules, isPve: false }),
        );
        expect(suppressedRuleBar).toBe('');
      } finally {
        release();
      }
    } finally {
      cleanup();
    }
  });

  it('preserves 2.5D Belt-Scroll PvE party HUD fields, downed/revive banner, and top-docked BossHealthBar (never bottom-3)', () => {
    const cleanup = stubViewport({ width: 844, height: 390, coarse: true });
    try {
      const hero = makePlayer({
        id: 'h1',
        name: 'Bramble',
        team: 'heroes',
        role: 'hero',
        hp: 190,
        maxHp: 240,
        mana: 72,
        maxMana: 100,
        level: 4,
        potions: 2,
        tonics: 1,
        companionId: 'pippin_jay',
        ultimateCharge: 55,
      });
      const downedAlly = makePlayer({
        id: 'h2',
        name: 'Peachy',
        team: 'heroes',
        role: 'ally',
        lifecycle: 'ELIMINATED',
        downedReviveProgress: 0.45,
      });
      const boss = makePlayer({
        id: 'e_boss',
        name: 'Archon Null',
        team: 'enemies',
        role: 'boss',
        enemyKind: 'archon_null',
        hp: 410,
        maxHp: 780,
        bossPhase: 2,
        bossEnraged: true,
      });
      const beltPveState: PackedPveState = {
        missionId: 'ch1_crownhold_keep',
        isSideQuest: false,
        chapterNumber: 1,
        chapterTitle: 'Siege of Crownhold Keep',
        chapterTitleZh: '王冠堡垒围攻战',
        difficulty: 'normal',
        stageStyle: 'belt_scroll',
        waveIndex: 3,
        totalWaves: 3,
        enemiesRemaining: 1,
        enemiesDefeatedTotal: 15,
        partyGold: 320,
        heroProgress: {
          h1: {
            level: 4,
            xp: 80,
            xpToNext: 180,
            statPoints: 0,
            stats: { str: 5, mag: 3, def: 3, agi: 3 },
            equippedWeaponId: 'iron_broadsword',
            equippedCompanionId: 'pippin_jay',
            unlockedWeaponIds: ['iron_broadsword'],
            unlockedCompanionIds: ['pippin_jay'],
            potions: 2,
            tonics: 1,
          },
        },
        activeRelicIds: [],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 120,
      };

      const html = renderWithLocale(
        'zh-CN',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 600,
          round: 1,
          totalRounds: 3,
          shrinkWarning: false,
          suddenDeath: false,
          maxStocks: 3,
          localPlayer: hero,
          localPlayerId: 'h1',
          players: [hero, downedAlly, boss],
          packedPlayers: [hero, downedAlly, boss],
          arenaEvents: [],
          pveState: beltPveState,
          hasBeltPlane: true,
          wishSlots: [],
          toasts: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          cameraMode: 'auto',
          inputMode: 'touch',
          onChangeCameraMode: () => {},
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
          onOpenMatchMenu: () => {},
        }),
      );

      expect(html).toContain('data-testid="touch-hud-header"');
      expect(html).toContain('data-testid="pve-party-compact-strip"');
      expect(html).toContain('生命 190/240');
      expect(html).toContain('魔力 72/100');
      expect(html).toContain('Lv.4');
      expect(html).toContain('320');
      expect(html).toContain('data-testid="pve-compact-potions-h1"');
      expect(html).toContain('data-testid="pve-compact-tonics-h1"');
      expect(html).toContain('data-testid="pve-compact-companion-h1"');
      expect(html).toContain('data-testid="pve-compact-downed-h2"');
      expect(html).toContain('data-testid="touch-hud-revive-banner"');
      expect(html).toContain('靠近倒地队友以救援');

      // Boss health bar MUST dock cleanly in top header zone, NEVER bottom-3!
      expect(html).toContain('data-testid="touch-hud-boss-bar"');
      expect(html).not.toContain('data-testid="boss-health-bar-belt"');
      expect(html).not.toContain('bottom-3');
      expect(html).toContain('410 / 780');
    } finally {
      cleanup();
    }
  });

  it('preserves Spectator queue banner & interactive camera-mode cycle button in TouchHudHeader', () => {
    const cleanup = stubViewport({ width: 840, height: 690, coarse: true });
    try {
      const spectator = makePlayer({ id: 'p_spec', lifecycle: 'SPECTATOR_QUEUED', stocks: 0 });
      const onChangeCameraMode = vi.fn();

      const tree = captureElementTree('en', () =>
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 40,
          round: 2,
          totalRounds: 5,
          shrinkWarning: false,
          localPlayer: spectator,
          localPlayerId: 'p_spec',
          players: [spectator],
          packedPlayers: [spectator],
          wishSlots: [],
          toasts: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          cameraMode: 'auto',
          onChangeCameraMode,
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
          onOpenMatchMenu: () => {},
        }),
      );

      const spectatorBanners = findElements(
        tree,
        (el) => el.props['data-testid'] === 'touch-hud-spectator-banner',
      );
      expect(spectatorBanners).toHaveLength(1);

      const camButtons = findElements(
        tree,
        (el) => el.props['data-testid'] === 'touch-hud-camera-btn',
      );
      expect(camButtons).toHaveLength(1);
      (
        camButtons[0]?.props['onClick'] as
          | ((ev: { currentTarget: { blur: () => void } }) => void)
          | undefined
      )?.({ currentTarget: { blur: () => {} } });
      expect(onChangeCameraMode).toHaveBeenCalledWith('personal');
    } finally {
      cleanup();
    }
  });

  it('compresses stacked suddenDeath + multiple stage events + api.announce toasts into one single-line ticker on short screens', () => {
    const cleanup = stubViewport({ width: 667, height: 375, coarse: true });
    try {
      const local = makePlayer({ id: 'p1', name: 'Alice' });
      const events: readonly PackedArenaEvent[] = [
        { id: 'ev1', kind: 'meteor_shower', phase: 'active', progress: 0.5, timeLeftSec: 4 },
        { id: 'ev2', kind: 'overdrive_surge', phase: 'telegraph', progress: 0.2, timeLeftSec: 2 },
        { id: 'ev3', kind: 'lightning_storm', phase: 'telegraph', progress: 0.8, timeLeftSec: 1 },
      ];
      const toasts: readonly AnnouncementToast[] = [
        { id: 9, text: 'Gravity inverted by Monkey Paw!', tone: 'referee' },
      ];

      const html = renderWithLocale(
        'en',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 12,
          round: 3,
          totalRounds: 5,
          shrinkWarning: true,
          suddenDeath: true,
          localPlayer: local,
          localPlayerId: 'p1',
          players: [local],
          packedPlayers: [local],
          arenaEvents: events,
          toasts,
          wishSlots: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          inputMode: 'touch',
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
        }),
      );

      expect(html).toContain('data-testid="combat-alert-compact-ticker"');
      expect(html).toContain('data-testid="compact-sudden-death-chip"');
      expect(html).toContain('data-testid="compact-event-chip"');
      expect(html).toContain('Thunderstorm Strike');
      expect(html).toContain('Overdrive Surge');
      expect(html.indexOf('Thunderstorm Strike')).toBeLessThan(html.indexOf('Overdrive Surge'));
      expect(html).toContain('Meteor Shower');
      expect(html).toContain('+1');
      expect(html).toContain('Gravity inverted by Monkey Paw!');
      // Full-height stacked 268px desktop banners must NOT render on 375px screen
      expect(html).not.toContain(
        'va-crest-plaque-danger flex items-center gap-2.5 rounded-xl px-4 py-1.5',
      );
      expect(html).not.toContain('top-[178px]');

      // Non-belt PvE objective card collapses to single-line pill shifted below TouchHudHeader on short screens
      const pveHtml = renderWithLocale(
        'en',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 600,
          round: 1,
          totalRounds: 3,
          shrinkWarning: false,
          suddenDeath: false,
          localPlayer: local,
          localPlayerId: 'p1',
          players: [local],
          packedPlayers: [local],
          pveState: {
            missionId: 'ch1_crownhold_keep',
            isSideQuest: false,
            chapterNumber: 1,
            chapterTitle: 'Siege of Crownhold Keep',
            chapterTitleZh: '王冠堡垒围攻战',
            difficulty: 'normal',
            waveIndex: 2,
            totalWaves: 4,
            enemiesRemaining: 6,
            enemiesDefeatedTotal: 10,
            objective: {
              kind: 'elimination',
              label: 'Defeat Raiders',
              labelZh: '消灭劫掠者',
              progress: 4,
              target: 10,
            },
            activeRelicIds: [],
            completedChapters: [],
            completedSideQuests: [],
            discoveredSecrets: [],
            trueEndingUnlocked: false,
            campaignElapsedSec: 45,
          },
          arenaEvents: [],
          toasts: [],
          wishSlots: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          inputMode: 'touch',
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
        }),
      );
      expect(pveHtml).toContain('data-testid="pve-objective-compact"');
      expect(pveHtml).toContain('Defeat Raiders');
      expect(pveHtml).toContain('4/10');
    } finally {
      cleanup();
    }
  });

  it('hides touch timer seconds in PvP ROUND_ACTIVE, shows compact collapse chip, and displays local/opponent armor status pills', () => {
    const cleanup = stubViewport({ width: 667, height: 375, coarse: true });
    try {
      const localIntact = makePlayer({
        id: 'p1',
        name: 'Alice',
        armorHp: 64,
        maxArmorHp: 80,
        armorBroken: false,
      });
      const oppBroken = makePlayer({
        id: 'p2',
        name: 'Bob',
        armorHp: 0,
        maxArmorHp: 80,
        armorBroken: true,
      });

      const activeHtml = renderWithLocale(
        'en',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 55,
          round: 2,
          totalRounds: 5,
          shrinkWarning: false,
          suddenDeath: false,
          collapseProgress: 0.65,
          localPlayer: localIntact,
          localPlayerId: 'p1',
          players: [localIntact, oppBroken],
          packedPlayers: [localIntact, oppBroken],
          arenaEvents: [],
          toasts: [],
          wishSlots: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          inputMode: 'touch',
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
        }),
      );
      expect(activeHtml).toContain('data-testid="touch-hud-timer"');
      expect(activeHtml).not.toContain('>55s<');
      expect(activeHtml).toContain('data-testid="compact-collapse-chip"');
      expect(activeHtml).toContain('STAGE COLLAPSE · 65%');
      expect(activeHtml).toContain('data-testid="touch-hud-armor-badge"');
      expect(activeHtml).toContain('data-armor-state="intact"');
      expect(activeHtml).toContain('ARM 64/80');
      expect(activeHtml).toContain('data-testid="touch-hud-opponent-armor-broken-p2"');

      const sliverIntactLocal = { ...localIntact, armorHp: 0.1, armorBroken: false };
      const sliverHtml = renderWithLocale(
        'en',
        createElement(PhaseBanners, {
          phase: 'ROUND_ACTIVE',
          phaseTimeLeftSec: 0,
          round: 1,
          totalRounds: 5,
          shrinkWarning: false,
          suddenDeath: false,
          localPlayer: sliverIntactLocal,
          localPlayerId: 'p1',
          players: [sliverIntactLocal],
          packedPlayers: [sliverIntactLocal],
          arenaEvents: [],
          toasts: [],
          wishSlots: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          inputMode: 'touch',
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
        }),
      );
      expect(sliverHtml).toContain('data-armor-state="intact"');
      expect(sliverHtml).toContain('ARM 1/80');
      expect(sliverHtml).not.toContain('ARM 0/80');

      const brokenLocal = { ...localIntact, armorHp: 0, armorBroken: true };
      const introBrokenHtml = renderWithLocale(
        'zh-CN',
        createElement(PhaseBanners, {
          phase: 'ROUND_INTRO',
          phaseTimeLeftSec: 3,
          round: 2,
          totalRounds: 5,
          shrinkWarning: false,
          suddenDeath: false,
          localPlayer: brokenLocal,
          localPlayerId: 'p1',
          players: [brokenLocal],
          packedPlayers: [brokenLocal],
          arenaEvents: [],
          toasts: [],
          wishSlots: [],
          connectionState: 'connected',
          errorBanner: null,
          muted: false,
          musicMuted: false,
          inputMode: 'touch',
          onToggleMute: () => {},
          onToggleMusic: () => {},
          onDismissError: () => {},
        }),
      );
      expect(introBrokenHtml).toContain('3秒');
      expect(introBrokenHtml).toContain('data-armor-state="broken"');
      expect(introBrokenHtml).toContain('破甲!');
    } finally {
      cleanup();
    }
  });
});
