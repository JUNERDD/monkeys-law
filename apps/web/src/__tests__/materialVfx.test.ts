import {
  getPlatformSurfaceYAtX,
  type PackedEntity,
  type PackedPlatform,
  type PackedZone,
} from '@monkeys-law/shared';
import { expect, it, vi } from 'vitest';
import { drawTreasureChestGlint } from '../render/props/propAuras.js';
import { drawEventOrModZone } from '../render/events/eventZoneDraw.js';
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
    scale: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: record,
    lineTo: record,
    quadraticCurveTo: record,
    bezierCurveTo: record,
    ellipse: vi.fn(),
    fill: vi.fn(),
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
