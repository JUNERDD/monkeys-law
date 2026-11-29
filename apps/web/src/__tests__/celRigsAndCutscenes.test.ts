import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_STAGE_BEAT_SCRIPTS,
  ALL_TOWN_NPC_IDS,
  BOSS_SILHOUETTE_ARCHETYPES,
  CHALLENGER_FIGHTER_IDS,
  ENEMY_ARCHETYPES,
  ENEMY_ARCHETYPE_IDS,
  EXPANDED_PVE_TOWN_IDS,
  FIGHTER_IDS,
  STAGE_TRANSFORM_KINDS,
  TOWN_CYCLE_LAYERS,
  TOWN_INTERACTIVE_PROP_KINDS,
  createInitialEpochState,
  getStageBeatScriptsForMission,
  getWalkableTownStage,
} from '@monkeys-law/shared';
import type {
  ConservedEpochState,
  FighterId,
  PackedArena,
  PackedPlayer,
  PackedPveState,
  ServerSnapshot,
  StageBeatScript,
} from '@monkeys-law/shared';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { clearArenaQualityCaches } from '../render/arena/arenaCanvasLifecycle.js';
import { paintBeltBiomeMidWall } from '../render/arena/beltBiomeMidWalls.js';
import { resolveBeltBiome } from '../render/arena/beltBiomePalettes.js';
import {
  drawBeltPanoramaBackdrop,
  drawBeltWorldMidWall,
} from '../render/arena/beltBiomePanorama.js';
import {
  clearBeltSkyVistaCache,
  getOrBakeBeltSkyVista,
} from '../render/arena/beltBiomeSkyCache.js';
import { paintStationarySkyVista } from '../render/arena/beltBiomeSkyPainters.js';
import {
  clearBeltScrollRoadCache,
  drawBeltScrollRoad,
} from '../render/arena/beltScrollBackdrop.js';
import { SpeechBubblePool, layoutWorldSpeechBubble } from '../render/arena/speechBubblePool.js';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { CANVAS_FONT_BADGE, CANVAS_FONT_NAMEPLATE, resolveMapTheme } from '../render/arenaTheme.js';
import { StageCutsceneCameraController } from '../render/cutscene/stageCutsceneCamera.js';
import {
  drawActiveCourtyardWeld,
  drawActiveCutsceneTransforms,
  drawAmbientVeilGlitch,
  drawStageTransformVfx,
} from '../render/cutscene/stageGlitchOverlay.js';
import {
  CUTSCENE_BALLOON_HORIZONTAL_PAD,
  collectActiveCutsceneBalloons,
  drawCutsceneSpeechBalloons,
  layoutCutsceneBalloonBox,
  resolveCutsceneBalloonLocale,
} from '../render/cutscene/stageSpeechBubbles.js';
import { DEFAULT_GRAPHICS_SETTINGS, resolveGraphicsProfile } from '../render/graphicsSettings.js';
import {
  clearBossRigCache,
  clearMinionRigCache,
  clearSecondarySpringPool,
  getBossRigCacheSize,
  getMinionRigCacheSize,
} from '../render/mascot/bossRigCache.js';
import { drawChapterBossBody } from '../render/mascot/celBossBodies.js';
import {
  BOSS_ARCHETYPE_BY_ENEMY,
  drawBespokeBossRig,
  getBossSilhouetteForEnemy,
  isBespokeBossEnemy,
} from '../render/mascot/celBossRigRegistry.js';
import { isTier2Elite } from '../render/mascot/celEliteRigs.js';
import { drawEnemyOrBossPuppetBody } from '../render/mascot/celEnemyAndBossBodies.js';
import { isTier1Minion } from '../render/mascot/celMinionRigs.js';
import {
  drawAwakeningBackOverlay,
  drawAwakeningFrontOverlay,
  shouldRenderSealOrbit,
} from '../render/mascot/mascotAwakeningOverlays.js';
import { drawFighterMascotBody } from '../render/mascot/mascotBodiesSpecial.js';
import { drawDefaultFighterAccessory } from '../render/mascot/mascotHandsAndAccessory.js';
import { computeHandRig } from '../render/mascot/mascotHandRigUnarmed.js';
import { drawPlayersLayer } from '../render/mascot/mascotLayer.js';
import { MascotSpringStore } from '../render/mascot/mascotSprings.js';
import {
  TOWN_CUTAWAY_FADE_MS,
  TOWN_CUTAWAY_MIN_ALPHA,
  TownCutawayState,
  clearTownBackdropCache,
  drawWalkableTownBackdrop,
  drawWalkableTownCutawayFacades,
  getTownBackdropCacheSize,
  resolveTownCycleLayer,
} from '../render/town/townBackdropCache.js';
import {
  drawTownNpcRig,
  drawWalkableTownNpcs,
  layoutNpcBarkBubble,
  selectTownNpcBark,
} from '../render/town/townNpcLayer.js';
import { drawTownPropShape } from '../render/town/townPropPainters.js';
import {
  drawWalkableTownProps,
  findNearestInteractableTownProp,
  isTownAlcoveSealRadiating,
} from '../render/town/townPropsLayer.js';

interface RecordedOffscreen {
  width: number;
  height: number;
  getContext: () => CanvasRenderingContext2D;
}

interface MockCtxBundle {
  ctx: CanvasRenderingContext2D;
  saveCount: () => number;
  restoreCount: () => number;
  fillStyles: string[];
  fillTexts: string[];
  gradientCalls: () => number;
}

function createMockCtx(): MockCtxBundle {
  let saves = 0;
  let restores = 0;
  let gradients = 0;
  let currentFill = '#000000';
  let currentStroke = '#000000';
  const fillStyles: string[] = [];
  const fillTexts: string[] = [];

  const mock: Record<string, unknown> = {
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowBlur: 0,
    shadowColor: 'transparent',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    get fillStyle() {
      return currentFill;
    },
    set fillStyle(v: string) {
      currentFill = v;
    },
    get strokeStyle() {
      return currentStroke;
    },
    set strokeStyle(v: string) {
      currentStroke = v;
    },
    save: vi.fn(() => {
      saves += 1;
    }),
    restore: vi.fn(() => {
      restores += 1;
    }),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    resetTransform: vi.fn(),
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(() => {
      fillStyles.push(currentFill);
    }),
    stroke: vi.fn(),
    fillRect: vi.fn(() => {
      fillStyles.push(currentFill);
    }),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn((text: string) => {
      fillTexts.push(text);
    }),
    strokeText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 8 })),
    createLinearGradient: vi.fn(() => {
      gradients += 1;
      return { addColorStop: vi.fn() };
    }),
    createRadialGradient: vi.fn(() => {
      gradients += 1;
      return { addColorStop: vi.fn() };
    }),
  };

  return {
    ctx: mock as unknown as CanvasRenderingContext2D,
    saveCount: () => saves,
    restoreCount: () => restores,
    fillStyles,
    fillTexts,
    gradientCalls: () => gradients,
  };
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Hero',
    fighterId: 'peachy',
    color: '#FF7EA5',
    x: 420,
    y: 520,
    z: 0,
    vx: 60,
    vy: 0,
    facing: 1,
    radius: 26,
    grounded: true,
    dashing: false,
    jumpsRemaining: 2,
    invulnTicks: 0,
    damagePct: 0,
    stocks: 3,
    score: 0,
    lifecycle: 'ALIVE',
    fallProgress: 0,
    koType: null,
    heldItem: null,
    activeWeaponKind: null,
    heldItemAmmo: 0,
    weaponSwinging: false,
    weaponSwingAngle: 0,
    actionState: 'idle',
    actionTick: 0,
    chargeRatio: 0,
    shieldHp: 100,
    shieldBroken: false,
    specialMeter: 0,
    ultimateReady: false,
    hasGravityMod: false,
    isBot: false,
    ...overrides,
  } as PackedPlayer;
}

function makeArena(overrides: Partial<PackedArena> = {}): PackedArena {
  return {
    mapId: 'magma_foundry',
    width: 2400,
    height: 800,
    blastZone: { left: -240, right: 2640, top: -360, bottom: 1120 },
    platforms: [
      {
        id: 'floor',
        x: 0,
        y: 560,
        w: 2400,
        h: 48,
        kind: 'solid',
        oneWay: false,
      },
    ],
    lavaY: null,
    props: [],
    beltPlane: {
      groundY: 560,
      minZ: -95,
      maxZ: 115,
      stageWidth: 2400,
    },
    ...overrides,
  } as PackedArena;
}

function makeEpoch(
  cycle: ConservedEpochState['cycle'] = 'chronicle_1',
  plantedSeals: ConservedEpochState['plantedSeals'] = [],
): ConservedEpochState {
  return {
    ...createInitialEpochState(),
    cycle,
    plantedSeals,
    rewindCount: cycle === 'chronicle_1' ? 0 : 1,
  };
}

function makePveState(overrides: Partial<PackedPveState> = {}): PackedPveState {
  return {
    missionId: 'ch1_crownhold_keep',
    stageStyle: 'belt_scroll',
    epochState: makeEpoch('chronicle_1'),
    ...overrides,
  } as unknown as PackedPveState;
}

function makeSnapshot(overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  return {
    tick: 60,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeRemaining: 60,
    arena: makeArena(),
    players: [makePlayer()],
    entities: [],
    zones: [],
    activeRules: [],
    ...overrides,
  } as ServerSnapshot;
}

describe('M2 Cel Rigs, Challengers, Awakening, M1 Cutscenes & M3 Walkable Towns', () => {
  const createdOffscreens: RecordedOffscreen[] = [];
  const origOffscreen = globalThis.OffscreenCanvas;

  beforeEach(() => {
    createdOffscreens.length = 0;
    globalThis.OffscreenCanvas = class MockOffscreenCanvas {
      width: number;
      height: number;
      private readonly bundle = createMockCtx();
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        createdOffscreens.push(this);
      }
      getContext(): CanvasRenderingContext2D {
        return this.bundle.ctx;
      }
    } as unknown as typeof OffscreenCanvas;
  });

  afterEach(() => {
    clearBossRigCache();
    clearMinionRigCache();
    clearTownBackdropCache();
    clearSecondarySpringPool();
    globalThis.OffscreenCanvas = origOffscreen;
  });

  describe('M2 3-Tier Enemy & Boss Cel Silhouettes (all 31 archetypes)', () => {
    it('classifies and renders all 31 ENEMY_ARCHETYPE_IDS cleanly across tiers and states', () => {
      expect(ENEMY_ARCHETYPE_IDS).toHaveLength(31);
      expect(Object.keys(BOSS_ARCHETYPE_BY_ENEMY)).toHaveLength(14);
      expect(BOSS_SILHOUETTE_ARCHETYPES).toHaveLength(14);

      const tierCounts = { minion: 0, elite: 0, boss: 0 };
      const archetypesSeen = new Set<string>();
      const sharedCtx = createMockCtx();

      for (const kind of ENEMY_ARCHETYPE_IDS) {
        const def = ENEMY_ARCHETYPES[kind];
        const visualRadius = Math.round(22 * def.scale);
        if (isTier1Minion(kind)) tierCounts.minion += 1;
        else if (isTier2Elite(kind)) tierCounts.elite += 1;
        else if (isBespokeBossEnemy(kind)) {
          tierCounts.boss += 1;
          const arch = getBossSilhouetteForEnemy(kind);
          if (arch) archetypesSeen.add(arch);
        }

        const bundle = createMockCtx();
        const role: PackedPlayer['role'] =
          def.visualRig.tier === 'boss_bespoke_rig'
            ? 'boss'
            : def.visualRig.tier === 'elite_asymmetric'
              ? 'elite'
              : 'minion';
        const actor = makePlayer({
          id: `enemy_${kind}`,
          enemyKind: kind,
          role,
          team: 'enemies',
          radius: visualRadius,
          vx: 140,
          actionState: 'smash_charge',
          chargeRatio: 0.85,
          bossPhase: 2,
          bossEnraged: true,
          rigPartMask: 0xffff,
        });

        drawEnemyOrBossPuppetBody(bundle.ctx, actor, kind, visualRadius, 2.4, false, {
          mapId: 'magma_foundry',
          isCycle2: true,
          maxSpriteScale: 2,
        });
        drawEnemyOrBossPuppetBody(sharedCtx.ctx, actor, kind, visualRadius, 2.8, true, {
          mapId: 'clockwork_harbor',
          isCycle2: false,
          maxSpriteScale: 2,
        });

        expect(bundle.saveCount()).toBe(bundle.restoreCount());
        expect(bundle.gradientCalls()).toBe(0);
      }

      expect(tierCounts).toEqual({ minion: 7, elite: 10, boss: 14 });
      expect(archetypesSeen.size).toBe(BOSS_SILHOUETTE_ARCHETYPES.length);
      expect(getMinionRigCacheSize(sharedCtx.ctx)).toBeGreaterThan(0);
      expect(getBossRigCacheSize(sharedCtx.ctx)).toBeGreaterThan(0);
      expect(sharedCtx.saveCount()).toBe(sharedCtx.restoreCount());
    });

    it('supports rigPartMask toggling, cinder_ignis IV-A vs V-B variant, and 3-phase censor_vellum', () => {
      const bundle = createMockCtx();

      const ignis = makePlayer({
        id: 'boss_ignis',
        enemyKind: 'cinder_ignis',
        role: 'boss',
        radius: 44,
        bossPhase: 2,
      });
      const beforeCache = getBossRigCacheSize(bundle.ctx);
      drawBespokeBossRig(bundle.ctx, ignis, 'cinder_ignis', 44, 1.5, false, {
        mapId: 'magma_foundry',
        isCycle2: false,
      });
      const afterIvA = getBossRigCacheSize(bundle.ctx);
      drawBespokeBossRig(bundle.ctx, ignis, 'cinder_ignis', 44, 1.5, false, {
        mapId: 'clockwork_harbor',
        isCycle2: true,
      });
      const afterVb = getBossRigCacheSize(bundle.ctx);
      expect(afterIvA).toBeGreaterThan(beforeCache);
      expect(afterVb).toBeGreaterThan(afterIvA);

      for (const bossPhase of [1, 2, 3] as const) {
        const vellum = makePlayer({
          id: 'boss_vellum',
          enemyKind: 'censor_vellum',
          role: 'boss',
          radius: 48,
          bossPhase,
          hp: bossPhase === 3 ? 120 : 900,
          maxHp: 1000,
          rigPartMask: 0xffff,
        });
        drawBespokeBossRig(bundle.ctx, vellum, 'censor_vellum', 48, 3.1, false, {
          isCycle2: true,
        });
      }

      const maskedBoss = makePlayer({
        id: 'boss_masked',
        enemyKind: 'warden_crag',
        role: 'boss',
        radius: 44,
        rigPartMask: 0,
      });
      drawChapterBossBody(bundle.ctx, 'warden_crag', 44, maskedBoss, 1.0, false);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      clearBossRigCache(bundle.ctx);
      clearMinionRigCache(bundle.ctx);
      expect(getBossRigCacheSize(bundle.ctx)).toBe(0);
      expect(getMinionRigCacheSize(bundle.ctx)).toBe(0);
    });
  });

  describe('10 Fighter Rigs, Sovereign Awakening & INV-4 Seal Dormancy', () => {
    it('renders all 10 FIGHTER_IDS (6 core + 4 challengers) and their default accessories cleanly', () => {
      expect(FIGHTER_IDS).toHaveLength(10);
      expect(CHALLENGER_FIGHTER_IDS).toEqual([
        'aeris_playable',
        'glitch_playable',
        'solenne_playable',
        'vesper_playable',
      ]);

      const arena = makeArena();
      const springs = new MascotSpringStore();
      const players = FIGHTER_IDS.map((fighterId: FighterId, idx) =>
        makePlayer({
          id: `hero_${fighterId}`,
          fighterId,
          x: 200 + idx * 90,
          y: 520,
          awakenedTier: idx % 3 === 0 ? 2 : idx % 3 === 1 ? 1 : 0,
          sealAuraMask: idx === 0 ? 0x3f : 0,
          cutscenePose: idx % 9,
          veilGlitchPct: idx === 7 ? 0.55 : 0,
          actionState: idx >= 6 ? (undefined as unknown as PackedPlayer['actionState']) : 'run',
        }),
      );

      const bundle = createMockCtx();
      drawPlayersLayer(
        bundle.ctx,
        players,
        arena,
        springs,
        1200,
        null,
        undefined,
        resolveMapTheme('magma_foundry'),
        2,
        true,
      );
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      for (const fighterId of FIGHTER_IDS) {
        const b = createMockCtx();
        const hero = makePlayer({ fighterId });
        const rig = computeHandRig(hero, 26, null, 1.2);
        drawFighterMascotBody(b.ctx, hero, 26, false, 1.2, true);
        drawDefaultFighterAccessory(b.ctx, hero, 26, rig, 1.2);
        expect(b.saveCount()).toBe(b.restoreCount());
      }
    });

    it('keeps each unlocked seal on its own orbit and displays every seal with reduced motion', () => {
      const colors = ['#22C55E', '#38BDF8', '#FACC15', '#22D3EE', '#F97316', '#A855F7'];
      for (const [i, color] of colors.entries()) {
        const hero = makePlayer({ awakenedTier: 0, sealAuraMask: 1 << i });
        let seenInFront = false;
        let seenBehind = false;
        for (const time of [0, 1, 2, 3, 4]) {
          const rear = createMockCtx();
          const front = createMockCtx();
          drawAwakeningBackOverlay(rear.ctx, hero, 26, time);
          drawAwakeningFrontOverlay(front.ctx, hero, 26, time);
          expect([...rear.fillStyles, ...front.fillStyles]).toEqual([color]);
          seenBehind ||= rear.fillStyles.length === 1;
          seenInFront ||= front.fillStyles.length === 1;
        }
        expect(seenBehind && seenInFront).toBe(true);
      }

      const staticSash = createMockCtx();
      const allSeals = makePlayer({ awakenedTier: 0, sealAuraMask: 0x3f });
      drawAwakeningBackOverlay(staticSash.ctx, allSeals, 26, 0, true);
      expect(staticSash.fillStyles).toEqual([]);
      drawAwakeningFrontOverlay(staticSash.ctx, allSeals, 26, 0, undefined, true);
      expect(staticSash.fillStyles).toEqual(colors);
    });

    it('projects the ready cuff with its hand and occludes boss phase marks by belt lane', () => {
      const arena = makeArena({
        beltPlane: { groundY: 560, minZ: -95, maxZ: 115, biomeTheme: 'keep' },
      });
      for (const lane of [-60, 60]) {
        const hero = makePlayer({ id: 'hero', x: 422, z: lane, facing: -1, ultimateCharge: 100 });
        const boss = makePlayer({
          id: 'warden',
          x: 421,
          z: -lane,
          enemyKind: 'warden_crag',
          role: 'boss',
          bossPhase: 3,
          bossEnraged: true,
        });
        const { ctx } = createMockCtx();
        const transforms: (string | number)[][] = [];
        const scopes: number[] = [];
        const painted: { color: string; transforms: (string | number)[][] }[] = [];
        ctx.save = () => {
          scopes.push(transforms.length);
        };
        ctx.restore = () => {
          transforms.length = scopes.pop()!;
        };
        ctx.translate = (x, y) => {
          transforms.push(['translate', x, y]);
        };
        ctx.scale = (x, y) => {
          transforms.push(['scale', x, y]);
        };
        ctx.rotate = (angle) => {
          transforms.push(['rotate', angle]);
        };
        ctx.fill = () => {
          if (ctx.fillStyle === '#E3A950' || ctx.fillStyle === '#F4AF54') {
            painted.push({ color: ctx.fillStyle, transforms: transforms.slice() });
          }
        };
        drawPlayersLayer(ctx, [hero, boss], arena, new MascotSpringStore(), 1200);
        expect(painted.map((mark) => mark.color)).toEqual(
          lane > 0 ? ['#F4AF54', '#E3A950'] : ['#E3A950', '#F4AF54'],
        );
        const cuff = painted.find((mark) => mark.color === '#E3A950')!;
        const hand = computeHandRig(hero, 26, null, 1.2).front;
        expect(cuff.transforms).toEqual([
          ['translate', hero.x, hero.y + lane],
          ['scale', 1 + lane * 0.00045, 1 + lane * 0.00045],
          ['scale', -1, 1],
          ['translate', hand.x, hand.y],
          ['rotate', hand.angle],
          ['scale', 26 * 0.21 * hand.scale, 26 * 0.21 * hand.scale],
        ]);
        expect(scopes).toHaveLength(0);
      }
    });

    it('enforces INV-4: 6-Seal orbit renders strictly ONLY when sealAuraMask > 0', () => {
      const dormantHero = makePlayer({
        awakenedTier: 0,
        sealAuraMask: 0,
        cutscenePose: 0,
        veilGlitchPct: 0,
      });
      const undefinedMaskHero = makePlayer({
        awakenedTier: 0,
        cutscenePose: 0,
        veilGlitchPct: 0,
      });
      const awakenedHero = makePlayer({ awakenedTier: 2, sealAuraMask: 0x3f });

      expect(shouldRenderSealOrbit(dormantHero)).toBe(false);
      expect(shouldRenderSealOrbit(undefinedMaskHero)).toBe(false);
      expect(shouldRenderSealOrbit(awakenedHero)).toBe(true);

      const dormantBundle = createMockCtx();
      drawAwakeningBackOverlay(dormantBundle.ctx, dormantHero, 26, 2.0);
      drawAwakeningFrontOverlay(dormantBundle.ctx, dormantHero, 26, 2.0);
      expect(dormantBundle.fillStyles).toHaveLength(0);
      expect(dormantBundle.saveCount()).toBe(0);

      const activeBundle = createMockCtx();
      drawAwakeningBackOverlay(activeBundle.ctx, awakenedHero, 26, 2.0);
      drawAwakeningFrontOverlay(activeBundle.ctx, awakenedHero, 26, 2.0);
      expect(activeBundle.fillStyles.length).toBeGreaterThanOrEqual(6);
      expect(activeBundle.saveCount()).toBe(activeBundle.restoreCount());
    });
  });

  describe('six_bridges Belt-Scroll Biome', () => {
    it('resolves, paints sky, and pre-bakes/clears road chunks for six_bridges', () => {
      const biome = resolveBeltBiome('citadel', 'six_bridges');
      expect(biome.variant).toBe('six_bridges');

      const bundle = createMockCtx();
      paintStationarySkyVista(bundle.ctx, 1280, 360, biome);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      // six_bridges dispatches by b.variant before b.id (bespoke sky-bridge vista, distinct from citadel)
      const sixBridgeWall = createMockCtx();
      const citadelWall = createMockCtx();
      paintBeltBiomeMidWall(sixBridgeWall.ctx, biome, 0);
      paintBeltBiomeMidWall(citadelWall.ctx, resolveBeltBiome('citadel', 'citadel'), 0);
      expect(sixBridgeWall.saveCount()).toBe(sixBridgeWall.restoreCount());
      expect(sixBridgeWall.fillStyles).not.toEqual(citadelWall.fillStyles);

      // Sky vista cache uses coarse buckets + LRU so smooth cutscene zoom/pan avoids reallocation thrashing
      const beforeSky = createdOffscreens.length;
      const s1 = getOrBakeBeltSkyVista(bundle.ctx, biome, 1280, 310, 2);
      const s2 = getOrBakeBeltSkyVista(bundle.ctx, biome, 1280, 342, 2);
      const s3 = getOrBakeBeltSkyVista(bundle.ctx, biome, 1280, 380, 2);
      expect(s1).not.toBeNull();
      expect(s2).toBe(s1);
      expect(s3).toBe(s1);
      expect(createdOffscreens.length - beforeSky).toBe(1);
      const sTall = getOrBakeBeltSkyVista(bundle.ctx, biome, 1280, 460, 2);
      expect(sTall).not.toBe(s1);
      // Returning back down to 310 hits LRU without rebaking
      expect(getOrBakeBeltSkyVista(bundle.ctx, biome, 1280, 310, 2)).toBe(s1);
      expect(createdOffscreens.length - beforeSky).toBe(2);
      clearBeltSkyVistaCache(bundle.ctx);

      const arena = makeArena({
        mapId: 'sky_citadel',
        beltPlane: {
          groundY: 560,
          minZ: -95,
          maxZ: 115,
          biomeTheme: 'six_bridges',
        },
      });
      const profile = resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'high');
      drawBeltScrollRoad(
        bundle.ctx,
        arena,
        resolveMapTheme('sky_citadel'),
        1600,
        { left: 0, right: 1280, top: 0, bottom: 720 },
        1,
        profile,
      );
      expect(bundle.saveCount()).toBe(bundle.restoreCount());
      clearBeltScrollRoadCache(bundle.ctx);
    });
  });

  describe('M1 Live 60fps Canvas Cutscenes', () => {
    it('interpolates pan, zoom, focusActor, splitFrame, shake, letterbox, and reset smoothly', () => {
      const camera = new ArenaCamera();
      camera.resize(1280, 720);
      const ctrl = new StageCutsceneCameraController();
      const ch1Scripts = getStageBeatScriptsForMission('ch1_crownhold_keep', 'chronicle_1');
      expect(ch1Scripts.length).toBeGreaterThan(0);
      const firstScript = ch1Scripts[0]!;

      const snap = makeSnapshot({
        players: [
          makePlayer({ id: 'hero_1', fighterId: 'peachy', x: 380, y: 520 }),
          makePlayer({ id: 'boss_1', enemyKind: 'warden_crag', role: 'boss', x: 920, y: 500 }),
        ],
        pveState: makePveState({
          missionId: 'ch1_crownhold_keep',
          epochState: makeEpoch('chronicle_1'),
          activeCutscene: {
            scriptId: firstScript.id,
            elapsedTicks: 24,
            skippable: true,
            mode: firstScript.mode,
          },
        }),
      });

      const initialZoom = camera.camZoom;
      for (let f = 0; f < 16; f++) {
        ctrl.stepAndApply(camera, snap, 1 / 60);
      }
      expect(ctrl.state.active).toBe(true);
      expect(ctrl.state.smoothTicks).toBeGreaterThan(24);
      // Cutscene zoom never mutates persistent camera.camZoom (prevents frame-to-frame compounding)
      expect(camera.camZoom).toBe(initialZoom);

      const bundle = createMockCtx();
      ctrl.state.letterboxRatio = 0.1;
      ctrl.state.splitFrameAlpha = 0.85;
      ctrl.state.splitPrimaryId = 'hero_1';
      ctrl.state.splitSecondaryId = 'boss_1';
      ctrl.drawScreenChrome(bundle.ctx, camera, snap, 1200, 'zh-CN');
      // React CutsceneSkipOverlay owns skip controls (zero duplicate Canvas skip text)
      expect(bundle.fillTexts.some((t) => t.includes('跳过') || t.includes('SKIP'))).toBe(false);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      ctrl.stepAndApply(camera, makeSnapshot(), 0.05);
      expect(ctrl.state.active).toBe(false);
    });

    it('renders bilingual comic speech balloons with all 4 styles and AABB repulsion', () => {
      const customScript: StageBeatScript = {
        id: 'test_balloon_script',
        trigger: 'stage_enter',
        mode: 'micro_cutscene',
        totalTicks: 120,
        skippable: true,
        cues: [
          {
            atTick: 0,
            balloon: {
              speakerActorId: 'hero_1',
              style: 'hero',
              holdTicks: 90,
              line: {
                speaker: 'Peachy',
                speakerZh: '小桃',
                portraitId: 'hero_peachy',
                text: 'Hold the gate!',
                textZh: '守住城门！',
              },
            },
          },
          {
            atTick: 0,
            balloon: {
              speakerActorId: 'hero_1',
              style: 'boss',
              holdTicks: 90,
              line: {
                speaker: 'Warden',
                speakerZh: '铁壁守卫',
                portraitId: 'boss_crag',
                text: 'None pass!',
                textZh: '休想通过！',
              },
            },
          },
          {
            atTick: 0,
            balloon: {
              speakerActorId: 'referee',
              style: 'referee',
              holdTicks: 90,
              line: {
                speaker: 'Paw',
                speakerZh: '猴爪',
                portraitId: 'referee_paw',
                text: 'Rule noted.',
                textZh: '规则生效。',
              },
            },
          },
          {
            atTick: 0,
            balloon: {
              speakerActorId: 'hero_1',
              style: 'awakening_shout',
              holdTicks: 90,
              line: {
                speaker: 'Peachy',
                speakerZh: '小桃',
                portraitId: 'hero_peachy',
                text: 'UNSEAL!',
                textZh: '解封！',
              },
            },
          },
        ],
      };

      const enBalloons = collectActiveCutsceneBalloons(customScript, 30, 'en');
      const zhBalloons = collectActiveCutsceneBalloons(customScript, 30, 'zh-CN');
      expect(enBalloons).toHaveLength(4);
      expect(enBalloons[0]!.fullText).toBe('Hold the gate!');
      expect(zhBalloons[0]!.fullText).toBe('守住城门！');

      expect(resolveCutsceneBalloonLocale('zh-CN')).toBe('zh-CN');
      expect(resolveCutsceneBalloonLocale('en')).toBe('en');

      const realScript = ALL_STAGE_BEAT_SCRIPTS.find((s) =>
        s.cues.some((c) => c.balloon !== undefined),
      )!;
      const cueWithBalloon = realScript.cues.find((c) => c.balloon !== undefined)!;
      const camera = new ArenaCamera();
      camera.resize(1280, 720);
      const snap = makeSnapshot({
        pveState: makePveState({
          missionId: 'ch1_crownhold_keep',
          epochState: makeEpoch('chronicle_1'),
          activeCutscene: {
            scriptId: realScript.id,
            elapsedTicks: cueWithBalloon.atTick + 10,
            skippable: true,
            mode: realScript.mode,
          },
        }),
      });
      const bundle = createMockCtx();
      const count = drawCutsceneSpeechBalloons(
        bundle.ctx,
        camera,
        snap,
        cueWithBalloon.atTick + 10,
        'en',
      );
      expect(count).toBeGreaterThan(0);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());
    });

    it('renders all 8 STAGE_TRANSFORM_KINDS plus ambient veilGlitchPct cleanly', () => {
      expect(STAGE_TRANSFORM_KINDS).toHaveLength(8);
      const bundle = createMockCtx();
      for (const kind of STAGE_TRANSFORM_KINDS) {
        drawStageTransformVfx(bundle.ctx, kind, 0.55, 640, 1280, 720, 1500);
      }
      drawAmbientVeilGlitch(bundle.ctx, 1280, 720, 0.75, 1500);

      const camera = new ArenaCamera();
      camera.resize(1280, 720);
      const snap = makeSnapshot({
        players: [makePlayer({ veilGlitchPct: 0.6 })],
      });
      drawActiveCutsceneTransforms(bundle.ctx, camera, snap, 15, 1500);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());
      expect(bundle.gradientCalls()).toBe(0);
      // Zero legacy debug neon orange/teal or cyan/rose scanline fills in rift/ambient glitch overlays
      const seamBundle = createMockCtx();
      drawStageTransformVfx(seamBundle.ctx, 'worldline_seam_glitch', 0.5, 640, 1280, 720, 1500);
      drawAmbientVeilGlitch(seamBundle.ctx, 1280, 720, 0.8, 1500);
      expect(seamBundle.fillStyles).not.toContain('#EA580C');
      expect(seamBundle.fillStyles).not.toContain('#14B8A6');
      expect(seamBundle.fillStyles).not.toContain('#22D3EE');
      expect(seamBundle.fillStyles).not.toContain('#F43F5E');
    });

    it('welds the three iron joints on the authored courtyard gatehouse in both chronicles', () => {
      const arena = makeArena({
        mapId: 'crownhold_keep',
        blastZone: { left: -320, right: 9000, top: -1020, bottom: 920 },
        beltPlane: { groundY: 220, minZ: -140, maxZ: 140, biomeTheme: 'keep' },
      });
      const view = { left: -320, right: 9000, top: -360, bottom: 800 };
      const wallTop = drawBeltWorldMidWall(
        createMockCtx().ctx,
        arena,
        resolveMapTheme(arena.mapId),
        view,
      )!;
      expect(wallTop).toBe(-112);
      for (const [scriptId, start, duration, gate] of [
        ['beat_ch1_c1_gate_weld', 0, 90, 8731],
        ['beat_ch1_c2_forged_writ_tear', 30, 70, 539],
      ] as const) {
        const frame = makeSnapshot({
          arena,
          pveState: makePveState({
            activeCutscene: {
              scriptId,
              elapsedTicks: start + 30,
              mode: 'micro_cutscene',
              skippable: true,
            },
          }),
        });
        const sample = (p: number, reduced = false) => {
          const { ctx } = createMockCtx();
          drawActiveCourtyardWeld(ctx, frame, view, wallTop, start + p * duration, 1500, reduced);
          const hot = vi.mocked(ctx.ellipse).mock.calls;
          return { ctx, hot };
        };
        expect(sample(0.25).hot).toHaveLength(0);
        for (const [p, jointY] of [
          [0.43, 113],
          [0.65, 139],
          [0.89, 168],
        ] as const) {
          const { ctx, hot } = sample(p);
          expect(vi.mocked(ctx.translate).mock.calls[0]![0]).toBeCloseTo(gate + 539 / 1024);
          expect(vi.mocked(ctx.translate).mock.calls[0]![1]).toBe(wallTop);
          expect(hot).toHaveLength(1);
          expect(Math.abs(hot[0]![0])).toBeLessThan(7);
          expect(Math.abs(hot[0]![1] - jointY)).toBeLessThan(7);
        }
        expect(sample(1).hot).toHaveLength(0);
        const quiet = sample(0.43, true);
        expect(quiet.hot).toHaveLength(0);
        expect(quiet.ctx.stroke).toHaveBeenCalled();
        const ctx = createMockCtx().ctx;
        expect(
          drawActiveCourtyardWeld(
            ctx,
            frame,
            { ...view, left: 7200, right: 8250 },
            wallTop,
            undefined,
            1500,
            false,
          ),
        ).toBe(false);
        expect(ctx.translate).not.toHaveBeenCalled();
        expect(
          drawActiveCourtyardWeld(ctx, frame, view, wallTop, start + duration + 1, 1500, false),
        ).toBe(false);
        expect(
          drawActiveCourtyardWeld(
            ctx,
            { ...frame, pveState: makePveState() },
            view,
            wallTop,
            undefined,
            1500,
            false,
          ),
        ).toBe(false);
        expect(drawActiveCourtyardWeld(ctx, frame, view, wallTop, undefined, 1500, false)).toBe(
          true,
        );
      }
      const empty = createMockCtx();
      drawStageTransformVfx(empty.ctx, 'keep_gate_weld', 0.43, 640, 1280, 720, 1500);
      expect(empty.ctx.stroke).not.toHaveBeenCalled();
    });

    it('strikes the projected edge of the intact bridge and releases the chips after the cut begins', () => {
      const camera = new ArenaCamera();
      camera.resize(1280, 720);
      camera.camWorldX = 8550;
      camera.camWorldY = 120;
      camera.activeScale = 1.25;
      const span = {
        ...makeArena().platforms[0]!,
        id: 'belt_elev_z4_0',
        x: 8420,
        y: 74,
        w: 240,
        h: 20,
      };
      const snap = makeSnapshot({
        arena: makeArena({
          platforms: [{ ...span, id: 'near', styleTag: 'catwalk', x: 8648, state: 'broken' }, span],
        }),
        pveState: makePveState({
          missionId: 'ch3_sky_citadel',
          activeCutscene: {
            scriptId: 'beat_ch4_c1_bridge_sever',
            elapsedTicks: 9,
            skippable: true,
            mode: 'micro_cutscene',
          },
        }),
      });
      const frame = (tick: number) => {
        const { ctx } = createMockCtx();
        expect(drawActiveCutsceneTransforms(ctx, camera, snap, tick, 1000)).toBe(1);
        return vi.mocked(ctx.translate).mock.calls;
      };
      expect(frame(0)).toHaveLength(0);
      const firstChip = frame(9);
      expect(firstChip).toHaveLength(1);
      const edge = camera.worldToScreen(span.x + span.w / 2, span.y - span.h / 2, {
        left: 0,
        top: 0,
      });
      expect(Math.abs(firstChip[0]![0] - edge.x)).toBeLessThan(10);
      expect(Math.abs(firstChip[0]![1] - edge.y)).toBeLessThan(15);
      const falling = frame(60);
      expect(falling.length).toBeGreaterThan(1);
      expect(falling[0]![1]).toBeGreaterThan(edge.y + 100);
      camera.camWorldX += 80;
      camera.camWorldY -= 32;
      const panned = frame(60);
      expect(panned[0]![0] - falling[0]![0]).toBeCloseTo(-100);
      expect(panned[0]![1] - falling[0]![1]).toBeCloseTo(40);
    });
  });

  describe('M3 Walkable 2.5D Sanctuary Towns & INV-4 Secret Alcove Dormancy', () => {
    it('renders all 6 towns x 3 cycle moods, caches OffscreenCanvas backdrops, and smoothly fades cutaways over 180ms', () => {
      expect(EXPANDED_PVE_TOWN_IDS).toHaveLength(6);
      expect(TOWN_CYCLE_LAYERS).toEqual(['cycle1_veiled', 'cycle2_crisis', 'act5_convergence']);

      expect(resolveTownCycleLayer(makeEpoch('chronicle_1'))).toBe('cycle1_veiled');
      expect(resolveTownCycleLayer(makeEpoch('chronicle_2'))).toBe('cycle2_crisis');
      expect(resolveTownCycleLayer(makeEpoch('convergence_act5'))).toBe('act5_convergence');

      const bundle = createMockCtx();
      const cutaways = new TownCutawayState();

      for (const townId of EXPANDED_PVE_TOWN_IDS) {
        const town = getWalkableTownStage(townId)!;
        expect(town).toBeDefined();
        for (const layer of TOWN_CYCLE_LAYERS) {
          drawWalkableTownBackdrop(
            bundle.ctx,
            town,
            layer,
            { left: 0, right: 1280, top: 0, bottom: 720 },
            2,
          );
          drawWalkableTownCutawayFacades(bundle.ctx, town, cutaways, {
            left: 0,
            right: 1280,
            top: 0,
            bottom: 720,
          });
        }
      }
      expect(getTownBackdropCacheSize(bundle.ctx)).toBeGreaterThan(0);
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      const oakhaven = getWalkableTownStage('town_oakhaven')!;
      const zone = oakhaven.cutaways[0]!;
      expect(cutaways.getAlpha(zone.id)).toBe(1);
      const insidePlayer = makePlayer({ x: zone.x + zone.width * 0.5, y: zone.y + 10, z: 0 });
      cutaways.step(oakhaven, insidePlayer, 0.05);
      const midAlpha = cutaways.getAlpha(zone.id);
      expect(midAlpha).toBeLessThan(1);
      expect(midAlpha).toBeGreaterThan(TOWN_CUTAWAY_MIN_ALPHA);
      for (let i = 0; i < 6; i++) {
        cutaways.step(oakhaven, insidePlayer, TOWN_CUTAWAY_FADE_MS / 1000 / 4);
      }
      expect(cutaways.getAlpha(zone.id)).toBeCloseTo(TOWN_CUTAWAY_MIN_ALPHA, 4);

      const outsidePlayer = makePlayer({ x: 50, y: oakhaven.groundY, z: 0 });
      for (let i = 0; i < 8; i++) {
        cutaways.step(oakhaven, outsidePlayer, 0.05);
      }
      expect(cutaways.getAlpha(zone.id)).toBeCloseTo(1, 4);

      clearTownBackdropCache(bundle.ctx);
      expect(getTownBackdropCacheSize(bundle.ctx)).toBe(0);
    });

    it('renders all 11 town prop kinds, proximity prompts, all 12 NPCs, and enforces INV-4 dormant secret_alcove', () => {
      expect(TOWN_INTERACTIVE_PROP_KINDS).toHaveLength(11);
      expect(ALL_TOWN_NPC_IDS).toHaveLength(12);

      expect(isTownAlcoveSealRadiating('cycle1_veiled')).toBe(false);
      expect(isTownAlcoveSealRadiating('cycle2_crisis')).toBe(false);
      expect(isTownAlcoveSealRadiating('act5_convergence')).toBe(true);

      const beamColors = new Set([
        '#22C55E',
        '#38BDF8',
        '#FACC15',
        '#22D3EE',
        '#F97316',
        '#A855F7',
      ]);

      for (const dormantLayer of ['cycle1_veiled', 'cycle2_crisis'] as const) {
        const b = createMockCtx();
        drawTownPropShape(b.ctx, 'secret_alcove', 2.0, dormantLayer, 6);
        expect(b.fillStyles.some((col) => beamColors.has(col))).toBe(false);
      }
      const act5Bundle = createMockCtx();
      drawTownPropShape(act5Bundle.ctx, 'secret_alcove', 2.0, 'act5_convergence', 6);
      expect(act5Bundle.fillStyles.some((col) => beamColors.has(col))).toBe(true);

      const propBundle = createMockCtx();
      for (const kind of TOWN_INTERACTIVE_PROP_KINDS) {
        drawTownPropShape(propBundle.ctx, kind, 1.5, 'cycle2_crisis', 3);
      }
      expect(propBundle.saveCount()).toBe(propBundle.restoreCount());

      const oakhaven = getWalkableTownStage('town_oakhaven')!;
      const firstProp = oakhaven.props[0]!;
      const heroNearProp = makePlayer({ x: firstProp.x + 8, y: oakhaven.groundY, z: firstProp.z });
      const nearest = findNearestInteractableTownProp(oakhaven, 'cycle1_veiled', heroNearProp);
      expect(nearest?.propId).toBe(firstProp.propId);
      const focused = drawWalkableTownProps(
        propBundle.ctx,
        oakhaven,
        'cycle1_veiled',
        makeEpoch('chronicle_1'),
        heroNearProp,
        undefined,
        1500,
        'zh-CN',
      );
      expect(focused?.propId).toBe(firstProp.propId);
      expect(propBundle.fillTexts.some((t) => t.includes('[E]'))).toBe(true);

      const npcBundle = createMockCtx();
      for (const npcId of ALL_TOWN_NPC_IDS) {
        drawTownNpcRig(npcBundle.ctx, npcId, 300, 560, 1, 2.0);
      }
      const npcSchedule = oakhaven.npcSchedules[0]!;
      expect(selectTownNpcBark(npcSchedule, 'cycle1_veiled', 'en')).toBe(
        npcSchedule.ambientBarkCycle1,
      );
      expect(selectTownNpcBark(npcSchedule, 'cycle2_crisis', 'zh-CN')).toBe(
        npcSchedule.ambientBarkCycle2Zh,
      );
      const renderedNpcs = drawWalkableTownNpcs(
        npcBundle.ctx,
        oakhaven,
        'cycle2_crisis',
        heroNearProp,
        undefined,
        2400,
        'en',
      );
      expect(renderedNpcs).toBe(oakhaven.npcSchedules.length);
      expect(npcBundle.saveCount()).toBe(npcBundle.restoreCount());
    });
  });

  describe('CanvasArenaRenderer Full Integration & VRAM Disposal', () => {
    it('renders walkable_town + active cutscene frames with balanced save/restore and releases all OffscreenCanvas caches on quality clear', () => {
      const bundle = createMockCtx();
      const canvas = {
        clientWidth: 1280,
        clientHeight: 720,
        width: 1280,
        height: 720,
        getContext: () => bundle.ctx,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      } as unknown as HTMLCanvasElement;

      const renderer = new CanvasArenaRenderer(canvas);
      const firstScript = ALL_STAGE_BEAT_SCRIPTS[0]!;
      const townFrame = makeSnapshot({
        players: [
          makePlayer({
            id: 'hero_1',
            fighterId: 'vesper_playable',
            x: 460,
            y: 560,
            awakenedTier: 2,
            sealAuraMask: 0x3f,
          }),
          makePlayer({
            id: 'boss_1',
            enemyKind: 'censor_vellum',
            role: 'boss',
            x: 760,
            y: 540,
            bossPhase: 2,
          }),
        ],
        pveState: makePveState({
          missionId: 'ch1_crownhold_keep',
          stageStyle: 'walkable_town',
          currentTownId: 'town_oakhaven',
          epochState: makeEpoch('convergence_act5', ['seal_crownlands_quarantine']),
          activeCutscene: {
            scriptId: firstScript.id,
            elapsedTicks: 15,
            skippable: true,
            mode: firstScript.mode,
          },
        }),
      });

      renderer.render(townFrame, 1000, 1 / 60, 'hero_1');
      expect(bundle.saveCount()).toBe(bundle.restoreCount());
      expect(createdOffscreens.length).toBeGreaterThan(0);

      clearArenaQualityCaches(bundle.ctx);
      expect(getBossRigCacheSize(bundle.ctx)).toBe(0);
      expect(getMinionRigCacheSize(bundle.ctx)).toBe(0);
      expect(getTownBackdropCacheSize(bundle.ctx)).toBe(0);
      // Every baked quality-cache OffscreenCanvas surface must be zero-sized after clearArenaQualityCaches
      for (const surface of createdOffscreens) {
        expect(surface.width).toBe(0);
        expect(surface.height).toBe(0);
      }

      renderer.dispose();
    });

    it('sizes NPC, cutscene, and legacy world speech bubbles >= measured text width + padding and suppresses legacy bubbles during activeCutscene', () => {
      const bundle = createMockCtx();
      const longEn =
        'Six realms hold these bridges together! Keep pushing forward across the span!';
      const longZh = '六界星桥由众人同心撑起，绝不让伪造的空白敕令覆盖任何一座家园！';

      // 1) NPC ambient bark bubble wraps cleanly within 320px with >= 32px horizontal padding
      const npcEn = layoutNpcBarkBubble(bundle.ctx, longEn);
      expect(bundle.ctx.font).toBe(CANVAS_FONT_BADGE);
      expect(npcEn.line2).not.toBeNull();
      expect(npcEn.boxW).toBeLessThanOrEqual(320);
      expect(npcEn.boxW).toBeGreaterThanOrEqual(npcEn.maxLineWidth + 32);

      const npcZh = layoutNpcBarkBubble(bundle.ctx, longZh);
      expect(npcZh.boxW).toBeLessThanOrEqual(320);
      expect(npcZh.boxW).toBeGreaterThanOrEqual(npcZh.maxLineWidth + 32);

      // 2) Cutscene speech balloon sets font before measuring and guarantees >= 28px padding (36px)
      const cutEn = layoutCutsceneBalloonBox(bundle.ctx, longEn, 'Warden Crag', 1280);
      expect(bundle.ctx.font).toBe(CANVAS_FONT_NAMEPLATE);
      expect(cutEn.boxW).toBeGreaterThanOrEqual(
        cutEn.maxLineWidth + CUTSCENE_BALLOON_HORIZONTAL_PAD,
      );
      expect(CUTSCENE_BALLOON_HORIZONTAL_PAD).toBeGreaterThanOrEqual(28);
      expect(`${cutEn.line1} ${cutEn.line2 ?? ''}`).toContain('together!');

      // 3) Legacy world speech bubble wraps cleanly within 320px with >= 32px padding
      const worldLayout = layoutWorldSpeechBubble(bundle.ctx, longEn);
      expect(worldLayout.line2).not.toBeNull();
      expect(worldLayout.boxW).toBeLessThanOrEqual(320);
      expect(worldLayout.boxW).toBeGreaterThanOrEqual(worldLayout.maxLineWidth + 32);

      const pool = new SpeechBubblePool();
      pool.push({ text: longEn, x: 400, y: 300, tone: 'boss' }, 'en');
      pool.draw(bundle.ctx, { left: 0, right: 1280, top: 0, bottom: 720 });
      expect(bundle.saveCount()).toBe(bundle.restoreCount());

      // 4) Legacy world speech bubbles are suppressed & cleared during activeCutscene (and after Skip)
      const renderBundle = createMockCtx();
      const canvas = {
        clientWidth: 1280,
        clientHeight: 720,
        width: 1280,
        height: 720,
        getContext: () => renderBundle.ctx,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      } as unknown as HTMLCanvasElement;
      const renderer = new CanvasArenaRenderer(canvas);
      const firstScript = ALL_STAGE_BEAT_SCRIPTS[0]!;
      const legacyText = 'LEGACY_DUPLICATE_CUTSCENE_ECHO';
      renderer.ingestSensoryEvents([
        {
          kind: 'speech_bubble',
          text: legacyText,
          x: 420,
          y: 480,
          tone: 'boss',
        } as unknown as Parameters<CanvasArenaRenderer['ingestSensoryEvents']>[0][number],
      ]);

      const cutsceneFrame = makeSnapshot({
        pveState: makePveState({
          missionId: 'ch1_crownhold_keep',
          activeCutscene: {
            scriptId: firstScript.id,
            elapsedTicks: 10,
            skippable: true,
            mode: firstScript.mode,
          },
        }),
      });
      renderer.render(cutsceneFrame, 1000, 1 / 60, 'p1');
      expect(renderBundle.fillTexts.some((t) => t.includes(legacyText))).toBe(false);

      // Next frame immediately after Skip (activeCutscene undefined) must have ZERO lingering legacy bubble
      const afterSkipCount = renderBundle.fillTexts.length;
      renderer.render(makeSnapshot(), 1016, 1 / 60, 'p1');
      expect(renderBundle.fillTexts.slice(afterSkipCount).some((t) => t.includes(legacyText))).toBe(
        false,
      );

      // 5) Town backdrop covers x < 0 seamlessly with zero left-edge seam
      const seamBundle = createMockCtx();
      const oakhaven = getWalkableTownStage('town_oakhaven')!;
      drawWalkableTownBackdrop(
        seamBundle.ctx,
        oakhaven,
        'act5_convergence',
        { left: -240, right: 1040, top: 0, bottom: 720 },
        2,
      );
      const drawImageXs = (
        seamBundle.ctx.drawImage as unknown as ReturnType<typeof vi.fn>
      ).mock.calls.map((c: unknown[]) => c[1] as number);
      expect(drawImageXs.some((x: number) => x < 0)).toBe(true);

      renderer.dispose();
    });

    it('keeps sky vista 1:1 vertical aspect on 128px bucket crossings and softens mobile rift amplitude', () => {
      // 1) Sky vista 9-arg bottom crop preserves 1:1 vertical scale across 256 -> 257 height bucket crossing
      const skyBundle = createMockCtx();
      const skyDrawSpy = skyBundle.ctx.drawImage as unknown as ReturnType<typeof vi.fn>;
      const cam = new ArenaCamera();
      cam.resize(844, 390);
      cam.activeCenterY = 195;
      cam.activeScale = 1;
      const arena = makeArena({
        mapId: 'sky_citadel',
        beltPlane: { groundY: 560, minZ: -95, maxZ: 115, biomeTheme: 'six_bridges' },
      });
      const theme = resolveMapTheme('sky_citadel');
      // Place wallBaseY at 233 -> skyH = 257, which crosses into hKey = 384 bucket
      cam.camWorldY = 560 - 95 - 12 - (233 - 195);
      drawBeltPanoramaBackdrop(skyBundle.ctx, cam, arena, theme, arena.beltPlane!, 2);
      expect(skyDrawSpy).toHaveBeenCalledTimes(1);
      const callArgs = skyDrawSpy.mock.calls[0]!;
      expect(callArgs).toHaveLength(9);
      const [, sx, sy, sw, sh, dx, dy, dw, dh] = callArgs as [
        unknown,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      expect(sx).toBe(0);
      expect(dx).toBe(0);
      expect(dy).toBe(0);
      expect(dh).toBe(257);
      // Surface height for hKey=384 @ dpr=2 is 768 -> bottom 257 logical px = 514 src px, sy = 254
      expect(sw).toBeGreaterThan(0);
      expect(sy).toBeCloseTo(768 - 514, 1);
      expect(sh).toBeCloseTo(514, 1);
      expect(dw).toBeGreaterThanOrEqual(844);
      clearBeltSkyVistaCache(skyBundle.ctx);

      // 2) Cel worldline seam rift keeps parchment fill alpha <= 0.55 and scales compact/mobile vertical amplitude down ~40%
      const measureRift = (w: number, h: number) => {
        const b = createMockCtx();
        const fillAlphas: number[] = [];
        const ys: number[] = [];
        const ctxRec = b.ctx as unknown as Record<string, unknown>;
        ctxRec.fill = vi.fn(() => {
          fillAlphas.push(b.ctx.globalAlpha);
        });
        ctxRec.lineTo = vi.fn((_x: number, y: number) => {
          ys.push(y);
        });
        drawStageTransformVfx(b.ctx, 'worldline_seam_glitch', 0.5, w * 0.5, w, h, 1500);
        expect(b.saveCount()).toBe(b.restoreCount());
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        return { firstFillAlpha: fillAlphas[0] ?? 1, verticalSpan: maxY - minY };
      };
      const desktopRift = measureRift(1280, 720);
      const mobileRift = measureRift(844, 390);
      expect(desktopRift.firstFillAlpha).toBeLessThanOrEqual(0.55);
      expect(mobileRift.firstFillAlpha).toBeLessThanOrEqual(0.55);
      expect(mobileRift.verticalSpan).toBeLessThanOrEqual(desktopRift.verticalSpan * 0.68);
    });
  });
});
