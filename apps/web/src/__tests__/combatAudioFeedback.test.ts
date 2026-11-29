import {
  decodeBinarySnapshot,
  encodeBinarySnapshot,
  isFastValidSnapshotMessage,
} from '@monkeys-law/shared';
import type { PackedEntity, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { SnapshotInterpolator } from '../render/interpolator.js';
import { handleIncomingSnapshot } from '../ui/app/snapshotEventHandler.js';
import type { TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import {
  makePlayer,
  makePveState,
  makeSnapshot,
  makeTickSnapshot,
} from './helpers/snapshotFixtures.js';

function session() {
  const play = vi.fn();
  const deps = {
    interpolator: new SnapshotInterpolator(),
    sfx: { play, playAnnouncer: vi.fn() },
    refs: {
      localPlayerIdRef: { current: 'p1' },
      latestLocalPlayerRef: { current: null },
      currentPhaseRef: { current: 'ROUND_ACTIVE' },
      isPveModeRef: { current: false },
      localeRef: { current: 'en' },
      rendererRef: { current: null },
      lastSensoryFrameRef: { current: null },
      lastCountdownSecRef: { current: null },
    },
    setRevealCards: vi.fn(),
    setHudSnapshot: vi.fn(),
    mergeServerPveProgress: vi.fn(),
    pushToast: vi.fn(),
  } as unknown as TransportCallbackDeps;
  return {
    play,
    follow(id: string) {
      deps.refs.localPlayerIdRef.current = id;
    },
    push(tick: number, players: PackedPlayer[], extra?: Partial<ServerSnapshot>) {
      handleIncomingSnapshot(deps, makeTickSnapshot(tick, players, extra));
    },
  };
}

function column(overrides: Partial<PackedEntity> = {}): PackedEntity {
  return {
    id: 'column',
    kind: 'lightning_strike',
    ownerModId: '__engine__',
    visualKind: 'lightning_bolt',
    shape: 'column',
    x: 0,
    y: -220,
    z: 0,
    w: 74,
    h: 640,
    vx: 0,
    vy: 0,
    radius: 37,
    solid: false,
    color: '#facc15',
    emoji: null,
    ttl: 0.95,
    tag: 'boss_strike',
    phase: 'telegraph',
    ...overrides,
  };
}

function discharge(id: 'boom' | 'zap', x: number, y: number, offset = 0): ServerSnapshot['events'] {
  return [
    { k: 'sfx', id, x, y, pitch: 0.85 },
    { k: 'fx', preset: 'lightning', x, y: y + offset, color: '#facc15', count: 6 },
    { k: 'fx', preset: 'shockwave', x, y: y + 2 * offset, color: '#FACC15', count: 1 },
  ];
}

describe('combat cues on the received snapshot path', () => {
  it('plays a windup only after commitment and replaces exactly one authoritative release', () => {
    const { play, push } = session();
    const quick = makePlayer({ actionState: 'smash_charge', actionTick: 2 });
    push(10, [quick]);
    push(11, [makePlayer({ actionState: 'forward_tilt' })], {
      events: [{ k: 'sfx', id: 'whoosh', x: 0, y: 0, pitch: 1.1 }],
    });
    expect(play).toHaveBeenCalledExactlyOnceWith('whoosh', {
      focus: 'self',
      x: 0,
      y: 0,
      pitch: 1.1,
    });
    play.mockClear();
    push(12, [quick]);
    push(13, [makePlayer({ actionState: 'smash_charge', actionTick: 3 })]);
    push(14, [makePlayer({ actionState: 'smash_charge', actionTick: 4 })]);
    const released = makePlayer({ actionState: 'side_smash', actionTick: 0 });
    const echo = { events: [{ k: 'sfx', id: 'whoosh', x: 0, y: 0, pitch: 0.9 }] } as const;
    push(15, [released], { events: [...echo.events] });
    push(14, [quick]);
    push(15, [released], { events: [...echo.events] });
    push(16, [released]);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['smash_charge', 'smash_release']);
    expect(play).toHaveBeenLastCalledWith('smash_release', { focus: 'self', pitch: 0.9 });
  });

  it('plays one landing on a continuous descent and stays silent on spawn or reposition', () => {
    const { play, push } = session();
    const falling = makePlayer({ y: -20, vy: 550, grounded: false, actionState: 'fall' });
    push(10, [falling]);
    push(11, [makePlayer()]);
    push(10, [falling]);
    push(12, [makePlayer()]);
    expect(play).toHaveBeenCalledExactlyOnceWith('land', {
      focus: 'self',
      vol: expect.any(Number),
    });
    play.mockClear();
    push(13, [falling]);
    push(14, [makePlayer({ x: 500 })]);
    push(15, [{ ...falling, actionState: 'respawn' }]);
    push(16, [makePlayer()]);
    push(17, [falling]);
    push(35, [makePlayer()]);
    expect(play).toHaveBeenCalledTimes(0);
  });

  it('keeps local action cues across consecutive active PvE waves', () => {
    const { play, push } = session();
    const pveState = makePveState({ waveIndex: 1 });
    push(10, [makePlayer({ y: -20, vy: 550, grounded: false, actionState: 'fall' })], {
      pveState,
      round: 1,
    });
    push(11, [makePlayer()], { pveState: { ...pveState, waveIndex: 2 }, round: 2 });
    expect(play).toHaveBeenCalledExactlyOnceWith('land', {
      focus: 'self',
      vol: expect.any(Number),
    });
  });

  it('coalesces simultaneous telegraphs and warns again when a new column overlaps the first', () => {
    const { play, push } = session();
    const hero = makePlayer({ z: 12 });
    const arena = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -200, maxZ: 200, groundY: 0, biomeTheme: 'keep' },
    };
    push(10, [hero], { arena });
    push(11, [hero], { arena, entities: [column({ z: 160 })] });
    push(12, [hero], { arena, entities: [column({ tag: 'thunder_overdrive' })] });
    const a = column(),
      b = column({ id: 'next', x: 48 }),
      c = column({ id: 'third', x: -26 });
    push(13, [hero], { arena, entities: [a, b] });
    push(14, [hero], { arena, entities: [b, a] });
    push(15, [hero], { arena, entities: [a, b, c] });
    push(16, [hero], { arena, entities: [c, a] });
    expect(play.mock.calls).toEqual([['danger_warning'], ['danger_warning']]);
  });

  it('uses the damaging lane and footprint for columns, meteor circles and vent zones', () => {
    const { play, push } = session();
    const hero = makePlayer(),
      farLane = makePlayer({ z: 120 });
    const arena = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -200, maxZ: 200, groundY: 0, biomeTheme: 'keep' },
    };
    const bolt = column({ tag: 'lightning_storm' });
    delete bolt.z;
    push(1, [farLane], { arena });
    push(2, [farLane], { arena, entities: [bolt] });
    expect(play).not.toHaveBeenCalled();
    push(3, [hero], { arena, entities: [bolt] });
    expect(play.mock.calls).toEqual([['danger_warning']]);
    const vent = {
      id: 'vent',
      ownerModId: '__engine__',
      effect: 'custom',
      strength: 0,
      color: '#f80',
      x: 0,
      y: -12,
      radius: 56,
      ttl: 0.6,
      w: 110,
      h: 34,
      shape: 'rect',
      tag: 'magma_vent',
      phase: 'telegraph',
    } as const;
    push(4, [farLane], { arena, zones: [vent] });
    push(5, [hero], { arena, zones: [vent] });
    const meteor = column({ id: 'landing', tag: 'meteor_telegraph', x: 100, y: 90 });
    push(6, [hero], { arena, entities: [meteor] }); // Outside the blast circle in the AABB corner.
    push(7, [hero], { arena, entities: [{ ...meteor, x: 70, y: 30 }] });
    push(8, [hero], { arena, zones: [{ ...vent, tag: 'lightning_storm' }] });
    expect(play.mock.calls).toEqual([['danger_warning'], ['danger_warning'], ['danger_warning']]);
  });

  it('waits for a fresh action edge when the local player identity changes', () => {
    const { play, push, follow } = session();
    const falling = makePlayer({ y: -20, vy: 550, grounded: false, actionState: 'fall' });
    push(1, [falling, makePlayer({ id: 'p2' })]);
    follow('p2');
    push(2, [makePlayer(), makePlayer({ id: 'p2', actionState: 'side_smash' })]);
    expect(play).not.toHaveBeenCalled();
  });

  it('keeps the exact offset deployment as the sound source and preserves caster focus in a crowd', () => {
    const { play, push } = session();
    const caster = makePlayer({ x: 348.2, y: 403.3, fighterId: 'voltbean' });
    const rival = makePlayer({ id: 'p2', x: 390.2, y: 403.3, fighterId: 'bramble' });
    const x = 390.221,
      y = 403.333;
    const coil = column({
      id: 'coil',
      kind: 'tesla_pylon',
      tag: 'tesla_pylon',
      x: 390.2,
      y: 403.3,
    });
    const cue = { k: 'sfx', id: 'zap', pitch: 1.25, x, y } as const;
    push(375, [caster, rival]);
    push(
      376,
      [
        { ...caster, actionState: 'down_special' },
        { ...rival, actionState: 'special' },
      ],
      { events: [cue], entities: [coil] },
    );
    expect(play).toHaveBeenLastCalledWith('zap', { x, y, pitch: 1.25, focus: 'self' });
    push(377, [caster, { ...caster, id: 'p2' }]);
    push(
      378,
      [
        { ...caster, actionState: 'down_special' },
        { ...caster, id: 'p2', actionState: 'down_special' },
      ],
      { events: [cue, { ...cue }], entities: [coil, { ...coil, id: 'other-coil' }] },
    );
    expect(play).toHaveBeenLastCalledWith('zap', { x, y, pitch: 1.25 });
  });

  it('recognizes the receiver and an unambiguous attacker but leaves simultaneous contacts unassigned', () => {
    const { play, push } = session();
    const hero = makePlayer();
    const enemy = makePlayer({ id: 'e1', x: 70 });
    const second = makePlayer({ id: 'e2', x: 200 });
    const hit = (x: number) => ({ k: 'sfx', id: 'hit_light', x, y: 0 }) as const;
    push(1, [hero, enemy, second]);
    push(2, [{ ...hero, comboCount: 1 }, { ...enemy, damagePct: 8 }, second], {
      events: [hit(70)],
    });
    expect(play).toHaveBeenLastCalledWith('hit_light', { x: 70, y: 0, focus: 'self' });
    push(3, [{ ...hero, damagePct: 4 }, { ...enemy, comboCount: 1 }, second], { events: [hit(0)] });
    expect(play).toHaveBeenLastCalledWith('hit_light', { x: 0, y: 0, focus: 'self' });
    push(
      4,
      [
        { ...hero, damagePct: 4, comboCount: 1 },
        { ...enemy, damagePct: 20 },
        { ...second, damagePct: 15 },
      ],
      { events: [hit(70), hit(200)] },
    );
    expect(play.mock.calls.slice(-2)).toEqual([
      ['hit_light', { x: 70, y: 0 }],
      ['hit_light', { x: 200, y: 0 }],
    ]);
    const rivalSwing = makePlayer({ id: 'e2', x: 200, actionState: 'jab_1' });
    push(5, [hero, enemy, rivalSwing], { events: [{ k: 'sfx', id: 'whoosh', x: 200, y: 0 }] });
    expect(play).toHaveBeenLastCalledWith('whoosh', { x: 200, y: 0, focus: 'other' });
  });
});

describe('thunder on the received snapshot path', () => {
  it('plays a single thunder cue when a legacy wave countdown precedes the discharge', () => {
    const { play, push } = session();
    const x = 25,
      y = 160;
    const packet = {
      phase: 'ROUND_INTRO',
      round: 2,
      phaseTimeLeftSec: 2,
      pveState: makePveState({ waveIndex: 2 }),
      entities: [column({ x, y: 0, phase: 'active' })],
      events: [
        { k: 'sfx', id: 'countdown_tick' },
        { k: 'voice', id: 'announce_ready' },
        ...discharge('zap', x, y),
      ],
    } satisfies Partial<ServerSnapshot>;
    push(20, [], packet);
    push(20, [], packet);
    expect(play.mock.calls).toEqual([['thunder_strike', { x, y }]]);
  });

  it('reads a first-packet impact in both wire formats and preserves colocated arcs and explosions', () => {
    const x = 30,
      y = 160;
    const msg = {
      type: 'SNAPSHOT',
      snapshot: makeSnapshot({
        events: [
          { k: 'sfx', id: 'zap', x, y, pitch: 0.85 },
          ...discharge('boom', x, y),
          { k: 'sfx', id: 'boom', x, y },
          { k: 'fx', preset: 'flame', x, y, count: 6 },
          { k: 'fx', preset: 'shockwave', x, y, count: 1 },
          ...discharge('boom', x + 125, y - 240, 20),
        ],
      }),
    } as const;
    for (const decoded of [
      JSON.parse(JSON.stringify(msg)),
      decodeBinarySnapshot(encodeBinarySnapshot(msg)),
    ]) {
      if (!isFastValidSnapshotMessage(decoded)) throw new Error('Invalid snapshot after transport');
      const { play, push } = session();
      const snap = decoded.snapshot;
      push(snap.tick, snap.players, snap);
      push(snap.tick, snap.players, snap);
      push(snap.tick - 1, snap.players, { events: snap.events });
      expect(play.mock.calls).toEqual([
        ['zap', { x, y, pitch: 0.85 }],
        ['thunder_strike', { x, y }],
        ['boom', { x, y }],
        ['thunder_strike', { x: x + 125, y: y - 240 }],
      ]);
    }
  });

  it('keeps a warning and its short windup separate from a road column reaching the active phase', () => {
    const { play, push } = session();
    const arena = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -200, maxZ: 200, groundY: 220, biomeTheme: 'keep' },
    };
    const hero = makePlayer({ x: 25, y: 198, z: 40 });
    const warning = column({ x: 25, y: -20, z: 40, tag: 'lightning_storm' });
    push(20, [hero], { arena });
    push(21, [hero], {
      arena,
      entities: [warning],
      events: [{ k: 'sfx', id: 'zap', x: 25, y: 198, pitch: 1.4, vol: 0.34 }],
    });
    const events = discharge('zap', 25, 260);
    const active = { ...warning, phase: 'active' } as const;
    push(24, [hero], { arena, entities: [active], events });
    // Old servers repeated the group in the next tick. Both must enter the same thunder cooldown.
    push(25, [hero], { arena, entities: [active], events });
    expect(play.mock.calls).toEqual([
      ['danger_warning'],
      ['zap', { x: 25, y: 198, pitch: 1.4, vol: 0.34 }],
      ['thunder_strike', { x: 25, y: 260 }],
      ['thunder_strike', { x: 25, y: 260 }],
    ]);
  });

  it('uses legacy reported slope and suspended impact points even when packets or the column have expired', () => {
    const { play, push } = session();
    const slope = column({ x: 30, y: -70, tag: 'lightning_rod', phase: 'active' });
    // Any surface which the column crosses can supply this common impact point.
    push(18, [], { entities: [slope], events: discharge('zap', 30, 163.64) });
    const arena = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -200, maxZ: 200, groundY: 220, biomeTheme: 'keep' },
    };
    const suspended = column({ x: 72, y: -480, z: 90, tag: 'boss_strike' });
    push(24, [], { arena, entities: [suspended] });
    push(29, [], { arena, entities: [], events: discharge('zap', 72, -210, 20) });
    expect(play.mock.calls).toEqual([
      ['thunder_strike', { x: 30, y: 163.64 }],
      ['thunder_strike', { x: 72, y: -210 }],
    ]);
  });

  it('leaves mechanical columns, ambiguous overlaps and unrelated same-position arcs on their original cues', () => {
    const x = 45,
      y = 20;
    const { play, push } = session();
    const columnAt = (tag: string) => column({ id: tag, tag, x, y: -160, phase: 'active' });
    const impact = discharge('zap', x, y, 20);
    const bolt = columnAt('thunder_overdrive');
    const bell = columnAt('auditor_bell_toll');
    push(1, [], { entities: [bell], events: impact });
    push(2, [], { entities: [bolt, bell], events: impact });
    push(3, [], { entities: [], events: impact }); // Neither overlapping source survives the packet.
    push(12, [], { entities: [{ ...bolt, phase: 'telegraph' }], events: impact });
    push(13, [], { entities: [{ ...bolt, phase: 'telegraph' }], events: impact }); // Still visibly winding up.
    push(14, [], {
      entities: [bolt],
      events: [
        { k: 'sfx', id: 'zap', x, y, pitch: 1.25, vol: 0.7 },
        { k: 'fx', preset: 'lightning', x, y, color: bolt.color, count: 4 },
        { k: 'fx', preset: 'ring', x, y, color: bolt.color, count: 1 },
        ...impact,
      ],
    });
    push(15, [], { entities: [bolt], events: discharge('zap', x, y + 900) });
    expect(play.mock.calls.map(([id]) => id)).toEqual([
      'zap',
      'zap',
      'zap',
      'zap',
      'zap',
      'zap',
      'thunder_strike',
      'zap',
    ]);
  });
});
