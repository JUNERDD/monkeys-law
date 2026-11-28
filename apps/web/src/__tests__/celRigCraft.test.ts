import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTACK_KIT,
  ENEMY_ARCHETYPES,
  ENEMY_ARCHETYPE_IDS,
  FIGHTER_IDS,
} from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import {
  computeWeaponWindupAngle,
  clearBossRigCache,
  clearMinionRigCache,
  clearSecondarySpringPool,
  getBossRigCacheSize,
  getMinionRigCacheSize,
} from '../render/mascot/bossRigCache.js';
import { drawBespokeBossRig, isBespokeBossEnemy } from '../render/mascot/celBossRigRegistry.js';
import { drawEnemyOrBossPuppetBody } from '../render/mascot/celEnemyAndBossBodies.js';
import {
  clearHitFlashScratch,
  drawExactSilhouetteHitFlash,
} from '../render/mascot/hitFlashScratch.js';
import { drawActorContact } from '../render/mascot/mascotCombatPose.js';
import { drawFighterMascotBody } from '../render/mascot/mascotBodiesSpecial.js';
import { drawPlayersLayer } from '../render/mascot/mascotLayer.js';
import { MascotSpringStore } from '../render/mascot/mascotSprings.js';

interface RecordedStroke {
  readonly style: string;
  readonly lineWidth: number;
}

interface MockCtxBundle {
  readonly ctx: CanvasRenderingContext2D;
  readonly saveCount: () => number;
  readonly restoreCount: () => number;
  readonly fillStyles: string[];
  readonly strokes: RecordedStroke[];
  readonly gradientCalls: () => number;
}

function createMockCtx(): MockCtxBundle {
  let saves = 0;
  let restores = 0;
  let gradients = 0;
  let currentFill = '#000000';
  let currentStroke = '#000000';
  let currentLineWidth = 1;
  const fillStyles: string[] = [];
  const strokes: RecordedStroke[] = [];

  const mock: Record<string, unknown> = {
    get lineWidth() {
      return currentLineWidth;
    },
    set lineWidth(v: number) {
      currentLineWidth = v;
    },
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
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
    stroke: vi.fn(() => {
      strokes.push({ style: currentStroke, lineWidth: currentLineWidth });
    }),
    fillRect: vi.fn(() => {
      fillStyles.push(currentFill);
    }),
    strokeRect: vi.fn(() => {
      strokes.push({ style: currentStroke, lineWidth: currentLineWidth });
    }),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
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
    strokes,
    gradientCalls: () => gradients,
  };
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Hero',
    fighterId: 'bramble',
    color: '#EF4444',
    x: 420,
    y: 520,
    z: 0,
    vx: 0,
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

function makeArena(): PackedArena {
  return {
    mapId: 'sky_citadel',
    width: 2400,
    height: 800,
    blastZone: { left: -240, right: 2640, top: -360, bottom: 1120 },
    platforms: [],
    lavaY: null,
    props: [],
    beltPlane: { groundY: 560, minZ: -95, maxZ: 115, stageWidth: 2400 },
  } as unknown as PackedArena;
}

describe('Phase-2 3-Tier Cel Rig Craft, Caching & Idle Eyes Regression', () => {
  const origOffscreen = globalThis.OffscreenCanvas;

  beforeEach(() => {
    globalThis.OffscreenCanvas = class MockOffscreenCanvas {
      width: number;
      height: number;
      private readonly bundle = createMockCtx();
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext(): CanvasRenderingContext2D {
        return this.bundle.ctx;
      }
    } as unknown as typeof OffscreenCanvas;
  });

  afterEach(() => {
    clearBossRigCache();
    clearMinionRigCache();
    clearSecondarySpringPool();
    clearHitFlashScratch();
    globalThis.OffscreenCanvas = origOffscreen;
  });

  it('releases the enemy blade on the same tick as the hitbox, then settles into recovery', () => {
    const raider = makePlayer({ enemyKind: 'ironpaw_raider', actionState: 'jab_1' });
    const { startupTicks, activeTicks, endlagTicks } = ATTACK_KIT.jab1;
    const windup = computeWeaponWindupAngle({ ...raider, actionTick: startupTicks - 1 });
    const contact = computeWeaponWindupAngle({ ...raider, actionTick: startupTicks });
    const recovery = computeWeaponWindupAngle({
      ...raider,
      actionTick: startupTicks + activeTicks + 1,
    });
    const rest = computeWeaponWindupAngle({
      ...raider,
      actionTick: startupTicks + activeTicks + endlagTicks,
    });
    expect(windup).toBeLessThan(0);
    expect(contact).toBeGreaterThan(0);
    expect(recovery).toBeLessThan(contact);
    expect(rest).toBe(0);
  });

  it('anchors contact to the struck lane and keeps a static localized cue in reduced motion', () => {
    const springs = new MascotSpringStore();
    const base = makePlayer({ x: 200, y: 400, z: 56, hp: 80, maxHp: 80 });
    springs.step([base], 0);
    springs.step(
      [
        {
          ...base,
          x: 210,
          z: 62,
          vx: 500,
          vy: -200,
          hp: 55,
          actionState: 'hitstun',
          hitstunTicks: 6,
        },
      ],
      0.016,
    );
    const spring = springs.get(base.id);
    expect(spring.contactX).toBe(200);
    expect(spring.contactY).toBe(456);
    expect(spring.freezeOffsetX).toBe(-10);
    expect(spring.freezeOffsetY).toBe(-6);
    const normal = createMockCtx();
    const reduced = createMockCtx();
    drawActorContact(normal.ctx, spring, base.radius, false);
    drawActorContact(reduced.ctx, spring, base.radius, true);
    expect(normal.ctx.rotate).toHaveBeenCalledWith(Math.atan2(-200, 500));
    expect(normal.ctx.scale).toHaveBeenCalled();
    expect(reduced.ctx.translate).toHaveBeenCalledWith(200, 456);
    expect(reduced.ctx.scale).not.toHaveBeenCalled();
    expect(reduced.fillStyles).toContain('#FFE7A3');
    for (let frame = 0; frame < 6; frame++) springs.step([{ ...base, x: 220, hp: 55 }], 0.033);
    expect(springs.get(base.id).contactMs).toBe(0);
  });

  it('does NOT draw XX dead eyes on idle ALIVE Bramble, and DOES draw XX eyes during hitstun', () => {
    const arena = makeArena();
    const springs = new MascotSpringStore();
    const idleBramble = makePlayer({
      id: 'bramble_idle',
      fighterId: 'bramble',
      lifecycle: 'ALIVE',
      actionState: 'idle',
      damagePct: 0,
    });

    const idleBundle = createMockCtx();
    drawPlayersLayer(idleBundle.ctx, [idleBramble], arena, springs, 1000);
    expect(idleBundle.saveCount()).toBe(idleBundle.restoreCount());
    // drawCartoonXEyes uses white strokeStyle='#FFFFFF' with lineWidth >= 3.6
    const idleWhiteXEyeStrokes = idleBundle.strokes.filter(
      (s) => s.style === '#FFFFFF' && s.lineWidth >= 3.5,
    );
    expect(idleWhiteXEyeStrokes).toHaveLength(0);
    // Normal lively eyes paint white sclera fills
    expect(idleBundle.fillStyles).toContain('#FFFFFF');

    const hitstunBramble = makePlayer({
      id: 'bramble_hit',
      fighterId: 'bramble',
      lifecycle: 'ALIVE',
      actionState: 'hitstun',
      damagePct: 45,
    });
    const hitBundle = createMockCtx();
    drawPlayersLayer(hitBundle.ctx, [hitstunBramble], arena, springs, 1000);
    const hitWhiteXEyeStrokes = hitBundle.strokes.filter(
      (s) => s.style === '#FFFFFF' && s.lineWidth >= 3.5,
    );
    expect(hitWhiteXEyeStrokes.length).toBeGreaterThanOrEqual(2);
  });

  it('caches Tier-1 minions, Tier-2 elites, and Tier-3 bosses without leaking hitFlashScratch entries', () => {
    const bundle = createMockCtx();
    for (const kind of ENEMY_ARCHETYPE_IDS) {
      const def = ENEMY_ARCHETYPES[kind];
      const r = Math.round(22 * def.scale);
      const actor = makePlayer({
        id: `e_${kind}`,
        enemyKind: kind,
        role: def.visualRig.tier === 'boss_bespoke_rig' ? 'boss' : 'elite',
        team: 'enemies',
        radius: r,
        vx: 95,
        bossPhase: 2,
        rigPartMask: 0xffff,
      });
      drawEnemyOrBossPuppetBody(bundle.ctx, actor, kind, r, 1.5, false, {
        mapId: 'sky_citadel',
        isCycle2: true,
        maxSpriteScale: 2,
      });
    }
    expect(bundle.saveCount()).toBe(bundle.restoreCount());
    expect(bundle.gradientCalls()).toBe(0);
    // Minion+Elite cache holds ironpaw, bombgoblin, cryptthrall, riveter, pixeldrone, courier + 9 elites
    expect(getMinionRigCacheSize(bundle.ctx)).toBeGreaterThanOrEqual(14);
    expect(getBossRigCacheSize(bundle.ctx)).toBeGreaterThanOrEqual(10);

    // Hit-flash scratch bypass must NOT allocate cache entries on the scratch context
    const beforeMinion = getMinionRigCacheSize(bundle.ctx);
    const beforeBoss = getBossRigCacheSize(bundle.ctx);
    const bailiff = makePlayer({ enemyKind: 'chancellery_bailiff', role: 'elite', radius: 30 });
    const vellum = makePlayer({
      enemyKind: 'censor_vellum',
      role: 'boss',
      radius: 48,
      bossPhase: 2,
    });
    const ok1 = drawExactSilhouetteHitFlash(bundle.ctx, 30, 0.8, (sctx) => {
      drawEnemyOrBossPuppetBody(sctx, bailiff, 'chancellery_bailiff', 30, 1.5, false);
    });
    const ok2 = drawExactSilhouetteHitFlash(bundle.ctx, 48, 0.8, (sctx) => {
      drawEnemyOrBossPuppetBody(sctx, vellum, 'censor_vellum', 48, 1.5, false);
    });
    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(getMinionRigCacheSize(bundle.ctx)).toBe(beforeMinion);
    expect(getBossRigCacheSize(bundle.ctx)).toBe(beforeBoss);
  });

  it('renders redesigned Solenne, Justiciar Vow, Foundry Riveter, Pixel Drone & Sky Relay cleanly', () => {
    for (const fighterId of FIGHTER_IDS) {
      const b = createMockCtx();
      drawFighterMascotBody(b.ctx, makePlayer({ fighterId }), 26, false, 1.2, false);
      expect(b.saveCount()).toBe(b.restoreCount());
      expect(b.gradientCalls()).toBe(0);
    }

    // Justiciar Vow uses crimson decree scarf (#DC2626) & gilded visor-helm (#F59E0B) in both Cycles
    for (const isCycle2 of [false, true]) {
      const b = createMockCtx();
      const vow = makePlayer({
        id: 'boss_vow',
        enemyKind: 'justiciar_vow',
        role: 'boss',
        radius: 44,
        bossPhase: 2,
      });
      expect(isBespokeBossEnemy('justiciar_vow')).toBe(true);
      drawBespokeBossRig(b.ctx, vow, 'justiciar_vow', 44, 2.0, false, { isCycle2 });
      expect(b.saveCount()).toBe(b.restoreCount());
      expect(b.gradientCalls()).toBe(0);
      expect(b.strokes.some((s) => s.style === '#DC2626')).toBe(true);
      expect(b.fillStyles).toContain('#F59E0B');
    }

    // Overhauled minions & sky glider-warden render their signature palette details
    const riveterBundle = createMockCtx();
    drawEnemyOrBossPuppetBody(
      riveterBundle.ctx,
      makePlayer({ enemyKind: 'foundry_riveter', radius: 22 }),
      'foundry_riveter',
      22,
      1.1,
      false,
    );
    expect(riveterBundle.fillStyles).toContain('#EA580C');
    expect(riveterBundle.fillStyles).toContain('#F97316');

    const droneBundle = createMockCtx();
    drawEnemyOrBossPuppetBody(
      droneBundle.ctx,
      makePlayer({ enemyKind: 'pixel_drone', radius: 20 }),
      'pixel_drone',
      20,
      1.1,
      false,
    );
    expect(droneBundle.fillStyles).toContain('#22D3EE');
    expect(droneBundle.fillStyles).toContain('#38BDF8');
  });

  it('scales cached boss rig parts by r / qr for thornveil, mirage_siren, and zephyr_aeris via drawScaledRigPart', () => {
    const cases = [
      { kind: 'thornveil' as const, wMult: 2.6 },
      { kind: 'mirage_siren' as const, wMult: 2.8 },
      { kind: 'zephyr_aeris' as const, wMult: 2.2 },
    ];
    for (const { kind, wMult } of cases) {
      const b = createMockCtx();
      const drawImageSpy = b.ctx.drawImage as unknown as ReturnType<typeof vi.fn>;
      const actor = makePlayer({ id: `boss_${kind}`, enemyKind: kind, role: 'boss', bossPhase: 2 });

      drawBespokeBossRig(b.ctx, actor, kind, 33.5, 1.0, false, { maxSpriteScale: 2 });
      const sizeAfterFirst = getBossRigCacheSize(b.ctx);
      expect(sizeAfterFirst).toBe(1);
      expect(drawImageSpy).toHaveBeenCalledTimes(1);
      const firstDrawW = drawImageSpy.mock.calls[0]![3] as number;
      expect(firstDrawW).toBeCloseTo(33.5 * wMult, 3);

      // Different unquantized r within same qr=32 bucket reuses cache & rescales to exact r=31
      drawBespokeBossRig(b.ctx, actor, kind, 31, 1.0, false, { maxSpriteScale: 2 });
      expect(getBossRigCacheSize(b.ctx)).toBe(sizeAfterFirst);
      expect(drawImageSpy).toHaveBeenCalledTimes(2);
      const secondDrawW = drawImageSpy.mock.calls[1]![3] as number;
      expect(secondDrawW).toBeCloseTo(31 * wMult, 3);
      expect(b.saveCount()).toBe(b.restoreCount());
    }
  });
});
