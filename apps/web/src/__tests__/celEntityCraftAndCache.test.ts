import { PVE_ARMORY_WEAPON_IDS } from '@monkeys-law/shared';
import type {
  CompanionId,
  MapPickupKind,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
  PlatformMaterial,
  PveLootKind,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveMapTheme } from '../render/arenaTheme.js';
import {
  clearAllEntitySpriteCaches,
  quantizeEntityRasterScale,
} from '../render/celSpriteCacheUtils.js';
import { computeWeaponHandRig } from '../render/mascot/mascotHandRigWeapons.js';
import { drawHeroCompanion } from '../render/mascot/pveCompanionDraw.js';
import { drawPveLootEntity } from '../render/mascot/pveLootDraw.js';
import { getPveLootSpriteCacheSize } from '../render/mascot/pveLootSpriteCache.js';
import { drawPropsLayer } from '../render/props/destructiblePropDraw.js';
import { drawPlatformsLayer } from '../render/props/platformDraw.js';
import {
  getDynamicPlatformCacheSize,
  getStaticPlatformCacheSize,
} from '../render/props/platformSpriteCache.js';
import { getPropSpriteCacheSize } from '../render/props/propSpriteCache.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import {
  STAR_ORB_PALETTE_LUT,
  sampleStarOrbPalette,
} from '../render/weapons/throwableAndConsumableWeapons.js';
import { drawEquippedArmoryWeapon, resolveArmoryArt } from '../render/weapons/armoryWeaponDraw.js';
import { getWeaponSpriteCacheSize } from '../render/weapons/weaponSpriteCache.js';
import { drawHeldWeaponVector, drawStageItemIcon } from '../render/weapons/weaponVectorDraw.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

function createRichMockCtx(scale = 2) {
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    lineDashOffset: 0,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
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
    setLineDash: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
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

const ALL_WEAPONS: readonly MapPickupKind[] = [
  'hammer',
  'bomb',
  'peach_heal',
  'star_orb',
  'slime_blaster',
  'spring_mine',
  'katana',
  'greatsword',
  'railgun',
  'frost_staff',
  'boomerang',
  'lightning_rod',
  'ult_core',
];

const ALL_PVE_LOOT: readonly PveLootKind[] = [
  'gold_coin',
  'gold_sack',
  'food_drumstick',
  'food_roast_feast',
  'potion_heal',
  'titan_tonic',
  'food_apple',
  'companion_egg',
  'armory_weapon',
];

const ALL_COMPANIONS: readonly CompanionId[] = [
  'pippin_jay',
  'iron_badger',
  'fang_moth',
  'glint_fox',
  'spark_owl',
  'frost_lynx',
  'truffle_pup',
  'golden_paw',
];

function makeTestPlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return makePlayer({
    id: 'p1',
    name: 'Hero',
    fighterId: 'bramble',
    team: 'heroes',
    role: 'hero',
    ...overrides,
  });
}

describe('cel-vector entity craft, HiDPI sprite caching & VRAM release', () => {
  afterEach(() => {
    clearAllEntitySpriteCaches();
    TrackingOffscreenCanvas.instances = [];
    vi.unstubAllGlobals();
  });

  it('quantizes entity raster scale cleanly into 1 / 1.5 / 2 buckets', () => {
    expect(quantizeEntityRasterScale(0.9, 100, 100, 2)).toBe(1);
    expect(quantizeEntityRasterScale(1.4, 100, 100, 2)).toBe(1.5);
    expect(quantizeEntityRasterScale(2.5, 100, 100, 2)).toBe(2);
    expect(quantizeEntityRasterScale(2.5, 100, 100, 1.5)).toBe(1.5);
    expect(quantizeEntityRasterScale(2.5, 1800, 900, 2)).toBe(1);
  });

  it('renders and caches all 13 weapons (icon + held) with zero-alloc star_orb LUT', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;

    expect(STAR_ORB_PALETTE_LUT).toHaveLength(32);
    expect(sampleStarOrbPalette(1.23)).toMatch(/^#[0-9A-F]{6}$/);

    // Frame 1 bakes all 13 icon + 13 held sprites = 26 cached surfaces
    for (const kind of ALL_WEAPONS) {
      drawStageItemIcon(typedCtx, kind, 20, 1.5);
      drawHeldWeaponVector(typedCtx, kind, 24, 0.25, true, 0.8, 1.5);
    }
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(ALL_WEAPONS.length * 2);
    const surfaceCountAfterFrame1 = TrackingOffscreenCanvas.instances.length;
    expect(surfaceCountAfterFrame1).toBe(ALL_WEAPONS.length * 2);

    // Frame 2 hits cache cleanly (zero new OffscreenCanvas allocations)
    ctx.drawImage.mockClear();
    for (const kind of ALL_WEAPONS) {
      drawStageItemIcon(typedCtx, kind, 20, 2.0);
      drawHeldWeaponVector(typedCtx, kind, 24, -0.2, false, 0, 2.0);
    }
    expect(TrackingOffscreenCanvas.instances.length).toBe(surfaceCountAfterFrame1);
    expect(ctx.drawImage).toHaveBeenCalledTimes(ALL_WEAPONS.length * 2);

    // Aggregate clear releases VRAM (width=0, height=0)
    clearAllEntitySpriteCaches(typedCtx);
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(0);
    expect(TrackingOffscreenCanvas.instances.every((s) => s.width === 0 && s.height === 0)).toBe(
      true,
    );
  });

  it('carries the same curved pickup blade through a throw and rotates it once per snapshot', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx();
    const stage = ctx as unknown as CanvasRenderingContext2D;
    const projectile: PackedEntity = {
      id: 'eng_boom_197',
      ownerModId: '__engine__',
      kind: 'boomerang',
      visualKind: 'boomerang',
      shape: 'circle',
      x: 470,
      y: -16,
      vx: 681,
      vy: 12,
      radius: 16,
      rotation: 17.4,
      ttl: 1.5,
      solid: false,
      color: '#F59E0B',
      emoji: null,
    };
    drawStageItemIcon(stage, 'boomerang', 16, 0);
    const surface = TrackingOffscreenCanvas.instances[0];
    drawPropOrEntity(stage, projectile, 3000);
    drawPropOrEntity(stage, { ...projectile, rotation: undefined }, 1000);
    expect(TrackingOffscreenCanvas.instances).toEqual([surface]);
    expect(ctx.drawImage.mock.calls.map(([body]) => body)).toEqual([surface, surface, surface]);
    expect(ctx.rotate.mock.calls).toEqual([[17.4], [18]]);
  });

  it('draws a deployed spring mine with its stage icon and preserves custom entity glyphs', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx();
    const stage = ctx as unknown as CanvasRenderingContext2D;
    const mine: PackedEntity = {
      id: 'eng_mine_1',
      ownerModId: '__engine__',
      kind: 'spring_mine',
      tag: 'spring_mine',
      x: 120,
      y: 88,
      vx: 0,
      vy: 60,
      radius: 16,
      solid: false,
      color: '#06B6D4',
      emoji: '🌀',
      ttl: 14,
    };
    drawStageItemIcon(stage, 'spring_mine', 12, 0);
    const icon = TrackingOffscreenCanvas.instances[0]!;
    const alphas: number[] = [];
    ctx.drawImage.mockClear().mockImplementation(() => alphas.push(ctx.globalAlpha));
    drawPropOrEntity(stage, mine, 0);
    drawPropOrEntity(stage, { ...mine, phase: 'decay', ttl: 0.5 }, 13_500);
    expect(TrackingOffscreenCanvas.instances).toEqual([icon]);
    expect(ctx.drawImage.mock.calls.map(([surface]) => surface)).toEqual([icon, icon]);
    expect(alphas).toEqual([1, 0.45]);
    expect(ctx.lineTo).toHaveBeenCalledWith(16 * 0.97, 16 * 0.46);
    expect(ctx.lineTo).toHaveBeenCalledWith(-16 * 0.97, 16 * 0.46);
    expect(ctx.fillText).not.toHaveBeenCalled();

    for (const overrides of [{ ownerModId: 'custom' }, { kind: 'gadget' }, { tag: 'custom' }]) {
      drawPropOrEntity(stage, { ...mine, ...overrides }, 500);
    }
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(ctx.fillText.mock.calls).toEqual(Array(3).fill(['🌀', 0, 1]));
  });

  it('keys equipped armory art by authored base weapon and reuses its sprite across poses', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const hand = { x: 0, y: 0, angle: 0, scale: 1, style: 'grip' } as const;
    for (const id of PVE_ARMORY_WEAPON_IDS) {
      expect(resolveArmoryArt(id, undefined)).toBe(id);
      drawEquippedArmoryWeapon(typedCtx, id, hand, 22, 2);
      drawEquippedArmoryWeapon(typedCtx, id, { ...hand, angle: 0.8 }, 28, 2);
    }
    expect(getWeaponSpriteCacheSize(typedCtx)).toBe(PVE_ARMORY_WEAPON_IDS.length);
    expect(ctx.drawImage).toHaveBeenCalledTimes(PVE_ARMORY_WEAPON_IDS.length * 2);
    const gear = {
      id: 'forged_blade',
      slot: 'weapon',
      baseId: 'thorn_katana',
      element: 'fire',
      procTag: 'fire',
      name: 'Ember',
      nameZh: '余烬',
      flavor: 'Steel',
      flavorZh: '钢',
      curseSummary: 'Cold',
      curseSummaryZh: '寒',
      statDelta: { str: 0, agi: 0, def: 0, mag: 0 },
    } as const;
    expect(resolveArmoryArt(gear.id, [gear])).toBe('thorn_katana');
    expect(resolveArmoryArt('unknown_old_weapon', [gear])).toBeNull();
  });

  it('renders and caches all PvE loot, stage pickups, and 8 companions cleanly', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;

    for (const lootKind of ALL_PVE_LOOT) {
      const ent: PackedEntity = {
        id: `loot:${lootKind}`,
        ownerModId: 'pve',
        kind: 'pve_loot',
        lootKind,
        x: 40,
        y: 80,
        vx: 0,
        vy: 0,
        radius: 16,
        solid: false,
        color: '#FACC15',
        emoji: null,
        ttl: 12,
      };
      drawPveLootEntity(typedCtx, ent, 16, 1.2);
    }
    expect(getPveLootSpriteCacheSize(typedCtx)).toBe(ALL_PVE_LOOT.length);

    // Verify food_roast_feast renders distinct platter geometry compared to food_drumstick
    const drumstickSurface = TrackingOffscreenCanvas.instances[2]!;
    const feastSurface = TrackingOffscreenCanvas.instances[3]!;
    expect(feastSurface.ctx.ellipse.mock.calls.length).toBeGreaterThan(
      drumstickSurface.ctx.ellipse.mock.calls.length,
    );

    // Stage pickups render beveled plinth & non-circular beams/glints without crashing
    for (const pickupKind of ALL_WEAPONS) {
      const pickupEnt: PackedEntity = {
        id: `pk:${pickupKind}`,
        ownerModId: '__engine__',
        kind: 'pickup',
        pickupKind,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 18,
        solid: false,
        color: '#FFE14D',
        emoji: null,
        ttl: 20,
      };
      expect(() => drawPropOrEntity(typedCtx, pickupEnt, 1500)).not.toThrow();
    }

    // All 8 companions render cleanly
    for (const companionId of ALL_COMPANIONS) {
      expect(() =>
        drawHeroCompanion(typedCtx, makeTestPlayer({ companionId }), 24, 2.4),
      ).not.toThrow();
    }
  });

  it('caches all 7 destructible props and eliminates live ctx.clip() on barrels on frame 2', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('crownhold_keep');

    const props: PackedProp[] = [
      {
        id: 'c1',
        kind: 'crate',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        w: 48,
        h: 48,
        hp: 30,
        maxHp: 30,
        state: 'intact',
      },
      {
        id: 'b1',
        kind: 'barrel',
        x: 80,
        y: 0,
        vx: 0,
        vy: 0,
        w: 44,
        h: 52,
        hp: 20,
        maxHp: 20,
        state: 'intact',
      },
      {
        id: 'b2',
        kind: 'barrel',
        x: 160,
        y: 0,
        vx: 0,
        vy: 0,
        w: 44,
        h: 52,
        hp: 10,
        maxHp: 20,
        state: 'ignited',
        fuseTicks: 24,
      },
      {
        id: 'p1',
        kind: 'pillar',
        x: 240,
        y: 0,
        vx: 0,
        vy: 0,
        w: 52,
        h: 120,
        hp: 40,
        maxHp: 80,
        state: 'cracked',
      },
      {
        id: 'x1',
        kind: 'crystal',
        x: 320,
        y: 0,
        vx: 0,
        vy: 0,
        w: 54,
        h: 66,
        hp: 40,
        maxHp: 40,
        state: 'intact',
        corrupted: true,
      },
      {
        id: 't1',
        kind: 'treasure_chest',
        x: 400,
        y: 0,
        vx: 0,
        vy: 0,
        w: 56,
        h: 44,
        hp: 10,
        maxHp: 40,
        state: 'intact',
      },
      {
        id: 'g1',
        kind: 'castle_gate',
        x: 480,
        y: 0,
        vx: 0,
        vy: 0,
        w: 68,
        h: 112,
        hp: 100,
        maxHp: 100,
        state: 'intact',
      },
      {
        id: 'k1',
        kind: 'catapult',
        x: 560,
        y: 0,
        vx: 0,
        vy: 0,
        w: 84,
        h: 54,
        hp: 60,
        maxHp: 60,
        state: 'intact',
      },
    ];

    drawPropsLayer(typedCtx, props, theme, 1000);
    expect(getPropSpriteCacheSize(typedCtx)).toBeGreaterThanOrEqual(7);
    const builtAfterFrame1 = TrackingOffscreenCanvas.instances.length;

    // Frame 2 hits cache with ZERO live ctx.clip() calls on the main canvas
    ctx.clip.mockClear();
    ctx.drawImage.mockClear();
    drawPropsLayer(typedCtx, props, theme, 1016);
    expect(TrackingOffscreenCanvas.instances.length).toBe(builtAfterFrame1);
    expect(ctx.clip).not.toHaveBeenCalled();
    expect(ctx.drawImage.mock.calls.length).toBeGreaterThanOrEqual(7);

    clearAllEntitySpriteCaches(typedCtx);
    expect(getPropSpriteCacheSize(typedCtx)).toBe(0);
  });

  it('caches dynamic platforms & belt-scroll scaffolds and eliminates live conveyor ctx.clip()', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('magma_foundry');
    const materials: readonly PlatformMaterial[] = ['stone', 'wood', 'steel', 'earth', 'crystal'];

    const platforms: PackedPlatform[] = [
      ...materials.map((material, idx) => ({
        id: `s:${material}`,
        x: idx * 140,
        y: 0,
        w: 120,
        h: 28,
        kind: 'solid' as const,
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact' as const,
        material,
      })),
      {
        id: 'p:pass',
        x: 0,
        y: -120,
        w: 180,
        h: 18,
        kind: 'passthrough',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'wood',
      },
      {
        id: 'd:mov',
        x: 200,
        y: -60,
        w: 110,
        h: 20,
        kind: 'moving',
        passThrough: false,
        vx: 20,
        vy: 0,
        state: 'intact',
      },
      {
        id: 'd:conv',
        x: 360,
        y: -60,
        w: 140,
        h: 20,
        kind: 'conveyor',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'intact',
        conveyorSpeed: 120,
      },
      {
        id: 'd:crum',
        x: 520,
        y: -60,
        w: 110,
        h: 20,
        kind: 'crumbling',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'cracked',
        hp: 20,
        maxHp: 60,
      },
      {
        id: 'd:spr',
        x: 660,
        y: -60,
        w: 48,
        h: 22,
        kind: 'spring',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'active',
      },
      {
        id: 'd:bmp',
        x: 740,
        y: -60,
        w: 42,
        h: 42,
        kind: 'bumper',
        passThrough: false,
        vx: 0,
        vy: 0,
        state: 'active',
      },
    ];

    const beltPlane = { minZ: -80, maxZ: 80, groundY: 220, biomeTheme: 'foundry' as const };
    drawPlatformsLayer(typedCtx, platforms, theme, 1000, undefined, 2, 2, true, beltPlane);

    expect(getStaticPlatformCacheSize(typedCtx)).toBe(6);
    expect(getDynamicPlatformCacheSize(typedCtx)).toBe(6);
    const builtAfterFrame1 = TrackingOffscreenCanvas.instances.length;

    ctx.clip.mockClear();
    drawPlatformsLayer(typedCtx, platforms, theme, 1032, undefined, 2, 2, true, beltPlane);
    expect(TrackingOffscreenCanvas.instances.length).toBe(builtAfterFrame1);
    expect(ctx.clip).not.toHaveBeenCalled();

    clearAllEntitySpriteCaches(typedCtx);
    expect(getStaticPlatformCacheSize(typedCtx)).toBe(0);
    expect(getDynamicPlatformCacheSize(typedCtx)).toBe(0);
    expect(TrackingOffscreenCanvas.instances.every((s) => s.width === 0 && s.height === 0)).toBe(
      true,
    );
  });

  it('reuses scratch FighterHandRig instances across weapon computations (zero per-frame allocs)', () => {
    const hero = makeTestPlayer({ actionState: 'item_use', actionTick: 4 });
    const rigHammer = computeWeaponHandRig(hero, 24, 'hammer', 1.0);
    const rigKatana = computeWeaponHandRig(hero, 24, 'katana', 1.1);
    const rigRailgun = computeWeaponHandRig(hero, 24, 'railgun', 1.2);
    const rigBomb = computeWeaponHandRig(hero, 24, 'bomb', 1.3);

    expect(rigHammer).toBe(rigKatana);
    expect(rigKatana).toBe(rigRailgun);
    expect(rigRailgun).toBe(rigBomb);
    expect(rigHammer.front).toBe(rigBomb.front);
    expect(rigHammer.back).toBe(rigBomb.back);
  });

  it('enforces spriteCacheMaxScale=1 across dynamic platforms, scaffolds, props, pickups, and PvE loot even under 2x transform', () => {
    vi.stubGlobal('OffscreenCanvas', TrackingOffscreenCanvas);
    const ctx = createRichMockCtx(2);
    const typedCtx = ctx as unknown as CanvasRenderingContext2D;
    const theme = resolveMapTheme('crownhold_keep');

    // Dynamic platform + belt-scroll scaffold capped at 1x
    const dynPlatforms: PackedPlatform[] = [
      {
        id: 'p:pass',
        x: 0,
        y: -120,
        w: 160,
        h: 18,
        kind: 'passthrough',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        material: 'wood',
      },
      {
        id: 'd:mov',
        x: 200,
        y: -60,
        w: 100,
        h: 20,
        kind: 'moving',
        passThrough: false,
        vx: 10,
        vy: 0,
        state: 'intact',
      },
    ];
    const beltPlane = { minZ: -80, maxZ: 80, groundY: 220, biomeTheme: 'keep' as const };
    drawPlatformsLayer(typedCtx, dynPlatforms, theme, 1000, undefined, 2, 1, true, beltPlane);

    // Destructible prop capped at 1x
    const crateProp: PackedProp = {
      id: 'c-low',
      kind: 'crate',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      w: 48,
      h: 48,
      hp: 30,
      maxHp: 30,
      state: 'intact',
    };
    drawPropsLayer(typedCtx, [crateProp], theme, 1000, undefined, false, 1);

    // Stage pickup + PvE loot capped at 1x
    const pickupEnt: PackedEntity = {
      id: 'pk-low',
      ownerModId: '__engine__',
      kind: 'pickup',
      pickupKind: 'hammer',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 18,
      solid: false,
      color: '#FFE14D',
      emoji: null,
      ttl: 12,
    };
    const lootEnt: PackedEntity = {
      id: 'lt-low',
      ownerModId: 'pve',
      kind: 'pve_loot',
      lootKind: 'gold_coin',
      x: 40,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 16,
      solid: false,
      color: '#FACC15',
      emoji: null,
      ttl: 12,
    };
    drawPropOrEntity(typedCtx, pickupEnt, 1000, 'en', undefined, false, 1);
    drawPropOrEntity(typedCtx, lootEnt, 1000, 'en', undefined, false, 1);

    expect(TrackingOffscreenCanvas.instances.length).toBeGreaterThanOrEqual(5);
    // Zero baked surfaces should have been scaled by 1.5x or 2x (ctx.scale is only called when rasterScale !== 1)
    expect(
      TrackingOffscreenCanvas.instances.every(
        (surface) => surface.ctx.scale.mock.calls.length === 0,
      ),
    ).toBe(true);
  });
});
