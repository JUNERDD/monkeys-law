import { drawShieldBubble, drawStatusRings } from '../render/mascot/mascotStatusOverlays.js';
import { drawFighterWearableArmor } from '../render/mascot/mascotArmorDraw.js';
import {
  drawLayer1StageBoundaries,
  drawLayer8EdgeVignette,
} from '../render/arena/arenaBackdropLayers.js';
import {
  drawCollapseMiasmaCurtain,
  drawFighterCataclysmCorrosion,
} from '../render/arena/collapseZoneDraw.js';
import { CollapseRuinPool } from '../render/arena/collapseRuinPool.js';
import { drawStageMinimap } from '../render/arena/stageMinimap.js';
import { ParticleSystem } from '../render/arena/particleSystem.js';
import { drawPlatformsLayer } from '../render/props/platformDraw.js';
import {
  ARENA_EVENT_KINDS,
  BLAST_ZONE_DEFAULT,
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  ENEMY_ARCHETYPE_IDS,
  ENTITY_VISUAL_KINDS,
  FIGHTER_IDS,
  GAME_PHASES,
  GRAVITY_Y,
  MAP_IDS,
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  MAX_VISIBLE_PARTICLES,
  PARTICLE_PRESETS,
  PLATFORM_KINDS,
  PLATFORM_MATERIALS,
  PLATFORM_STYLE_TAGS,
  PLAYER_ACTION_STATES,
  PROP_STATS,
  PVE_SCROLL_BIOMES,
  R_BASE,
  ZONE_MAX_ALPHA,
  ZONE_VISUAL_KINDS,
  getMapCatalogEntry,
} from '@monkeys-law/shared';
import type {
  MapId,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
  PackedPveState,
  PackedZone,
  SensoryEvent,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { resolveBgmTrackForPhase } from '../audio/types.js';
import { computeBlastZoneInwardNormal } from '../render/arena/particlePresetsKo.js';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { LocalFeedbackController } from '../render/arena/localFeedbackFx.js';
import { drawBeltObjectiveMarker } from '../render/arena/beltObjectiveMarker.js';
import { resolveArenaRenderFrame } from '../render/arena/arenaCanvasLifecycle.js';
import { ArenaSensoryState } from '../render/arena/arenaSensoryState.js';
import { resolveBeltBiome } from '../render/arena/beltBiomePalettes.js';
import { drawStageMidgroundParallax } from '../render/arena/beltScrollBackdrop.js';
import { STAGE_PARALLAX_BY_ID } from '../render/assetCatalogPaths.js';
import { DEFAULT_GRAPHICS_SETTINGS, resolveGraphicsProfile } from '../render/graphicsSettings.js';
import { CAMERA_MODES, CanvasArenaRenderer } from '../render/arenaRenderer.js';
import type { CameraMode } from '../render/arenaRenderer.js';
import { computeWeaponHandRig } from '../render/mascot/mascotHandRigWeapons.js';
import { MascotSpringStore, drawPlayersLayer, getActorVisualOffset } from '../render/mascotDraw.js';
import { MAP_VISUAL_THEMES, arenaAssets, resolveMapTheme } from '../render/arenaTheme.js';
import {
  buildAttractSnapshot,
  getAttractCamera,
  getAttractSnapshot,
  prefersReducedMotion,
} from '../render/attractMode.js';
import {
  drawEventOrModEntity,
  drawEventOrModZone,
  inferEntityVisualKind,
  inferZoneVisualKind,
} from '../render/eventDraw.js';
import { drawPropOrEntity } from '../render/propDraw.js';
import { SnapshotInterpolator } from '../render/interpolator.js';
import { drawPropsLayer } from '../render/props/destructiblePropDraw.js';
import {
  MAX_STATIC_PLATFORM_CACHE,
  clearStaticPlatformCache,
  drawOrCacheStaticPlatformSprite,
  getStaticPlatformCacheSize,
  quantizePlatformRasterScale,
} from '../render/props/platformSpriteCache.js';
import {
  makePlayer as makeBasePlayer,
  makeSnapshot as makeBaseSnapshot,
} from './helpers/snapshotFixtures.js';

function createMockCanvas() {
  const drawOps: Array<{ op: string; text?: string; alpha: number }> = [];
  let currentAlpha = 1;
  const alphaStack: number[] = [];

  const grad = { addColorStop: vi.fn() };
  const ctx = {
    get globalAlpha() {
      return currentAlpha;
    },
    set globalAlpha(val: number) {
      currentAlpha = val;
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(() => {
      alphaStack.push(currentAlpha);
    }),
    restore: vi.fn(() => {
      currentAlpha = alphaStack.pop() ?? 1;
    }),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    setLineDash: vi.fn(),
    drawImage: vi.fn(),
    createRadialGradient: vi.fn(() => grad),
    createLinearGradient: vi.fn(() => grad),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    fillRect: vi.fn(() => {
      drawOps.push({ op: 'fillRect', alpha: currentAlpha });
    }),
    strokeRect: vi.fn(() => {
      drawOps.push({ op: 'strokeRect', alpha: currentAlpha });
    }),
    fill: vi.fn(() => {
      drawOps.push({ op: 'fill', alpha: currentAlpha });
    }),
    stroke: vi.fn(() => {
      drawOps.push({ op: 'stroke', alpha: currentAlpha });
    }),
    fillText: vi.fn((text: string) => {
      drawOps.push({ op: 'fillText', text, alpha: currentAlpha });
    }),
    strokeText: vi.fn((text: string) => {
      drawOps.push({ op: 'strokeText', text, alpha: currentAlpha });
    }),
  };

  const canvas = {
    width: 1280,
    height: 720,
    clientWidth: 1280,
    clientHeight: 720,
    getContext: vi.fn(() => ctx),
    getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 1280, height: 720 })),
  } as unknown as HTMLCanvasElement;

  return { canvas, ctx, drawOps };
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return makeBasePlayer({
    name: 'LocalHero',
    y: 40,
    vx: 100,
    score: 3,
    badgeEmoji: '🔥',
    damagePct: 45,
    ...overrides,
  });
}

function makeSnapshot(overrides?: Partial<ServerSnapshot>): ServerSnapshot {
  const basePlatforms: PackedPlatform[] = [
    {
      id: 'p:main',
      x: 0,
      y: 140,
      w: 760,
      h: 52,
      kind: 'solid',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
      material: 'stone',
      styleTag: 'vault',
    },
    {
      id: 'p:left',
      x: -220,
      y: 10,
      w: 180,
      h: 18,
      kind: 'passthrough',
      passThrough: true,
      vx: 0,
      vy: 0,
      state: 'intact',
      material: 'wood',
      styleTag: 'balcony',
    },
  ];

  const base = makeBaseSnapshot({
    tick: 10,
    roundTick: 10,
    round: 2,
    arena: {
      mapId: 'crownhold_keep',
      blastZone: { ...BLAST_ZONE_DEFAULT },
      platforms: basePlatforms,
      props: [],
      lavaY: null,
      suddenDeath: false,
      radius: R_BASE,
      baseRadius: R_BASE,
      minRadius: 480,
      shrinkWarning: false,
      bumpBorder: false,
      gravityX: 40,
      gravityY: GRAVITY_Y,
      frictionMult: 1,
      themeTint: '#9B5DE5',
    },
    players: [
      makePlayer({
        id: 'p1',
        name: 'LocalHero',
        fighterId: 'bramble',
        x: 60,
        y: 80,
        actionState: 'side_smash',
        attackDir: 'forward',
        invertControls: true,
        impulseImmune: true,
      }),
      makePlayer({
        id: 'p2',
        name: 'BotRival',
        color: '#00BBF9',
        fighterId: 'voltbean',
        isBot: true,
        isHost: false,
        connected: false,
        lifecycle: 'FALLING',
        koType: 'star',
        x: -260,
        y: -180,
        vx: -120,
        vy: -240,
        facing: -1,
        fallProgress: 0.5,
        score: 1,
        badgeEmoji: null,
        slippery: true,
      }),
    ],
    entities: [
      {
        id: 'm1:e:1',
        ownerModId: 'm1',
        kind: 'duck',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 20,
        solid: true,
        color: '#FFCA3A',
        emoji: '🦆',
        label: 'DUCK',
        labelZh: '愤怒鸭',
        ttl: 8,
      },
    ],
    zones: [
      {
        id: 'm1:z:1',
        ownerModId: 'm1',
        x: 40,
        y: 40,
        radius: 75,
        effect: 'ice',
        strength: 100,
        color: '#38BDF8',
        label: 'ICE DECK',
        labelZh: '寒冰甲板',
        ttl: 8,
      },
    ],
  });

  return {
    ...base,
    ...overrides,
    arena: {
      ...base.arena,
      ...overrides?.arena,
    },
  };
}

describe('CanvasArenaRenderer (Crownhold 4x Mega-Stage Side-View)', () => {
  it('enforces Z-Order (zones -> entities -> players -> floating text) and clamps zone alpha <= 0.42', () => {
    const { canvas, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    renderer.ingestSensoryEvents([
      { k: 'float', text: 'SMASH!', textZh: '猛击！', x: 0, y: 0, color: '#FEF08A' },
      { k: 'shake', intensity: 0.8, ms: 200 },
      { k: 'hitstop', ms: 50 },
    ]);

    renderer.render(makeSnapshot(), 2000, 1 / 60, 'p1');

    const zoneIdx = drawOps.findIndex((op) => op.op === 'fillText' && op.text === 'ICE DECK');
    const entityIdx = drawOps.findIndex((op) => op.op === 'fillText' && op.text === 'DUCK');
    const playerNameIdx = drawOps.findIndex(
      (op) => op.op === 'fillText' && op.text === 'LocalHero',
    );
    const floatTextIdx = drawOps.findIndex((op) => op.op === 'fillText' && op.text === 'SMASH!');

    expect(zoneIdx).toBeGreaterThan(-1);
    expect(entityIdx).toBeGreaterThan(zoneIdx);
    expect(playerNameIdx).toBeGreaterThan(entityIdx);
    expect(floatTextIdx).toBeGreaterThan(playerNameIdx);
    expect(drawOps[zoneIdx]!.alpha).toBeLessThanOrEqual(ZONE_MAX_ALPHA);
  });

  it('supports all 30 ParticlePresets (including chalk_dust, frost, petals, ultimate_aura, KO & 4 debris presets) and enforces disciplined 120 active particle cap', () => {
    expect(PARTICLE_PRESETS).toHaveLength(30);
    expect(PARTICLE_PRESETS).toContain('chalk_dust');
    expect(PARTICLE_PRESETS).toContain('debris_stone');
    expect(PARTICLE_PRESETS).toContain('debris_wood');
    expect(PARTICLE_PRESETS).toContain('debris_metal');
    expect(PARTICLE_PRESETS).toContain('debris_glass');
    expect(PARTICLE_PRESETS).toContain('frost');
    expect(PARTICLE_PRESETS).toContain('petals');
    expect(PARTICLE_PRESETS).toContain('ultimate_aura');

    const { canvas } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const events: SensoryEvent[] = [];
    for (let round = 0; round < 3; round++) {
      for (const preset of PARTICLE_PRESETS) {
        events.push({
          k: 'fx',
          preset,
          x: 0,
          y: 0,
          count: 24,
          color: '#FF595E',
          emoji: '🍌',
        });
      }
    }

    renderer.ingestSensoryEvents(events);
    const internal = renderer as unknown as {
      particles: Array<{ preset: string; vy: number; rotation: number }>;
    };
    const expectedCap = Math.min(MAX_VISIBLE_PARTICLES, 120);
    expect(internal.particles.length).toBeLessThanOrEqual(expectedCap);
    expect(internal.particles.length).toBe(expectedCap);

    // Debris particles accelerate downward under gravity and tumble on render step
    renderer.clearEffects();
    renderer.ingestSensoryEvents([
      { k: 'fx', preset: 'debris_stone', x: 0, y: 0, count: 4 },
      { k: 'fx', preset: 'debris_wood', x: 10, y: 0, count: 4 },
      { k: 'fx', preset: 'debris_metal', x: 20, y: 0, count: 4 },
      { k: 'fx', preset: 'debris_glass', x: 30, y: 0, count: 4 },
    ]);
    const initialVy = internal.particles[0]!.vy;
    expect(() => renderer.render(makeSnapshot(), 3000, 0.05, 'p1')).not.toThrow();
    expect(internal.particles[0]!.vy).toBeGreaterThan(initialVy);

    renderer.clearEffects();
    expect(internal.particles.length).toBe(0);
  });

  it('renders all 4 mega-stages, all 9 platform kinds, all 6 materials, destructible states, all 7 prop kinds, lava, 6 fighters & 6 items cleanly', () => {
    expect(PLATFORM_KINDS).toHaveLength(9);
    expect(MAP_PROP_KINDS).toHaveLength(7);

    const { canvas } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1440, 900, 1);

    expect(resolveMapTheme('porcelain_court').id).toBe('crownhold_keep');

    const allPlatformKinds: PackedPlatform[] = PLATFORM_KINDS.map((kind, i) => ({
      id: `plat:${kind}`,
      x: -720 + i * 180,
      y: 120 - (i % 3) * 80,
      w: kind === 'breakable_wall' ? 32 : 140,
      h: kind === 'breakable_wall' ? 110 : 28,
      kind,
      passThrough: kind === 'passthrough',
      vx: kind === 'moving' ? 60 : 0,
      vy: 0,
      state:
        kind === 'crumbling' || kind === 'breakable_floor'
          ? 'cracked'
          : kind === 'spring' || kind === 'bumper'
            ? 'active'
            : 'intact',
      material: PLATFORM_MATERIALS[i % PLATFORM_MATERIALS.length],
      styleTag: PLATFORM_STYLE_TAGS[i % PLATFORM_STYLE_TAGS.length],
      ...(kind === 'conveyor' ? { conveyorSpeed: 120 } : {}),
      ...(kind === 'solid' ? { tilt: 0.08 } : {}),
      ...(kind === 'breakable_floor' || kind === 'breakable_wall'
        ? { destructible: true, hp: 18, maxHp: 40 }
        : {}),
    }));
    allPlatformKinds.push(
      {
        id: 'plat:broken-floor',
        x: 320,
        y: 60,
        w: 140,
        h: 22,
        kind: 'breakable_floor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'broken',
        destructible: true,
        hp: 0,
        maxHp: 40,
        material: 'wood',
        styleTag: 'bridge',
      },
      {
        id: 'plat:broken-wall',
        x: 520,
        y: 20,
        w: 28,
        h: 110,
        kind: 'breakable_wall',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'broken',
        destructible: true,
        hp: 0,
        maxHp: 40,
        material: 'glass',
        styleTag: 'billboard',
      },
    );

    const allProps: PackedProp[] = [
      {
        id: 'prop:crate',
        kind: 'crate',
        x: -240,
        y: 80,
        vx: 0,
        vy: 0,
        w: PROP_STATS.crate.w,
        h: PROP_STATS.crate.h,
        hp: 10,
        maxHp: PROP_STATS.crate.hp,
        state: 'cracked',
      },
      {
        id: 'prop:barrel',
        kind: 'barrel',
        x: -80,
        y: 80,
        vx: 45,
        vy: -20,
        w: PROP_STATS.barrel.w,
        h: PROP_STATS.barrel.h,
        hp: 6,
        maxHp: PROP_STATS.barrel.hp,
        state: 'ignited',
        fuseTicks: 10,
      },
      {
        id: 'prop:pillar',
        kind: 'pillar',
        x: 120,
        y: 40,
        vx: 0,
        vy: 0,
        w: PROP_STATS.pillar.w,
        h: PROP_STATS.pillar.h,
        hp: 20,
        maxHp: PROP_STATS.pillar.hp,
        state: 'cracked',
      },
      {
        id: 'prop:crystal',
        kind: 'crystal',
        x: 280,
        y: 80,
        vx: 0,
        vy: 0,
        w: PROP_STATS.crystal.w,
        h: PROP_STATS.crystal.h,
        hp: 14,
        maxHp: PROP_STATS.crystal.hp,
        state: 'intact',
      },
    ];

    const allFighters: PackedPlayer[] = FIGHTER_IDS.map((fighterId, idx) =>
      makePlayer({
        id: `f:${fighterId}`,
        name: fighterId,
        fighterId,
        x: -250 + idx * 100,
        y: 30,
        damagePct: idx * 35,
        actionState: (
          ['smash_charge', 'shield', 'parry', 'dizzy', 'hitstun', 'up_special'] as const
        )[idx]!,
        chargeRatio: idx === 0 ? 0.8 : 0,
        heldItem: MAP_PICKUP_KINDS[idx] ?? null,
        heldItemUses: 1,
        facing: idx % 2 === 0 ? 1 : -1,
      }),
    );

    const allItems = MAP_PICKUP_KINDS.map((pickupKind, idx) => ({
      id: `item:${pickupKind}`,
      ownerModId: '__map__',
      kind: 'stage_item',
      pickupKind,
      x: -200 + idx * 80,
      y: -40,
      vx: 0,
      vy: 0,
      radius: 18,
      solid: false,
      color: '#FFCA3A',
      emoji: null,
      ttl: 12,
    }));

    for (const mapId of MAP_IDS) {
      expect(MAP_VISUAL_THEMES[mapId]).toBeDefined();
      const snap = makeSnapshot({
        arena: {
          ...makeSnapshot().arena,
          mapId: mapId as MapId,
          platforms: allPlatformKinds,
          props: allProps,
          lavaY: mapId === 'magma_foundry' ? 320 : null,
          bumpBorder: mapId === 'neon_arcade',
          suddenDeath: mapId === 'magma_foundry',
        },
        players: allFighters,
        entities: allItems,
      });
      expect(() => renderer.render(snap, 2200, 1 / 60, 'f:bramble')).not.toThrow();
    }
  });

  it('uses 4x Mega-Stage Dynamic Arena Camera zoom range (0.38..1.18), gap-free 21:9 panorama parallax, minimap radar, and off-screen magnifiers', () => {
    const { canvas, ctx, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.setCameraMode('auto');
    renderer.resize(1280, 720, 1);
    renderer.setSafeInsets({ top: 62, bottom: 96, left: 16, right: 16 });

    // Mock a loaded 21:9 panoramic backdrop (2560x1086) to verify gap-free parallax framing
    const fakePanorama = { naturalWidth: 2560, naturalHeight: 1086 } as HTMLImageElement;
    const stageSpy = vi.spyOn(arenaAssets, 'getStageImage').mockReturnValue(fakePanorama);

    try {
      // 1) Close 1v1 duel zooms tightly in (approaching CAMERA_ZOOM_MAX = 1.18)
      const closeSnap = makeSnapshot({
        players: [
          makePlayer({ id: 'p1', x: -60, y: 40, vx: 0 }),
          makePlayer({ id: 'p2', x: 60, y: 40, vx: 0 }),
        ],
      });
      for (let i = 0; i < 40; i++) {
        renderer.render(closeSnap, 1000 + i * 33, 1 / 30, 'p1');
      }
      expect(renderer.getCameraZoom()).toBeGreaterThan(0.95);
      expect(renderer.getCameraZoom()).toBeLessThanOrEqual(CAMERA_ZOOM_MAX);

      // 2) Sprawling 4x mega-stage brawl across 2400px+ zooms smoothly out to CAMERA_ZOOM_MIN = 0.38
      const wideSnap = makeSnapshot({
        players: [
          makePlayer({ id: 'p1', x: -1650, y: 120, vx: 0, damagePct: 24 }),
          makePlayer({
            id: 'p2',
            name: 'FarAway',
            fighterId: 'gilded',
            x: 1920,
            y: -920,
            vx: 0,
            damagePct: 142,
          }),
        ],
      });
      for (let i = 0; i < 50; i++) {
        renderer.render(wideSnap, 3000 + i * 33, 1 / 30, 'p1');
      }
      expect(renderer.getCameraZoom()).toBeGreaterThanOrEqual(CAMERA_ZOOM_MIN - 0.001);
      expect(renderer.getCameraZoom()).toBeLessThan(0.48);

      // Verify 21:9 panorama drawImage calls NEVER expose edge gaps and preserve aspect ratio
      const drawImageCalls = ctx.drawImage.mock.calls as [
        HTMLImageElement,
        number,
        number,
        number,
        number,
      ][];
      expect(drawImageCalls.length).toBeGreaterThan(0);
      for (const [, dx, dy, drawW, drawH] of drawImageCalls) {
        expect(dx).toBeLessThanOrEqual(0.01);
        expect(dx + drawW).toBeGreaterThanOrEqual(1280 - 0.01);
        expect(dy).toBeLessThanOrEqual(0.01);
        expect(dy + drawH).toBeGreaterThanOrEqual(720 - 0.01);
        expect(drawW / drawH).toBeCloseTo(2560 / 1086, 2);
      }

      // Exact screenToWorld / worldToScreen round-trip
      const screen = renderer.worldToScreen(-1650, 120);
      const back = renderer.screenToWorld(screen.x, screen.y);
      expect(back.x).toBeCloseTo(-1650, 4);
      expect(back.y).toBeCloseTo(120, 4);

      // Off-screen magnifying bubble displays the off-screen fighter's rounded Damage %
      const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(texts).toContain('142%');
    } finally {
      stageSpy.mockRestore();
    }
  });

  it('draws the compact corner Stage Minimap Radar during active/intro/warmup phases and skips in MATCH_AWARDS', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const activeSnap = makeSnapshot({
      phase: 'ROUND_ACTIVE',
      arena: {
        ...makeSnapshot().arena,
        mapId: 'magma_foundry',
        lavaY: 540,
        platforms: [
          ...makeSnapshot().arena.platforms,
          {
            id: 'p:broken',
            x: 200,
            y: 120,
            w: 160,
            h: 20,
            kind: 'breakable_floor',
            passThrough: false,
            vx: 0,
            vy: 0,
            state: 'broken',
          },
        ],
        props: [
          {
            id: 'prop:b1',
            kind: 'barrel',
            x: 80,
            y: 90,
            vx: 0,
            vy: 0,
            w: 40,
            h: 48,
            hp: 10,
            maxHp: 18,
            state: 'ignited',
            fuseTicks: 12,
          },
        ],
      },
    });

    ctx.roundRect.mockClear();
    renderer.render(activeSnap, 2000, 1 / 60, 'p1');
    const activeRoundRects = ctx.roundRect.mock.calls as [number, number, number, number, number][];
    // Minimap shell is tucked in top-right (x > 1000, y === 60)
    const hasTopRightMinimap = activeRoundRects.some(
      ([x, y, w, h]) => x > 1000 && y === 60 && w >= 148 && w <= 204 && h >= 82 && h <= 116,
    );
    expect(hasTopRightMinimap).toBe(true);

    // MATCH_AWARDS does NOT draw the combat minimap shell
    ctx.roundRect.mockClear();
    renderer.render(makeSnapshot({ phase: 'MATCH_AWARDS' }), 2100, 1 / 60, 'p1');
    const awardsRoundRects = ctx.roundRect.mock.calls as [number, number, number, number, number][];
    const hasAwardsMinimap = awardsRoundRects.some(
      ([x, y, w, h]) => x > 1000 && y === 60 && w >= 148 && w <= 204 && h >= 82 && h <= 116,
    );
    expect(hasAwardsMinimap).toBe(false);
  });

  it('renders grand multi-tier Crownhold Keep Living Attract Mode (with destructible bridge & props) cleanly', () => {
    const cam = getAttractCamera(1440, 900);
    expect(cam.centerX).toBeCloseTo(720, 2);
    expect(cam.scale).toBeGreaterThan(0.45);

    const snap = buildAttractSnapshot(2500, false);
    expect(snap.arena.mapId).toBe('crownhold_keep');
    expect(snap.arena.platforms.length).toBeGreaterThanOrEqual(8);
    expect(snap.arena.platforms.some((p) => p.kind === 'breakable_floor')).toBe(true);
    expect(snap.arena.props.length).toBeGreaterThanOrEqual(3);
    expect(snap.arena.props.some((p) => p.kind === 'barrel')).toBe(true);
    expect(snap.arena.props.some((p) => p.kind === 'crate')).toBe(true);
    expect(snap.players.length).toBe(4);

    const { canvas, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1440, 900, 1);

    expect(() => renderer.render(null, 1000, 1 / 60, null)).not.toThrow();
    expect(() => renderer.render(null, 2400, 1 / 60, null)).not.toThrow();

    const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
    expect(texts).toContain('Bramble');
    expect(texts).toContain('Volt Bean');
    expect(texts).toContain('Aubergoliath');
    expect(texts).toContain('Peachy');
  });

  it('handles short mobile viewport magnifiers without clamp inversion, 0/1-alive cameras without NaN, and hitstop freezes', () => {
    const { canvas, ctx, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(390, 240, 2);
    renderer.setSafeInsets({ top: 108, bottom: 96, left: 8, right: 8 });

    // Short viewport where padTop (140) > height - padBottom (108): must not invert or throw
    const shortSnap = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', x: -1650, y: 120, damagePct: 12 }),
        makePlayer({
          id: 'p2',
          name: 'Edge',
          fighterId: 'gilded',
          x: 2050,
          y: -1180,
          damagePct: 155,
        }),
      ],
    });
    expect(() => renderer.render(shortSnap, 1200, 1 / 60, 'p1')).not.toThrow();
    const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
    expect(texts).toContain('155%');

    // Verify translate args never contain NaN across 0-alive and 1-alive fighter frames
    expect(() => renderer.render(makeSnapshot({ players: [] }), 1300, 1 / 60, null)).not.toThrow();
    expect(() =>
      renderer.render(
        makeSnapshot({ players: [makePlayer({ id: 'solo', x: 50, y: 20 })] }),
        1400,
        1 / 60,
        'solo',
      ),
    ).not.toThrow();
    const translateCalls = ctx.translate.mock.calls as [number, number][];
    expect(translateCalls.every(([tx, ty]) => Number.isFinite(tx) && Number.isFinite(ty))).toBe(
      true,
    );

    // Heavy hitstop slows impact sparks subtly (0.35x) instead of hard-freezing particles globally
    renderer.clearEffects();
    renderer.ingestSensoryEvents([
      { k: 'fx', preset: 'sparks', x: 0, y: 0, count: 4, color: '#FFCA3A' },
      { k: 'hitstop', ms: 80 },
    ]);
    const internal = renderer as unknown as { particles: Array<{ age: number }> };
    renderer.render(makeSnapshot(), 1500, 0.03, 'p1');
    const ageDuringHitstop = internal.particles[0]?.age ?? 0;
    expect(ageDuringHitstop).toBeGreaterThan(0);
    expect(ageDuringHitstop).toBeCloseTo(0.03 * 0.35, 4);
    // Once hitstop expires, particles advance at full 1.0x rate
    renderer.render(makeSnapshot(), 1600, 0.05, 'p1');
    const ageAfterExpire = internal.particles[0]?.age ?? 0;
    renderer.render(makeSnapshot(), 1650, 0.03, 'p1');
    expect((internal.particles[0]?.age ?? 0) - ageAfterExpire).toBeCloseTo(0.03, 4);
  });

  it('infers & renders all 21 EntityVisualKinds and all 10 ZoneVisualKinds without plain-circle fallbacks, enforcing ZONE_MAX_ALPHA', () => {
    expect(ENTITY_VISUAL_KINDS).toHaveLength(21);
    expect(ZONE_VISUAL_KINDS).toHaveLength(10);

    // Visual inference checks for legacy mod payloads lacking visualKind
    const baseEnt: PackedEntity = {
      id: 'inf:e',
      ownerModId: 'm1',
      kind: 'generic_obj',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 22,
      solid: true,
      color: '#FACC15',
      emoji: null,
      ttl: 5,
    };
    expect(inferEntityVisualKind({ ...baseEnt, kind: 'anvil_drop' })).toBe('anvil');
    expect(inferEntityVisualKind({ ...baseEnt, emoji: '🦆' })).toBe('karma_duck');
    expect(inferEntityVisualKind({ ...baseEnt, tag: 'pinball_bumper' })).toBe('pinball_bumper');
    expect(inferEntityVisualKind({ ...baseEnt, emoji: '🍌' })).toBe('banana_peel');
    expect(inferEntityVisualKind({ ...baseEnt, kind: 'meteor_rock' })).toBe('meteor');
    expect(inferEntityVisualKind({ ...baseEnt, emoji: '⚡' })).toBe('lightning_bolt');
    expect(inferEntityVisualKind({ ...baseEnt, kind: 'bowling_orb' })).toBe('bowling_ball');
    expect(inferEntityVisualKind({ ...baseEnt, kind: 'acid_lob' })).toBe('acid_flask');
    expect(inferEntityVisualKind({ ...baseEnt, tag: 'buzz_saw' })).toBe('hazard_saw');
    expect(inferEntityVisualKind({ ...baseEnt, kind: 'supply_box' })).toBe('supply_crate');
    expect(inferEntityVisualKind({ ...baseEnt, visualKind: 'rail_beam', kind: 'anvil' })).toBe(
      'rail_beam',
    );

    const baseZone: PackedZone = {
      id: 'inf:z',
      ownerModId: 'm1',
      x: 0,
      y: 0,
      radius: 80,
      effect: 'ice',
      strength: 100,
      color: '#38BDF8',
      ttl: 5,
    };
    expect(inferZoneVisualKind({ ...baseZone, effect: 'ice' })).toBe('ice_sheet');
    expect(inferZoneVisualKind({ ...baseZone, effect: 'bouncy' })).toBe('trampoline_pad');
    expect(inferZoneVisualKind({ ...baseZone, effect: 'gravity' })).toBe('gravity_vortex');
    expect(inferZoneVisualKind({ ...baseZone, effect: 'repel' })).toBe('wind_tunnel');
    expect(inferZoneVisualKind({ ...baseZone, effect: 'sticky' })).toBe('sticky_honey');
    expect(inferZoneVisualKind({ ...baseZone, effect: 'sticky', tag: 'acid_pool' })).toBe(
      'acid_pool',
    );
    expect(inferZoneVisualKind({ ...baseZone, effect: 'speed' })).toBe('overdrive_beacon');
    expect(inferZoneVisualKind({ ...baseZone, visualKind: 'blossom_vortex' })).toBe(
      'blossom_vortex',
    );

    // Render all 21 EntityVisualKinds across telegraph, active, and decay phases
    for (const visualKind of ENTITY_VISUAL_KINDS) {
      for (const phase of ['telegraph', 'active', 'decay'] as const) {
        const { ctx, drawOps } = createMockCanvas();
        const ent: PackedEntity = {
          ...baseEnt,
          id: `e:${visualKind}:${phase}`,
          visualKind,
          shape:
            visualKind === 'rail_beam' || visualKind === 'solar_beam'
              ? 'beam'
              : visualKind === 'lightning_bolt' || visualKind === 'magma_geyser'
                ? 'column'
                : visualKind === 'anvil' || visualKind === 'supply_crate'
                  ? 'rect'
                  : 'circle',
          w: 180,
          h: 64,
          rotation: 0.15,
          phase,
          telegraphProgress: 0.65,
          dirX: 1,
          dirY: 0,
          label: visualKind,
          labelZh: '特效',
          tag: visualKind === 'thrown_weapon' ? 'katana' : visualKind,
        };
        expect(() =>
          drawEventOrModEntity(ctx as unknown as CanvasRenderingContext2D, ent, 2400, 'en'),
        ).not.toThrow();
        expect(drawOps.length).toBeGreaterThan(0);

        // The custom mark sits on the folded edge of the writ or the chipped rim of its seal.
        if (visualKind === 'generic' && phase === 'active') {
          expect(ctx.lineTo).toHaveBeenCalled();
          expect(ctx.quadraticCurveTo).toHaveBeenCalled();
        }
      }
    }

    // Render all 10 ZoneVisualKinds and verify EVERY draw op strictly respects alpha <= ZONE_MAX_ALPHA
    for (const visualKind of ZONE_VISUAL_KINDS) {
      for (const phase of ['telegraph', 'active', 'decay'] as const) {
        const { ctx, drawOps } = createMockCanvas();
        const zone: PackedZone = {
          ...baseZone,
          id: `z:${visualKind}:${phase}`,
          visualKind,
          shape:
            visualKind === 'wind_tunnel' || visualKind === 'ice_sheet' || visualKind === 'acid_pool'
              ? 'rect'
              : 'circle',
          w: 320,
          h: 84,
          phase,
          telegraphProgress: 0.5,
          dirX: 1,
          dirY: 0,
          label: visualKind,
          labelZh: '区域',
        };
        expect(() =>
          drawEventOrModZone(ctx as unknown as CanvasRenderingContext2D, zone, 2400, 'zh-CN'),
        ).not.toThrow();
        expect(drawOps.length).toBeGreaterThan(0);
        for (const op of drawOps) {
          expect(op.alpha).toBeLessThanOrEqual(ZONE_MAX_ALPHA + 0.0001);
        }
        if (visualKind === 'generic' && phase === 'active') {
          expect(ctx.lineTo).toHaveBeenCalled();
          expect(ctx.arc).not.toHaveBeenCalled();
        }
      }
    }
  });

  it('renders all 13 vector-cel weapon pedestals (zero raster icon stamping), all 28 action states, ultimate auras, and zh-CN localization', () => {
    expect(MAP_PICKUP_KINDS).toHaveLength(13);
    expect(PLAYER_ACTION_STATES).toHaveLength(28);
    expect(ARENA_EVENT_KINDS).toHaveLength(6);

    const { canvas, ctx, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    // 1) Verify all 13 vector-cel weapon pedestals render cleanly without stamping raster icons
    const all13Pickups: PackedEntity[] = MAP_PICKUP_KINDS.map((pickupKind, idx) => ({
      id: `pickup:${pickupKind}`,
      ownerModId: '__map__',
      kind: 'stage_item',
      pickupKind,
      x: -360 + idx * 60,
      y: -40,
      vx: 0,
      vy: 0,
      radius: 18,
      solid: false,
      color: '#F4C430',
      emoji: null,
      ttl: 14,
    }));

    // Render all new action states, ultimate aura, ready rim & in-hand weapons
    const actionFighters: PackedPlayer[] = [
      'forward_tilt',
      'up_tilt',
      'neutral_air',
      'forward_air',
      'up_air',
      'down_special',
      'ultimate',
      'item_use',
    ].map((actionState, idx) =>
      makePlayer({
        id: `act:${actionState}`,
        name: `F${idx}`,
        fighterId: FIGHTER_IDS[idx % FIGHTER_IDS.length]!,
        x: -280 + idx * 80,
        y: 40,
        actionState: actionState as PackedPlayer['actionState'],
        actionTick: 6,
        ultimateCharge: idx === 0 ? 100 : 50,
        ultimateActiveTicks: actionState === 'ultimate' ? 20 : 0,
        heldItem: MAP_PICKUP_KINDS[idx + 5] ?? 'katana',
        activeWeaponKind: actionState === 'item_use' ? 'greatsword' : null,
        heldItemUses: 3,
      }),
    );

    // 2) Switch renderer to zh-CN and verify localized float text + entity/zone labels + ultimate feedback
    renderer.setLocale('zh-CN');
    renderer.triggerLocalUltimateFeedback(1, '#F4C430');
    renderer.ingestSensoryEvents([
      { k: 'float', text: 'ULTIMATE READY!', textZh: '终极大招就绪！', x: 0, y: -30 },
      { k: 'fx', preset: 'frost', x: 10, y: 0, count: 4 },
      { k: 'fx', preset: 'petals', x: -10, y: 0, count: 4 },
      { k: 'fx', preset: 'ultimate_aura', x: 0, y: 0, count: 4 },
    ]);

    const snap = makeSnapshot({
      players: actionFighters,
      entities: [...makeSnapshot().entities, ...all13Pickups],
    });
    expect(() => renderer.render(snap, 2600, 1 / 60, 'act:ultimate')).not.toThrow();

    // Weapon pedestals render pure 2D vector-cel art without stamping raster weapon PNGs
    expect(ctx.ellipse).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();

    const zhTexts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
    expect(zhTexts).toContain('终极大招就绪！');
    expect(zhTexts).toContain('愤怒鸭');
    expect(zhTexts).toContain('寒冰甲板');

    // 3) Localized Attract Mode renders Chinese fighter names when locale === 'zh-CN'
    const zhAttract = getAttractSnapshot(2000, 'zh-CN');
    expect(zhAttract.players.map((p) => p.name)).toEqual([
      '莓刃骑士',
      '电光豆',
      '茄巨霸',
      '蜜桃舞姬',
    ]);

    drawOps.length = 0;
    expect(() => renderer.render(null, 2800, 1 / 60, null)).not.toThrow();
    const attractTexts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
    expect(attractTexts).toContain('莓刃骑士');
    expect(attractTexts).toContain('电光豆');
  });

  it('sanitizes 0, negative, and NaN dimensions in eventDraw with balanced save/restore, localizes direct floats in zh-CN, and renders swinging in-hand weapons', () => {
    // 1) Guard against 0, negative, and NaN dimensions on all 21 EntityVisualKinds & 10 ZoneVisualKinds
    const badDims = [0, -40, Number.NaN] as const;
    for (const bad of badDims) {
      for (const visualKind of ENTITY_VISUAL_KINDS) {
        const { ctx } = createMockCanvas();
        const ent: PackedEntity = {
          id: `bad:e:${visualKind}:${String(bad)}`,
          ownerModId: 'm1',
          kind: visualKind,
          x: bad,
          y: bad,
          vx: bad,
          vy: bad,
          radius: bad,
          solid: true,
          color: '#F4C430',
          emoji: null,
          ttl: bad,
          visualKind,
          shape:
            visualKind === 'rail_beam' || visualKind === 'solar_beam'
              ? 'beam'
              : visualKind === 'lightning_bolt' || visualKind === 'magma_geyser'
                ? 'column'
                : 'rect',
          w: bad,
          h: bad,
          rotation: bad,
          phase: 'active',
          telegraphProgress: bad,
          dirX: bad,
          dirY: bad,
          label: 'BAD',
        };
        expect(() =>
          drawEventOrModEntity(ctx as unknown as CanvasRenderingContext2D, ent, 1000, 'en'),
        ).not.toThrow();
        expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
      }

      for (const visualKind of ZONE_VISUAL_KINDS) {
        const { ctx } = createMockCanvas();
        const zone: PackedZone = {
          id: `bad:z:${visualKind}:${String(bad)}`,
          ownerModId: 'm1',
          x: bad,
          y: bad,
          radius: bad,
          effect: 'ice',
          strength: 100,
          color: '#38BDF8',
          ttl: bad,
          visualKind,
          shape: visualKind === 'wind_tunnel' || visualKind === 'ice_sheet' ? 'rect' : 'circle',
          w: bad,
          h: bad,
          rotation: bad,
          phase: 'active',
          telegraphProgress: bad,
          dirX: bad,
          dirY: bad,
          label: 'BAD_Z',
        };
        expect(() =>
          drawEventOrModZone(ctx as unknown as CanvasRenderingContext2D, zone, 1000, 'en'),
        ).not.toThrow();
        expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
      }
    }

    // 2) Exception safety: save/restore remain balanced even if a canvas call throws mid-draw
    {
      const { ctx } = createMockCanvas();
      ctx.fill.mockImplementationOnce(() => {
        throw new Error('simulated canvas failure');
      });
      const ent: PackedEntity = {
        id: 'throw:e',
        ownerModId: 'm1',
        kind: 'anvil',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 20,
        solid: true,
        color: '#64748B',
        emoji: null,
        ttl: 4,
        visualKind: 'anvil',
      };
      expect(() =>
        drawEventOrModEntity(ctx as unknown as CanvasRenderingContext2D, ent, 1000, 'en'),
      ).toThrow('simulated canvas failure');
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }

    // 3) Direct renderer.ingestSensoryEvents localizes float text in zh-CN even when textZh is omitted
    {
      const { canvas, drawOps } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 1);
      renderer.setLocale('zh-CN');
      renderer.ingestSensoryEvents([
        { k: 'float', text: 'SMASH!', x: 0, y: 0 },
        { k: 'float', text: '-16% HEAL!', x: 0, y: 20 },
        { k: 'float', text: '5 HIT COMBO!', x: 0, y: 40 },
      ]);
      renderer.render(makeSnapshot(), 3200, 1 / 60, 'p1');
      const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(texts).toContain('蓄力重击！');
      expect(texts).toContain('-16% 回复！');
      // Noisy combo spam banner is intentionally suppressed in arcade brawler style
      expect(texts).not.toContain('5 连超燃连击！');
    }

    // 4) mascotDraw item_use swinging branches across katana, greatsword, hammer, railgun, frost_staff, lightning_rod & boomerang
    {
      const { canvas, ctx } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 1);
      const swingingWeapons = [
        'katana',
        'greatsword',
        'hammer',
        'railgun',
        'frost_staff',
        'lightning_rod',
        'boomerang',
      ] as const;
      const fighters: PackedPlayer[] = swingingWeapons.map((weapon, idx) =>
        makePlayer({
          id: `swing:${weapon}`,
          name: weapon,
          fighterId: FIGHTER_IDS[idx % FIGHTER_IDS.length]!,
          x: -240 + idx * 80,
          y: 40,
          actionState: 'item_use',
          actionTick: 5,
          heldItem: weapon,
          activeWeaponKind: weapon,
          heldItemUses: 2,
        }),
      );
      expect(() =>
        renderer.render(makeSnapshot({ players: fighters }), 3400, 1 / 60, 'swing:katana'),
      ).not.toThrow();
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }
  });

  it('defines bespoke themes for all 12 maps, supports getBossPortrait, and renders PvE bosses, minions, revive rings, and Easter egg props cleanly', () => {
    expect(MAP_IDS).toHaveLength(12);
    const seenStyles = new Set<string>();
    const seenSkyPalettes = new Set<string>();
    for (const mapId of MAP_IDS) {
      const theme = MAP_VISUAL_THEMES[mapId];
      expect(theme).toBeDefined();
      expect(theme.id).toBe(mapId);
      expect(theme.themeStyle).toBe(getMapCatalogEntry(mapId).themeStyle);
      expect(theme.artPath).toBe(getMapCatalogEntry(mapId).artPath);
      expect(STAGE_PARALLAX_BY_ID[mapId]).toMatch(/^\/art\/stages\/parallax-[a-z]+\.webp$/);
      seenStyles.add(theme.themeStyle);
      seenSkyPalettes.add(theme.skyStops.join(','));
    }
    expect(seenStyles.size).toBe(8);
    expect(seenSkyPalettes.size).toBe(12);

    // Exhaustive GamePhase -> BGM resolution including PVE_TOWN sanctuary track
    expect(resolveBgmTrackForPhase('PVE_TOWN')).toBe('overworld');
    for (const phase of GAME_PHASES) {
      expect(typeof resolveBgmTrackForPhase(phase)).toBe('string');
      expect(resolveBgmTrackForPhase(phase).length).toBeGreaterThan(0);
    }

    // Gracefully returns null for all 15 enemy/boss archetypes in headless Node/SSR
    for (const enemyKind of ENEMY_ARCHETYPE_IDS) {
      expect(arenaAssets.getBossPortrait(enemyKind)).toBeNull();
    }

    const { canvas, ctx, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const fakeBossImg = { naturalWidth: 512, naturalHeight: 512 } as HTMLImageElement;
    const bossSpy = vi
      .spyOn(arenaAssets, 'getBossPortrait')
      .mockImplementation((kind) => (kind === 'archon_null' ? fakeBossImg : null));

    try {
      const colossal = getMapCatalogEntry('astral_colosseum');
      const pveState: PackedPveState = {
        missionId: 'ch8_astral_colosseum',
        isSideQuest: false,
        chapterNumber: 8,
        chapterTitle: 'Astral Coronation',
        chapterTitleZh: '星穹加冕',
        difficulty: 'hard',
        waveIndex: 5,
        totalWaves: 5,
        enemiesRemaining: 3,
        enemiesDefeatedTotal: 14,
        objective: {
          kind: 'boss_battle',
          label: 'Defeat Archon Null',
          labelZh: '击败虚无执政官',
          progress: 0,
          target: 1,
          focusX: 280,
          focusY: 40,
        },
        activeRelicIds: ['relic_titan_heart'],
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: ['easter_golden_paw'],
        trueEndingUnlocked: false,
        campaignElapsedSec: 900,
      };

      const snap = makeSnapshot({
        phase: 'ROUND_ACTIVE',
        pveState,
        arena: {
          ...makeSnapshot().arena,
          mapId: 'astral_colosseum',
          blastZone: { ...colossal.blastZone },
          playableBounds: { ...colossal.playableBounds },
          worldBounds: { ...colossal.worldBounds },
          platforms: [
            ...makeSnapshot().arena.platforms,
            {
              id: 'secret_tearoom_wall',
              x: -420,
              y: 60,
              w: 28,
              h: 104,
              kind: 'breakable_wall',
              passThrough: false,
              vx: 0,
              vy: 0,
              state: 'intact',
              destructible: true,
              hp: 40,
              maxHp: 40,
              material: 'crystal',
            },
          ],
          props: [
            {
              id: 'pve:corrupted',
              kind: 'crystal',
              x: -180,
              y: 80,
              vx: 0,
              vy: 0,
              w: 36,
              h: 52,
              hp: 20,
              maxHp: 40,
              state: 'cracked',
              corrupted: true,
            },
            {
              id: 'pve:golden-paw',
              kind: 'crystal',
              x: 0,
              y: -120,
              vx: 0,
              vy: 0,
              w: 36,
              h: 52,
              hp: 30,
              maxHp: 30,
              state: 'intact',
              anchorId: 'egg_golden_paw',
            },
            {
              id: 'pve:oracle',
              kind: 'pillar',
              x: 180,
              y: 40,
              vx: 0,
              vy: 0,
              w: 44,
              h: 110,
              hp: 60,
              maxHp: 60,
              state: 'intact',
              anchorId: 'egg_oracle_monolith',
            },
            {
              id: 'pve:arcade-triad',
              kind: 'crystal',
              x: 260,
              y: 80,
              vx: 0,
              vy: 0,
              w: 36,
              h: 52,
              hp: 30,
              maxHp: 30,
              state: 'intact',
              anchorId: 'egg_arcade_triad_1',
            },
          ],
        },
        players: [
          makePlayer({
            id: 'hero-1',
            name: 'HeroOne',
            team: 'heroes',
            role: 'hero',
            x: -80,
            y: 40,
            vx: 0,
          }),
          makePlayer({
            id: 'hero-downed',
            name: 'DownedAlly',
            team: 'heroes',
            role: 'hero',
            lifecycle: 'ELIMINATED',
            stocks: 0,
            downedReviveProgress: 0.65,
            x: -140,
            y: 40,
            vx: 0,
          }),
          makePlayer({
            id: 'boss-null',
            name: 'Archon Null',
            team: 'enemies',
            role: 'boss',
            enemyKind: 'archon_null',
            fighterId: 'gilded',
            radius: 22 * 1.85,
            scale: 1.85,
            hp: 420,
            maxHp: 780,
            bossPhase: 2,
            bossEnraged: true,
            x: 180,
            y: 40,
            vx: 0,
          }),
          makePlayer({
            id: 'minion-1',
            name: 'Ironpaw',
            team: 'enemies',
            role: 'minion',
            enemyKind: 'ironpaw_raider',
            hp: 34,
            maxHp: 68,
            x: 80,
            y: 40,
            vx: 0,
          }),
          makePlayer({
            id: 'courier-1',
            name: 'Peach Courier',
            team: 'neutral',
            role: 'courier',
            enemyKind: 'peach_courier',
            fighterId: 'peachy',
            hp: 95,
            maxHp: 95,
            x: -240,
            y: 40,
            vx: 0,
          }),
        ],
      });

      expect(() => renderer.render(snap, 4000, 1 / 60, 'hero-1')).not.toThrow();
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);

      // Asset contract for getBossPortrait stays intact while PvE canvas omits floating hero/boss pill nameplates
      expect(arenaAssets.getBossPortrait('archon_null')).toBe(fakeBossImg);

      // Downed hero revive ring displays progress text (65%); PvE hero & boss pill nameplates are de-cluttered
      const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(texts).toContain('65%');
      expect(texts).not.toContain('HeroOne');
      expect(texts).not.toContain('Archon Null');

      // Adaptive minimap width on colossal map scales above standard 186px (within 156..236)
      const roundRects = ctx.roundRect.mock.calls as [number, number, number, number, number][];
      const hasColossalMinimap = roundRects.some(
        ([x, y, w, h]) => x > 1000 && y === 60 && w >= 205 && w <= 236 && h >= 82 && h <= 126,
      );
      expect(hasColossalMinimap).toBe(true);
    } finally {
      bossSpy.mockRestore();
    }
  });

  it('enforces per-map cameraMinZoom on colossal maps, squad-priority camera framing in PvE, and offscreen magnifier enemy filtering', () => {
    const { canvas, ctx, drawOps } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.setCameraMode('auto');
    renderer.resize(1280, 720, 1);

    const colossal = getMapCatalogEntry('astral_colosseum');
    expect(colossal.cameraMinZoom).toBe(0.24);
    expect(CAMERA_ZOOM_MIN).toBe(0.24);

    // 1) Two heroes spread wide across Astral Colosseum zoom out past standard 0.38 down toward 0.24
    const wideColossalSnap = makeSnapshot({
      arena: {
        ...makeSnapshot().arena,
        mapId: 'astral_colosseum',
        blastZone: { ...colossal.blastZone },
        playableBounds: { ...colossal.playableBounds },
        worldBounds: { ...colossal.worldBounds },
      },
      players: [
        makePlayer({ id: 'h1', team: 'heroes', role: 'hero', x: -2400, y: 100, vx: 0 }),
        makePlayer({ id: 'h2', team: 'heroes', role: 'hero', x: 2400, y: 100, vx: 0 }),
      ],
    });
    for (let i = 0; i < 60; i++) {
      renderer.render(wideColossalSnap, 1000 + i * 33, 1 / 30, 'h1');
    }
    expect(renderer.getCameraZoom()).toBeGreaterThanOrEqual(colossal.cameraMinZoom - 0.001);
    expect(renderer.getCameraZoom()).toBeLessThan(0.35);

    // 2) Squad-priority framing: far-flung minions at ±2400 must NOT pull camera zoom out when Hero is on the east wing!
    const fakeBossImg = { naturalWidth: 512, naturalHeight: 512 } as HTMLImageElement;
    const bossSpy = vi
      .spyOn(arenaAssets, 'getBossPortrait')
      .mockImplementation((kind) => (kind === 'warden_crag' ? fakeBossImg : null));

    try {
      const pveState: PackedPveState = {
        missionId: 'ch8_astral_colosseum',
        isSideQuest: false,
        chapterNumber: 8,
        chapterTitle: 'Astral Coronation',
        chapterTitleZh: '星穹加冕',
        difficulty: 'normal',
        waveIndex: 2,
        totalWaves: 5,
        enemiesRemaining: 4,
        enemiesDefeatedTotal: 5,
        activeRelicIds: [],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 120,
      };
      const squadSnap = makeSnapshot({
        pveState,
        arena: {
          ...makeSnapshot().arena,
          mapId: 'astral_colosseum',
          blastZone: { ...colossal.blastZone },
          playableBounds: { ...colossal.playableBounds },
          worldBounds: { ...colossal.worldBounds },
        },
        players: [
          makePlayer({
            id: 'h1',
            name: 'HeroEast',
            team: 'heroes',
            role: 'hero',
            x: 1500,
            y: 120,
            vx: 0,
            damagePct: 18,
          }),
          makePlayer({
            id: 'far-minion',
            name: 'FarMinion',
            team: 'enemies',
            role: 'minion',
            enemyKind: 'ironpaw_raider',
            hp: 50,
            maxHp: 100,
            damagePct: 77,
            x: -2300,
            y: 120,
            vx: 0,
          }),
          makePlayer({
            id: 'far-elite',
            name: 'FarElite',
            team: 'enemies',
            role: 'elite',
            enemyKind: 'frost_sentinel',
            hp: 40,
            maxHp: 100,
            damagePct: 88,
            x: -2100,
            y: -400,
            vx: 0,
          }),
        ],
      });

      renderer.clearEffects();
      drawOps.length = 0;
      for (let i = 0; i < 40; i++) {
        renderer.render(squadSnap, 4000 + i * 33, 1 / 30, 'h1');
      }
      // Zoom stays tight around the solo hero (> 0.90) instead of zooming out for far-flung minions!
      expect(renderer.getCameraZoom()).toBeGreaterThan(0.9);
      // Camera tracks hero on east wing without strong (0,0) pull: hero screen X is near viewport center
      const heroScreen = renderer.worldToScreen(1500, 120);
      expect(Math.abs(heroScreen.x - 640)).toBeLessThan(80);
      // Off-screen magnifiers MUST exclude regular minions (50%) and elites (40%)
      const minionTexts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(minionTexts).not.toContain('50%');
      expect(minionTexts).not.toContain('40%');

      // 3) Off-screen Boss & Courier ARE shown in magnifiers, using getBossPortrait for boss!
      drawOps.length = 0;
      ctx.drawImage.mockClear();
      const offscreenBossSnap = makeSnapshot({
        pveState,
        arena: {
          ...makeSnapshot().arena,
          mapId: 'astral_colosseum',
          blastZone: { ...colossal.blastZone },
        },
        players: [
          makePlayer({ id: 'h1', team: 'heroes', role: 'hero', x: 1500, y: 120, vx: 0 }),
          makePlayer({
            id: 'offscreen-boss',
            name: 'Warden Crag',
            team: 'enemies',
            role: 'boss',
            enemyKind: 'warden_crag',
            hp: 300,
            maxHp: 400,
            x: -3600,
            y: -1400,
            vx: 0,
          }),
          makePlayer({
            id: 'offscreen-courier',
            name: 'Peach Courier',
            team: 'neutral',
            role: 'courier',
            enemyKind: 'peach_courier',
            hp: 60,
            maxHp: 100,
            x: 3600,
            y: -1400,
            vx: 0,
          }),
        ],
      });
      // Render one frame while camera is still centered near x=1500 so boss & courier are off-screen
      renderer.render(offscreenBossSnap, 6000, 1 / 60, 'h1');
      const bossTexts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(bossTexts).toContain('75%'); // Boss 300/400 HP
      expect(bossTexts).toContain('60%'); // Courier 60/100 HP
      expect(ctx.drawImage).toHaveBeenCalledWith(
        fakeBossImg,
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
      );
    } finally {
      bossSpy.mockRestore();
    }

    // 4) eventDraw wide clamps (3600x2400 entities, 5600x2400 zones) & SnapshotInterpolator PvE field interpolation
    {
      const { ctx: evCtx } = createMockCanvas();
      expect(() =>
        drawEventOrModEntity(
          evCtx as unknown as CanvasRenderingContext2D,
          {
            id: 'wide-beam',
            ownerModId: '__engine__',
            kind: 'solar_beam',
            visualKind: 'solar_beam',
            shape: 'beam',
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 30,
            w: 3500,
            h: 2200,
            solid: false,
            color: '#F59E0B',
            emoji: null,
            ttl: 2,
          },
          1000,
          'en',
        ),
      ).not.toThrow();

      expect(() =>
        drawEventOrModZone(
          evCtx as unknown as CanvasRenderingContext2D,
          {
            id: 'wide-gale',
            ownerModId: '__engine__',
            visualKind: 'wind_tunnel',
            shape: 'rect',
            x: 0,
            y: 0,
            radius: 200,
            w: 5200,
            h: 1100,
            effect: 'repel',
            strength: 500,
            color: '#06B6D4',
            ttl: 4,
          },
          1000,
          'en',
        ),
      ).not.toThrow();

      const interp = new SnapshotInterpolator(10, 50);
      const pveMeta: PackedPveState = {
        missionId: 'ch1_crownhold_keep',
        isSideQuest: false,
        chapterNumber: 1,
        chapterTitle: 'The Keep',
        chapterTitleZh: '堡垒',
        difficulty: 'normal',
        waveIndex: 1,
        totalWaves: 4,
        enemiesRemaining: 2,
        enemiesDefeatedTotal: 1,
        activeRelicIds: ['relic_crit_edge'],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 15,
      };
      const s1 = makeSnapshot({
        tick: 1,
        pveState: pveMeta,
        arena: {
          ...makeSnapshot().arena,
          props: [
            {
              id: 'c1',
              kind: 'crystal',
              x: 0,
              y: 0,
              vx: 0,
              vy: 0,
              w: 36,
              h: 52,
              hp: 40,
              maxHp: 40,
              state: 'intact',
              corrupted: true,
              anchorId: 'egg_golden_paw',
            },
          ],
        },
        players: [
          makePlayer({
            id: 'b1',
            team: 'enemies',
            role: 'boss',
            enemyKind: 'warden_crag',
            hp: 400,
            maxHp: 400,
            bossPhase: 1,
            bossEnraged: false,
            x: 0,
            y: 0,
          }),
          makePlayer({
            id: 'h_down',
            team: 'heroes',
            role: 'hero',
            lifecycle: 'ELIMINATED',
            stocks: 0,
            downedReviveProgress: 0.2,
            x: 20,
            y: 0,
          }),
        ],
      });
      const s2 = makeSnapshot({
        tick: 2,
        pveState: { ...pveMeta, enemiesRemaining: 1 },
        arena: s1.arena,
        players: [
          makePlayer({
            id: 'b1',
            team: 'enemies',
            role: 'boss',
            enemyKind: 'warden_crag',
            hp: 300,
            maxHp: 400,
            bossPhase: 2,
            bossEnraged: true,
            x: 40,
            y: 0,
          }),
          makePlayer({
            id: 'h_down',
            team: 'heroes',
            role: 'hero',
            lifecycle: 'ELIMINATED',
            stocks: 0,
            downedReviveProgress: 0.6,
            x: 20,
            y: 0,
          }),
        ],
      });
      interp.push(s1, 1000);
      interp.push(s2, 1100);
      const mid = interp.sample(1100); // renderTime = 1050 -> alpha = 0.5
      expect(mid).not.toBeNull();
      const bossMid = mid!.snapshot.players.find((p) => p.id === 'b1')!;
      expect(bossMid.hp).toBeCloseTo(350, 2);
      expect(bossMid.team).toBe('enemies');
      expect(bossMid.role).toBe('boss');
      expect(bossMid.enemyKind).toBe('warden_crag');
      expect(bossMid.bossPhase).toBe(2);
      expect(bossMid.bossEnraged).toBe(true);
      const downedMid = mid!.snapshot.players.find((p) => p.id === 'h_down')!;
      expect(downedMid.downedReviveProgress).toBeCloseTo(0.4, 2);
      expect(mid!.snapshot.arena.props[0]?.corrupted).toBe(true);
      expect(mid!.snapshot.arena.props[0]?.anchorId).toBe('egg_golden_paw');
      expect(mid!.snapshot.pveState?.enemiesRemaining).toBe(1);
    }
  });

  it('supports all 3 camera modes (personal, global, auto) with fallbacks, fixed global full-stage framing, and exact world/screen round-trips', () => {
    expect(CAMERA_MODES).toEqual(['personal', 'global', 'auto']);

    const { canvas } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);
    expect(renderer.getCameraMode()).toBe('personal');

    // 1) Default personal mode follows local PvP player smoothly out of the box (with velocity lookahead, never mouse aim)
    renderer.clearEffects();

    const personalSnapA = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', x: 520, y: -110, vx: 200, vy: -100, aimX: 1, aimY: 0 }),
        makePlayer({ id: 'p2', x: -1200, y: 200, vx: 0, vy: 0 }),
      ],
    });
    for (let i = 0; i < 45; i++) {
      renderer.render(personalSnapA, 1000 + i * 33, 1 / 30, 'p1');
    }
    const posAimRight = renderer.getCameraWorldPosition();
    expect(posAimRight.x).toBeGreaterThan(500);
    expect(posAimRight.x).toBeLessThan(560);
    expect(renderer.getCameraZoom()).toBeCloseTo(0.92, 2);

    // When local PvP player is absent (spectator) or eliminated, personal mode falls back to multi-fighter auto framing
    const spectatorFallbackSnap = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', lifecycle: 'ELIMINATED', stocks: 0, x: 520, y: -110 }),
        makePlayer({ id: 'p2', x: -1200, y: 200 }),
        makePlayer({ id: 'p3', x: 1000, y: 200 }),
      ],
    });
    renderer.clearEffects();
    for (let i = 0; i < 30; i++) {
      renderer.render(spectatorFallbackSnap, 1800 + i * 33, 1 / 30, 'p1');
    }
    expect(renderer.getCameraZoom()).toBeLessThan(0.8);

    // Restore tracking on alive local fighter for mouse-aim invariance check
    renderer.clearEffects();
    for (let i = 0; i < 45; i++) {
      renderer.render(personalSnapA, 2100 + i * 33, 1 / 30, 'p1');
    }

    // Changing mouse aimX/aimY must NOT shift personal camera position
    const personalSnapAimLeft = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', x: 520, y: -110, vx: 200, vy: -100, aimX: -1, aimY: -1 }),
        makePlayer({ id: 'p2', x: -1200, y: 200, vx: 0, vy: 0 }),
      ],
    });
    for (let i = 0; i < 20; i++) {
      renderer.render(personalSnapAimLeft, 2600 + i * 33, 1 / 30, 'p1');
    }
    const posAimLeft = renderer.getCameraWorldPosition();
    expect(posAimLeft.x).toBeCloseTo(posAimRight.x, 1);
    expect(posAimLeft.y).toBeCloseTo(posAimRight.y, 1);

    // Personal mode PvE fallback: when local hero is eliminated, follows nearest alive ally
    renderer.setCameraMode('personal');
    const pveFallbackSnap = makeSnapshot({
      pveState: {
        missionId: 'ch1_crownhold_keep',
        isSideQuest: false,
        chapterNumber: 1,
        chapterTitle: 'Keep',
        chapterTitleZh: '堡垒',
        difficulty: 'normal',
        waveIndex: 1,
        totalWaves: 3,
        enemiesRemaining: 2,
        enemiesDefeatedTotal: 0,
        activeRelicIds: [],
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        trueEndingUnlocked: false,
        campaignElapsedSec: 10,
      },
      players: [
        makePlayer({
          id: 'p1',
          team: 'heroes',
          role: 'hero',
          lifecycle: 'ELIMINATED',
          stocks: 0,
          x: 500,
          y: 0,
        }),
        makePlayer({
          id: 'ally-near',
          team: 'heroes',
          role: 'hero',
          x: 360,
          y: 20,
          vx: 0,
        }),
        makePlayer({
          id: 'ally-far',
          team: 'heroes',
          role: 'hero',
          x: -900,
          y: 20,
          vx: 0,
        }),
        makePlayer({
          id: 'enemy-1',
          team: 'enemies',
          role: 'minion',
          x: 420,
          y: 20,
          vx: 0,
        }),
      ],
    });
    for (let i = 0; i < 45; i++) {
      renderer.render(pveFallbackSnap, 3500 + i * 33, 1 / 30, 'p1');
    }
    const allyCamPos = renderer.getCameraWorldPosition();
    expect(Math.abs(allyCamPos.x - 360)).toBeLessThan(35);

    // Personal mode PvP fallback when local player is eliminated/missing frames alive contenders
    const pvpFallbackSnap = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', lifecycle: 'ELIMINATED', stocks: 0, x: -900, y: 0 }),
        makePlayer({ id: 'p2', x: -300, y: 40, vx: 0 }),
        makePlayer({ id: 'p3', x: 300, y: 40, vx: 0 }),
      ],
    });
    for (let i = 0; i < 45; i++) {
      renderer.render(pvpFallbackSnap, 5200 + i * 33, 1 / 30, 'p1');
    }
    const pvpFallbackPos = renderer.getCameraWorldPosition();
    expect(Number.isFinite(pvpFallbackPos.x)).toBe(true);
    expect(Math.abs(pvpFallbackPos.x)).toBeLessThan(60);

    // 2) Global mode frames the entire playable stage with ZERO fighter-chase panning or zoom pumping
    renderer.setCameraMode('global');
    renderer.clearEffects();
    const colossal = getMapCatalogEntry('astral_colosseum');
    const globalSnap1 = makeSnapshot({
      arena: {
        ...makeSnapshot().arena,
        mapId: 'astral_colosseum',
        blastZone: { ...colossal.blastZone },
        playableBounds: { ...colossal.playableBounds },
        worldBounds: { ...colossal.worldBounds },
      },
      players: [makePlayer({ id: 'p1', x: -2200, y: -400, vx: 400 })],
    });
    renderer.render(globalSnap1, 6000, 1 / 30, 'p1');
    const globalPos1 = renderer.getCameraWorldPosition();
    const globalZoom1 = renderer.getCameraZoom();
    // Must zoom out enough to fit the entire 5000px-wide colossal stage inside 1280px viewport
    const leftEdgeScreen = renderer.worldToScreen(colossal.playableBounds.left, 0);
    const rightEdgeScreen = renderer.worldToScreen(colossal.playableBounds.right, 0);
    expect(leftEdgeScreen.x).toBeGreaterThanOrEqual(0);
    expect(rightEdgeScreen.x).toBeLessThanOrEqual(1280);
    expect(globalZoom1).toBeLessThan(colossal.cameraMinZoom);

    // Move fighters drastically across the stage: global camera MUST NOT pan or pump zoom!
    const globalSnap2 = makeSnapshot({
      arena: globalSnap1.arena,
      players: [
        makePlayer({ id: 'p1', x: 2300, y: 600, vx: -500 }),
        makePlayer({ id: 'p2', x: 1800, y: -700, vx: 200 }),
      ],
    });
    for (let i = 0; i < 30; i++) {
      renderer.render(globalSnap2, 6100 + i * 33, 1 / 30, 'p1');
    }
    const globalPos2 = renderer.getCameraWorldPosition();
    expect(globalPos2.x).toBeCloseTo(globalPos1.x, 4);
    expect(globalPos2.y).toBeCloseTo(globalPos1.y, 4);
    expect(renderer.getCameraZoom()).toBeCloseTo(globalZoom1, 4);

    // 3) Exact worldToScreen / screenToWorld round-trip across ALL 3 camera modes
    for (const mode of CAMERA_MODES as readonly CameraMode[]) {
      renderer.setCameraMode(mode);
      renderer.clearEffects();
      renderer.render(makeSnapshot(), 7500, 1 / 60, 'p1');
      const pt = { x: 315.5, y: -142.25 };
      const sc = renderer.worldToScreen(pt.x, pt.y);
      const back = renderer.screenToWorld(sc.x, sc.y);
      expect(back.x).toBeCloseTo(pt.x, 4);
      expect(back.y).toBeCloseTo(pt.y, 4);
    }

    // 4) Attract mode stays fixed regardless of selected camera mode
    renderer.setCameraMode('personal');
    renderer.render(null, 8000, 1 / 60, null);
    expect(renderer.getCameraZoom()).toBeCloseTo(0.82, 4);
    expect(renderer.getCameraWorldPosition()).toEqual({ x: 0, y: 38 });
  });

  it('de-stacks ring/shockwave/ko_beam spawns, cuts local feedback spam, and caps floating texts at 5', () => {
    const { canvas } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const internal = renderer as unknown as {
      particles: Array<{ preset: string }>;
      floatingTexts: Array<{ text: string; life: number }>;
    };

    // Ring stacking bug fixed: requesting 18 spawns 1
    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'fx', preset: 'ring', x: 0, y: 0, count: 18 }]);
    expect(internal.particles.length).toBe(1);

    // Shockwave stacking bug fixed: requesting 18 spawns at most 2 distinct rims
    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'fx', preset: 'shockwave', x: 0, y: 0, count: 18 }]);
    expect(internal.particles.length).toBeLessThanOrEqual(2);
    expect(internal.particles.length).toBeGreaterThanOrEqual(1);

    // KO beam clamping & aiming fixed: count:1 spawns 1 inward-normal beam; count:18 fans cleanly to <= 3
    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'fx', preset: 'ko_beam', x: -1200, y: 0, count: 1 }]);
    expect(internal.particles.length).toBe(1);
    const singleBeam = internal.particles[0] as unknown as { rotation: number };
    expect(Math.abs(singleBeam.rotation)).toBeLessThan(0.2);

    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'fx', preset: 'ko_beam', x: -1200, y: 0, count: 18 }]);
    expect(internal.particles.length).toBe(3);

    // Exact blast-zone edge inward normals across all 4 blast-zone edges
    const bz = { left: -2000, right: 2000, top: -1200, bottom: 1000 };
    expect(Math.abs(computeBlastZoneInwardNormal(-2000, 0, bz))).toBeLessThan(0.2);
    expect(Math.abs(computeBlastZoneInwardNormal(2000, 0, bz) - Math.PI)).toBeLessThan(0.2);
    expect(Math.abs(computeBlastZoneInwardNormal(0, -1200, bz) - Math.PI * 0.5)).toBeLessThan(0.2);
    expect(Math.abs(computeBlastZoneInwardNormal(0, 1000, bz) + Math.PI * 0.5)).toBeLessThan(0.2);

    // Redundant local-prediction attack/special/ultimate particle spam cut; jump kept to 2 puffs
    renderer.clearEffects();
    renderer.triggerLocalAttackFeedback(1, '#FF595E');
    renderer.triggerLocalSpecialFeedback(1, '#00BBF9');
    renderer.triggerLocalUltimateFeedback(1, '#F4C430');
    expect(internal.particles.length).toBe(0);

    renderer.triggerLocalJumpFeedback(0, 0, '#FFFFFF');
    expect(internal.particles.length).toBe(2);

    // Floating texts capped at 5 with 0.72s lifetime
    const floats: SensoryEvent[] = Array.from({ length: 16 }, (_, idx) => ({
      k: 'float' as const,
      text: `POP ${idx}`,
      x: idx * 10,
      y: 0,
    }));
    renderer.ingestSensoryEvents(floats);
    expect(internal.floatingTexts.length).toBe(5);
    expect(internal.floatingTexts[0]?.life).toBeCloseTo(0.72, 3);
  });

  it('draws expressive character hands across all fighters/actions/weapons/bosses and triggers victim hit-flash, micro-jitter, and local hit-freeze', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    // 1) Sweep all 28 action states across startup, active, and endlag ticks for all 6 fighters
    for (const actionTick of [0, 3, 6, 12]) {
      const players: PackedPlayer[] = PLAYER_ACTION_STATES.map((actionState, idx) =>
        makePlayer({
          id: `act:${actionState}:${actionTick}`,
          fighterId: FIGHTER_IDS[idx % FIGHTER_IDS.length]!,
          x: -400 + (idx % 10) * 90,
          y: -120 + Math.floor(idx / 10) * 110,
          vx: actionState === 'hitstun' ? 520 : 120,
          vy: actionState === 'hitstun' ? -260 : 0,
          actionState,
          actionTick,
          chargeRatio: actionState === 'smash_charge' ? 0.75 : 0,
          facing: idx % 2 === 0 ? 1 : -1,
          dashing: actionState === 'run' && idx % 3 === 0,
        }),
      );
      expect(() =>
        renderer.render(makeSnapshot({ players }), 1000 + actionTick * 50, 1 / 60, null),
      ).not.toThrow();
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }

    // 2) Sweep all 13 weapons held & actively used (`item_use`) with varied aim angles + boss scaling
    for (const actionState of ['idle', 'run', 'item_use'] as const) {
      const weaponFighters: PackedPlayer[] = MAP_PICKUP_KINDS.map((weapon, idx) =>
        makePlayer({
          id: `w:${weapon}:${actionState}`,
          fighterId: FIGHTER_IDS[idx % FIGHTER_IDS.length]!,
          role: idx === 0 ? 'boss' : idx === 1 ? 'miniboss' : idx === 2 ? 'elite' : 'hero',
          radius: idx === 0 ? 22 * 1.85 : idx === 1 ? 22 * 1.4 : idx === 2 ? 22 * 1.12 : 22,
          scale: idx === 0 ? 1.85 : idx === 1 ? 1.4 : idx === 2 ? 1.12 : 1,
          x: -360 + idx * 60,
          y: 30,
          aimX: idx % 2 === 0 ? 0.85 : -0.85,
          aimY: (idx % 3) * 0.35 - 0.35,
          facing: idx % 2 === 0 ? 1 : -1,
          actionState,
          actionTick: actionState === 'item_use' ? 4 : 0,
          heldItem: weapon,
          activeWeaponKind: actionState === 'item_use' ? weapon : null,
          heldItemUses: 2,
        }),
      );
      expect(() =>
        renderer.render(makeSnapshot({ players: weaponFighters }), 2400, 1 / 60, null),
      ).not.toThrow();
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
    }

    // 3) Verify MascotSpringStore victim hit-flash, micro-jitter, local hit-freeze & ranged recoil
    const springs = new MascotSpringStore();
    const attackerBase = makePlayer({
      id: 'atk',
      x: -80,
      y: 0,
      facing: 1,
      aimX: 1,
      aimY: 0,
      heldItem: 'railgun',
      actionState: 'idle',
    });
    const victimBase = makePlayer({
      id: 'vic',
      x: 80,
      y: 0,
      damagePct: 20,
      hp: 100,
      maxHp: 100,
      actionState: 'idle',
    });

    springs.step([attackerBase, victimBase], 1 / 60, 'atk', false);
    expect(springs.get('vic').hitFlashMs).toBe(0);
    expect(springs.get('vic').hitJitterMs).toBe(0);
    expect(springs.get('vic').hitFreezeMs).toBe(0);

    // Impact frame: victim takes damage & enters hitstun; attacker fires railgun
    springs.step(
      [
        { ...attackerBase, actionState: 'item_use', actionTick: 1, activeWeaponKind: 'railgun' },
        {
          ...victimBase,
          x: 96,
          vx: 620,
          vy: -240,
          damagePct: 42,
          hp: 78,
          actionState: 'hitstun',
          hitstunTicks: 18,
        },
      ],
      1 / 60,
      'atk',
      true,
    );

    const vicState = springs.get('vic');
    expect(vicState.hitFlashMs).toBeGreaterThanOrEqual(55);
    expect(vicState.hitFlashMs).toBeLessThanOrEqual(65);
    expect(vicState.hitJitterMs).toBeGreaterThanOrEqual(45);
    expect(vicState.hitJitterMs).toBeLessThanOrEqual(80);
    expect(vicState.hitJitterAmp).toBeGreaterThanOrEqual(2.5);
    expect(vicState.hitJitterAmp).toBeLessThanOrEqual(5.0);
    expect(vicState.hitFreezeMs).toBeGreaterThanOrEqual(35);
    expect(vicState.hitFreezeMs).toBeLessThanOrEqual(85);
    expect(springs.get('atk').recoilX).toBeLessThan(-3);

    // Render hit-flashed & jittering players without error, then let timers decay cleanly to 0
    expect(() =>
      renderer.render(
        makeSnapshot({
          players: [
            {
              ...attackerBase,
              actionState: 'item_use',
              actionTick: 1,
              activeWeaponKind: 'railgun',
            },
            { ...victimBase, damagePct: 42, hp: 78, actionState: 'hitstun', hitstunTicks: 18 },
          ],
        }),
        3000,
        1 / 60,
        'atk',
      ),
    ).not.toThrow();

    for (let i = 0; i < 8; i++) {
      springs.step(
        [
          { ...attackerBase, actionState: 'idle', actionTick: 0 },
          { ...victimBase, damagePct: 42, hp: 78, actionState: 'hitstun', hitstunTicks: 10 },
        ],
        0.025,
        'atk',
        false,
      );
    }
    expect(springs.get('vic').hitFlashMs).toBe(0);
    expect(springs.get('vic').hitJitterMs).toBe(0);
    expect(springs.get('vic').hitFreezeMs).toBe(0);
  });

  it('suppresses false victim hit-flash/jitter/freeze on Sudden Death 300% jumps, teleports, and co-op ELIMINATED->ALIVE revives', () => {
    const springs = new MascotSpringStore();

    // 1) Sudden Death start: alive fighter jumps to 300% + teleports to spawn (no hitstun)
    const p1 = makePlayer({
      id: 'sd1',
      lifecycle: 'ALIVE',
      damagePct: 42,
      x: -340,
      y: 90,
      hitstunTicks: 0,
      actionState: 'idle',
    });
    const p2 = makePlayer({
      id: 'sd2',
      lifecycle: 'ALIVE',
      damagePct: 15,
      x: 120,
      y: 20,
      hitstunTicks: 0,
      actionState: 'idle',
    });
    const downedHero = makePlayer({
      id: 'coop1',
      lifecycle: 'ELIMINATED',
      damagePct: 10,
      x: -220,
      y: 120,
      hitstunTicks: 0,
      actionState: 'idle',
    });

    springs.step([p1, p2, downedHero], 1 / 60, 'sd1', false);

    // Frame 2: Sudden Death teleports sd1 + sets 300%, sets sd2 to 300% in place, revives coop1 at 60% damage
    springs.step(
      [
        { ...p1, x: 180, y: -40, damagePct: 300, hitstunTicks: 0 },
        { ...p2, damagePct: 300, hitstunTicks: 0 },
        { ...downedHero, lifecycle: 'ALIVE', x: 40, y: 20, damagePct: 60, hitstunTicks: 0 },
      ],
      1 / 60,
      'sd1',
      false,
    );

    for (const id of ['sd1', 'sd2', 'coop1']) {
      const s = springs.get(id);
      expect(s.hitFlashMs).toBe(0);
      expect(s.hitJitterMs).toBe(0);
      expect(s.hitFreezeMs).toBe(0);
      expect(s.freezeOffsetX).toBe(0);
      expect(s.freezeOffsetY).toBe(0);
    }

    // Frame 3: Genuine hit on the newly revived hero DOES trigger victim feedback cleanly
    springs.step(
      [
        { ...p1, x: 180, y: -40, damagePct: 300, hitstunTicks: 0 },
        { ...p2, damagePct: 300, hitstunTicks: 0 },
        {
          ...downedHero,
          lifecycle: 'ALIVE',
          x: 56,
          y: 12,
          vx: 480,
          vy: -220,
          damagePct: 82,
          actionState: 'hitstun',
          hitstunTicks: 14,
        },
      ],
      1 / 60,
      'sd1',
      false,
    );
    const revivedHit = springs.get('coop1');
    expect(revivedHit.hitFlashMs).toBeGreaterThanOrEqual(55);
    expect(revivedHit.hitJitterMs).toBeGreaterThan(0);
    expect(revivedHit.hitFreezeMs).toBeGreaterThan(0);
  });

  it('draws character hand gloves in both facing directions, renders white hit-flash overlay, keeps ranged pitch/recoil horizontal, and keeps overlays attached during freezeOffset', () => {
    const createStyleTrackingCtx = () => {
      const fillStyles: string[] = [];
      const strokeStyles: string[] = [];
      const translates: Array<[number, number]> = [];
      const scales: Array<[number, number]> = [];
      const rotates: number[] = [];
      const grad = { addColorStop: vi.fn() };
      const ctx = {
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
        save: vi.fn(),
        restore: vi.fn(),
        scale: vi.fn((sx: number, sy: number) => scales.push([sx, sy])),
        translate: vi.fn((x: number, y: number) => translates.push([x, y])),
        rotate: vi.fn((rad: number) => rotates.push(rad)),
        beginPath: vi.fn(),
        closePath: vi.fn(),
        arc: vi.fn(),
        ellipse: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        quadraticCurveTo: vi.fn(),
        bezierCurveTo: vi.fn(),
        roundRect: vi.fn(),
        rect: vi.fn(),
        clip: vi.fn(),
        setLineDash: vi.fn(),
        drawImage: vi.fn(),
        createRadialGradient: vi.fn(() => grad),
        createLinearGradient: vi.fn(() => grad),
        measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
        fillRect: vi.fn(() => fillStyles.push(String(ctx.fillStyle))),
        strokeRect: vi.fn(() => strokeStyles.push(String(ctx.strokeStyle))),
        fill: vi.fn(() => fillStyles.push(String(ctx.fillStyle))),
        stroke: vi.fn(() => strokeStyles.push(String(ctx.strokeStyle))),
        fillText: vi.fn(),
        strokeText: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
      return { ctx, fillStyles, strokeStyles, translates, scales, rotates };
    };

    const snap = makeSnapshot();

    // 1) Verify hand glove/cuff fill & ink stroke calls in both facing = +1 and -1
    for (const facing of [1, -1] as const) {
      const tracker = createStyleTrackingCtx();
      const springs = new MascotSpringStore();
      const fighter = makePlayer({
        id: `hand_${facing}`,
        fighterId: 'bramble',
        facing,
        actionState: 'idle',
      });
      springs.step([fighter], 1 / 60);
      drawPlayersLayer(tracker.ctx, [fighter], snap.arena, springs, 1000);

      expect(tracker.fillStyles).toContain('#B77E51');
      expect(tracker.fillStyles).toContain('#587849');
      expect(tracker.strokeStyles).toContain('#181412');
      expect(tracker.scales.some(([sx]) => (facing === 1 ? sx > 0 : sx < 0))).toBe(true);
    }

    // 2) Verify victim hit-flash overlay draws '#FFFDF5' fill and '#FFFFFF' stroke + overlays stay attached to freezeOffset
    const flashTracker = createStyleTrackingCtx();
    const flashSprings = new MascotSpringStore();
    const victimBefore = makePlayer({
      id: 'vic_overlay',
      fighterId: 'peachy',
      team: 'heroes',
      x: 100,
      y: 40,
      damagePct: 20,
      hp: 100,
      maxHp: 100,
      actionState: 'shield',
      shieldHp: 80,
    });
    const victimHit = {
      ...victimBefore,
      x: 118,
      y: 28,
      vx: 540,
      vy: -240,
      damagePct: 48,
      hp: 72,
      actionState: 'shield' as const,
      hitstunTicks: 0,
    };
    flashSprings.step([victimBefore], 1 / 60);
    flashSprings.step([victimHit], 1 / 60);
    const hitSpring = flashSprings.get('vic_overlay');
    expect(hitSpring.hitFlashMs).toBeGreaterThan(0);
    const { offsetX, offsetY } = getActorVisualOffset(victimHit, hitSpring, 1500);
    expect(Math.hypot(offsetX, offsetY)).toBeGreaterThan(1);

    drawPlayersLayer(flashTracker.ctx, [victimHit], snap.arena, flashSprings, 1500);
    expect(flashTracker.fillStyles).toContain('#FFFDF5');
    expect(flashTracker.strokeStyles).toContain('#FFFFFF');
    // Outer per-actor visual offset translate wraps all overlays + body so overlays never detach
    expect(
      flashTracker.translates.some(
        ([tx, ty]) => Math.abs(tx - offsetX) < 1e-6 && Math.abs(ty - offsetY) < 1e-6,
      ),
    ).toBe(true);

    // 3) Verify slime_blaster, railgun & frost_staff stay horizontally pitched (<= 0.06 rad) with strictly horizontal recoil even under steep aimY
    for (const weapon of ['slime_blaster', 'railgun', 'frost_staff'] as const) {
      const rSprings = new MascotSpringStore();
      const shooterIdle = makePlayer({
        id: `shoot_${weapon}`,
        fighterId: 'zestlock',
        facing: 1,
        aimX: 0.2,
        aimY: -0.98,
        heldItem: weapon,
        actionState: 'idle',
      });
      const shooterFire = {
        ...shooterIdle,
        actionState: 'item_use' as const,
        actionTick: 1,
        activeWeaponKind: weapon,
      };
      rSprings.step([shooterIdle], 1 / 60);
      rSprings.step([shooterFire], 1 / 60);
      expect(rSprings.get(shooterIdle.id).recoilX).toBeLessThan(0);
      expect(rSprings.get(shooterIdle.id).recoilY).toBe(0);

      const rigTracker = createStyleTrackingCtx();
      drawPlayersLayer(rigTracker.ctx, [shooterFire], snap.arena, rSprings, 1200);
      const pose = computeWeaponHandRig(shooterFire, shooterFire.radius, weapon, 1.2);
      for (const rotation of [pose.weaponAngle, pose.front.angle, pose.back.angle]) {
        expect(Math.abs(rotation)).toBeLessThanOrEqual(0.065);
        expect(rigTracker.rotates).toContain(rotation);
      }
    }
  });

  it('enforces PER_CALL_PARTICLE_CAP = 10, clamps trauma shake strictly <= 12px, and nudges PvE offscreen indicators outside the top-left HUD rect', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const internal = renderer as unknown as {
      particles: Array<{ preset: string }>;
      activeCenterX: number;
      activeCenterY: number;
    };

    // 1) PER_CALL_PARTICLE_CAP = 10 even when caller requests 40 particles
    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'fx', preset: 'sparks', x: 0, y: 0, count: 40 }]);
    expect(internal.particles.length).toBe(10);

    // 2) Extreme trauma shake intensity clamps world camera shake offset strictly <= 12px
    renderer.clearEffects();
    renderer.ingestSensoryEvents([{ k: 'shake', intensity: 10, ms: 400 }]);
    for (const nowMs of [100, 117, 134, 151, 168]) {
      ctx.translate.mockClear();
      renderer.render(makeSnapshot(), nowMs, 1 / 60, 'p1');
      // First translate call after backdrop is world camera: (activeCenterX + shakeX, activeCenterY + shakeY)
      const camTranslate = ctx.translate.mock.calls.find(
        ([tx, ty]) =>
          typeof tx === 'number' &&
          typeof ty === 'number' &&
          Math.abs(tx - internal.activeCenterX) <= 30 &&
          Math.abs(ty - internal.activeCenterY) <= 30,
      );
      expect(camTranslate).toBeDefined();
      const shakeX = (camTranslate![0] as number) - internal.activeCenterX;
      const shakeY = (camTranslate![1] as number) - internal.activeCenterY;
      expect(Math.abs(shakeX)).toBeLessThanOrEqual(12);
      expect(Math.abs(shakeY)).toBeLessThanOrEqual(12);
    }

    // 3) PvE offscreen indicators in 'personal' mode avoid the top-left PvE HUD card (x < 292 && y < 136)
    renderer.clearEffects();
    renderer.setCameraMode('personal');
    renderer.setSafeInsets({ top: 64, bottom: 72, left: 0, right: 0 });
    const pveState: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Crownhold Keep',
      chapterTitleZh: '王冠堡垒',
      difficulty: 'normal',
      waveIndex: 1,
      totalWaves: 4,
      enemiesRemaining: 3,
      enemiesDefeatedTotal: 0,
      objective: {
        kind: 'elimination',
        label: 'Clear Courtyard Raiders',
        labelZh: '清除庭院劫掠者',
        progress: 0,
        target: 4,
      },
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 0,
    };

    const localHero = makePlayer({ id: 'hero_local', team: 'heroes', x: 500, y: 200 });
    const offscreenTop = makePlayer({
      id: 'ally_top',
      team: 'heroes',
      x: 80,
      y: -700,
    });
    const offscreenLeft = makePlayer({
      id: 'ally_left',
      team: 'heroes',
      x: -900,
      y: -140,
    });
    const offscreenDiag = makePlayer({
      id: 'boss_tl',
      team: 'enemies',
      role: 'boss',
      x: -950,
      y: -750,
    });

    const pveSnap = makeSnapshot({
      pveState,
      players: [localHero, offscreenTop, offscreenLeft, offscreenDiag],
    });
    // Settle personal camera onto localHero first
    renderer.render(pveSnap, 5000, 0, 'hero_local');

    // Verify all 3 offscreen actors are indeed offscreen on the top/left side
    for (const target of [offscreenTop, offscreenLeft, offscreenDiag]) {
      const sc = renderer.worldToScreen(target.x, target.y);
      expect(sc.x < 292 && sc.y < 136).toBe(true);
    }

    ctx.translate.mockClear();
    const origDrawOffscreen = (
      renderer as unknown as {
        drawOffScreenMagnifiers: (
          c: CanvasRenderingContext2D,
          pl: readonly PackedPlayer[],
          t: number,
          isPve?: boolean,
        ) => void;
      }
    ).drawOffScreenMagnifiers.bind(renderer);

    origDrawOffscreen(ctx as unknown as CanvasRenderingContext2D, pveSnap.players, 5016, true);

    const badgeCenters = ctx.translate.mock.calls as Array<[number, number]>;
    expect(badgeCenters.length).toBe(3);
    for (const [bx, by] of badgeCenters) {
      expect(bx < 292 && by < 136).toBe(false);
    }
  });

  it('scales inherited globalAlpha during telegraph & decay for rail_beam, solar_beam, pinball_bumper, and thrown_weapon (B8)', () => {
    const baseEnt: PackedEntity = {
      id: 'b8:e',
      ownerModId: '__engine__',
      kind: 'rail_beam',
      x: 0,
      y: 0,
      vx: 120,
      vy: 0,
      radius: 22,
      w: 320,
      h: 36,
      solid: false,
      color: '#22D3EE',
      emoji: null,
      ttl: 0.8,
      shape: 'beam',
      telegraphProgress: 0.5,
      dirX: 1,
      dirY: 0,
    };

    // 1) rail_beam & solar_beam telegraph fill opacity must stay strictly lower than active firing opacity
    for (const visualKind of ['rail_beam', 'solar_beam'] as const) {
      const tele = createMockCanvas();
      drawEventOrModEntity(
        tele.ctx as unknown as CanvasRenderingContext2D,
        { ...baseEnt, kind: visualKind, visualKind, phase: 'telegraph', telegraphProgress: 0.5 },
        1200,
        'en',
      );
      const act = createMockCanvas();
      drawEventOrModEntity(
        act.ctx as unknown as CanvasRenderingContext2D,
        { ...baseEnt, kind: visualKind, visualKind, phase: 'active' },
        1200,
        'en',
      );

      const maxTeleFill = Math.max(
        ...tele.drawOps
          .filter((op) => op.op === 'fill' || op.op === 'fillRect')
          .map((op) => op.alpha),
      );
      const maxActFill = Math.max(
        ...act.drawOps
          .filter((op) => op.op === 'fill' || op.op === 'fillRect')
          .map((op) => op.alpha),
      );
      expect(maxTeleFill).toBeLessThanOrEqual(0.45);
      expect(maxActFill).toBeGreaterThanOrEqual(0.94);
      expect(maxTeleFill).toBeLessThan(maxActFill);
    }

    // 2) decay fade-out (ttl = 0.3 -> decayAlpha = 0.27) must never be clobbered to 0.65 / 0.95 / 1
    for (const visualKind of [
      'pinball_bumper',
      'rail_beam',
      'solar_beam',
      'thrown_weapon',
    ] as const) {
      const dec = createMockCanvas();
      drawEventOrModEntity(
        dec.ctx as unknown as CanvasRenderingContext2D,
        {
          ...baseEnt,
          kind: visualKind,
          visualKind,
          phase: 'decay',
          ttl: 0.3,
          tag: visualKind === 'thrown_weapon' ? 'katana' : visualKind,
        },
        1200,
        'en',
      );
      expect(dec.drawOps.length).toBeGreaterThan(0);
      for (const op of dec.drawOps) {
        expect(op.alpha).toBeLessThanOrEqual(0.27 + 0.001);
      }
    }
  });

  it('preserves zero axis components in wind_tunnel vertical drafts and citrus_mortar apex/vertical launches (B18)', () => {
    const baseZone: PackedZone = {
      id: 'b18:wind',
      ownerModId: '__engine__',
      x: 0,
      y: 0,
      radius: 100,
      w: 220,
      h: 400,
      effect: 'repel',
      strength: 300,
      color: '#06B6D4',
      ttl: 5,
      visualKind: 'wind_tunnel',
      shape: 'rect',
      phase: 'active',
    };

    // Vertical updraft: dirX = 0, dirY = -1 -> -PI/2 (NOT -PI/4)
    const up = createMockCanvas();
    drawEventOrModZone(
      up.ctx as unknown as CanvasRenderingContext2D,
      { ...baseZone, dirX: 0, dirY: -1 },
      1000,
      'en',
    );
    expect(up.ctx.rotate).toHaveBeenCalled();
    expect(up.ctx.rotate.mock.calls[0]?.[0]).toBeCloseTo(-Math.PI / 2, 5);

    // Vertical downdraft: dirX = 0, dirY = 1 -> +PI/2 (NOT +PI/4)
    const down = createMockCanvas();
    drawEventOrModZone(
      down.ctx as unknown as CanvasRenderingContext2D,
      { ...baseZone, dirX: 0, dirY: 1 },
      1000,
      'en',
    );
    expect(down.ctx.rotate.mock.calls[0]?.[0]).toBeCloseTo(Math.PI / 2, 5);

    const baseMortar: PackedEntity = {
      id: 'b18:mortar',
      ownerModId: '__engine__',
      kind: 'citrus_mortar',
      visualKind: 'citrus_mortar',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 18,
      solid: false,
      color: '#84CC16',
      emoji: null,
      ttl: 3,
      phase: 'active',
    };

    // Arc apex (vy = 0, vx = 260) -> 0 rad
    const apex = createMockCanvas();
    drawEventOrModEntity(
      apex.ctx as unknown as CanvasRenderingContext2D,
      { ...baseMortar, vx: 260, vy: 0 },
      1000,
      'en',
    );
    expect(apex.ctx.rotate.mock.calls[0]?.[0]).toBeCloseTo(0, 5);

    // Vertical launch (vx = 0, vy = -320) -> -PI/2 rad
    const launch = createMockCanvas();
    drawEventOrModEntity(
      launch.ctx as unknown as CanvasRenderingContext2D,
      { ...baseMortar, vx: 0, vy: -320 },
      1000,
      'en',
    );
    expect(launch.ctx.rotate.mock.calls[0]?.[0]).toBeCloseTo(-Math.PI / 2, 5);

    // Zero velocity (vx = 0, vy = 0) -> 0 rad (never 45°)
    const still = createMockCanvas();
    drawEventOrModEntity(
      still.ctx as unknown as CanvasRenderingContext2D,
      { ...baseMortar, vx: 0, vy: 0 },
      1000,
      'en',
    );
    expect(still.ctx.rotate.mock.calls[0]?.[0]).toBeCloseTo(0, 5);
  });

  it('trusts engine-packed radius on PvE elites & light minibosses without scale^2 double-scaling (B9)', async ({
    onTestFinished,
  }) => {
    const snap = makeSnapshot();
    const springs = new MascotSpringStore();
    const frostSentinel = makePlayer({
      id: 'elite:frost',
      name: 'Frost Sentinel',
      fighterId: 'bramble',
      team: 'enemies',
      role: 'elite',
      enemyKind: 'frost_sentinel',
      radius: 24.64,
      scale: 1.12,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      actionState: 'shield',
      shieldHp: 100,
      hp: 160,
      maxHp: 160,
    });
    const darkClone = makePlayer({
      id: 'mini:clone',
      name: 'Dark Clone',
      fighterId: 'voltbean',
      team: 'enemies',
      role: 'miniboss',
      enemyKind: 'dark_clone',
      radius: 26,
      scale: 1.3,
      x: 180,
      y: 0,
      vx: 0,
      vy: 0,
      actionState: 'idle',
      hp: 260,
      maxHp: 260,
    });

    const rigs = await import('../render/mascot/celEnemyAndBossBodies.js');
    const drawBody = rigs.drawEnemyOrBossPuppetBody;
    const bodyEntry: { id: string; radius: number; worldScales: number[][] }[] = [];
    const bodySpy = vi.spyOn(rigs, 'drawEnemyOrBossPuppetBody');
    onTestFinished(() => bodySpy.mockRestore());
    bodySpy.mockImplementation((...args) => {
      const [bodyCtx, actor, , radius] = args;
      bodyEntry.push({
        id: actor.id,
        radius,
        worldScales: [...vi.mocked(bodyCtx.scale).mock.calls],
      });
      drawBody(...args);
    });

    springs.step([frostSentinel, darkClone], 1 / 60);
    const { ctx } = createMockCanvas();
    drawPlayersLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [frostSentinel],
      snap.arena,
      springs,
      1000,
    );

    expect(bodyEntry).toEqual([{ id: frostSentinel.id, radius: 24.64, worldScales: [[1, 1]] }]);

    // Clean ground shadow oval rx uses visualR = 24.64 * 0.94 (NOT 24.64 * 1.12 * 0.94 double-scaled!)
    const ellipseCalls = ctx.ellipse.mock.calls as Array<
      [number, number, number, number, number, number, number]
    >;
    expect(ellipseCalls[0]?.[2]).toBeCloseTo(24.64 * 0.94, 4);

    // The guard follows the same packed radius as the puppet.
    const reference = createMockCanvas();
    drawShieldBubble(
      reference.ctx as unknown as CanvasRenderingContext2D,
      frostSentinel,
      frostSentinel.radius,
    );
    const guardEdge = reference.ctx.bezierCurveTo.mock.calls[0];
    expect(guardEdge).toBeDefined();
    expect(ctx.bezierCurveTo.mock.calls).toContainEqual(guardEdge);

    // Light miniboss (radius 26, scale 1.3) also renders at 1x body scale with 26 radius
    const miniMock = createMockCanvas();
    drawPlayersLayer(
      miniMock.ctx as unknown as CanvasRenderingContext2D,
      [darkClone],
      snap.arena,
      springs,
      1000,
    );
    expect(bodyEntry[1]).toEqual({ id: darkClone.id, radius: 26, worldScales: [[1, 1]] });
    expect(bodyEntry).toHaveLength(2);
    const miniEllipseCalls = miniMock.ctx.ellipse.mock.calls as Array<
      [number, number, number, number, number, number, number]
    >;
    expect(miniEllipseCalls[0]?.[2]).toBeCloseTo(26 * 0.94, 4);
  });

  it('rasterizes static platforms at quantized Retina scale, enforces LRU cap, and excludes animated island styleTag', () => {
    const createdCanvases: Array<{
      width: number;
      height: number;
      scaleCalls: Array<[number, number]>;
    }> = [];
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      scaleCalls: Array<[number, number]> = [];
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        createdCanvases.push(this);
      }
      getContext() {
        return {
          scale: (sx: number, sy: number) => {
            this.scaleCalls.push([sx, sy]);
          },
          translate: vi.fn(),
        };
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
    clearStaticPlatformCache();
    try {
      const drawImage = vi.fn();
      const ctx = { drawImage } as unknown as CanvasRenderingContext2D;
      const theme = resolveMapTheme('crownhold_keep');
      const stonePlat: PackedPlatform = {
        id: 'p:stone',
        x: 0,
        y: 0,
        w: 200,
        h: 28,
        kind: 'solid',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'stone',
      };

      expect(quantizePlatformRasterScale(2.8, 248, 134)).toBe(3);
      const renderBody = vi.fn();
      expect(drawOrCacheStaticPlatformSprite(ctx, stonePlat, 'stone', theme, renderBody, 2.8)).toBe(
        true,
      );
      expect(renderBody).toHaveBeenCalledTimes(1);
      expect(createdCanvases[0]?.width).toBe(Math.ceil((200 + 48) * 3));
      expect(createdCanvases[0]?.scaleCalls).toEqual([[3, 3]]);

      expect(drawOrCacheStaticPlatformSprite(ctx, stonePlat, 'stone', theme, renderBody, 2.6)).toBe(
        true,
      );
      expect(renderBody).toHaveBeenCalledTimes(1);
      expect(drawImage).toHaveBeenCalledTimes(2);

      const islandPlat: PackedPlatform = { ...stonePlat, id: 'p:island', styleTag: 'island' };
      expect(drawOrCacheStaticPlatformSprite(ctx, islandPlat, 'stone', theme, renderBody, 2)).toBe(
        false,
      );

      for (let i = 0; i < MAX_STATIC_PLATFORM_CACHE + 6; i++) {
        const p: PackedPlatform = { ...stonePlat, id: `p:${i}`, w: 120 + i * 2 };
        drawOrCacheStaticPlatformSprite(ctx, p, 'wood', theme, renderBody, 1);
      }
      expect(getStaticPlatformCacheSize(ctx)).toBe(MAX_STATIC_PLATFORM_CACHE);
    } finally {
      clearStaticPlatformCache();
      vi.unstubAllGlobals();
    }
  });

  it('caches prefersReducedMotion matchMedia queries and updates live on change events', () => {
    const changeListeners: Array<(ev: { matches: boolean }) => void> = [];
    const mql = {
      matches: false,
      addEventListener: vi.fn((event: string, cb: (ev: { matches: boolean }) => void) => {
        if (event === 'change') changeListeners.push(cb);
      }),
    };
    const matchMedia = vi.fn(() => mql);
    vi.stubGlobal('window', { matchMedia });
    try {
      expect(prefersReducedMotion()).toBe(false);
      expect(prefersReducedMotion()).toBe(false);
      expect(prefersReducedMotion()).toBe(false);
      expect(matchMedia).toHaveBeenCalledTimes(1);
      expect(changeListeners).toHaveLength(1);

      changeListeners[0]?.({ matches: true });
      expect(prefersReducedMotion()).toBe(true);
      expect(resolveArenaRenderFrame(makeSnapshot(), 1000, 'en', null).reducedMotion).toBe(true);
      changeListeners[0]?.({ matches: false });
      expect(resolveArenaRenderFrame(makeSnapshot(), 1016, 'en', null).reducedMotion).toBe(false);
      expect(prefersReducedMotion()).toBe(false);
      expect(matchMedia).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('B14: renders mod solar_beam and lightning_bolt without explicit w/h when centered > r+196 outside viewport yet default extent intersects viewport', () => {
    const viewport = { left: -600, right: 600, top: -350, bottom: 350 };

    // solar_beam with r=40 omits w/h -> default halfWidth = max(160, 40*7) = 280 (+56 margin = 336).
    // Centered at x = 600 + 260 = 860 (> r + 196 = 236 outside viewport), its beam still intersects viewport.
    const beamIntersecting: PackedEntity = {
      id: 'mod:solar:in',
      ownerModId: 'm1',
      kind: 'solar_beam',
      visualKind: 'solar_beam',
      x: viewport.right + 260,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 40,
      solid: false,
      color: '#FACC15',
      emoji: null,
      ttl: 4,
    };
    const beamMock = createMockCanvas();
    drawEventOrModEntity(
      beamMock.ctx as unknown as CanvasRenderingContext2D,
      beamIntersecting,
      2000,
      'en',
      viewport,
    );
    expect(beamMock.drawOps.length).toBeGreaterThan(0);

    // Same solar_beam far beyond default halfSpan (336) IS culled cleanly
    const beamCulledMock = createMockCanvas();
    drawEventOrModEntity(
      beamCulledMock.ctx as unknown as CanvasRenderingContext2D,
      { ...beamIntersecting, x: viewport.right + 420 },
      2000,
      'en',
      viewport,
    );
    expect(beamCulledMock.drawOps.length).toBe(0);

    // lightning_bolt with r=50 omits w/h -> default halfHeight = max(120, 50*4) = 200 (+56 margin = 256).
    // Centered at y = -350 - 250 = -600 (> r + 196 = 246 outside viewport), its column still intersects viewport.
    const boltIntersecting: PackedEntity = {
      id: 'mod:bolt:in',
      ownerModId: 'm1',
      kind: 'lightning_bolt',
      visualKind: 'lightning_bolt',
      x: 0,
      y: viewport.top - 250,
      vx: 0,
      vy: 0,
      radius: 50,
      solid: false,
      color: '#38BDF8',
      emoji: null,
      ttl: 4,
    };
    const boltMock = createMockCanvas();
    drawEventOrModEntity(
      boltMock.ctx as unknown as CanvasRenderingContext2D,
      boltIntersecting,
      2000,
      'en',
      viewport,
    );
    expect(boltMock.drawOps.length).toBeGreaterThan(0);

    // Same lightning_bolt far beyond default halfSpan (256) IS culled cleanly
    const boltCulledMock = createMockCanvas();
    drawEventOrModEntity(
      boltCulledMock.ctx as unknown as CanvasRenderingContext2D,
      { ...boltIntersecting, y: viewport.top - 360 },
      2000,
      'en',
      viewport,
    );
    expect(boltCulledMock.drawOps.length).toBe(0);
  });

  it('triggers PvE minion ragdoll+explosion+soul, 1.2s boss cataclysm chain, PvP blast cannon, and explicit ko_burst events', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const internal = renderer as unknown as {
      particleSystem: { koParticles: Array<{ preset: string }> };
      koDirector: { echoes: { getActiveCount(): number } };
      groundDecals: { getActiveCount(): number };
    };

    // 1) PvE minion lethal splice during ROUND_ACTIVE -> ragdoll bounce -> detonation + soul + scorch decal
    const hero = makePlayer({ id: 'h1', team: 'heroes', role: 'hero', x: -80, y: 60 });
    const minion = makePlayer({
      id: 'm1',
      name: 'Raider',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      x: 40,
      y: 60,
      vx: 260,
      vy: -220,
      hp: 10,
      maxHp: 68,
    });
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero, minion] }),
      1000,
      1 / 60,
      'h1',
    );
    expect(internal.koDirector.echoes.getActiveCount()).toBe(0);

    // Minion disappears on lethal splice tick -> spawns minion_ragdoll death echo immediately
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero] }),
      1016,
      1 / 60,
      'h1',
    );
    expect(internal.koDirector.echoes.getActiveCount()).toBe(1);

    // Advance through freeze + tumble + ground bounce + ~0.9s flat X-eyed dirt rest -> rising winged angel-soul
    const echoSlots = (
      internal.koDirector.echoes as unknown as {
        slots: Array<{ active: boolean; resting: boolean }>;
      }
    ).slots;
    let sawFlatRest = false;
    let sawSoul = false;
    for (let i = 0; i < 65; i++) {
      renderer.render(
        makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero] }),
        1040 + i * 35,
        0.035,
        'h1',
      );
      if (echoSlots.some((s) => s.active && s.resting)) {
        sawFlatRest = true;
      }
      if (internal.particleSystem.koParticles.some((p) => p.preset === 'soul_ascend')) {
        sawSoul = true;
      }
    }
    expect(sawFlatRest).toBe(true);
    expect(sawSoul).toBe(true);
    expect(internal.groundDecals.getActiveCount()).toBeGreaterThan(0);

    // 2) Boss cataclysm via explicit forward-compatible k: 'ko_burst' event
    renderer.clearEffects();
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero] }),
      2000,
      1 / 60,
      'h1',
    );
    renderer.ingestSensoryEvents([
      {
        k: 'ko_burst',
        x: 120,
        y: 40,
        vx: 0,
        vy: 0,
        radius: 40,
        color: '#F59E0B',
        role: 'boss',
        deathStyle: 'boss_cataclysm',
        enemyKind: 'archon_null',
      } as unknown as SensoryEvent,
    ]);
    expect(internal.koDirector.echoes.getActiveCount()).toBe(1);

    let sawBossChain = false;
    let sawLootFountain = false;
    for (let i = 0; i < 36; i++) {
      renderer.render(
        makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero] }),
        2040 + i * 40,
        0.04,
        'h1',
      );
      if (internal.particleSystem.koParticles.some((p) => p.preset === 'boss_explosion_chain')) {
        sawBossChain = true;
      }
      if (internal.particleSystem.koParticles.some((p) => p.preset === 'loot_fountain')) {
        sawLootFountain = true;
      }
    }
    expect(sawBossChain).toBe(true);
    expect(sawLootFountain).toBe(true);

    // 3) PvP ALIVE -> ELIMINATED triggers blast cannon + 18 directional sparks in KO reserve pool
    renderer.clearEffects();
    const pvpVictim = makePlayer({ id: 'pvp1', x: -1850, y: 40, lifecycle: 'ALIVE' });
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 2, players: [pvpVictim] }),
      4000,
      1 / 60,
      'pvp1',
    );
    renderer.render(
      makeSnapshot({
        phase: 'ROUND_ACTIVE',
        round: 2,
        players: [{ ...pvpVictim, lifecycle: 'ELIMINATED', koType: 'side' }],
      }),
      4016,
      1 / 60,
      'pvp1',
    );
    expect(internal.particleSystem.koParticles.some((p) => p.preset === 'ko_blast_cannon')).toBe(
      true,
    );
    expect(
      internal.particleSystem.koParticles.filter((p) => p.preset === 'sparks').length,
    ).toBeGreaterThanOrEqual(10);
    expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
  });

  it('renders 4-layer cel OffscreenCanvas belt panorama, pure vector-cel combatants & weapon pickups, 2.5D z-depth sorting, and speech bubbles', () => {
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return {
          ...createMockCanvas().ctx,
          clearRect: vi.fn(),
          globalCompositeOperation: 'source-over',
        };
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    const fakeParallax = { naturalWidth: 1280, naturalHeight: 360 } as HTMLImageElement;
    const parallaxSpy = vi.spyOn(arenaAssets, 'getStageParallaxMid').mockReturnValue(fakeParallax);

    try {
      const { canvas, ctx, drawOps } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 1);

      const backActor = {
        ...makePlayer({
          id: 'z_back',
          name: 'BackLane',
          x: 0,
          y: 120,
          heldItem: 'katana',
          damagePct: 10,
        }),
        z: -40,
      } as PackedPlayer;
      const frontActor = {
        ...makePlayer({ id: 'z_front', name: 'FrontLane', x: 12, y: 120, damagePct: 10 }),
        z: 50,
      } as PackedPlayer;

      const beltSnap = makeSnapshot({
        arena: {
          ...makeSnapshot().arena,
          beltPlane: { minZ: -60, maxZ: 70, groundY: 130 },
        } as unknown as ServerSnapshot['arena'],
        players: [frontActor, backActor],
        entities: [
          {
            id: 'pickup:katana',
            ownerModId: '__map__',
            kind: 'stage_item',
            pickupKind: 'katana',
            x: 120,
            y: 100,
            vx: 0,
            vy: 0,
            radius: 18,
            solid: false,
            color: '#F4C430',
            emoji: null,
            ttl: 12,
          },
        ],
      });

      // Prime frame + hit frame so cached 4-layer OffscreenCanvas panorama blits on subsequent frames
      renderer.render(beltSnap, 1000, 1 / 60, 'z_back');
      renderer.ingestSensoryEvents([
        {
          k: 'speech_bubble',
          speakerId: 'z_front',
          text: 'FOR THE KEEP!',
          textZh: '守卫堡垒！',
          tone: 'taunt',
          durationMs: 2200,
        } as unknown as SensoryEvent,
      ]);
      drawOps.length = 0;
      ctx.drawImage.mockClear();
      ctx.clip.mockClear();

      const hitSnap = {
        ...beltSnap,
        players: [
          frontActor,
          { ...backActor, damagePct: 35, actionState: 'hitstun' as const, hitstunTicks: 10 },
        ],
      };
      renderer.render(hitSnap, 1016, 1 / 60, 'z_back');

      // 1) Belt-scroll suppresses raster parallax PNGs and blits HiDPI stationary sky + 1.0x world-locked A/B mid-wall, road & landmark stamps
      expect(parallaxSpy).not.toHaveBeenCalled();
      expect(ctx.drawImage.mock.calls.some((call) => call[0] === fakeParallax)).toBe(false);
      const offscreenBlits = (ctx.drawImage.mock.calls as Array<[unknown, ...number[]]>).filter(
        (call): call is [FakeOffscreenCanvas, ...number[]] =>
          call[0] instanceof FakeOffscreenCanvas,
      );
      // Stationary sky vista blitted at screen (0, 0) (supports 5-arg & 9-arg source-crop drawImage)
      expect(
        offscreenBlits.some((call) =>
          call.length >= 9 ? call[5] === 0 && call[6] === 0 : call[1] === 0 && call[2] === 0,
        ),
      ).toBe(true);
      // World-locked 1024px (1536px at 1.5x HiDPI high tier) mid-wall (height 285) & road tiles
      expect(offscreenBlits.some(([surf]) => surf.width === 1536 && surf.height === 285)).toBe(
        true,
      );
      expect(
        offscreenBlits.some(
          ([surf]) => surf.width === 1536 && surf.height >= 240 && surf.height !== 285,
        ),
      ).toBe(true);
      // Pre-baked biome landmark stamps (84*1.5=126 x 92*1.5=138)
      expect(offscreenBlits.some(([surf]) => surf.width === 126 && surf.height === 138)).toBe(true);
      // Legacy 1.22x shearing foreground rim strip (64px) is eliminated
      expect(offscreenBlits.some(([surf]) => surf.height === 64 || surf.height === 96)).toBe(false);

      // 2) Pure 2D vector-cel arena combatants & weapon pedestals never stamp fuzzy raster PNGs
      const pickupMock = createMockCanvas();
      drawPropOrEntity(
        pickupMock.ctx as unknown as CanvasRenderingContext2D,
        beltSnap.entities[0]!,
        1016,
        'en',
      );
      expect(pickupMock.ctx.drawImage).not.toHaveBeenCalled();
      expect(pickupMock.ctx.clip).not.toHaveBeenCalled();
      expect(pickupMock.ctx.ellipse).toHaveBeenCalled();
      expect(pickupMock.ctx.stroke).toHaveBeenCalled();

      // 3) 2.5D depth sorting & projection: BackLane (x=0, y=120, z=-40 -> renderY=80) draws BEFORE FrontLane (x=12, y=120, z=50 -> renderY=170)
      const translateCalls = ctx.translate.mock.calls as Array<[number, number]>;
      const backIdx = translateCalls.findIndex(([tx, ty]) => tx === 0 && ty === 80);
      const frontIdx = translateCalls.findIndex(([tx, ty]) => tx === 12 && ty === 170);
      expect(backIdx).toBeGreaterThan(-1);
      expect(frontIdx).toBeGreaterThan(backIdx);

      // 4) Belt-scroll hides hero pill nameplates while preserving comic speech bubbles
      const texts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(texts).not.toContain('BackLane');
      expect(texts).not.toContain('FrontLane');
      expect(texts).toContain('FOR THE KEEP!');
    } finally {
      parallaxSpy.mockRestore();
      arenaAssets.clear();
      clearStaticPlatformCache();
      vi.unstubAllGlobals();
    }
  });

  it('renders Spirit Companions, Armored Mounts, Titan Aura, Castle Gates, Treasure Chests, Catapults, and PvE Loot drops cleanly', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const baseSnap = makeSnapshot();
    const pveSnap: ServerSnapshot = {
      ...baseSnap,
      arena: {
        ...baseSnap.arena,
        beltPlane: { minZ: -120, maxZ: 120, groundY: 220, biomeTheme: 'keep' },
        props: [
          {
            id: 'prop_chest',
            kind: 'treasure_chest',
            x: -160,
            y: 180,
            vx: 0,
            vy: 0,
            w: 56,
            h: 44,
            hp: 40,
            maxHp: 40,
            state: 'intact',
          },
          {
            id: 'prop_gate',
            kind: 'castle_gate',
            x: 240,
            y: 140,
            vx: 0,
            vy: 0,
            w: 44,
            h: 130,
            hp: 120,
            maxHp: 200,
            state: 'cracked',
          },
          {
            id: 'prop_catapult',
            kind: 'catapult',
            x: 80,
            y: 180,
            vx: 0,
            vy: 0,
            w: 88,
            h: 64,
            hp: 90,
            maxHp: 90,
            state: 'intact',
          },
        ],
      },
      players: [
        {
          ...baseSnap.players[0]!,
          companionId: 'pippin_jay',
          mountKind: 'war_boar',
          titanTicks: 120,
          z: 20,
        },
      ],
      entities: [
        {
          id: 'loot_drumstick',
          ownerModId: 'pve',
          kind: 'pve_loot',
          lootKind: 'food_drumstick',
          x: -40,
          y: 190,
          vx: 0,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#D97706',
          emoji: '🍗',
          ttl: 18,
        },
        {
          id: 'loot_potion',
          ownerModId: 'pve',
          kind: 'pve_loot',
          lootKind: 'potion_heal',
          x: 20,
          y: 190,
          vx: 0,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#E11D48',
          emoji: '🧪',
          ttl: 18,
        },
        {
          id: 'loot_coin',
          ownerModId: 'pve',
          kind: 'pve_loot',
          lootKind: 'gold_coin',
          x: 60,
          y: 190,
          vx: 0,
          vy: 0,
          radius: 16,
          solid: false,
          color: '#FACC15',
          emoji: '🪙',
          ttl: 18,
        },
        {
          id: 'loot_tonic',
          ownerModId: 'pve',
          kind: 'pve_loot',
          lootKind: 'titan_tonic',
          x: 110,
          y: 190,
          vx: 0,
          vy: 0,
          radius: 18,
          solid: false,
          color: '#F97316',
          emoji: '⚗️',
          ttl: 18,
        },
      ],
    };

    expect(() => renderer.render(pveSnap, 2000, 0.016, 'p1')).not.toThrow();
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalled();
  });

  it('skips belt-scroll ground-plane solid platforms and renders cached panorama, hazards, and props in pure 2D cel-vector without debug caption boxes', () => {
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return createMockCanvas().ctx;
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    try {
      // 1) Belt-scroll skips solid ground-plane deck (|y - groundY| <= 48) while blitting cached 4-layer OffscreenCanvas strips and vector braziers
      const { canvas, ctx } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 1);

      const beltArena: ServerSnapshot['arena'] = {
        ...makeSnapshot().arena,
        beltPlane: { minZ: -90, maxZ: 90, groundY: 200, biomeTheme: 'keep' },
        platforms: [
          {
            id: 'belt_road_floor',
            x: 0,
            y: 232,
            w: 1600,
            h: 64,
            kind: 'solid',
            passThrough: false,
            vx: 0,
            vy: 0,
            state: 'intact',
            material: 'stone',
            styleTag: 'deck',
          },
          {
            id: 'belt_elevated_ledge',
            x: 0,
            y: 75,
            w: 220,
            h: 22,
            kind: 'passthrough',
            passThrough: true,
            vx: 0,
            vy: 0,
            state: 'intact',
            material: 'wood',
            styleTag: 'balcony',
          },
        ],
      };

      const snap = makeSnapshot({
        arena: beltArena,
        players: [makePlayer({ id: 'h1', x: 0, y: 178 })],
        entities: [],
        zones: [],
      });
      renderer.render(snap, 1000, 1 / 60, 'h1');
      ctx.createLinearGradient.mockClear();
      ctx.drawImage.mockClear();
      ctx.translate.mockClear();
      renderer.render(snap, 1016, 1 / 60, 'h1');

      // Zero per-frame road gradients; HiDPI cached cel belt sky, world-locked mid-wall & matte ground field strips are blitted cleanly
      expect(ctx.createLinearGradient).not.toHaveBeenCalled();
      const cachedStripBlits = (ctx.drawImage.mock.calls as Array<[unknown, ...number[]]>).filter(
        (call): call is [FakeOffscreenCanvas, ...number[]] =>
          call[0] instanceof FakeOffscreenCanvas && call[0].width >= 1024,
      );
      expect(cachedStripBlits.length).toBeGreaterThanOrEqual(4);
      // Ground-plane solid deck was skipped (never translated to y=232), while elevated ledge at y=75 rendered
      const translateYs = ctx.translate.mock.calls.map((c) => Number(c[1]));
      expect(translateYs).not.toContain(232);
      expect(translateYs).toContain(75);

      // 2) Stage hazards render pure 2D vector-cel silhouettes (zero raster stamping) and suppress debug labels
      const hazardCases = [
        { kind: 'tesla_pylon', visualKind: 'tesla_pylon', label: 'TESLA COIL' },
        { kind: 'lightning_strike', visualKind: 'lightning_bolt', label: 'LIGHTNING' },
        { kind: 'auto_turret', visualKind: 'generic', label: 'TURRET' },
        { kind: 'warp_portal', visualKind: 'generic', label: 'PORTAL' },
        { kind: 'hazard_saw', visualKind: 'hazard_saw', label: 'SAWBLADE' },
        { kind: 'meteor_rock', visualKind: 'meteor', label: 'METEOR' },
        { kind: 'black_hole', visualKind: 'generic', label: 'BLACK HOLE' },
        { kind: 'wind_tornado', visualKind: 'generic', label: 'TORNADO' },
        { kind: 'catapult_boulder', visualKind: 'bowling_ball', label: 'BOULDER' },
      ] as const;

      for (const hc of hazardCases) {
        const mock = createMockCanvas();
        drawEventOrModEntity(
          mock.ctx as unknown as CanvasRenderingContext2D,
          {
            id: `h:${hc.kind}`,
            ownerModId: '__engine__',
            kind: hc.kind,
            visualKind: hc.visualKind,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 24,
            w: 56,
            h: 180,
            solid: false,
            color: '#38BDF8',
            emoji: null,
            label: hc.label,
            ttl: 5,
          },
          2000,
          'en',
        );
        expect(mock.ctx.drawImage).not.toHaveBeenCalled();
        expect(mock.drawOps.length).toBeGreaterThan(0);
        expect(mock.ctx.save.mock.calls.length).toBe(mock.ctx.restore.mock.calls.length);
        const labels = mock.drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
        expect(labels).not.toContain(hc.label);
      }

      // 3) Grounded treasure chest renders pure 2D vector-cel (zero atlas stamping) and only shows HP bar when damaged
      const intactMock = createMockCanvas();
      const damagedMock = createMockCanvas();
      const baseChest: PackedProp = {
        id: 'chest:1',
        kind: 'treasure_chest',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        w: 56,
        h: 44,
        hp: 40,
        maxHp: 40,
        state: 'intact',
      };
      drawPropsLayer(
        intactMock.ctx as unknown as CanvasRenderingContext2D,
        [baseChest],
        resolveMapTheme('crownhold_keep'),
        1000,
      );
      drawPropsLayer(
        damagedMock.ctx as unknown as CanvasRenderingContext2D,
        [{ ...baseChest, hp: 20 }],
        resolveMapTheme('crownhold_keep'),
        1000,
      );
      expect(intactMock.ctx.drawImage).not.toHaveBeenCalled();
      expect(damagedMock.ctx.drawImage).not.toHaveBeenCalled();
      // Damaged prop adds compact HP bar roundRects (> intact roundRects)
      expect(damagedMock.ctx.roundRect.mock.calls.length).toBeGreaterThan(
        intactMock.ctx.roundRect.mock.calls.length,
      );
    } finally {
      clearStaticPlatformCache();
      vi.unstubAllGlobals();
    }
  });

  it('renders pure 2D cel-vector combatants, suppresses minion nameplates & undamaged HP bars, deduplicates/merges floating combat text, and suppresses duplicate KO bursts spatially', () => {
    class FakeOffscreenCanvas {
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
      }
      getContext() {
        return {
          ...createMockCanvas().ctx,
          clearRect: vi.fn(),
          globalCompositeOperation: 'source-over',
        };
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);

    try {
      // 1) Pure 2D cel-vector combatants hide minion nameplates & full HP bars
      const { canvas, ctx, drawOps } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 1);

      const hero = makePlayer({
        id: 'h1',
        name: 'HeroKnight',
        team: 'heroes',
        role: 'hero',
        x: -60,
        y: 80,
        actionState: 'jab_1',
        vx: 0,
      });
      const minionFull = makePlayer({
        id: 'm_full',
        name: 'Ironpaw Raider',
        team: 'enemies',
        role: 'minion',
        enemyKind: 'ironpaw_raider',
        hp: 60,
        maxHp: 60,
        x: 40,
        y: 80,
        vx: 0,
      });
      const minionHurt = makePlayer({
        id: 'm_hurt',
        name: 'Ironpaw Hurt',
        team: 'enemies',
        role: 'minion',
        enemyKind: 'ironpaw_raider',
        hp: 30,
        maxHp: 60,
        x: 120,
        y: 80,
        vx: 0,
      });

      const eliteHurt = makePlayer({
        id: 'e_hurt',
        name: 'Bastion Knight',
        team: 'enemies',
        role: 'elite',
        enemyKind: 'bastion_knight',
        hp: 70,
        maxHp: 118,
        x: 200,
        y: 80,
        vx: 0,
      });

      renderer.render(
        makeSnapshot({ players: [hero, minionFull, minionHurt, eliteHurt] }),
        1000,
        1 / 60,
        'h1',
      );
      // PvE omits ALL floating dark hero & enemy pill nameplates
      const renderedTexts = drawOps.filter((op) => op.op === 'fillText').map((op) => op.text);
      expect(renderedTexts).not.toContain('HeroKnight');
      expect(renderedTexts).not.toContain('Ironpaw Raider');
      expect(renderedTexts).not.toContain('Ironpaw Hurt');
      expect(renderedTexts).not.toContain('Bastion Knight');
      // Damaged enemies (minionHurt + eliteHurt) each draw a compact 34px inked HP bar (`barW + 3 = 37`); hero & undamaged minion do not
      const enemyHpBgBars = (ctx.roundRect.mock.calls as [number, number, number, number][]).filter(
        ([, , w, h]) => Math.abs(w - 37) < 0.1 && Math.abs(h - 8) < 0.1,
      );
      expect(enemyHpBgBars).toHaveLength(2);

      // 2) Arcade floating damage & gold numbers: drops noisy banners, merges gold, allows concurrent numerals, enforces 24px separation
      renderer.clearEffects();
      const internal = renderer as unknown as {
        floatingTexts: Array<{ text: string; x: number; y: number }>;
      };
      renderer.ingestSensoryEvents(
        [
          { k: 'float', text: '+5G', x: 100, y: 100 },
          { k: 'float', text: '+5G', x: 120, y: 104 },
          { k: 'float', text: '30', x: 100, y: 100 },
          { k: 'float', text: '30', x: 105, y: 100 },
          { k: 'float', text: 'UNSTOPPABLE!', x: 100, y: 100 },
          { k: 'float', text: 'DEFEATED!', x: 100, y: 100 },
          { k: 'float', text: 'PARRY!', x: 100, y: 100 },
          { k: 'float', text: '5 HIT COMBO!', x: 100, y: 100 },
          { k: 'float', text: 'SMASH!', x: 100, y: 100 },
          { k: 'float', text: 'SMASH!', x: 105, y: 100 },
        ],
        2000,
      );
      expect(internal.floatingTexts.map((f) => f.text)).toEqual(['+10G', '30', '30', 'SMASH!']);
      // Vertical separation >= 24px between nearby floats at x≈100
      const goldFloat = internal.floatingTexts[0]!;
      const dmgOne = internal.floatingTexts[1]!;
      const dmgTwo = internal.floatingTexts[2]!;
      const smashFloat = internal.floatingTexts[3]!;
      expect(Math.abs(dmgOne.y - goldFloat.y)).toBeGreaterThanOrEqual(24);
      expect(Math.abs(dmgTwo.y - dmgOne.y)).toBeGreaterThanOrEqual(24);
      expect(Math.abs(smashFloat.y - dmgTwo.y)).toBeGreaterThanOrEqual(24);

      // After 950ms (> 900ms dedup window), identical non-numeric callout is accepted again
      renderer.ingestSensoryEvents([{ k: 'float', text: 'SMASH!', x: 300, y: 100 }], 2950);
      expect(internal.floatingTexts.filter((f) => f.text === 'SMASH!')).toHaveLength(2);

      renderer.ingestSensoryEvents([{ k: 'float', text: '!', x: 300, y: 140 }], 3000);
      renderer.ingestSensoryEvents([{ k: 'float', text: '!', x: 305, y: 140 }], 3300);
      expect(internal.floatingTexts.filter((f) => f.text === '!')).toHaveLength(2);

      // Render all 19 PvE enemy & boss archetypes + all 8 Spirit Companions + 4 Mounts + 9 Loot drops cleanly with balanced save/restore
      const fullRosterPlayers: PackedPlayer[] = ENEMY_ARCHETYPE_IDS.map((enemyKind, idx) =>
        makePlayer({
          id: `cel:${enemyKind}`,
          team: 'enemies',
          role: idx >= 11 ? 'boss' : 'minion',
          enemyKind,
          x: -360 + (idx % 10) * 80,
          y: -40 + Math.floor(idx / 10) * 100,
          hp: 40,
          maxHp: 100,
          actionState: idx % 3 === 0 ? 'jab_1' : idx % 3 === 1 ? 'run' : 'idle',
          companionId:
            idx < 8
              ? (
                  [
                    'pippin_jay',
                    'iron_badger',
                    'fang_moth',
                    'glint_fox',
                    'frost_lynx',
                    'truffle_pup',
                    'spark_owl',
                    'golden_paw',
                  ] as const
                )[idx]
              : undefined,
          mountKind:
            idx < 4
              ? (['war_boar', 'ram_beetle', 'frost_yak', 'flame_ostrich'] as const)[idx]
              : undefined,
        }),
      );
      expect(() =>
        renderer.render(makeSnapshot({ players: fullRosterPlayers }), 3500, 1 / 60, null),
      ).not.toThrow();
      expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);

      // 3) Spatial `(x, y)` cooldown in KoEffectsDirector prevents duplicate KO echo when ko_burst lacks actorId
      renderer.clearEffects();
      const koInternal = renderer as unknown as {
        koDirector: { echoes: { getActiveCount(): number } };
      };
      const knight = makePlayer({
        id: 'bk1',
        team: 'enemies',
        role: 'minion',
        enemyKind: 'bastion_knight',
        x: 200,
        y: 80,
      });
      renderer.render(
        makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero, knight] }),
        4000,
        1 / 60,
        'h1',
      );
      renderer.ingestSensoryEvents([
        {
          k: 'ko_burst',
          x: 206,
          y: 82,
          deathStyle: 'shatter',
          color: '#94A3B8',
        } as unknown as SensoryEvent,
      ]);
      // Enemy vanishes 1 frame later at (200, 80) -> suppressed by spatial cooldown (0 duplicate ragdoll echoes!)
      renderer.render(
        makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, players: [hero] }),
        4016,
        1 / 60,
        'h1',
      );
      expect(koInternal.koDirector.echoes.getActiveCount()).toBe(0);
    } finally {
      arenaAssets.clear();
      vi.unstubAllGlobals();
    }
  });

  it('projects drawPlayersLayer rigs to p.y + p.z with depth perspective and anchors jump shadows at groundY + p.z', () => {
    const beltPlane = { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' };
    const beltArena = {
      ...makeSnapshot().arena,
      beltPlane,
      platforms: [
        {
          id: 'belt_road_floor',
          x: 600,
          y: 252,
          w: 2000,
          h: 64,
          kind: 'solid' as const,
          passThrough: false,
          vx: 0,
          vy: 0,
          state: 'intact' as const,
        },
      ],
    };

    const springs = new MascotSpringStore();
    const backHero = makePlayer({
      id: 'h_back',
      team: 'heroes',
      role: 'hero',
      x: 300,
      y: 198,
      z: -100,
      radius: 22,
      grounded: true,
      actionState: 'idle',
    });
    const frontHero = makePlayer({
      id: 'h_front',
      team: 'heroes',
      role: 'hero',
      x: 300,
      y: 198,
      z: 100,
      radius: 22,
      grounded: true,
      actionState: 'idle',
    });
    const jumpingFrontHero = makePlayer({
      id: 'h_jump',
      team: 'heroes',
      role: 'hero',
      x: 520,
      y: 118,
      z: 100,
      radius: 22,
      grounded: false,
      vy: -140,
      actionState: 'jump',
    });

    const { ctx } = createMockCanvas();
    drawPlayersLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [backHero, frontHero, jumpingFrontHero],
      beltArena,
      springs,
      2000,
    );

    const translates = ctx.translate.mock.calls as [number, number][];
    const ellipses = ctx.ellipse.mock.calls as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ][];

    // Character rigs translate vertically to p.y + p.z across distinct screen Y rows!
    expect(translates.some(([tx, ty]) => tx === 300 && ty === 98)).toBe(true); // 198 + (-100)
    expect(translates.some(([tx, ty]) => tx === 300 && ty === 298)).toBe(true); // 198 + 100
    expect(translates.some(([tx, ty]) => tx === 520 && ty === 218)).toBe(true); // 118 + 100 (mid-jump)

    // Perspective scale shrinks back lane (< 1) and enlarges foreground lane (> 1)
    const scales = ctx.scale.mock.calls as [number, number][];
    expect(scales.some(([sx, sy]) => sx === sy && sx < 0.98 && sx > 0.9)).toBe(true);
    expect(scales.some(([sx, sy]) => sx === sy && sx > 1.02 && sx < 1.1)).toBe(true);

    // Jump shadows stay anchored at groundY + p.z and shrink while airborne!
    const backShadow = ellipses.find(([ex, ey]) => ex === 300 && ey === 120); // 220 + (-100)
    const frontShadow = ellipses.find(([ex, ey]) => ex === 300 && ey === 320); // 220 + 100
    const jumpShadow = ellipses.find(([ex, ey]) => ex === 520 && ey === 320); // stays at 220 + 100!
    expect(backShadow).toBeDefined();
    expect(frontShadow).toBeDefined();
    expect(jumpShadow).toBeDefined();
    expect(jumpShadow![2]).toBeLessThan(frontShadow![2]);

    // PvP (beltPlane === undefined) keeps exact p.y without z shift
    const { ctx: pvpCtx } = createMockCanvas();
    const pvpFighter = makePlayer({
      id: 'pvp_1',
      x: 180,
      y: 80,
      z: 90,
      radius: 22,
      actionState: 'idle',
    });
    drawPlayersLayer(
      pvpCtx as unknown as CanvasRenderingContext2D,
      [pvpFighter],
      makeSnapshot().arena,
      new MascotSpringStore(),
      2000,
    );
    const pvpTranslates = pvpCtx.translate.mock.calls as [number, number][];
    expect(pvpTranslates.some(([tx, ty]) => tx === 180 && ty === 80)).toBe(true);
    expect(pvpTranslates.some(([tx, ty]) => tx === 180 && ty === 170)).toBe(false);
    expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);

    // DeathEchoPool rests X-eyed corpse on its exact z-lane floor (groundY + zOff) rather than road center or maxZ
    const { canvas: beltCanvas } = createMockCanvas();
    const beltRenderer = new CanvasArenaRenderer(beltCanvas);
    beltRenderer.resize(1280, 720, 1);
    const backEnemy = makePlayer({
      id: 'e_back',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      x: 420,
      y: 198,
      z: -95,
      radius: 22,
    });
    const beltSnap1 = makeSnapshot({
      phase: 'ROUND_ACTIVE',
      round: 1,
      arena: beltArena,
      players: [backHero, backEnemy],
    });
    beltRenderer.render(beltSnap1, 1000, 1 / 60, 'h_back');
    // Enemy vanishes -> KoEffectsDirector spawns ragdoll at y = 198 - 95 = 103 with groundY = 220 - 95 = 125
    const beltSnap2 = makeSnapshot({
      phase: 'ROUND_ACTIVE',
      round: 1,
      arena: beltArena,
      players: [backHero],
    });
    for (let f = 1; f <= 35; f++) {
      beltRenderer.render(beltSnap2, 1000 + f * 20, 0.02, 'h_back');
    }
    const beltInternal = beltRenderer as unknown as {
      koDirector: {
        echoes: {
          slots: Array<{ active: boolean; resting: boolean; y: number; groundY: number | null }>;
        };
      };
      speechBubbles: {
        slots: Array<{ active: boolean; y: number }>;
      };
    };
    const restedBackCorpse = beltInternal.koDirector.echoes.slots.find((s) => s.active);
    expect(restedBackCorpse?.groundY).toBe(125);
    expect(restedBackCorpse?.resting).toBe(true);
    expect(restedBackCorpse!.y).toBeLessThan(130); // rests on back lane (~115), NOT road center (220) or maxZ (360)!

    // SpeechBubblePool tracks p.y + p.z on the actor's 2.5D depth lane
    beltRenderer.ingestSensoryEvents([
      {
        k: 'speech_bubble',
        speakerId: 'h_back',
        text: 'Charge!',
        tone: 'hero',
      } as unknown as SensoryEvent,
    ]);
    beltRenderer.render(beltSnap2, 1800, 1 / 60, 'h_back');
    const activeBubble = beltInternal.speechBubbles.slots.find((s) => s.active);
    expect(activeBubble?.y).toBeCloseTo(198 - 100 - 22 - 58, 1);
  });

  it('projects PvE loot, airborne wire ko_burst corpses, local feedback, camera, and magnifiers on beltPlane while gating .z off in PvP and caching numeric float gradients', () => {
    // 1) PvE loot translates to (ent.x, ent.y + zOff) on beltPlane and ignores .z when beltPlane is absent
    const lootEnt = {
      id: 'loot_z',
      ownerModId: 'pve',
      kind: 'pve_loot',
      lootKind: 'gold_coin' as const,
      x: 120,
      y: 204,
      z: 110,
      vx: 0,
      vy: 0,
      radius: 16,
      solid: false,
      color: '#FACC15',
      emoji: '🪙',
      ttl: 12,
    };
    const beltLootMock = createMockCanvas();
    drawPropOrEntity(
      beltLootMock.ctx as unknown as CanvasRenderingContext2D,
      lootEnt,
      1000,
      'en',
      undefined,
      true,
    );
    expect(beltLootMock.ctx.translate.mock.calls).toContainEqual([120, 314]);

    const pvpLootMock = createMockCanvas();
    drawPropOrEntity(
      pvpLootMock.ctx as unknown as CanvasRenderingContext2D,
      lootEnt,
      1000,
      'en',
      undefined,
      false,
    );
    expect(pvpLootMock.ctx.translate.mock.calls).toContainEqual([120, 204]);
    expect(pvpLootMock.ctx.translate.mock.calls).not.toContainEqual([120, 314]);

    // 2) Wire ko_burst without actorId matches nearest tracked airborne enemy and settles on groundY + prior.z
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);
    const beltArena: ServerSnapshot['arena'] = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
    };
    const hero = makePlayer({ id: 'hero_1', x: 0, y: 198, z: 118, radius: 22, team: 'heroes' });
    const juggledEnemy = makePlayer({
      id: 'raider_air',
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      x: 140,
      y: 88,
      z: 115,
      radius: 22,
    });
    renderer.render(
      makeSnapshot({
        phase: 'ROUND_ACTIVE',
        round: 1,
        arena: beltArena,
        players: [hero, juggledEnemy],
      }),
      1000,
      1 / 60,
      'hero_1',
    );
    // Wire ko_burst has no actorId and carries projected y = 88 + 115 = 203
    renderer.ingestSensoryEvents([
      {
        k: 'ko_burst',
        x: 140,
        y: 203,
        vx: 120,
        vy: -160,
        radius: 22,
        color: '#EF4444',
        role: 'minion',
        deathStyle: 'ragdoll_soul',
        fighterId: 'bramble',
        enemyKind: 'ironpaw_raider',
      } as SensoryEvent,
    ]);
    const internal = renderer as unknown as {
      koDirector: { echoes: { slots: Array<{ active: boolean; groundY: number | null }> } };
    };
    const activeEcho = internal.koDirector.echoes.slots.find((s) => s.active);
    expect(activeEcho?.groundY).toBe(335); // beltPlane.groundY (220) + prior.z (115), NOT mid-air 225!

    // 3) Personal camera & local 0ms action feedback project by p.z on beltPlane
    renderer.setCameraMode('personal');
    renderer.triggerLocalAttackFeedback(1, '#FF595E');
    ctx.translate.mockClear();
    renderer.render(
      makeSnapshot({
        phase: 'ROUND_ACTIVE',
        round: 1,
        arena: beltArena,
        players: [hero],
      }),
      1020,
      0.016,
      'hero_1',
    );
    expect(ctx.translate.mock.calls).toContainEqual([0, 316]); // hero.y (198) + hero.z (118)
    const camPos = renderer.getCameraWorldPosition();
    expect(camPos.y).toBeGreaterThan(220); // panned down toward projected y = 316

    // 4) Numeric floating damage text caches its CanvasGradient per context (no per-frame reallocation)
    renderer.ingestSensoryEvents([
      { k: 'float', text: '25', x: 10, y: 120, color: '#FFE14D' },
      { k: 'float', text: '18', x: 30, y: 120, color: '#FFE14D' },
    ]);
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, arena: beltArena, players: [hero] }),
      1040,
      0.016,
      'hero_1',
    );
    ctx.createLinearGradient.mockClear();
    renderer.render(
      makeSnapshot({ phase: 'ROUND_ACTIVE', round: 1, arena: beltArena, players: [hero] }),
      1056,
      0.016,
      'hero_1',
    );
    expect(ctx.createLinearGradient).not.toHaveBeenCalled();
  });

  it('tracks the hero across legacy encounter boundaries with a steady horizon and keeps side-quest scenery stable', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const beltArena: ServerSnapshot['arena'] = {
      ...makeSnapshot().arena,
      blastZone: { left: -320, right: 5600, top: -1020, bottom: 920 },
      playableBounds: { left: 0, right: 5400, top: -620, bottom: 340 },
      worldBounds: { left: -360, right: 5640, top: -1100, bottom: 1000 },
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
    };

    const basePve: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Crownhold Keep',
      chapterTitleZh: '王冠堡垒',
      difficulty: 'normal',
      waveIndex: 1,
      totalWaves: 3,
      enemiesRemaining: 4,
      enemiesDefeatedTotal: 0,
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 12,
      scrollBounds: {
        minX: 400,
        maxX: 1650,
        locked: true,
        goArrow: false,
        zoneIndex: 0,
        totalZones: 3,
      },
    };

    // The legacy lock flag must never recenter on the encounter or restrain hero tracking.
    const lockedSnapA = makeSnapshot({
      pveState: basePve,
      arena: beltArena,
      players: [
        makePlayer({ id: 'h1', team: 'heroes', x: 540, y: 198, z: -130, vx: 420, vy: 0 }),
        makePlayer({ id: 'e1', team: 'enemies', role: 'boss', x: 1520, y: 198, z: 120, vx: -200 }),
      ],
    });
    renderer.render(lockedSnapA, 1000, 0, 'h1');
    const posLockedA = renderer.getCameraWorldPosition();
    const zoomLockedA = renderer.getCameraZoom();
    expect(posLockedA.x).toBeLessThan(850);
    expect(posLockedA.y).toBeCloseTo(180, 3); // beltPlane.groundY (220) - 40

    const lockedSnapB = makeSnapshot({
      pveState: basePve,
      arena: beltArena,
      players: [
        makePlayer({ id: 'h1', team: 'heroes', x: 2800, y: 62, z: 135, vx: 600, vy: -420 }),
        makePlayer({ id: 'e1', team: 'enemies', role: 'boss', x: 460, y: 198, z: -120, vx: 300 }),
      ],
    });
    for (let i = 0; i < 30; i++) {
      renderer.render(lockedSnapB, 1020 + i * 16, 1 / 60, 'h1');
    }
    const posLockedB = renderer.getCameraWorldPosition();
    expect(posLockedB.x).toBeGreaterThan(1650);
    expect(posLockedB.y).toBeCloseTo(180, 3);
    expect(renderer.getCameraZoom()).toBeCloseTo(zoomLockedA, 4);

    // 2) Unlocked advance corridor (`locked: false`): wide ±19% deadzone ignores micro-steps & velocity lookahead
    const corridorPve: PackedPveState = {
      ...basePve,
      scrollBounds: {
        minX: 400,
        maxX: 3350,
        locked: false,
        goArrow: true,
        zoneIndex: 1,
        totalZones: 3,
      },
    };
    renderer.clearEffects();
    renderer.render(
      makeSnapshot({
        pveState: corridorPve,
        arena: beltArena,
        players: [makePlayer({ id: 'h1', team: 'heroes', x: 1400, y: 198, z: 0, vx: 0 })],
      }),
      2000,
      0,
      'h1',
    );
    const corridorInitPos = renderer.getCameraWorldPosition();
    const corridorZoom = renderer.getCameraZoom();
    expect(corridorInitPos.x).toBeCloseTo(1400, 2);
    expect(corridorInitPos.y).toBeCloseTo(180, 3);

    // Hero steps +140px (inside ±19% deadzone ≈ ±250px) with fast velocity & Z-shift -> ZERO camera drift!
    for (let i = 0; i < 20; i++) {
      renderer.render(
        makeSnapshot({
          pveState: corridorPve,
          arena: beltArena,
          players: [
            makePlayer({ id: 'h1', team: 'heroes', x: 1540, y: 110, z: 125, vx: 550, vy: -300 }),
          ],
        }),
        2020 + i * 16,
        1 / 60,
        'h1',
      );
    }
    expect(renderer.getCameraWorldPosition().x).toBeCloseTo(corridorInitPos.x, 2);
    expect(renderer.getCameraWorldPosition().y).toBeCloseTo(180, 3);
    expect(renderer.getCameraZoom()).toBeCloseTo(corridorZoom, 4);

    // The next encounter footprint does not cap forward or backward camera travel.
    for (let i = 0; i < 90; i++) {
      renderer.render(
        makeSnapshot({
          pveState: corridorPve,
          arena: beltArena,
          players: [makePlayer({ id: 'h1', team: 'heroes', x: 4600, y: 198, z: -100, vx: 200 })],
        }),
        2400 + i * 33,
        1 / 30,
        'h1',
      );
    }
    const clampedRightPos = renderer.getCameraWorldPosition();
    expect(clampedRightPos.x).toBeGreaterThan(3350);
    expect(clampedRightPos.x).toBeLessThanOrEqual(5400 - 600);
    expect(clampedRightPos.y).toBeCloseTo(180, 3);

    // Manual global framing shows both ends of the road.
    renderer.setCameraMode('global');
    renderer.clearEffects();
    renderer.render(lockedSnapA, 5000, 0, 'h1');
    expect(renderer.getCameraWorldPosition().x).toBeCloseTo(2700, 2);
    expect(renderer.getCameraWorldPosition().y).toBeCloseTo(180, 2);
    expect(renderer.worldToScreen(0, 180).x).toBeGreaterThanOrEqual(0);
    expect(renderer.worldToScreen(5400, 180).x).toBeLessThanOrEqual(1280);

    // 4) 'personal' mode on PvE belt-scroll locks Y to beltPlane.groundY - 40 with zero velocity lookahead
    renderer.setCameraMode('personal');
    renderer.clearEffects();
    renderer.render(
      makeSnapshot({
        pveState: corridorPve,
        arena: beltArena,
        players: [
          makePlayer({ id: 'h1', team: 'heroes', x: 1600, y: 120, z: 130, vx: 500, vy: -350 }),
        ],
      }),
      6000,
      0,
      'h1',
    );
    expect(renderer.getCameraWorldPosition().x).toBeCloseTo(1600, 2);
    expect(renderer.getCameraWorldPosition().y).toBeCloseTo(180, 2);

    // 5) Non-belt PvE side quest (`pveState` with `beltPlane === undefined`): stage backdrop stays locked (overscan=1, pan=0)
    const fakeStage = { naturalWidth: 2560, naturalHeight: 1086 } as HTMLImageElement;
    const fakeMid = { naturalWidth: 1280, naturalHeight: 360 } as HTMLImageElement;
    const stageSpy = vi.spyOn(arenaAssets, 'getStageImage').mockReturnValue(fakeStage);
    const midSpy = vi.spyOn(arenaAssets, 'getStageParallaxMid').mockReturnValue(fakeMid);
    try {
      renderer.setCameraMode('auto');
      renderer.clearEffects();
      const sideQuestPve: PackedPveState = {
        ...basePve,
        isSideQuest: true,
        scrollBounds: undefined,
      };
      ctx.drawImage.mockClear();
      renderer.render(
        makeSnapshot({
          pveState: sideQuestPve,
          players: [makePlayer({ id: 'h1', team: 'heroes', x: -750, y: -180, vx: 0 })],
        }),
        7000,
        0,
        'h1',
      );
      const leftStageCall = ctx.drawImage.mock.calls.find((c) => c[0] === fakeStage);
      const leftMidCall = ctx.drawImage.mock.calls.find((c) => c[0] === fakeMid);

      ctx.drawImage.mockClear();
      renderer.render(
        makeSnapshot({
          pveState: sideQuestPve,
          players: [makePlayer({ id: 'h1', team: 'heroes', x: 750, y: 180, vx: 0 })],
        }),
        7050,
        0,
        'h1',
      );
      const rightStageCall = ctx.drawImage.mock.calls.find((c) => c[0] === fakeStage);
      const rightMidCall = ctx.drawImage.mock.calls.find((c) => c[0] === fakeMid);

      expect(leftStageCall).toBeDefined();
      expect(rightStageCall).toEqual(leftStageCall);
      expect(leftMidCall).toBeDefined();
      expect(rightMidCall).toEqual(leftMidCall);
      // Overscan === 1.0 -> exact height fit 720px for 21:9 image in 1280x720 viewport
      expect(leftStageCall?.[4]).toBeCloseTo(720, 2);
    } finally {
      stageSpy.mockRestore();
      midSpy.mockRestore();
      renderer.dispose();
    }
  });

  it('resolves all 12 distinct cel-vector biomes across all 17 PVE_SCROLL_BIOMES, bakes HiDPI OffscreenCanvas caches with VRAM cleanup, feathers PvP parallax seams, and avoids hot-path allocations', () => {
    // 1) All 17 campaign biome themes map to 12 distinct cel-vector biome geometries
    expect(PVE_SCROLL_BIOMES).toHaveLength(17);
    expect(resolveBeltBiome('arcade', 'arcade').id).toBe('arcade');
    expect(resolveBeltBiome('foundry', 'foundry').id).toBe('foundry');
    expect(resolveBeltBiome('keep', 'keep').id).toBe('ramparts');
    expect(resolveBeltBiome('keep', 'siege').variant).toBe('siege');
    expect(resolveBeltBiome('canopy', 'river').id).toBe('river');
    expect(resolveBeltBiome('canopy', 'canopy').id).toBe('canopy');
    expect(resolveBeltBiome('glacier', 'glacier').id).toBe('glacier');
    expect(resolveBeltBiome('abyss', 'abyss').id).toBe('abyss');
    expect(resolveBeltBiome('abyss', 'crypt').variant).toBe('crypt');
    expect(resolveBeltBiome('citadel', 'citadel').id).toBe('citadel');
    expect(resolveBeltBiome('citadel', 'six_bridges').variant).toBe('six_bridges');
    expect(resolveBeltBiome('astral', 'astral').variant).toBe('astral');
    expect(resolveBeltBiome('astral', 'gauntlet').variant).toBe('gauntlet');
    expect(resolveBeltBiome('keep', 'sunspire').id).toBe('sunspire');
    expect(resolveBeltBiome('canopy', 'bamboo').id).toBe('bamboo');
    expect(resolveBeltBiome('foundry', 'harbor').id).toBe('harbor');
    expect(resolveBeltBiome('astral', 'obsidian').id).toBe('obsidian');
    expect(new Set(PVE_SCROLL_BIOMES.map((b) => resolveBeltBiome('keep', b).id)).size).toBe(12);
    expect(new Set(PVE_SCROLL_BIOMES.map((b) => resolveBeltBiome('keep', b).variant)).size).toBe(
      17,
    );

    // 2) Zero per-frame object allocations in ArenaCamera.getImpulseOffset() & ArenaSensoryState
    const cam = new ArenaCamera();
    cam.triggerImpulse(0.05, 8, -4);
    expect(cam.getImpulseOffset()).toBe(cam.getImpulseOffset());
    const sensory = new ArenaSensoryState();
    sensory.triggerTraumaShake(0.6, 150, 1, 0);
    expect(sensory.stepTimers(1 / 60)).toBe(sensory.stepTimers(1 / 60));
    expect(sensory.computeShakeOffset(1000)).toBe(sensory.computeShakeOffset(1016));

    // 3) HiDPI OffscreenCanvas baking across all 8 biomes + PvP parallax bottom-feathering + VRAM cleanup
    const createdSurfaces: Array<{
      width: number;
      height: number;
      compositeOps: string[];
    }> = [];
    class CleanTrackedOffscreen {
      width: number;
      height: number;
      readonly compositeOps: string[] = [];
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        createdSurfaces.push(this);
      }
      getContext() {
        const inner = createMockCanvas().ctx;
        let gco = 'source-over';
        const ops = this.compositeOps;
        return {
          ...inner,
          get globalCompositeOperation() {
            return gco;
          },
          set globalCompositeOperation(v: string) {
            gco = v;
          },
          fillRect: vi.fn(() => {
            ops.push(gco);
          }),
        };
      }
    }
    vi.stubGlobal('OffscreenCanvas', CleanTrackedOffscreen);

    try {
      // PvP midground parallax bakes a bottom-feathered OffscreenCanvas with destination-in gradient
      const fakeMid = { naturalWidth: 1280, naturalHeight: 360 } as HTMLImageElement;
      const midSpy = vi.spyOn(arenaAssets, 'getStageParallaxMid').mockReturnValue(fakeMid);
      const pvpMock = createMockCanvas();
      drawStageMidgroundParallax(
        pvpMock.ctx as unknown as CanvasRenderingContext2D,
        'crownhold_keep',
        1280,
        720,
        100,
        0.2,
        0,
      );
      midSpy.mockRestore();
      expect(createdSurfaces.some((s) => s.compositeOps.includes('destination-in'))).toBe(true);

      // Render all 16 belt biomes cleanly on high tier (dpr=2 -> 2.0x HiDPI), then switch to medium (1.0x) and dispose
      const { canvas, ctx } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1280, 720, 2);

      for (const biomeTheme of PVE_SCROLL_BIOMES) {
        const snap = makeSnapshot({
          arena: {
            ...makeSnapshot().arena,
            beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme },
          },
          players: [makePlayer({ id: 'h1', team: 'heroes', x: 200, y: 198, z: 0 })],
        });
        expect(() => renderer.render(snap, 1000, 1 / 60, 'h1')).not.toThrow();
        ctx.createLinearGradient.mockClear();
        expect(() => renderer.render(snap, 1016, 1 / 60, 'h1')).not.toThrow();
        expect(ctx.createLinearGradient).not.toHaveBeenCalled();
        expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
      }

      // High tier at dpr=2 baked 2048px wide mid-wall & road tiles (1024 * 2.0)
      expect(createdSurfaces.some((s) => s.width === 2048)).toBe(true);

      // Switching to medium tier clears old surfaces and re-bakes at 1.0x (1024px)
      const countBeforeSwitch = createdSurfaces.length;
      const medProfile = resolveGraphicsProfile(
        { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
        'medium',
      );
      renderer.setGraphicsProfile(medProfile);
      for (let i = 0; i < countBeforeSwitch; i++) {
        expect(createdSurfaces[i]!.width).toBe(0);
        expect(createdSurfaces[i]!.height).toBe(0);
      }
      renderer.render(
        makeSnapshot({
          arena: {
            ...makeSnapshot().arena,
            beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'arcade' },
          },
          players: [makePlayer({ id: 'h1', team: 'heroes', x: 200, y: 198, z: 0 })],
        }),
        2000,
        1 / 60,
        'h1',
      );
      const medSurfaces = createdSurfaces.slice(countBeforeSwitch);
      expect(medSurfaces.some((s) => s.width === 1024)).toBe(true);

      // Dispose zeroes ALL remaining offscreen surfaces (full VRAM cleanup)
      renderer.dispose();
      for (const s of createdSurfaces) {
        expect(s.width).toBe(0);
        expect(s.height).toBe(0);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('marks the next encounter at its world coordinates when approached from either side', () => {
    const { ctx } = createMockCanvas();
    const view = { left: 0, top: 0, right: 2400, bottom: 720 };
    const objective = { focusX: 940, focusY: 224 };
    const state = { objective, scrollBounds: { goArrow: true } } as PackedPveState;
    for (const [heroX, facing] of [
      [1400, -1],
      [820, 1],
    ] as const) {
      drawBeltObjectiveMarker(
        ctx as unknown as CanvasRenderingContext2D,
        state,
        makePlayer({ x: heroX }),
        view,
      );
      expect(ctx.translate).toHaveBeenLastCalledWith(940, 224);
      expect(ctx.scale).toHaveBeenLastCalledWith(facing, 1);
    }
    ctx.translate.mockClear();
    drawBeltObjectiveMarker(ctx as unknown as CanvasRenderingContext2D, state, makePlayer(), {
      ...view,
      right: 300,
    });
    expect(ctx.translate).not.toHaveBeenCalled();
  });

  it('leaves a legacy encounter footprint visually open when the hero crosses it', () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasArenaRenderer(canvas);
    renderer.resize(1280, 720, 1);

    const beltArena: ServerSnapshot['arena'] = {
      ...makeSnapshot().arena,
      blastZone: { left: -320, right: 5600, top: -1020, bottom: 920 },
      worldBounds: { left: -360, right: 5640, top: -1100, bottom: 1000 },
      beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
    };
    const lockedPve: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Crownhold Keep',
      chapterTitleZh: '王冠堡垒',
      difficulty: 'normal',
      waveIndex: 1,
      totalWaves: 3,
      enemiesRemaining: 2,
      enemiesDefeatedTotal: 0,
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 15,
      scrollBounds: {
        minX: 400,
        maxX: 1650,
        locked: true,
        goArrow: false,
        zoneIndex: 0,
        totalZones: 3,
      },
    };

    for (const locked of [true, false]) {
      ctx.strokeRect.mockClear();
      renderer.render(
        makeSnapshot({
          pveState: { ...lockedPve, scrollBounds: { ...lockedPve.scrollBounds!, locked } },
          arena: beltArena,
          players: [makePlayer({ id: 'h1', team: 'heroes', x: 1652, y: 198, z: 0 })],
          entities: [],
          zones: [],
        }),
        locked ? 1000 : 1032,
        1 / 60,
        'h1',
      );
      const rects = ctx.strokeRect.mock.calls as unknown as number[][];
      expect(rects.some(([x]) => x === 395 || x === 1645)).toBe(false);
    }
    renderer.dispose();
  });

  it('renders all 4 expansion Arena MapIds (sunspire_bazaar, clockwork_harbor, whispering_bamboo, obsidian_throne) across procedural and panoramic passes', () => {
    const expansionMaps: readonly MapId[] = [
      'sunspire_bazaar',
      'clockwork_harbor',
      'whispering_bamboo',
      'obsidian_throne',
    ];
    const fakePanorama = { naturalWidth: 2560, naturalHeight: 1086 } as HTMLImageElement;
    const fakeMid = { naturalWidth: 1280, naturalHeight: 360 } as HTMLImageElement;

    for (const mapId of expansionMaps) {
      const entry = getMapCatalogEntry(mapId);
      const theme = resolveMapTheme(mapId);
      expect(entry).toBeDefined();
      expect(theme.id).toBe(mapId);
      expect(MAP_VISUAL_THEMES[mapId]).toBe(theme);
      expect(STAGE_PARALLAX_BY_ID[mapId]).toBeDefined();

      const { canvas, ctx, drawOps } = createMockCanvas();
      const renderer = new CanvasArenaRenderer(canvas);
      renderer.resize(1440, 900, 1);
      renderer.setSafeInsets({ top: 62, bottom: 96, left: 16, right: 16 });

      const mapSnap = makeSnapshot({
        phase: 'ROUND_ACTIVE',
        arena: {
          ...makeSnapshot().arena,
          mapId,
          lavaY: mapId === 'obsidian_throne' ? 420 : null,
          platforms: [
            {
              id: `${mapId}:floor`,
              x: 0,
              y: 160,
              w: 920,
              h: 56,
              kind: 'solid',
              passThrough: false,
              vx: 0,
              vy: 0,
              state: 'intact',
              material: mapId === 'clockwork_harbor' ? 'steel' : 'stone',
              styleTag: 'vault',
            },
            {
              id: `${mapId}:upper`,
              x: -260,
              y: 10,
              w: 220,
              h: 20,
              kind: mapId === 'clockwork_harbor' ? 'conveyor' : 'passthrough',
              passThrough: mapId !== 'clockwork_harbor',
              vx: 0,
              vy: 0,
              state: 'intact',
              material: mapId === 'whispering_bamboo' ? 'wood' : 'stone',
              ...(mapId === 'clockwork_harbor' ? { conveyorSpeed: 110 } : {}),
            },
            {
              id: `${mapId}:wall`,
              x: 320,
              y: 80,
              w: 28,
              h: 110,
              kind: 'breakable_wall',
              passThrough: false,
              vx: 0,
              vy: 0,
              state: 'cracked',
              destructible: true,
              hp: 15,
              maxHp: 40,
              material: 'stone',
            },
          ],
          props: [
            {
              id: `${mapId}:crate`,
              kind: 'crate',
              x: -120,
              y: 110,
              vx: 0,
              vy: 0,
              w: PROP_STATS.crate.w,
              h: PROP_STATS.crate.h,
              hp: PROP_STATS.crate.hp,
              maxHp: PROP_STATS.crate.hp,
              state: 'intact',
            },
            {
              id: `${mapId}:crystal`,
              kind: 'crystal',
              x: 180,
              y: 110,
              vx: 0,
              vy: 0,
              w: PROP_STATS.crystal.w,
              h: PROP_STATS.crystal.h,
              hp: PROP_STATS.crystal.hp,
              maxHp: PROP_STATS.crystal.hp,
              state: 'intact',
            },
          ],
        },
        players: [
          makePlayer({ id: 'p1', name: 'HeroA', fighterId: 'bramble', x: -160, y: 110 }),
          makePlayer({ id: 'p2', name: 'HeroB', fighterId: 'zestlock', x: 180, y: 110 }),
        ],
      });

      // 1) Procedural cel-vector stage backdrop (no raster image loaded)
      const stageSpy = vi.spyOn(arenaAssets, 'getStageImage').mockReturnValue(null);
      const midSpy = vi.spyOn(arenaAssets, 'getStageParallaxMid').mockReturnValue(null);
      try {
        expect(() => renderer.render(mapSnap, 3000, 1 / 60, 'p1')).not.toThrow();
        expect(drawOps.length).toBeGreaterThan(20);
        expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
        const translates = ctx.translate.mock.calls as [number, number][];
        expect(translates.every(([tx, ty]) => Number.isFinite(tx) && Number.isFinite(ty))).toBe(
          true,
        );

        // 2) Panoramic stage + midground parallax pass
        stageSpy.mockReturnValue(fakePanorama);
        midSpy.mockReturnValue(fakeMid);
        ctx.drawImage.mockClear();
        expect(() => renderer.render(mapSnap, 3032, 1 / 60, 'p1')).not.toThrow();
        expect(ctx.drawImage).toHaveBeenCalled();
        expect(ctx.save.mock.calls.length).toBe(ctx.restore.mock.calls.length);
      } finally {
        stageSpy.mockRestore();
        midSpy.mockRestore();
      }

      // Camera zoom stays within catalog min/max bounds and coordinates round-trip accurately
      expect(renderer.getCameraZoom()).toBeGreaterThanOrEqual((entry?.cameraMinZoom ?? 0.2) - 0.01);
      expect(renderer.getCameraZoom()).toBeLessThanOrEqual((entry?.cameraMaxZoom ?? 1.2) + 0.01);
      const screenPt = renderer.worldToScreen(-160, 110);
      const worldPt = renderer.screenToWorld(screenPt.x, screenPt.y);
      expect(worldPt.x).toBeCloseTo(-160, 4);
      expect(worldPt.y).toBeCloseTo(110, 4);
      renderer.dispose();
    }
  });

  it('renders diegetic cataclysm fronts, platform crumble ruins, organic minimap shroud, wearable armor states, and armor_shatter bursts with zero circle/ring/dashed-box UI', () => {
    const { ctx, drawOps } = createMockCanvas();
    const baseSnap = makeSnapshot();

    // 1) drawLayer1StageBoundaries draws ZERO strokeRect borders even when bumpBorder/shrinkWarning/collapseProgress are set
    ctx.strokeRect.mockClear();
    drawLayer1StageBoundaries(
      ctx as unknown as CanvasRenderingContext2D,
      {
        ...baseSnap.arena,
        bumpBorder: true,
        shrinkWarning: true,
        suddenDeath: true,
        collapseProgress: 0.65,
      },
      [makePlayer({ x: baseSnap.arena.blastZone.left + 10 })],
      2000,
    );
    expect(ctx.strokeRect).not.toHaveBeenCalled();

    // 2) Diegetic theme-matched cataclysm fronts across biomes: zero createLinearGradient, zero strokeRect/arc
    const collapseBounds = { left: -600, right: 600, top: -300, bottom: 420 };
    for (const mapId of [
      'sky_citadel',
      'magma_foundry',
      'frostpeak_glacier',
      'crownhold_keep',
      'neon_arcade',
    ] as const) {
      ctx.createLinearGradient.mockClear();
      ctx.strokeRect.mockClear();
      ctx.arc.mockClear();
      drawOps.length = 0;
      drawCollapseMiasmaCurtain(
        ctx as unknown as CanvasRenderingContext2D,
        {
          ...baseSnap.arena,
          mapId,
          collapseBounds,
          collapseProgress: 0.55,
        },
        resolveMapTheme(mapId),
        4000,
      );
      expect(drawOps.length).toBeGreaterThan(0);
      expect(ctx.createLinearGradient).not.toHaveBeenCalled();
      expect(ctx.strokeRect).not.toHaveBeenCalled();
      expect(ctx.arc).not.toHaveBeenCalled();
    }

    // 2b) Curtain outer edges extend to cover wide viewports beyond a shrunken blastZone (global/portrait/ultrawide cameras)
    ctx.moveTo.mockClear();
    ctx.lineTo.mockClear();
    const shrunkenBz = { left: -700, right: 700, top: -540, bottom: 580 };
    const wideViewport = { left: -1020, right: 1020, top: -660, bottom: 700 };
    drawCollapseMiasmaCurtain(
      ctx as unknown as CanvasRenderingContext2D,
      {
        ...baseSnap.arena,
        mapId: 'crownhold_keep',
        blastZone: shrunkenBz,
        collapseBounds: { left: -380, right: 380, top: -180, bottom: 260 },
        collapseProgress: 0.9,
      },
      resolveMapTheme('crownhold_keep'),
      4000,
      wideViewport,
    );
    const curtainCoords = [
      ...ctx.moveTo.mock.calls.map(([x, y]) => [Number(x), Number(y)] as const),
      ...ctx.lineTo.mock.calls.map(([x, y]) => [Number(x), Number(y)] as const),
    ];
    expect(Math.min(...curtainCoords.map(([x]) => x))).toBeLessThanOrEqual(wideViewport.left - 96);
    expect(Math.max(...curtainCoords.map(([x]) => x))).toBeGreaterThanOrEqual(
      wideViewport.right + 96,
    );
    expect(Math.min(...curtainCoords.map(([, y]) => y))).toBeLessThanOrEqual(wideViewport.top - 96);
    expect(Math.max(...curtainCoords.map(([, y]) => y))).toBeGreaterThanOrEqual(
      wideViewport.bottom + 96,
    );

    // Clinging corrosion fumes draw ONLY for ALIVE fighters caught outside collapseBounds
    const outsidePlayer = makePlayer({ id: 'out', x: -820, y: 0 });
    const insidePlayer = makePlayer({ id: 'in', x: 0, y: 0 });
    drawOps.length = 0;
    drawFighterCataclysmCorrosion(
      ctx as unknown as CanvasRenderingContext2D,
      { ...baseSnap.arena, collapseBounds, collapseProgress: 0.5 },
      [insidePlayer],
      resolveMapTheme('magma_foundry'),
      4000,
    );
    expect(drawOps.length).toBe(0);
    drawFighterCataclysmCorrosion(
      ctx as unknown as CanvasRenderingContext2D,
      { ...baseSnap.arena, collapseBounds, collapseProgress: 0.5 },
      [outsidePlayer],
      resolveMapTheme('magma_foundry'),
      4000,
    );
    expect(drawOps.length).toBeGreaterThan(0);

    // 3) Every cracked platform trembles + fissures, broken platforms swallowed by collapse suppress ghosts, and CollapseRuinPool spawns tumbling chunks
    const crackedSolid: PackedPlatform = {
      id: 'plat_outer',
      x: -850,
      y: 120,
      w: 220,
      h: 28,
      vx: 0,
      vy: 0,
      passThrough: false,
      kind: 'solid',
      state: 'cracked',
    };
    ctx.rotate.mockClear();
    drawOps.length = 0;
    drawPlatformsLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [crackedSolid],
      resolveMapTheme('crownhold_keep'),
      2500,
      undefined,
      1,
      2,
      true,
      null,
      false,
      collapseBounds,
    );
    expect(ctx.rotate).toHaveBeenCalled();
    expect(drawOps.length).toBeGreaterThan(0);

    drawOps.length = 0;
    drawPlatformsLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [{ ...crackedSolid, state: 'broken' }],
      resolveMapTheme('crownhold_keep'),
      2600,
      undefined,
      1,
      2,
      true,
      null,
      false,
      collapseBounds,
    );
    expect(drawOps.length).toBe(0);

    const ruinPool = new CollapseRuinPool();
    const theme = resolveMapTheme('crownhold_keep');
    ruinPool.observeAndStep(
      { ...baseSnap.arena, platforms: [crackedSolid], collapseBounds, collapseProgress: 0.4 },
      1,
      1 / 60,
      theme,
    );
    expect(ruinPool.getActiveCount()).toBe(0);
    ruinPool.observeAndStep(
      {
        ...baseSnap.arena,
        platforms: [{ ...crackedSolid, state: 'broken' }],
        collapseBounds,
        collapseProgress: 0.45,
      },
      1,
      1 / 60,
      theme,
    );
    expect(ruinPool.getActiveCount()).toBeGreaterThanOrEqual(4);
    expect(ruinPool.getActiveCount()).toBeLessThanOrEqual(7);
    drawOps.length = 0;
    ruinPool.draw(ctx as unknown as CanvasRenderingContext2D);
    expect(drawOps.length).toBeGreaterThan(0);
    ruinPool.observeAndStep(
      { ...baseSnap.arena, platforms: [crackedSolid], collapseBounds, collapseProgress: 0 },
      2,
      1 / 60,
      theme,
    );
    expect(ruinPool.getActiveCount()).toBe(0);

    // 4) Minimap depicts collapsed regions with organic scalloped miasma bands (quadraticCurveTo), not dashed wireframe
    const cam = new ArenaCamera();
    cam.resize(1280, 720);
    ctx.quadraticCurveTo.mockClear();
    drawStageMinimap(
      ctx as unknown as CanvasRenderingContext2D,
      cam,
      { ...baseSnap.arena, collapseBounds, collapseProgress: 0.5 },
      [insidePlayer],
      'ROUND_ACTIVE',
      'in',
      3000,
    );
    expect(ctx.quadraticCurveTo).toHaveBeenCalled();

    // 5) Edge vignette activates on collapseProgress > 0 and on localPlayer.armorBroken
    drawOps.length = 0;
    drawLayer8EdgeVignette(
      ctx as unknown as CanvasRenderingContext2D,
      1280,
      720,
      { ...baseSnap.arena, collapseProgress: 0.3 },
      insidePlayer,
      3000,
      false,
    );
    expect(drawOps.length).toBeGreaterThan(0);
    drawOps.length = 0;
    drawLayer8EdgeVignette(
      ctx as unknown as CanvasRenderingContext2D,
      1280,
      720,
      baseSnap.arena,
      makePlayer({ armorBroken: true, damagePct: 10 }),
      3000,
      false,
    );
    expect(drawOps.length).toBeGreaterThan(0);

    // 6) Diegetic wearable fighter armor (intact, damaged, shattered) & zero circle/ring in drawStatusRings
    const intactFighter = makePlayer({ armorHp: 75, maxArmorHp: 80, armorBroken: false });
    const damagedFighter = makePlayer({ armorHp: 30, maxArmorHp: 80, armorBroken: false });
    const brokenFighter = makePlayer({ armorHp: 0, maxArmorHp: 80, armorBroken: true });
    for (const fighter of [intactFighter, damagedFighter, brokenFighter]) {
      drawOps.length = 0;
      drawFighterWearableArmor(ctx as unknown as CanvasRenderingContext2D, fighter, 22, 1.5);
      expect(drawOps.length).toBeGreaterThan(0);
    }
    ctx.arc.mockClear();
    drawOps.length = 0;
    drawStatusRings(ctx as unknown as CanvasRenderingContext2D, brokenFighter, 22, 1.5);
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(drawOps.length).toBe(0);

    // 7) armor_shatter sensory event bursts buckled armor plates + metallic sparks
    const sensory = new ArenaSensoryState();
    const ps = new ParticleSystem();
    sensory.ingest(
      [{ k: 'fx', preset: 'armor_shatter', x: 0, y: 0, count: 10 } as unknown as SensoryEvent],
      ps,
      0,
      0,
      'en',
    );
    expect(ps.particles.some((p) => p.preset === 'armor_shatter')).toBe(true);
    expect(ps.particles.some((p) => p.preset === 'sparks')).toBe(true);
  });

  it('clears stale PvP armor fields on LocalFeedbackController and suppresses wearable armor in PvE across mode switches (B3)', () => {
    const pveState: PackedPveState = {
      missionId: 'ch1_crownhold_keep',
      isSideQuest: false,
      chapterNumber: 1,
      chapterTitle: 'Crownhold Siege',
      chapterTitleZh: '王冠堡围城',
      difficulty: 'normal',
      waveIndex: 1,
      totalWaves: 3,
      enemiesRemaining: 2,
      enemiesDefeatedTotal: 0,
      objective: {
        kind: 'elimination',
        label: 'Clear the courtyard',
        labelZh: '肃清庭院',
        progress: 0,
        target: 2,
      },
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      trueEndingUnlocked: false,
      campaignElapsedSec: 12,
    };

    const pvpIntact = makePlayer({
      id: 'p1',
      fighterId: 'bramble',
      x: 0,
      y: 80,
      vx: 0,
      vy: 0,
      actionState: 'idle',
      armorHp: 80,
      maxArmorHp: 80,
      armorBroken: false,
    });
    const pvpBroken = makePlayer({
      id: 'p1',
      fighterId: 'bramble',
      x: 0,
      y: 80,
      vx: 0,
      vy: 0,
      actionState: 'idle',
      armorHp: 0,
      maxArmorHp: 80,
      armorBroken: true,
    });
    const pveHero = makePlayer({
      id: 'p1',
      fighterId: 'bramble',
      x: 0,
      y: 80,
      vx: 0,
      vy: 0,
      actionState: 'idle',
      team: 'heroes',
      role: 'hero',
      hp: 100,
      maxHp: 100,
    });
    const pveHeroWithoutActorTags = makePlayer({
      id: 'p1',
      fighterId: 'bramble',
      x: 0,
      y: 80,
      vx: 0,
      vy: 0,
      actionState: 'idle',
    });

    // 1) Direct LocalFeedbackController.step verification: intact & broken PvP armor never leaks into PvE
    const kinds = ['attack', 'special', 'ultimate'] as const;
    for (const pvpSource of [pvpIntact, pvpBroken]) {
      for (const withClear of [false, true]) {
        const controller = new LocalFeedbackController();
        const springs = new MascotSpringStore();
        for (const kind of kinds) {
          controller.trigger(kind, 1, '#FF595E');
          const pvpOverride = controller.step(1 / 60, pvpSource, springs);
          expect(pvpOverride).not.toBeNull();
          expect(pvpOverride!.maxArmorHp).toBe(80);
          expect(pvpOverride!.armorHp).toBe(pvpSource.armorHp);
          expect(pvpOverride!.armorBroken).toBe(pvpSource.armorBroken);

          if (withClear) {
            controller.clear();
          }

          controller.trigger(kind, 1, '#FF595E');
          const pveOverride = controller.step(1 / 60, pveHero, springs);
          expect(pveOverride).not.toBeNull();
          expect(pveOverride!.armorHp).toBeUndefined();
          expect(pveOverride!.maxArmorHp).toBeUndefined();
          expect(pveOverride!.armorBroken).toBeUndefined();
        }
      }
    }

    // 2) End-to-end CanvasArenaRenderer.render verification across PvP -> PvE (with and without clearEffects)
    const triggerRendererFeedback = (
      renderer: CanvasArenaRenderer,
      kind: (typeof kinds)[number],
    ): void => {
      if (kind === 'attack') renderer.triggerLocalAttackFeedback(1, '#FF595E');
      else if (kind === 'special') renderer.triggerLocalSpecialFeedback(1, '#38BDF8');
      else renderer.triggerLocalUltimateFeedback(1, '#F4C430');
    };

    const makeStyleRecordingCanvas = () => {
      const mock = createMockCanvas();
      const fillStyles: string[] = [];
      const strokeStyles: string[] = [];
      const origFill = mock.ctx.fill;
      const origStroke = mock.ctx.stroke;
      mock.ctx.fill = vi.fn(() => {
        fillStyles.push(String(mock.ctx.fillStyle));
        origFill();
      });
      mock.ctx.stroke = vi.fn(() => {
        strokeStyles.push(String(mock.ctx.strokeStyle));
        origStroke();
      });
      return { ...mock, fillStyles, strokeStyles };
    };

    const baseArena = makeSnapshot().arena;
    const makePvpSnap = (hero: PackedPlayer) =>
      makeSnapshot({
        phase: 'ROUND_ACTIVE',
        arena: baseArena,
        players: [hero],
        entities: [],
        zones: [],
      });
    const makePveSnap = (hero: PackedPlayer) =>
      makeSnapshot({
        phase: 'ROUND_ACTIVE',
        pveState,
        arena: baseArena,
        players: [hero],
        entities: [],
        zones: [],
      });

    for (const [label, pvpHero, expectedColor] of [
      ['intact', pvpIntact, '#DCE6F2'],
      ['broken', pvpBroken, '#3B2314'],
    ] as const) {
      for (const withClear of [false, true]) {
        const { canvas, fillStyles, strokeStyles } = makeStyleRecordingCanvas();
        const renderer = new CanvasArenaRenderer(canvas);
        renderer.resize(1280, 720, 1);

        // Confirm PvP local feedback actively draws wearable armor (proves non-vacuous signal)
        fillStyles.length = 0;
        strokeStyles.length = 0;
        triggerRendererFeedback(renderer, 'attack');
        renderer.render(makePvpSnap(pvpHero), 1000, 1 / 60, 'p1');
        expect(fillStyles, `PvP ${label} armor should render`).toContain(expectedColor);
        if (label === 'broken') {
          expect(strokeStyles).toContain('#5C3A21');
        }

        if (withClear) {
          renderer.clearEffects();
        }

        // Switch to PvE and trigger attack, special, and ultimate local feedback
        for (let i = 0; i < kinds.length; i++) {
          const kind = kinds[i]!;
          fillStyles.length = 0;
          strokeStyles.length = 0;
          triggerRendererFeedback(renderer, kind);
          renderer.render(makePveSnap(pveHero), 1200 + i * 250, 1 / 60, 'p1');
          expect(fillStyles).not.toContain('#DCE6F2');
          expect(fillStyles).not.toContain('#3B2314');
          expect(strokeStyles).not.toContain('#5C3A21');
        }
      }
    }

    // 3) Defense-in-depth mascotLayer guard: even if a PvE player carries armor fields, PvE/campaign never renders armor
    const { ctx, drawOps, fillStyles, strokeStyles } = makeStyleRecordingCanvas();
    const springs = new MascotSpringStore();
    const theme = resolveMapTheme('crownhold_keep');
    const taintedPveActor = { ...pveHero, armorHp: 80, maxArmorHp: 80, armorBroken: false };
    const taintedCampaignHero = {
      ...pveHeroWithoutActorTags,
      armorHp: 0,
      maxArmorHp: 80,
      armorBroken: true,
    };

    drawOps.length = 0;
    fillStyles.length = 0;
    strokeStyles.length = 0;
    drawPlayersLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [pveHero],
      baseArena,
      springs,
      2000,
      null,
      undefined,
      theme,
    );
    const cleanPveActorOps = drawOps.length;

    drawOps.length = 0;
    fillStyles.length = 0;
    strokeStyles.length = 0;
    drawPlayersLayer(
      ctx as unknown as CanvasRenderingContext2D,
      [taintedPveActor],
      baseArena,
      springs,
      2000,
      null,
      undefined,
      theme,
    );
    expect(drawOps.length).toBe(cleanPveActorOps);
    expect(fillStyles).not.toContain('#DCE6F2');

    const cleanCampaignCtx = makeStyleRecordingCanvas();
    drawPlayersLayer(
      cleanCampaignCtx.ctx as unknown as CanvasRenderingContext2D,
      [pveHeroWithoutActorTags],
      baseArena,
      springs,
      2000,
      null,
      undefined,
      theme,
      undefined,
      false,
      false,
      pveState,
    );
    const cleanCampaignOps = cleanCampaignCtx.drawOps.length;

    const taintedCampaignCtx = makeStyleRecordingCanvas();
    drawPlayersLayer(
      taintedCampaignCtx.ctx as unknown as CanvasRenderingContext2D,
      [taintedCampaignHero],
      baseArena,
      springs,
      2000,
      null,
      undefined,
      theme,
      undefined,
      false,
      false,
      pveState,
    );
    expect(taintedCampaignCtx.drawOps.length).toBe(cleanCampaignOps);
    expect(taintedCampaignCtx.fillStyles).not.toContain('#3B2314');
    expect(taintedCampaignCtx.strokeStyles).not.toContain('#5C3A21');
  });

  it('suppresses broken ghosts for permanently collapsed non-destructible platforms inside collapseBounds while preserving destructible ghosts inside safe zone (B4)', () => {
    const { ctx, drawOps } = createMockCanvas();
    const theme = resolveMapTheme('astral_colosseum');
    const collapseBounds = { left: -480, right: 480, top: -280, bottom: 280 };

    const makeBrokenPlatform = (overrides: Partial<PackedPlatform>): PackedPlatform => ({
      id: 'plat_test',
      x: -120,
      y: 80,
      w: 160,
      h: 24,
      vx: 0,
      vy: 0,
      passThrough: false,
      kind: 'moving',
      state: 'broken',
      ...overrides,
    });

    // (a) Non-destructible collapsed platforms inside collapseBounds emit ZERO ghost draw operations
    for (const kind of [
      'moving',
      'solid',
      'passthrough',
      'conveyor',
      'spring',
      'bumper',
    ] as const) {
      drawOps.length = 0;
      drawPlatformsLayer(
        ctx as unknown as CanvasRenderingContext2D,
        [makeBrokenPlatform({ id: `collapsed_${kind}`, kind })],
        theme,
        3000,
        undefined,
        1,
        2,
        true,
        null,
        false,
        collapseBounds,
      );
      expect(drawOps.length, `broken non-destructible ${kind} inside collapseBounds`).toBe(0);
    }

    // (b) Broken destructible/crumbling platforms inside collapseBounds still draw broken ghosts
    const destructibleInside: PackedPlatform[] = [
      makeBrokenPlatform({ id: 'dest_floor', kind: 'breakable_floor', destructible: true }),
      makeBrokenPlatform({ id: 'dest_wall', kind: 'breakable_wall', w: 28, h: 110 }),
      makeBrokenPlatform({ id: 'dest_crumble', kind: 'crumbling' }),
      makeBrokenPlatform({ id: 'dest_solid_flag', kind: 'solid', destructible: true }),
      makeBrokenPlatform({ id: 'dest_moving_flag', kind: 'moving', destructible: true }),
    ];
    for (const plat of destructibleInside) {
      drawOps.length = 0;
      drawPlatformsLayer(
        ctx as unknown as CanvasRenderingContext2D,
        [plat],
        theme,
        3000,
        undefined,
        1,
        2,
        true,
        null,
        false,
        collapseBounds,
      );
      expect(
        drawOps.length,
        `broken destructible ${plat.id} inside collapseBounds`,
      ).toBeGreaterThan(0);
    }

    // (c) Broken destructible/crumbling platforms swallowed outside collapseBounds are suppressed
    for (const plat of destructibleInside) {
      drawOps.length = 0;
      drawPlatformsLayer(
        ctx as unknown as CanvasRenderingContext2D,
        [{ ...plat, id: `${plat.id}_out`, x: -720 }],
        theme,
        3000,
        undefined,
        1,
        2,
        true,
        null,
        false,
        collapseBounds,
      );
      expect(drawOps.length, `broken destructible ${plat.id} outside collapseBounds`).toBe(0);
    }
  });
});
