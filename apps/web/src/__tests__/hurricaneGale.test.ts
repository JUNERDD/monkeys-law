import { ZONE_MAX_ALPHA, type PackedEntity, type PackedZone } from '@monkeys-law/shared';
import { expect, it } from 'vitest';
import { drawEventOrModZone } from '../render/events/eventZoneDraw.js';
import { drawGaleContacts } from '../render/events/hurricaneGaleContact.js';
import { makePlayer, makeTickSnapshot } from './helpers/snapshotFixtures.js';

const gale: PackedZone = {
  id: 'eng_ev_wind_7',
  ownerModId: '__engine__',
  tag: 'hurricane_gale',
  x: 100,
  y: -42,
  w: 5200,
  h: 480,
  radius: 690,
  ttl: 5,
  effect: 'repel',
  strength: 340,
  dirX: -1,
  shape: 'rect',
  phase: 'active',
  visualKind: 'wind_tunnel',
  color: '#9DD6CB',
};
const bounds = { left: -600, top: -318, right: 800, bottom: 361 };

function recordingCanvas() {
  const paints: { path: number[][]; brush: string; alpha: number; box: boolean }[] = [];
  const clips: number[][] = [];
  let path: number[][] = [],
    boxes: number[][] = [];
  const point = (x: number, y: number) => {
    path.push([x, y]);
  };
  const curve = (...coords: number[]) => {
    for (let i = 0; i < coords.length; i += 2) point(coords[i]!, coords[i + 1]!);
  };
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    save() {},
    restore() {},
    beginPath() {
      path = [];
      boxes = [];
    },
    closePath() {},
    rect(...coords: number[]) {
      boxes.push(coords);
    },
    clip() {
      clips.push(...boxes);
    },
    moveTo: point,
    lineTo: point,
    quadraticCurveTo: curve,
    bezierCurveTo: curve,
    fill() {
      paints.push({ path, brush: this.fillStyle, alpha: this.globalAlpha, box: boxes.length > 0 });
    },
    stroke() {
      paints.push({
        path,
        brush: this.strokeStyle,
        alpha: this.globalAlpha,
        box: boxes.length > 0,
      });
    },
  };
  return { typed: ctx as unknown as CanvasRenderingContext2D, paints, clips };
}

it('clips open air currents to the physical range without painting a full field in either quality', () => {
  for (const phase of ['telegraph', 'active'] as const) {
    for (const low of [true, false]) {
      const c = recordingCanvas(),
        z = { ...gale, phase };
      drawEventOrModZone(c.typed, z, 3546, 'zh-CN', bounds, 220, undefined, false, undefined, low);
      expect(c.clips).toEqual([[-2500, -282, 5200, 480]]);
      expect(c.paints.filter((p) => p.path.length).length).toBeGreaterThan(7);
      expect(c.paints.every((p) => !p.box && p.alpha <= ZONE_MAX_ALPHA)).toBe(true);
    }
  }
});

it('uses the event direction from an earlier packet and holds the material stationary under reduced motion', () => {
  const z = { ...gale, dirX: undefined, phase: undefined };
  const frame = makeTickSnapshot(22, [], {
    arenaEvents: [
      {
        id: 'arena_ev_1',
        kind: 'hurricane_gale',
        phase: 'active',
        dirX: -1,
        progress: 0.2,
        timeLeftSec: 5,
      },
    ],
  });
  function paint(dirX: number, clock: number, reduced: boolean) {
    const c = recordingCanvas();
    drawEventOrModZone(c.typed, z, clock, 'en', bounds, undefined, undefined, reduced, {
      ...frame,
      arenaEvents: [{ ...frame.arenaEvents![0]!, dirX }],
    });
    return c.paints;
  }
  expect(paint(-1, 21, true)).toEqual(paint(-1, 3410, true));
  expect(paint(1, 21, true)).not.toEqual(paint(-1, 21, true));
  expect(paint(-1, 21, false)).not.toEqual(paint(-1, 3410, false));
});

it('projects only eligible bodies into their lanes and puts slip dust below the downwind boot', () => {
  const runner = makePlayer({ x: 20, y: 198, z: 90, vx: -60, grounded: true, radius: 20 });
  const excluded = [
    { ...runner, x: 100, y: 219 }, // Center below bottom + radius; projected lane would appear inside.
    { ...runner, x: 180, actionState: 'ledge_hang' as const },
    { ...runner, x: 245, lifecycle: 'ELIMINATED' as const },
  ];
  const entity: PackedEntity = {
    id: 'gear',
    ownerModId: '__engine__',
    kind: 'gear',
    x: 280,
    y: 170,
    z: -50,
    vx: -48,
    vy: 0,
    radius: 10,
    solid: false,
    color: '#C59468',
    emoji: null,
    ttl: 1,
  };
  const base = makeTickSnapshot(2, [runner, ...excluded]);
  const frame = {
    ...base,
    arena: { ...base.arena, beltPlane: { groundY: 220, minZ: -140, maxZ: 140 } },
    entities: [entity, { ...entity, id: 'post', x: 390, static: true }],
  };
  const c = recordingCanvas();
  drawGaleContacts(c.typed, gale, frame, bounds, -1, 1, 0.33, false);
  expect(c.paints.length).toBe(4); // Shoulder, two boot-dust tones and the moving object.
  expect(c.paints[0]!.path[0]![0]).toBeGreaterThan(runner.x);
  expect(c.paints[0]!.path.at(-1)![0]).toBeLessThan(runner.x);
  expect(c.paints[1]!.path[0]![1]).toBeGreaterThan(300);
  expect(c.paints[3]!.path[0]![1]).toBeLessThan(120);
  const calm = recordingCanvas();
  drawGaleContacts(calm.typed, { ...gale, phase: 'telegraph' }, frame, bounds, -1, 1, 0.3, false);
  drawGaleContacts(calm.typed, { ...gale, ttl: 0 }, frame, bounds, -1, 1, 0.3, false);
  expect(calm.paints).toHaveLength(0);
  const standing = recordingCanvas();
  drawGaleContacts(
    standing.typed,
    gale,
    { ...frame, players: [{ ...runner, vx: 60 }], entities: [] },
    bounds,
    -1,
    1,
    0.3,
    false,
  );
  expect(standing.paints).toHaveLength(1);
});
