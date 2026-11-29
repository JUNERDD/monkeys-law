import type { PackedEntity } from '@monkeys-law/shared';
import { expect, it, vi } from 'vitest';
import { drawTreasureChestGlint } from '../render/props/propAuras.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import * as weapons from '../render/weapons/weaponVectorDraw.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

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
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  };
  return { ctx, typed: ctx as unknown as CanvasRenderingContext2D, points };
}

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
