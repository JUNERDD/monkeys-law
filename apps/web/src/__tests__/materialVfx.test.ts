import {
  getPlatformSurfaceYAtX,
  REVIVE_RING_RADIUS,
  type PackedEntity,
  type PackedPlatform,
  type PackedZone,
} from '@monkeys-law/shared';
import { expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { ArenaSensoryState } from '../render/arena/arenaSensoryState.js';
import { drawTreasureChestGlint } from '../render/props/propAuras.js';
import { drawRangeOnSurfaces } from '../render/props/surfaceRange.js';
import { drawZoneActorContacts } from '../render/events/zoneActorContact.js';
import { drawEventOrModZone } from '../render/events/eventZoneDraw.js';
import { drawRescueSignal } from '../render/mascot/mascotPveOverlays.js';
import { getHoldoutSupportY, holdoutEmitterY } from '../render/events/holdoutBeaconSurface.js';
import { extractSnapshotLights } from '../render/webgl/glSceneExtract.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import * as weapons from '../render/weapons/weaponVectorDraw.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function recordCanvas() {
  const points: number[][] = [];
  const stack: number[][] = [];
  let offsetX = 0;
  let offsetY = 0;
  const record = (...coords: number[]) => {
    for (let i = 0; i < coords.length; i += 2) {
      points.push([coords[i]! + offsetX, coords[i + 1]! + offsetY]);
    }
  };
  const ctx = {
    globalAlpha: 1,
    save: () => stack.push([offsetX, offsetY]),
    restore: () => {
      [offsetX, offsetY] = stack.pop() as [number, number];
    },
    translate: vi.fn((x: number, y: number) => {
      offsetX += x;
      offsetY += y;
    }),
    scale: vi.fn((_x: number, _y: number) => {}),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: record,
    lineTo: record,
    quadraticCurveTo: record,
    bezierCurveTo: record,
    ellipse: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    stroke: vi.fn(),
  };
  return { ctx, typed: ctx as unknown as CanvasRenderingContext2D, points };
}

it('roots a Sanctuary holdout in the intact canopy deck and emits from the seed at both quality levels', () => {
  const zone: PackedZone = {
    id: 'heart',
    ownerModId: '__engine__',
    tag: 'pve_beacon',
    visualKind: 'overdrive_beacon',
    x: 45,
    y: 91,
    radius: 170,
    shape: 'circle',
    effect: 'custom',
    strength: 0,
    color: '#10B981',
    ttl: 999,
  };
  const deck: PackedPlatform = {
    id: 'root',
    kind: 'moving',
    state: 'intact',
    passThrough: true,
    x: 39,
    y: 143,
    w: 120,
    h: 20,
    tilt: 0.12,
    vx: 0,
    vy: 0,
  };
  const base = makeTickSnapshot(0, []);
  const arena = {
    ...base.arena,
    mapId: 'emerald_canopy' as const,
    beltPlane: undefined,
    props: [],
    platforms: [{ ...deck, state: 'broken' as const, y: 130 }, deck],
  };
  const floor = getPlatformSurfaceYAtX(deck, zone.x);
  expect(getHoldoutSupportY(zone, arena)).toBeCloseTo(floor);
  const canvas = recordCanvas();
  drawEventOrModZone(canvas.typed, zone, 500, 'en', undefined, undefined, arena);
  expect(canvas.ctx.translate).toHaveBeenCalledWith(0, floor - zone.y);
  expect(canvas.ctx.translate).toHaveBeenCalledWith(0, -35);
  // A narrow board catches light only on its surface, even when the guard radius extends far beyond it.
  const edgeX = deck.x - deck.w / 2;
  const edgeY = getPlatformSurfaceYAtX(deck, edgeX);
  expect(canvas.points.some(([x, y]) => x === edgeX && Math.abs(y! - edgeY) < 0.01)).toBe(true);
  const light = vi.fn();
  extractSnapshotLights(
    { ...base, arena, entities: [], zones: [zone] },
    { originX: 0, originY: 0, cssWidth: 800, cssHeight: 600, scale: 1 },
    500,
    new Float32Array(3),
    { hasLightCapacity: () => true, addLight: light },
  );
  expect(light.mock.calls[0]?.[1]).toBeCloseTo(holdoutEmitterY(zone, floor));
  const empty = { ...arena, platforms: [] };
  expect(getHoldoutSupportY(zone, empty)).toBeUndefined();
  expect(holdoutEmitterY(zone, undefined)).toBe(zone.y);
});

it('keeps an overdrive lamp on the moving deck and a custom aerial field at its own height', () => {
  const base = makeTickSnapshot(0, []);
  const deck: PackedPlatform = {
    id: 'sloped-deck',
    kind: 'moving',
    state: 'intact',
    passThrough: true,
    x: 10,
    y: 140,
    w: 220,
    h: 16,
    tilt: 0.12,
    vx: 15,
    vy: 5,
  };
  const arena = { ...base.arena, beltPlane: undefined, props: [], platforms: [deck] };
  const zone: PackedZone = {
    id: 'beacon',
    ownerModId: '__engine__',
    tag: 'overdrive_beacon',
    visualKind: 'overdrive_beacon',
    x: 32,
    y: 95,
    radius: 110,
    effect: 'custom',
    strength: 1,
    ttl: 8,
    color: '#F4C430',
  };
  for (const owner of ['__engine__', 'workshop']) {
    const source = { ...zone, ownerModId: owner };
    const frame = recordCanvas();
    drawEventOrModZone(frame.typed, source, 270, 'en', undefined, undefined, arena);
    const light = vi.fn();
    extractSnapshotLights(
      { ...base, arena, entities: [], zones: [source] },
      { originX: 0, originY: 0, cssWidth: 800, cssHeight: 600, scale: 1 },
      270,
      new Float32Array(3),
      { hasLightCapacity: () => true, addLight: light },
    );
    const scale = frame.ctx.scale.mock.calls[0]![0];
    const lampY =
      owner === '__engine__'
        ? getPlatformSurfaceYAtX(deck, zone.x) - 21 * scale
        : zone.y - zone.radius * 0.34;
    expect(
      frame.ctx.translate.mock.calls.some(
        ([x, y]) => x === 0 && Math.abs(y - (lampY - zone.y)) < 1e-6,
      ),
    ).toBe(true);
    expect(light.mock.calls[0]?.[1]).toBeCloseTo(lampY);
  }
});

it('puts the rescue marks at the walkable edges of the revive range in the fallen hero’s lane', () => {
  const hero = makePlayer({ x: 72, y: 0, downedReviveProgress: 0.38 });
  const base = makeTickSnapshot(0, [hero]);
  const floor = 20;
  const arena = {
    ...base.arena,
    platforms: [],
    beltPlane: { minZ: -100, maxZ: 100, groundY: floor },
  };
  const depth = 27;
  const frame = recordCanvas();
  drawRescueSignal(frame.typed, hero, 0.6, depth, arena);
  const reach = Math.sqrt(REVIVE_RING_RADIUS ** 2 - floor ** 2);
  for (const side of [-1, 1]) {
    expect(
      frame.points.some(
        ([x, y]) => Math.abs(x! - (hero.x + side * reach)) < 1e-6 && y === floor + depth,
      ),
    ).toBe(true);
  }
  expect(frame.ctx.fillText).toHaveBeenCalledWith('38%', 1.5, -5);
});

it('clips surface coatings to the intersecting stretch of each intact, sloped or separated deck', () => {
  const deck: PackedPlatform = {
    id: 'tilted',
    x: 0,
    y: 12,
    w: 180,
    h: 24,
    kind: 'moving',
    state: 'intact',
    passThrough: true,
    tilt: Math.atan(0.5),
    vx: 0,
    vy: 0,
  };
  const second: PackedPlatform = { ...deck, id: 'separate', x: 70, w: 30, tilt: 0 };
  const capture = vi.fn();
  const ctx = recordCanvas().typed;
  drawRangeOnSurfaces(
    ctx,
    0,
    0,
    80,
    [deck, second, { ...second, x: -75, state: 'broken' }],
    undefined,
    undefined,
    capture,
    10,
  );
  expect(capture.mock.calls.map(([, left, right]) => [left, right])).toEqual([
    [-20, 20],
    [55, 80],
  ]);
  capture.mockClear();
  drawRangeOnSurfaces(ctx, 0, 0, 80, [deck], undefined, undefined, capture);
  expect(capture.mock.calls[0]?.[1]).toBeCloseTo(-80 / Math.sqrt(1.25));
  expect(capture.mock.calls[0]?.[2]).toBeCloseTo(80 / Math.sqrt(1.25));
});

it('keeps pickup glints on the moving item and a popped chest reflection at its opening', () => {
  const icon = vi.spyOn(weapons, 'drawStageItemIcon').mockImplementation(() => {});
  try {
    const item: PackedEntity = {
      id: 'item',
      ownerModId: '__map__',
      kind: 'item_star_orb',
      pickupKind: 'star_orb',
      x: 0,
      y: 0,
      vx: 0,
      vy: 30,
      radius: 18,
      solid: false,
      color: '#FACC15',
      emoji: null,
      ttl: 12,
    };
    const falling = recordCanvas();
    drawPropOrEntity(falling.typed, item, 1250);
    expect(icon).toHaveBeenCalled();
    expect(falling.ctx.ellipse).not.toHaveBeenCalled();
    expect(falling.points.length).toBeGreaterThan(0);
    expect(falling.points.every(([x, y]) => Math.hypot(x!, y!) < item.radius)).toBe(true);
    const settled = recordCanvas();
    drawPropOrEntity(settled.typed, { ...item, vy: 0 }, 1800);
    expect(settled.ctx.ellipse.mock.calls[0]?.[1]).toBe(item.radius);

    const chest = recordCanvas();
    drawTreasureChestGlint(chest.typed, 64, 44, true, 1.25);
    expect(chest.ctx.translate).toHaveBeenCalledWith(0, -6);
    expect(chest.points.every(([x, y]) => Math.abs(x!) <= 32 && y! >= -22 - 7)).toBe(true);
  } finally {
    icon.mockRestore();
  }
});

it('projects the sketch guard into the fighter’s belt lane while the freehand draft stays at its input coordinates', () => {
  const player = makePlayer({ x: 70, y: -10, z: 45 });
  setActiveSketchDraft({
    mode: 'freehand',
    color: '#CDAF88',
    accentColor: '#E6D1BE',
    strokes: [
      [
        { x: 140, y: 56 },
        { x: 190, y: 68 },
      ],
    ],
    recognition: null,
    previewStats: null,
    awaitingSecondStroke: false,
    secondStrokeTimeLeftRatio: 0,
    canAfford: true,
  });
  try {
    for (const belt of [true, false]) {
      const frame = recordCanvas();
      drawSketchWorldOverlays(frame.typed, player, 1600, 'en', belt);
      expect(frame.ctx.translate).toHaveBeenCalledWith(70, belt ? 35 : -10);
      expect(frame.points).toContainEqual([140, 56]);
      expect(frame.points).toContainEqual([190, 68]);
    }
  } finally {
    setActiveSketchDraft(null);
  }
});

it('marks fields without painting their circle or collision box under the live material', () => {
  const radius = 230;
  const base: PackedZone = {
    id: 'field',
    ownerModId: '__engine__',
    x: 10,
    y: 10,
    radius,
    effect: 'gravity',
    strength: 260,
    color: '#FFB5C2',
    ttl: 2,
  };
  for (const kind of [
    'blossom_vortex',
    'gravity_vortex',
    'overdrive_beacon',
    'generic',
    'wind_tunnel',
  ] as const) {
    for (const shape of ['rect', 'circle'] as const) {
      for (const phase of ['telegraph', 'active', 'decay'] as const) {
        let startsAtRadius = false;
        let fullBox = false;
        let cubics = 0;
        let flooded = false;
        const { ctx } = recordCanvas();
        const detector = {
          ...ctx,
          beginPath: () => {
            startsAtRadius = false;
            fullBox = false;
            cubics = 0;
          },
          moveTo: (x: number, y: number) => {
            startsAtRadius = x === radius && y === 0;
          },
          rect: (x: number, y: number, w: number, h: number) => {
            fullBox = x === -radius && y === -radius && w === 2 * radius && h === 2 * radius;
          },
          bezierCurveTo: () => {
            cubics++;
          },
          clip: vi.fn(),
          fill: vi.fn(() => {
            flooded ||= fullBox || (startsAtRadius && cubics === 4);
          }),
        };
        drawEventOrModZone(
          detector as unknown as CanvasRenderingContext2D,
          { ...base, visualKind: kind, shape, w: radius * 2, h: radius * 2, phase },
          1270,
        );
        expect(flooded, [kind, shape, phase].join('/')).toBe(false);
        expect(detector.fill).toHaveBeenCalled();
      }
    }
  }
});

it('projects a boss impact onto the actor and keeps an offscreen launch at its exit edge', () => {
  const sense = new ArenaSensoryState();
  const camera = new ArenaCamera();
  camera.width = 800;
  camera.height = 450;
  camera.activeCenterX = 400;
  camera.activeCenterY = 230;
  camera.activeScale = 2;
  camera.camWorldX = 10;
  camera.camWorldY = 40;
  const c = recordCanvas();
  sense.triggerScreenFlash('#fff', 50, 'all', 0.5, 70, 55);
  sense.drawScreenImpactFlash(c.typed, camera);
  expect(c.ctx.translate).toHaveBeenCalledWith(520, 260);
  sense.triggerScreenFlash('#fff', 50, 'right', 0.55, 1200, 85);
  sense.drawScreenImpactFlash(c.typed, camera);
  expect(c.ctx.translate).toHaveBeenCalledWith(800, 320);
  c.ctx.translate.mockClear();
  sense.drawScreenImpactFlash(c.typed, camera, false);
  expect(c.ctx.translate).not.toHaveBeenCalled();
});

it('shows the material a moving boot actually touches in both belt lanes and clears on exit', () => {
  const zone: PackedZone = {
    id: 'road-ice',
    ownerModId: '__engine__',
    x: 80,
    y: 50,
    effect: 'ice',
    color: '#D4E9E0',
    radius: 40,
    w: 100,
    h: 20,
    shape: 'rect',
    strength: 1,
    ttl: 3,
  };
  const field = {
    zone,
    hw: 50,
    hh: 10,
    r: 40,
    w: 100,
    h: 20,
    isRectShape: true,
    maxStrokeAlpha: 0.32,
    maxFillAlpha: 0.24,
    time: 2,
  };
  const skier = makePlayer({ x: 91, y: 68, radius: 10, grounded: true, vx: 150, z: -32 });
  const base = makeTickSnapshot(75, [skier]);
  const frame = {
    ...base,
    arena: { ...base.arena, beltPlane: { minZ: -80, maxZ: 80, groundY: 78 } },
  };
  function paint(actor: typeof skier, material = field) {
    const c = recordCanvas();
    drawZoneActorContacts(c.typed, material, 'ice_sheet', { ...frame, players: [actor] });
    return c;
  }
  const back = paint(skier);
  const front = paint({ ...skier, z: 40 });
  expect(back.points.length).toBeGreaterThan(2);
  expect(front.points[0]![1]! - back.points[0]![1]!).toBe(72);
  for (const actor of [
    { ...skier, y: 71 },
    { ...skier, x: 150 },
    { ...skier, grounded: false },
    { ...skier, vx: 0 },
  ]) {
    expect(paint(actor).points).toHaveLength(0);
  }
  for (const z of [
    { ...zone, phase: 'telegraph' as const },
    { ...zone, ttl: 0 },
  ]) {
    expect(paint(skier, { ...field, zone: z }).points).toHaveLength(0);
  }
});
