import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALL_TOWN_NPC_IDS,
  EXPANDED_PVE_TOWN_IDS,
  TOWN_CYCLE_LAYERS,
  TOWN_INTERACTIVE_PROP_KINDS,
  createInitialEpochState,
  getWalkableTownStage,
} from '@monkeys-law/shared';
import type {
  PackedPlayer,
  TownCutawayFacadeStyle,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import {
  MUTED_FESTIVE_PENNANTS,
  MUTED_REALM_PENNANTS,
  TOWN_PALETTES,
  getFacadeFill,
} from '../render/town/townArchitectureDetails.js';
import {
  TownCutawayState,
  clearTownBackdropCache,
  drawWalkableTownBackdrop,
  drawWalkableTownCutawayFacades,
  getTownBackdropCacheSize,
} from '../render/town/townBackdropCache.js';
import { drawCutawayInterior } from '../render/town/townCutawayPainters.js';
import {
  drawTownNpcRig,
  drawWalkableTownNpcBarks,
  drawWalkableTownNpcs,
} from '../render/town/townNpcLayer.js';
import { drawTownPropShape } from '../render/town/townPropPainters.js';
import { drawBracketLantern } from '../render/town/townStreetDetails.js';
import {
  computeActiveTownPropPromptRect,
  drawWalkableTownProps,
} from '../render/town/townPropsLayer.js';

interface RectRecord {
  readonly fill: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface MockCtxBundle {
  readonly ctx: CanvasRenderingContext2D;
  readonly saveCount: () => number;
  readonly restoreCount: () => number;
  readonly fillStyles: string[];
  readonly fillTexts: string[];
  readonly roundRects: RectRecord[];
  readonly drawImageCalls: () => number;
}

function hexHslSaturation(hex: string): number {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  const l = (max + min) * 0.5;
  return d / (1 - Math.abs(2 * l - 1));
}

function createMockCtx(): MockCtxBundle {
  let saves = 0;
  let restores = 0;
  let drawImages = 0;
  let currentFill = '#000000';
  let currentStroke = '#000000';
  let lastRoundRect: { x: number; y: number; w: number; h: number } | null = null;
  const fillStyles: string[] = [];
  const fillTexts: string[] = [];
  const roundRects: RectRecord[] = [];

  const mock: Record<string, unknown> = {
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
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
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
    beginPath: vi.fn(() => {
      lastRoundRect = null;
    }),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn((x: number, y: number, w: number, h: number) => {
      lastRoundRect = { x, y, w, h };
    }),
    clip: vi.fn(),
    fill: vi.fn(() => {
      fillStyles.push(currentFill);
      if (lastRoundRect) {
        roundRects.push({ fill: currentFill, ...lastRoundRect });
      }
    }),
    stroke: vi.fn(),
    fillRect: vi.fn(() => {
      fillStyles.push(currentFill);
    }),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(() => {
      drawImages += 1;
    }),
    fillText: vi.fn((text: string) => {
      fillTexts.push(text);
    }),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
  };

  return {
    ctx: mock as unknown as CanvasRenderingContext2D,
    saveCount: () => saves,
    restoreCount: () => restores,
    fillStyles,
    fillTexts,
    roundRects,
    drawImageCalls: () => drawImages,
  };
}

function makeHero(x: number, y: number, z = 0): PackedPlayer {
  return {
    id: 'p1',
    name: 'Hero',
    fighterId: 'peachy',
    color: '#FF7EA5',
    x,
    y,
    z,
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
  } as unknown as PackedPlayer;
}

describe('Walkable Town Canvas Craftsmanship', () => {
  const createdOffscreens: Array<{ width: number; height: number }> = [];
  const origOffscreen = globalThis.OffscreenCanvas;

  beforeEach(() => {
    createdOffscreens.length = 0;
    globalThis.OffscreenCanvas = class MockOffscreen {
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
    clearTownBackdropCache();
    globalThis.OffscreenCanvas = origOffscreen;
  });

  it('enforces low-saturation matte storybook palette budget (HSL S <= 28%) across all 6 towns, facades & pennants', () => {
    for (const townId of EXPANDED_PVE_TOWN_IDS) {
      const pal = TOWN_PALETTES[townId];
      const colors = [
        pal.skyTop,
        pal.skyMid,
        pal.skyBot,
        pal.cloudFill,
        pal.cloudShade,
        pal.farSilhouette,
        pal.wallFill,
        pal.wallShade,
        pal.roofFill,
        pal.roofShade,
        pal.timber,
        pal.stone,
        pal.accent,
        pal.vesselColor,
        pal.canopyColor,
      ];
      for (const hex of colors) {
        expect(hexHslSaturation(hex), `${townId} color ${hex}`).toBeLessThanOrEqual(0.281);
      }
    }

    const styles: readonly TownCutawayFacadeStyle[] = [
      'timber_inn',
      'stone_hall',
      'silk_teahouse',
      'boiler_shop',
      'harbor_tavern',
      'astral_refectory',
    ];
    for (const style of styles) {
      const [wall, roof] = getFacadeFill(style);
      expect(hexHslSaturation(wall), `facade ${style} wall ${wall}`).toBeLessThanOrEqual(0.281);
      expect(hexHslSaturation(roof), `facade ${style} roof ${roof}`).toBeLessThanOrEqual(0.281);
    }

    expect(getFacadeFill('astral_refectory')).toEqual(['#36314A', '#262236']);
    expect(TOWN_PALETTES.town_starlight_cloister.vesselColor).not.toBe('#4338CA');

    for (const hex of [...MUTED_FESTIVE_PENNANTS, ...MUTED_REALM_PENNANTS]) {
      expect(hexHslSaturation(hex), `pennant ${hex}`).toBeLessThanOrEqual(0.281);
    }
  });

  it('pre-bakes cutaway facades into OffscreenCanvas cache with zero hot-path reallocations', () => {
    const bundle = createMockCtx();
    const cloister = getWalkableTownStage('town_starlight_cloister')!;
    const cutaways = new TownCutawayState();
    const vp = { left: 0, right: 1600, top: -100, bottom: 540 };

    drawWalkableTownCutawayFacades(bundle.ctx, cloister, cutaways, vp, 2);
    const bakedCount = createdOffscreens.length;
    expect(bakedCount).toBeGreaterThan(0);
    expect(getTownBackdropCacheSize(bundle.ctx)).toBeGreaterThan(0);
    const firstDraws = bundle.drawImageCalls();
    expect(firstDraws).toBeGreaterThan(0);

    // Second render reuses cached OffscreenCanvas without allocating new surfaces
    drawWalkableTownCutawayFacades(bundle.ctx, cloister, cutaways, vp, 2);
    expect(createdOffscreens.length).toBe(bakedCount);
    expect(bundle.drawImageCalls()).toBe(firstDraws * 2);
    expect(bundle.saveCount()).toBe(bundle.restoreCount());

    clearTownBackdropCache(bundle.ctx);
    expect(getTownBackdropCacheSize(bundle.ctx)).toBe(0);
  });

  it('renders all 6 town backdrops, all 11 props, all 12 NPCs, and parchment [E] prompts cleanly', () => {
    const bundle = createMockCtx();
    const vp = { left: -200, right: 1400, top: -100, bottom: 540 };

    for (const townId of EXPANDED_PVE_TOWN_IDS) {
      const town = getWalkableTownStage(townId)!;
      for (const layer of TOWN_CYCLE_LAYERS) {
        drawWalkableTownBackdrop(bundle.ctx, town, layer, vp, 2);
      }
    }
    for (const kind of TOWN_INTERACTIVE_PROP_KINDS) {
      for (const layer of TOWN_CYCLE_LAYERS) {
        drawTownPropShape(bundle.ctx, kind, 1.8, layer, 6);
      }
    }
    for (const npcId of ALL_TOWN_NPC_IDS) {
      drawTownNpcRig(bundle.ctx, npcId, 320, 220, 1, 1.5);
    }

    const oakhaven = getWalkableTownStage('town_oakhaven')!;
    const firstProp = oakhaven.props[0]!;
    const hero = makeHero(firstProp.x, oakhaven.groundY, firstProp.z);
    drawWalkableTownProps(
      bundle.ctx,
      oakhaven,
      'cycle1_veiled',
      createInitialEpochState(),
      hero,
      vp,
      1500,
      'en',
    );
    expect(bundle.fillStyles).toContain('#F5EDE0');
    expect(bundle.fillStyles).toContain('#231F1D');
    expect(bundle.fillTexts).toContain('[E]');
    expect(bundle.saveCount()).toBe(bundle.restoreCount());
  });

  it('supports skipBarks + standalone drawWalkableTownNpcBarks with viewport clamping and AABB repulsion against [E] prompt and sibling barks', () => {
    const oakhaven = getWalkableTownStage('town_oakhaven')!;
    const firstProp = oakhaven.props[0]!;
    const hero = makeHero(firstProp.x, oakhaven.groundY, firstProp.z);
    const vp = { left: firstProp.x - 40, right: firstProp.x + 480, top: -40, bottom: 420 };

    // Synthetic town placing two NPCs right on top of the active prop to stress-test AABB repulsion + viewport clamping
    const crowdedTown: WalkableTownStageDef = {
      ...oakhaven,
      npcSchedules: [
        {
          ...oakhaven.npcSchedules[0]!,
          homeX: firstProp.x - 25,
          homeZ: firstProp.z,
          patrolWaypoints: [],
        },
        {
          ...oakhaven.npcSchedules[1]!,
          homeX: firstProp.x + 5,
          homeZ: firstProp.z + 2,
          patrolWaypoints: [],
        },
      ],
    };

    // 1) skipBarks: true draws rigs with ZERO bark text
    const skipBundle = createMockCtx();
    const drawnRigs = drawWalkableTownNpcs(
      skipBundle.ctx,
      crowdedTown,
      'cycle2_crisis',
      hero,
      vp,
      1000,
      'en',
      { skipBarks: true },
    );
    expect(drawnRigs).toBe(2);
    expect(skipBundle.fillTexts).toHaveLength(0);

    // 2) Standalone drawWalkableTownNpcBarks renders parchment bubbles cleanly separated from each other & [E] pill
    const barkBundle = createMockCtx();
    const promptRect = computeActiveTownPropPromptRect(
      barkBundle.ctx,
      crowdedTown,
      'cycle2_crisis',
      hero,
      vp,
      1000,
      'en',
    );
    expect(promptRect).not.toBeNull();

    const barkCount = drawWalkableTownNpcBarks(
      barkBundle.ctx,
      crowdedTown,
      'cycle2_crisis',
      hero,
      vp,
      1000,
      'en',
    );
    expect(barkCount).toBe(2);
    expect(barkBundle.saveCount()).toBe(barkBundle.restoreCount());

    const parchmentBubbles = barkBundle.roundRects.filter((r) => r.fill === '#F5EDE0');
    expect(parchmentBubbles).toHaveLength(2);

    for (const b of parchmentBubbles) {
      expect(b.x).toBeGreaterThanOrEqual(vp.left + 11.9);
      expect(b.x + b.w).toBeLessThanOrEqual(vp.right - 11.9);
      expect(b.y).toBeGreaterThanOrEqual(vp.top + 53.9);
      // Must not overlap the active [E] prompt rect
      const overlapsPrompt =
        promptRect !== null &&
        b.x < promptRect.right &&
        b.x + b.w > promptRect.left &&
        b.y < promptRect.bottom &&
        b.y + b.h > promptRect.top;
      expect(overlapsPrompt).toBe(false);
    }

    // Two sibling bubbles must not overlap each other
    const [b0, b1] = parchmentBubbles;
    const overlapsSibling =
      b0!.x < b1!.x + b1!.w &&
      b0!.x + b0!.w > b1!.x &&
      b0!.y < b1!.y + b1!.h &&
      b0!.y + b0!.h > b1!.y;
    expect(overlapsSibling).toBe(false);
  });

  it('keeps bracket lamp emissions inside the glass on either side of a doorway', () => {
    for (const dir of [-1, 1] as const) {
      const { ctx } = createMockCtx();
      drawBracketLantern(ctx, 50, 70, dir, 0.3);
      const [x, y, w, h] = vi.mocked(ctx.roundRect).mock.calls[0]!;
      const pane = vi.mocked(ctx.quadraticCurveTo).mock.calls;
      expect(pane.length).toBeGreaterThan(0);
      for (const [cx, cy, ex, ey] of pane) {
        expect(Math.min(cx, ex)).toBeGreaterThanOrEqual(x);
        expect(Math.max(cx, ex)).toBeLessThanOrEqual(x + w);
        expect(Math.min(cy, ey)).toBeGreaterThanOrEqual(y);
        expect(Math.max(cy, ey)).toBeLessThanOrEqual(y + h);
      }
      expect(ctx.arc).not.toHaveBeenCalled();
      expect(ctx.ellipse).not.toHaveBeenCalled();
    }
  });

  it('keeps the lit town portal and its interaction prompt steady under reduced motion', () => {
    const oakhaven = getWalkableTownStage('town_oakhaven')!;
    const gate = oakhaven.props.find((prop) => prop.kind === 'rift_gate')!;
    const town = { ...oakhaven, props: [gate] };
    const hero = makeHero(gate.x, town.groundY, gate.z);
    const portal = (now: number) => {
      const { ctx, fillStyles } = createMockCtx();
      const focused = drawWalkableTownProps(
        ctx,
        town,
        'act5_convergence',
        undefined,
        hero,
        undefined,
        now,
        'en',
      );
      expect(focused?.propId).toBe(gate.propId);
      expect(fillStyles).toContain('#F5D38C');
      return {
        light: vi.mocked(ctx.quadraticCurveTo).mock.calls,
        prompt: vi.mocked(ctx.fillText).mock.calls,
      };
    };
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    try {
      expect(portal(9750)).toEqual(portal(1250));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('clips the cutaway to its room before painting the fire in the hearth', () => {
    const cloister = getWalkableTownStage('town_starlight_cloister')!;
    const zone = cloister.cutaways[0]!;
    const groundY = cloister.groundY + cloister.minZ - 4;
    const bundle = createMockCtx();

    const order: string[] = [];
    const ctxAny = bundle.ctx as unknown as Record<string, ReturnType<typeof vi.fn>>;
    ctxAny.rect = vi.fn((...args: unknown[]) => {
      order.push(`rect:${args.join(',')}`);
    });
    ctxAny.clip = vi.fn(() => {
      order.push('clip');
    });
    ctxAny.fill = vi.fn(() => {
      if (bundle.ctx.fillStyle === '#F2C984') order.push('fire');
    });

    drawCutawayInterior(bundle.ctx, zone, groundY);
    expect(bundle.saveCount()).toBe(bundle.restoreCount());

    const rectTag = `rect:${zone.x},${groundY - zone.height},${zone.width},${zone.height}`;
    const rectIdx = order.indexOf(rectTag);
    const clipIdx = order.indexOf('clip');
    const fireIdx = order.indexOf('fire');
    expect(rectIdx).toBeGreaterThanOrEqual(0);
    expect(clipIdx).toBe(rectIdx + 1);
    expect(fireIdx).toBeGreaterThan(clipIdx);
  });
});
