import {
  ALL_PVE_SCROLL_STAGES,
  BELT_MELEE_Z_TOLERANCE,
  PROP_STATS,
  type PackedProp,
  type PackedPveState,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveMapTheme } from '../render/arenaTheme.js';
import { prepareCastleGatePass } from '../render/props/castleGatePass.js';
import { drawCastleGatePart } from '../render/props/castleGateSprite.js';
import { drawPlayersLayer, MascotSpringStore } from '../render/mascotDraw.js';
import { makePlayer, makePveState, makeSnapshot } from './helpers/snapshotFixtures.js';

vi.mock('../render/props/castleGateSprite.js', async (original) => {
  const real = await original<typeof import('../render/props/castleGateSprite.js')>();
  return { ...real, drawCastleGatePart: vi.fn() };
});

const { w, h, hp } = PROP_STATS.castle_gate;
const theme = resolveMapTheme('crownhold_keep');
const scenery = { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' };
const windowBounds = { left: 3100, right: 3600, top: -300, bottom: 400 };
const gate: PackedProp = {
  kind: 'castle_gate',
  id: 'belt_prop_z1_3',
  x: 3380,
  y: 220 - h * 0.5,
  z: 0,
  w,
  h,
  hp,
  maxHp: hp,
  vx: 0,
  vy: 0,
  state: 'intact',
};
const calls = vi.mocked(drawCastleGatePart);
const translate = vi.fn();
const ctx = {
  translate,
  save: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  roundRect: vi.fn(),
  fill: vi.fn(),
  fillRect: vi.fn(),
  stroke: vi.fn(),
} as unknown as CanvasRenderingContext2D;

function snapshot(props: PackedProp[], style?: PackedPveState['stageStyle']): ServerSnapshot {
  return makeSnapshot({
    arena: { ...makeSnapshot().arena, beltPlane: scenery, props },
    pveState: makePveState({ stageStyle: style }),
  });
}

describe('Campaign gate crossing', () => {
  beforeEach(() => {
    calls.mockClear();
    translate.mockClear();
  });
  it('occludes the closed gate and its two stone walls according to lane depth', () => {
    const pass = prepareCastleGatePass(
      ctx,
      snapshot([gate], 'belt_scroll'),
      theme,
      windowBounds,
      0,
      1,
    )!;
    const parts = () => calls.mock.calls.map(([, part]) => part);
    expect(parts()).toEqual(['closed_approach']);
    pass(-BELT_MELEE_Z_TOLERANCE - 1);
    expect(parts()).toEqual(['closed_approach']);
    pass(-BELT_MELEE_Z_TOLERANCE);
    expect(parts()).toEqual(['closed_approach', 'masonry']);
    pass(-1);
    expect(parts()).toHaveLength(2);
    pass(0);
    expect(parts()).toEqual(['closed_approach', 'masonry', 'leaves']);
    pass(BELT_MELEE_Z_TOLERANCE - 1);
    expect(parts()).toHaveLength(3);
    pass(BELT_MELEE_Z_TOLERANCE);
    expect(parts()).toEqual(['closed_approach', 'masonry', 'leaves', 'near']);
    pass(scenery.maxZ);
    expect(parts()).toEqual(['closed_approach', 'masonry', 'leaves', 'near', 'front_wall']);
    expect(translate.mock.calls).toEqual(Array(5).fill([gate.x, gate.y]));
    expect(
      calls.mock.calls.every(
        ([, part, size, biome, depth, , scale]) =>
          size === gate &&
          biome === 'keep' &&
          depth === (part === 'front_wall' ? scenery.maxZ : scenery.minZ) &&
          scale === 1,
      ),
    ).toBe(true);
  });

  it('lets the standard actor layer traverse the rear, central and front lanes in sorted order', () => {
    const frame = snapshot([gate], 'belt_scroll');
    const pass = prepareCastleGatePass(ctx, frame, theme, windowBounds, 0, 1)!;
    const observed: Array<[number, string | undefined]> = [];
    const actors = [70, -65, 0].map((z, i) => makePlayer({ id: 'p' + i, z, x: 9000 }));
    drawPlayersLayer(
      ctx,
      actors,
      frame.arena,
      new MascotSpringStore(),
      0,
      null,
      windowBounds,
      theme,
      1,
      false,
      false,
      frame.pveState,
      (z) => {
        pass(z);
        observed.push([z, calls.mock.calls.at(-1)?.[1]]);
      },
    );
    expect(observed).toEqual([
      [-65, 'closed_approach'],
      [0, 'leaves'],
      [70, 'near'],
    ]);
  });

  it('keeps a hollow passage at the same sill on the first packed frame after destruction', () => {
    const pass = prepareCastleGatePass(ctx, snapshot([]), theme, windowBounds, 0, 1)!;
    pass(Infinity);
    expect(calls.mock.calls.map(([, part]) => part)).toEqual([
      'approach',
      'masonry',
      'splinters',
      'near',
    ]);
    expect(translate.mock.calls).toEqual(Array(4).fill([gate.x, scenery.groundY - h * 0.5]));
    calls.mockClear();
    const closed = prepareCastleGatePass(
      ctx,
      snapshot([{ ...gate, hp: 25, state: 'cracked' }]),
      theme,
      windowBounds,
      0,
      1,
    )!;
    closed(Infinity);
    const leaves = calls.mock.calls.filter(([, part]) => part === 'leaves');
    expect(leaves).toHaveLength(1);
    expect(leaves[0]![5]).toBe(2);
    expect(calls.mock.calls.some(([, part]) => part === 'splinters')).toBe(false);
  });

  it('uses a custom gate’s real height, elevation and depth; retains the buttress at the viewport edge', () => {
    const custom = { ...gate, id: 'other', x: 1410, y: 109, z: 61, w: 76, h: 150 };
    const bounds = { ...windowBounds, left: 1505, right: 1750 };
    const pass = prepareCastleGatePass(ctx, snapshot([custom], 'arena'), theme, bounds, 0, 2)!;
    pass(17);
    expect(calls.mock.calls.at(-1)?.[1]).toBe('masonry');
    pass(61);
    expect(calls.mock.calls.at(-1)?.[1]).toBe('leaves');
    pass(Infinity);
    expect(translate.mock.calls).toEqual(Array(4).fill([custom.x, 170]));
    expect(
      calls.mock.calls.every(
        ([, , size, , rear]) => size === custom && rear === scenery.minZ - custom.z,
      ),
    ).toBe(true);
    calls.mockClear();
    expect(
      prepareCastleGatePass(ctx, snapshot([], 'walkable_town'), theme, windowBounds, 0),
    ).toBeUndefined();
    expect(prepareCastleGatePass(ctx, snapshot([]), theme, bounds, 0)).toBeUndefined();
    expect(prepareCastleGatePass(ctx, makeSnapshot(), theme, windowBounds, 0)).toBeUndefined();
    expect(calls).not.toHaveBeenCalled();
  });

  it('places every breached campaign portal at its authored prop in its own biome', () => {
    let count = 0;
    for (const stage of ALL_PVE_SCROLL_STAGES) {
      for (const site of stage.zones
        .flatMap((zone) => zone.props)
        .filter((p) => p.kind === 'castle_gate')) {
        calls.mockClear();
        translate.mockClear();
        const frame = makeSnapshot({
          arena: { ...makeSnapshot().arena, beltPlane: stage.beltPlane, props: [] },
          pveState: makePveState({ missionId: stage.missionId, stageStyle: 'belt_scroll' }),
        });
        const bounds = { ...windowBounds, left: site.x - 100, right: site.x + 100 };
        prepareCastleGatePass(ctx, frame, theme, bounds, 0)?.(Infinity);
        expect(calls.mock.calls.map(([, part]) => part)).toEqual([
          'approach',
          'masonry',
          'splinters',
          'near',
        ]);
        expect(translate.mock.calls[0]).toEqual([
          site.x,
          stage.beltPlane.groundY + site.z - h * 0.5,
        ]);
        expect(calls.mock.calls[0]?.[3]).toBe(stage.beltPlane.biomeTheme);
        count++;
      }
    }
    expect(count).toBeGreaterThan(10);
  });
});
