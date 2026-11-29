import type { PackedEntity, PackedPlatform } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { findPylonSupport } from '../render/events/pylonSupport.js';
import { makeSnapshot } from './helpers/snapshotFixtures.js';

const pylon: PackedEntity = {
  id: 'eng_tesla_173',
  ownerModId: '__engine__',
  kind: 'tesla_pylon',
  visualKind: 'tesla_pylon',
  shape: 'circle',
  x: -412.1,
  y: 160.2,
  radius: 22,
  vx: 0,
  vy: 0,
  solid: false,
  static: true,
  ttl: 5.4,
  color: '#00BBF9',
  emoji: '⚡',
};
const canopyTrunk: PackedPlatform = {
  id: 'canopy_trunk_left',
  kind: 'solid',
  state: 'intact',
  passThrough: false,
  x: -375,
  y: 240,
  w: 410,
  h: 48,
  vx: 0,
  vy: 0,
};
const w = pylon.radius * 2.12;
const h = pylon.radius * 2.44;

function drawPylon(entity: PackedEntity, platform: PackedPlatform, time: number, road?: number) {
  const translate = vi.fn(),
    curve = vi.fn(),
    rotate = vi.fn();
  const values: Record<string, unknown> = {
    globalAlpha: 1,
    translate,
    rotate,
    quadraticCurveTo: curve,
  };
  const ctx = new Proxy(values, { get: (target, key: string) => target[key] ?? (() => {}) });
  const scene = makeSnapshot();
  scene.arena.platforms = [platform];
  drawPropOrEntity(
    ctx as unknown as CanvasRenderingContext2D,
    entity,
    time,
    'en',
    undefined,
    road !== undefined,
    1,
    road,
    scene,
  );
  const lowestCurveEnd = Math.max(...curve.mock.calls.map((coords) => Number(coords[3])));
  return { translate, rotate, lowestCurveEnd };
}

describe('Volt Bean pylon deployment', () => {
  it('retracts its feet and sends a moving discharge down from the actual unsupported Sanctuary cast', () => {
    expect(findPylonSupport(pylon, pylon.y, w, h, undefined, [canopyTrunk])).toBeUndefined();
    const first = drawPylon(pylon, canopyTrunk, 0);
    const next = drawPylon(pylon, canopyTrunk, 160);
    expect(first.translate.mock.calls[0]).toEqual([pylon.x, pylon.y]);
    expect(first.lowestCurveEnd).toBeGreaterThan(0);
    expect(next.lowestCurveEnd).not.toBeCloseTo(first.lowestCurveEnd);
    expect(first.lowestCurveEnd + pylon.y + h * 0.46).toBeLessThan(216);
  });

  it('plants its shoe on the sloped surface under both feet and retracts it when the support breaks or moves away', () => {
    const seesaw = { ...canopyTrunk, kind: 'moving' as const, passThrough: true, tilt: 0.12 };
    const placed = { ...pylon, x: seesaw.x + 27, y: 216 + Math.tan(0.12) * 27 - 24 };
    expect(findPylonSupport(placed, placed.y, w, h, undefined, [seesaw])).toBe(seesaw);
    const render = drawPylon(placed, seesaw, 0);
    expect(render.rotate).toHaveBeenCalled();
    expect(render.lowestCurveEnd).toBeLessThanOrEqual(0);
    expect(
      findPylonSupport(placed, placed.y, w, h, undefined, [{ ...seesaw, state: 'broken' }]),
    ).toBeUndefined();
    expect(
      findPylonSupport(placed, placed.y, w, h, undefined, [{ ...seesaw, x: placed.x - seesaw.w }]),
    ).toBeUndefined();
    expect(findPylonSupport(placed, placed.y + 41, w, h, undefined, [seesaw])).toBeUndefined();
  });

  it('projects a Crownhold road support once, and ignores the hidden collision slab when airborne', () => {
    const road = 220;
    const placed = { ...pylon, id: 'eng_tesla_3', x: 1053, y: 200, z: 34.3 };
    const slab = { ...canopyTrunk, x: placed.x, y: road + 8, h: 16 };
    expect(findPylonSupport(placed, placed.y + placed.z, w, h, road - placed.y, [slab])).toBe(20);
    const render = drawPylon(placed, slab, 0, road);
    expect(render.translate.mock.calls[0]).toEqual([placed.x, placed.y + placed.z]);
    expect(render.lowestCurveEnd).toBeLessThanOrEqual(0);
    const airborne = { ...placed, y: 132 };
    expect(
      findPylonSupport(airborne, airborne.y + airborne.z, w, h, road - airborne.y, [slab]),
    ).toBeUndefined();
  });
});
