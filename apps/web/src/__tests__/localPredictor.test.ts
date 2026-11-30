import { DT, GRAVITY_Y } from '@monkeys-law/shared';
import type { PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../i18n/index.js';
import type { InputFramePayload } from '../input/types.js';
import { SnapshotInterpolator } from '../render/interpolator.js';
import { LocalPlayerPredictor } from '../render/interpolator/localPredictor.js';
import { computeArenaSafeInsets } from '../ui/app/arenaSafeInsets.js';
import { handleIncomingSnapshot } from '../ui/app/snapshotEventHandler.js';
import type { TransportCallbackDeps } from '../ui/app/transportCallbacks.js';
import { makePlayer, makePveState, makeTickSnapshot } from './helpers/snapshotFixtures.js';

function makeInput(seq: number, overrides: Partial<InputFramePayload> = {}): InputFramePayload {
  return {
    seq,
    moveX: 0,
    moveY: 0,
    jump: false,
    attack: false,
    special: false,
    shield: false,
    ...overrides,
  };
}

function makeDeckSnapshot(
  tick: number,
  players: PackedPlayer[],
  overrides: Partial<ServerSnapshot> = {},
): ServerSnapshot {
  const base = makeTickSnapshot(tick, players, overrides);
  return {
    ...base,
    arena: {
      ...base.arena,
      gravityY: GRAVITY_Y,
      platforms: overrides.arena?.platforms ?? [
        {
          id: 'main_deck',
          x: 0,
          y: 220,
          w: 1200,
          h: 40,
          kind: 'solid',
          passThrough: false,
          vx: 0,
          vy: 0,
          state: 'intact',
        },
      ],
    },
  };
}

describe('LocalPlayerPredictor & SnapshotInterpolator integration', () => {
  it('starts to fall when predicted depth input moves off a center-lane catwalk', () => {
    const predictor = new LocalPlayerPredictor();
    const player = makePlayer({ id: 'p1', x: 0, y: 78, z: 24, grounded: true, lastAckSeq: 0 });
    const initial = makeDeckSnapshot(1, [player]);
    const snap: ServerSnapshot = {
      ...initial,
      arena: {
        ...initial.arena,
        beltPlane: { minZ: -140, maxZ: 140, groundY: 200 },
        platforms: [
          ...initial.arena.platforms,
          {
            id: 'catwalk',
            x: 0,
            y: 110,
            w: 240,
            h: 20,
            kind: 'passthrough',
            passThrough: true,
            vx: 0,
            vy: 0,
            state: 'intact',
            styleTag: 'catwalk',
          },
        ],
      },
      pveState: makePveState({ stageStyle: 'belt_scroll' }),
    };
    predictor.onServerSnapshot(snap, player.id, 1000);
    predictor.recordInputFrame(makeInput(1, { moveY: 1 }));
    const leftWalkway = predictor.sample(1034, DT, player.id);
    expect(leftWalkway?.z).toBeGreaterThan(28);
    expect(leftWalkway?.grounded).toBe(false);
    const falling = predictor.sample(1068, DT, player.id);
    expect(falling?.y).toBeGreaterThan(player.y);
  });

  it('stays inactive on legacy snapshots without lastAckSeq and preserves backward compatibility', () => {
    const predictor = new LocalPlayerPredictor();
    const interp = new SnapshotInterpolator(20, 75);
    interp.attachLocalPredictor(predictor);

    const s1 = makeDeckSnapshot(1, [makePlayer({ id: 'p1', x: 0, y: 178 })]);
    const s2 = makeDeckSnapshot(2, [makePlayer({ id: 'p1', x: 100, y: 178 })]);
    interp.push(s1, 1000);
    predictor.onServerSnapshot(s1, 'p1', 1000);
    interp.push(s2, 1100);
    predictor.onServerSnapshot(s2, 'p1', 1100);

    expect(predictor.isPredicting()).toBe(false);
    expect(predictor.sample(1125, 0.016, 'p1')).toBeNull();

    const frame = interp.sample(1125, {
      playerId: 'p1',
      aimX: 1,
      aimY: 0,
      hasAim: false,
      predictionDtSec: 0.016,
    });
    // Falls back to low-delay 28ms local interpolation (1125 - 28 = 1097 -> x = 97)
    expect(frame?.snapshot.players[0]?.x).toBeCloseTo(97, 3);
  });

  it('delivers 0-frame startup via partial-tick visual projection and coalesces multi-packet bursts into 1 30Hz step', () => {
    const single = new LocalPlayerPredictor();
    const burst = new LocalPlayerPredictor();
    const snap = makeDeckSnapshot(1, [
      makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 0 }),
    ]);

    single.onServerSnapshot(snap, 'p1', 1000);
    burst.onServerSnapshot(snap, 'p1', 1000);
    expect(single.isPredicting()).toBe(true);

    // 1 single packet vs 3 rapid chord packets inside the same 33.3ms tick!
    single.recordInputFrame(makeInput(1, { moveX: 1, jump: true }));
    burst.recordInputFrame(makeInput(1, { moveX: 1, jump: true }));
    burst.recordInputFrame(makeInput(2, { moveX: 1, jump: false }));
    burst.recordInputFrame(makeInput(3, { moveX: 1, jump: false }));

    // Frame-0 at dt = 8ms (< DT): immediate upward liftoff & horizontal startup
    const f0Single = single.sample(1008, 0.008, 'p1')!;
    const f0Burst = burst.sample(1008, 0.008, 'p1')!;
    expect(f0Single.y).toBeLessThan(178);
    expect(f0Single.x).toBeGreaterThan(0);
    expect(f0Single.actionState).toBe('jump');
    expect(f0Single.grounded).toBe(false);
    // Multi-packet burst MUST produce bit-identical motion to single packet (zero 3x speed burst!)
    expect(f0Burst.x).toBeCloseTo(f0Single.x, 6);
    expect(f0Burst.y).toBeCloseTo(f0Single.y, 6);

    // After 1 full 30Hz tick (dt = 33.33ms total), still exact match with zero extra steps
    const f1Single = single.sample(1034, DT - 0.008, 'p1')!;
    const f1Burst = burst.sample(1034, DT - 0.008, 'p1')!;
    expect(f1Burst.x).toBeCloseTo(f1Single.x, 6);
    expect(f1Burst.y).toBeCloseTo(f1Single.y, 6);
  });

  it('reconciles with lastAckSeq, replays unacked slots, and avoids phantom double-jump on ultra-low-RTT LAN ack', () => {
    const predictor = new LocalPlayerPredictor();
    const s0 = makeDeckSnapshot(1, [
      makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 0 }),
    ]);
    predictor.onServerSnapshot(s0, 'p1', 1000);

    // Queue 3 full 30Hz ticks of walking right (seq 1, 2, 3)
    predictor.recordInputFrame(makeInput(1, { moveX: 1 }));
    const p1 = predictor.sample(1033, DT, 'p1')!;
    predictor.recordInputFrame(makeInput(2, { moveX: 1 }));
    predictor.sample(1067, DT, 'p1');
    predictor.recordInputFrame(makeInput(3, { moveX: 1 }));
    const beforeReconcile = predictor.sample(1100, DT, 'p1')!;

    // Authoritative snapshot arrives acking seq=1 with exact matching state from tick 1
    const s1 = makeDeckSnapshot(2, [
      makePlayer({
        id: 'p1',
        x: p1.x,
        y: p1.y,
        vx: p1.vx,
        vy: p1.vy,
        grounded: p1.grounded,
        lastAckSeq: 1,
      }),
    ]);
    predictor.onServerSnapshot(s1, 'p1', 1100);
    const afterReconcile = predictor.sample(1100, 0, 'p1')!;
    // Replaying unacked seq 2 & 3 preserves exact predicted trajectory with zero snap
    expect(afterReconcile.x).toBeCloseTo(beforeReconcile.x, 2);

    // Ultra-low-RTT LAN test: jump pressed inside open pendingSlot, server acks it 10ms later
    const lanPred = new LocalPlayerPredictor();
    lanPred.onServerSnapshot(s0, 'p1', 2000);
    lanPred.recordInputFrame(makeInput(1, { jump: true }));
    lanPred.sample(2010, 0.01, 'p1');
    // Server already processed seq=1 jump and reports airborne jumpsLeft=1
    const lanAck = makeDeckSnapshot(2, [
      makePlayer({
        id: 'p1',
        x: 0,
        y: 158,
        vx: 0,
        vy: -570,
        grounded: false,
        jumpsLeft: 1,
        actionState: 'jump',
        lastAckSeq: 1,
      }),
    ]);
    lanPred.onServerSnapshot(lanAck, 'p1', 2015);
    const afterLan = lanPred.sample(2050, DT, 'p1')!;
    // Must NOT consume pending jump a second time (jumpsLeft remains 1, not 0!)
    expect(afterLan.jumpsLeft).toBe(1);
  });

  it('mirrors invertControls, honors speed/jump/gravity multipliers, and keeps belt depth clamped while crossing a legacy encounter boundary', () => {
    const predictor = new LocalPlayerPredictor();
    const beltSnap = makeDeckSnapshot(
      1,
      [
        makePlayer({
          id: 'p1',
          x: 490,
          y: 178,
          z: 120,
          grounded: true,
          invertControls: true,
          speedMult: 1.5,
          jumpMult: 1.3,
          gravityMult: 0.6,
          lastAckSeq: 0,
        }),
      ],
      {
        arena: {
          ...makeDeckSnapshot(1, []).arena,
          beltPlane: { minZ: -140, maxZ: 140, groundY: 200 },
        },
        pveState: makePveState({
          stageStyle: 'belt_scroll',
          scrollBounds: {
            minX: 100,
            maxX: 520,
            locked: true,
            goArrow: false,
            zoneIndex: 1,
            totalZones: 3,
          },
        }),
      },
    );
    predictor.onServerSnapshot(beltSnap, 'p1', 1000);

    // Inverted X crosses the old encounter edge while inverted depth stays on the road.
    predictor.recordInputFrame(makeInput(1, { moveX: -1, moveY: -1 }));
    let res = predictor.sample(1034, DT, 'p1')!;
    expect(res.facing).toBe(1);
    expect(res.x).toBeGreaterThan(490);
    expect(res.z).toBeGreaterThan(120);

    for (let i = 2; i <= 7; i++) {
      predictor.recordInputFrame(makeInput(i, { moveX: -1, moveY: -1 }));
      res = predictor.sample(1034 + i * 34, DT, 'p1')!;
    }
    expect(res.x).toBeGreaterThan(520);
    expect(res.z).toBe(140);
  });

  it('hard-yields on hitstun, specials, mounts, moving/tilting platforms, fixtures, and bouncy zones while allowing melee air drift', () => {
    const predictor = new LocalPlayerPredictor();

    // Allowed during melee (jab_1): moves horizontally while keeping server actionState & facing
    const meleeSnap = makeDeckSnapshot(1, [
      makePlayer({
        id: 'p1',
        x: 0,
        y: 178,
        grounded: true,
        facing: 1,
        actionState: 'jab_1',
        lastAckSeq: 1,
      }),
    ]);
    predictor.onServerSnapshot(meleeSnap, 'p1', 1000);
    expect(predictor.isPredicting()).toBe(true);
    predictor.recordInputFrame(makeInput(2, { moveX: -1 }));
    const meleeOut = predictor.sample(1034, DT, 'p1')!;
    expect(meleeOut.x).toBeLessThan(0);
    expect(meleeOut.actionState).toBe('jab_1');
    expect(meleeOut.facing).toBe(1);

    // Yield states
    const yieldSnapshots: ServerSnapshot[] = [
      makeDeckSnapshot(2, [makePlayer({ id: 'p1', hitstunTicks: 6, lastAckSeq: 2 })]),
      makeDeckSnapshot(3, [makePlayer({ id: 'p1', actionState: 'special', lastAckSeq: 3 })]),
      makeDeckSnapshot(4, [makePlayer({ id: 'p1', actionState: 'ledge_hang', lastAckSeq: 4 })]),
      makeDeckSnapshot(5, [makePlayer({ id: 'p1', lifecycle: 'FALLING', lastAckSeq: 5 })]),
      makeDeckSnapshot(6, [makePlayer({ id: 'p1', mountKind: 'war_boar', lastAckSeq: 6 })]),
      makeDeckSnapshot(7, [makePlayer({ id: 'p1', lastAckSeq: 7 })], { phase: 'ROUND_INTRO' }),
      makeDeckSnapshot(8, [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 8 })], {
        arena: {
          ...makeDeckSnapshot(8, []).arena,
          platforms: [
            {
              id: 'elev',
              x: 0,
              y: 220,
              w: 300,
              h: 40,
              kind: 'moving',
              passThrough: true,
              vx: 90,
              vy: 0,
              state: 'intact',
            },
          ],
        },
      }),
      makeDeckSnapshot(
        9,
        [makePlayer({ id: 'p1', x: 0, y: 178, grounded: false, lastAckSeq: 9 })],
        {
          zones: [
            {
              id: 'z_bounce',
              ownerModId: 'm1',
              x: 0,
              y: 178,
              radius: 80,
              effect: 'bouncy',
              strength: 300,
              color: '#F43F5E',
              ttl: 5,
            },
          ],
        },
      ),
    ];

    for (let i = 0; i < yieldSnapshots.length; i++) {
      predictor.onServerSnapshot(yieldSnapshots[i]!, 'p1', 1100 + i * 33);
      expect(predictor.isPredicting(), `snapshot index ${i} should yield`).toBe(false);
    }
  });

  it('hard-resets on impulseImmune rising edge / teleport and trips opaque-mod divergence breaker for 500ms', () => {
    const predictor = new LocalPlayerPredictor();
    const s1 = makeDeckSnapshot(1, [
      makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, impulseImmune: false, lastAckSeq: 0 }),
    ]);
    predictor.onServerSnapshot(s1, 'p1', 1000);
    predictor.recordInputFrame(makeInput(1, { moveX: 1 }));
    predictor.sample(1034, DT, 'p1');

    // Short 60px mod teleport sets impulseImmune true -> hard snap without smoothing lag
    const teleportSnap = makeDeckSnapshot(2, [
      makePlayer({ id: 'p1', x: 60, y: 178, grounded: true, impulseImmune: true, lastAckSeq: 1 }),
    ]);
    predictor.onServerSnapshot(teleportSnap, 'p1', 1034);
    expect(predictor.sample(1034, 0, 'p1')?.x).toBeCloseTo(60, 4);

    // Opaque mod pushes player by +40u on 2 consecutive acked ticks -> trips 500ms divergence yield
    predictor.recordInputFrame(makeInput(2, { moveX: 0 }));
    predictor.sample(1068, DT, 'p1');
    predictor.onServerSnapshot(
      makeDeckSnapshot(3, [
        makePlayer({ id: 'p1', x: 100, y: 178, vx: 220, impulseImmune: false, lastAckSeq: 2 }),
      ]),
      'p1',
      1068,
    );
    expect(predictor.isPredicting()).toBe(true); // 1st divergence: re-anchors & smooths

    predictor.recordInputFrame(makeInput(3, { moveX: 0 }));
    predictor.sample(1102, DT, 'p1');
    predictor.onServerSnapshot(
      makeDeckSnapshot(4, [
        makePlayer({ id: 'p1', x: 160, y: 178, vx: 300, impulseImmune: false, lastAckSeq: 3 }),
      ]),
      'p1',
      1102,
    );
    expect(predictor.isPredicting()).toBe(false); // 2nd consecutive divergence -> yield for 500ms!

    // Still yielding at +300ms
    predictor.onServerSnapshot(
      makeDeckSnapshot(12, [makePlayer({ id: 'p1', x: 160, y: 178, vx: 0, lastAckSeq: 4 })]),
      'p1',
      1400,
    );
    expect(predictor.isPredicting()).toBe(false);

    // Resumes cleanly after 500ms window expires
    predictor.onServerSnapshot(
      makeDeckSnapshot(20, [makePlayer({ id: 'p1', x: 160, y: 178, vx: 0, lastAckSeq: 5 })]),
      'p1',
      1650,
    );
    expect(predictor.isPredicting()).toBe(true);
  });

  it('decays reconciliation error exponentially (~38ms half-life) and ignores sub-0.75px quantization noise', () => {
    const predictor = new LocalPlayerPredictor();
    predictor.onServerSnapshot(
      makeDeckSnapshot(1, [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 1 })]),
      'p1',
      1000,
    );
    predictor.sample(1000, 0, 'p1');

    // Sub-0.75px quantization drift snaps cleanly to 0 error
    predictor.onServerSnapshot(
      makeDeckSnapshot(2, [
        makePlayer({ id: 'p1', x: 0.4, y: 178, grounded: true, lastAckSeq: 1 }),
      ]),
      'p1',
      1033,
    );
    expect(predictor.sample(1033, 0, 'p1')?.x).toBeCloseTo(0.4, 5);

    // Moderate 40px correction decays smoothly via exp(-18 * dtSec)
    predictor.onServerSnapshot(
      makeDeckSnapshot(3, [
        makePlayer({ id: 'p1', x: 40.4, y: 178, grounded: true, lastAckSeq: 1 }),
      ]),
      'p1',
      1066,
    );
    const immediately = predictor.sample(1066, 0, 'p1')!;
    expect(immediately.x).toBeCloseTo(0.4, 2); // visual stays continuous at previous frame
    const afterHalfLife = predictor.sample(1104.5, 0.0385, 'p1')!;
    // After ~38.5ms (1 half-life), error decayed from -40 to ~-20 -> x near ~20.4
    expect(afterHalfLife.x).toBeGreaterThan(18);
    expect(afterHalfLife.x).toBeLessThan(23);

    // 130px correction clamps error offset to <= 110px (moves at least 20px toward target immediately)
    predictor.onServerSnapshot(
      makeDeckSnapshot(4, [
        makePlayer({ id: 'p1', x: afterHalfLife.x + 130, y: 178, grounded: true, lastAckSeq: 1 }),
      ]),
      'p1',
      1130,
    );
    const clampedOut = predictor.sample(1130, 0, 'p1')!;
    expect(Math.abs(clampedOut.x - (afterHalfLife.x + 130))).toBeLessThanOrEqual(110.1);

    // > 140px teleport snaps error to 0 immediately
    predictor.onServerSnapshot(
      makeDeckSnapshot(5, [
        makePlayer({ id: 'p1', x: clampedOut.x + 200, y: 178, grounded: true, lastAckSeq: 1 }),
      ]),
      'p1',
      1160,
    );
    expect(predictor.sample(1160, 0, 'p1')?.x).toBeCloseTo(clampedOut.x + 200, 3);
  });

  it('predicts local player inside SnapshotInterpolator without altering 75ms remote interpolation and tracks predicted jump SFX context', () => {
    const interp = new SnapshotInterpolator(20, 75);
    const predictor = new LocalPlayerPredictor();
    interp.attachLocalPredictor(predictor);

    const s1 = makeDeckSnapshot(1, [
      makePlayer({ id: 'local', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 1 }),
      makePlayer({ id: 'remote', x: 0, y: 178, grounded: true }),
    ]);
    const s2 = makeDeckSnapshot(2, [
      makePlayer({ id: 'local', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 1 }),
      makePlayer({ id: 'remote', x: 100, y: 178, grounded: true }),
    ]);
    interp.push(s1, 1000);
    predictor.onServerSnapshot(s1, 'local', 1000);
    interp.push(s2, 1100);
    predictor.onServerSnapshot(s2, 'local', 1100);

    expect(predictor.getJumpFeedbackContext(null)?.sfxId).toBe('jump_whoosh');

    predictor.recordInputFrame(makeInput(2, { moveX: 1, jump: true }));
    const frame = interp.sample(1125, {
      playerId: 'local',
      aimX: 1,
      aimY: 0,
      hasAim: false,
      predictionDtSec: DT,
    })!;
    const localOut = frame.snapshot.players.find((p) => p.id === 'local')!;
    const remoteOut = frame.snapshot.players.find((p) => p.id === 'remote')!;
    expect(remoteOut.x).toBeCloseTo(50, 3);
    expect(localOut.x).toBeGreaterThan(0);
    expect(localOut.y).toBeLessThan(178);
    expect(localOut.grounded).toBe(false);
    expect(predictor.getJumpFeedbackContext(null)?.sfxId).toBe('double_jump');

    // Reconnect lastAckSeq reset (10 -> 0) hard-resets cleanly
    predictor.onServerSnapshot(
      makeDeckSnapshot(3, [makePlayer({ id: 'local', x: -10, y: 178, lastAckSeq: 10 })]),
      'local',
      1150,
    );
    predictor.onServerSnapshot(
      makeDeckSnapshot(4, [makePlayer({ id: 'local', x: -50, y: 178, lastAckSeq: 0 })]),
      'local',
      1180,
    );
    expect(predictor.sample(1180, 0, 'local')?.x).toBeCloseTo(-50, 3);
  });

  it('suppresses echoed local jump SFX in snapshotEventHandler while preserving distant remote jump SFX and computes safe insets', () => {
    const interp = new SnapshotInterpolator(20, 75);
    const predictor = new LocalPlayerPredictor();
    interp.attachLocalPredictor(predictor);
    const sfxPlay = vi.fn();

    const deps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: null },
        sampledLocalPlayerRef: { current: null },
        lastSensoryFrameRef: { current: null },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'ROUND_ACTIVE' as const },
        isPveModeRef: { current: false },
        rendererRef: { current: null },
        localeRef: { current: 'en' as const },
        messagesRef: { current: getMessages('en') },
      },
      sfx: { play: sfxPlay, playAnnouncer: vi.fn() },
      interpolator: interp,
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setRevealCards: vi.fn(),
      setHudSnapshot: vi.fn(),
    } as unknown as TransportCallbackDeps;

    const now = performance.now();
    predictor.recordLocalJumpSfx('jump_whoosh', 100, 178, now);

    const snap = makeDeckSnapshot(5, [makePlayer({ id: 'p1', x: 105, y: 160, lastAckSeq: 3 })], {
      events: [
        { k: 'sfx', id: 'jump_whoosh', x: 105, y: 160 }, // local echo -> suppressed!
        { k: 'sfx', id: 'jump_whoosh', x: 700, y: 160 }, // remote jump -> played!
      ],
    });
    handleIncomingSnapshot(deps, snap);
    expect(sfxPlay).toHaveBeenCalledTimes(1);
    expect(sfxPlay).toHaveBeenCalledWith('jump_whoosh', { x: 700, y: 160 });

    expect(
      computeArenaSafeInsets({
        isInRoom: false,
        activePhase: 'LOBBY_WARMUP',
        hasBossBar: false,
        isBeltScrollCombat: false,
        viewportWidth: 1280,
      }),
    ).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    expect(
      computeArenaSafeInsets({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        hasBossBar: true,
        isBeltScrollCombat: true,
        viewportWidth: 1280,
      }),
    ).toEqual({ top: 108, bottom: 76, left: 16, right: 16 });
    expect(
      computeArenaSafeInsets({
        isInRoom: true,
        activePhase: 'ROUND_ACTIVE',
        hasBossBar: false,
        isBeltScrollCombat: true,
        viewportWidth: 640,
      }),
    ).toEqual({ top: 114, bottom: 24, left: 16, right: 16 });
  });

  it('retires already-acked jumpPressed and directional pulses inside partially-acked coalesced slots and pending buffers (#32.1)', () => {
    // 1. Committed coalesced slot: seq=10 (jump: true, moveX: 1) + seq=11 (jump: false, moveX: 0)
    const predictor = new LocalPlayerPredictor();
    predictor.onServerSnapshot(
      makeDeckSnapshot(10, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 9 }),
      ]),
      'p1',
      1000,
    );
    predictor.recordInputFrame(makeInput(10, { moveX: 1, jump: true }));
    predictor.recordInputFrame(makeInput(11, { moveX: 0, jump: false }));
    predictor.sample(1034, DT, 'p1'); // commits single slot [minSeq: 10, maxSeq: 11]

    // Server processed seq=10 (ground jump executed -> airborne, jumpsLeft=1) but not seq=11 yet
    predictor.onServerSnapshot(
      makeDeckSnapshot(11, [
        makePlayer({
          id: 'p1',
          x: 8,
          y: 158,
          vx: 100,
          vy: -570,
          grounded: false,
          jumpsLeft: 1,
          actionState: 'jump',
          lastAckSeq: 10,
        }),
      ]),
      'p1',
      1058,
    );
    const afterPartialSlotAck = predictor.sample(1058, 0, 'p1')!;
    // Must NOT fire a phantom air double-jump (jumpsLeft must remain 1, NOT 0!)
    expect(afterPartialSlotAck.jumpsLeft).toBe(1);
    expect(predictor.getJumpFeedbackContext(null)?.sfxId).toBe('double_jump');

    // 2. Identical partial-ack safety inside open rt.pending (< 33ms LAN RTT before commitOneTick)
    const lanPred = new LocalPlayerPredictor();
    lanPred.onServerSnapshot(
      makeDeckSnapshot(10, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 9 }),
      ]),
      'p1',
      2000,
    );
    lanPred.recordInputFrame(makeInput(10, { jump: true }));
    lanPred.recordInputFrame(makeInput(11, { jump: false }));
    lanPred.sample(2015, 0.015, 'p1'); // still in rt.pending (not yet committed)
    lanPred.onServerSnapshot(
      makeDeckSnapshot(11, [
        makePlayer({
          id: 'p1',
          x: 0,
          y: 158,
          vx: 0,
          vy: -570,
          grounded: false,
          jumpsLeft: 1,
          actionState: 'jump',
          lastAckSeq: 10,
        }),
      ]),
      'p1',
      2020,
    );
    const afterPartialPendingAck = lanPred.sample(2054, DT, 'p1')!;
    expect(afterPartialPendingAck.jumpsLeft).toBe(1);
  });

  it('clears stale pending jumps across ROUND_INTRO / hitstun yields and resets prevJump on non-terminal reconnect (#32.2)', () => {
    // Counterexample A1: Space tapped during ROUND_INTRO followed by idle heartbeats
    const introPred = new LocalPlayerPredictor();
    introPred.onServerSnapshot(
      makeDeckSnapshot(
        1,
        [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 19 })],
        {
          phase: 'ROUND_INTRO',
        },
      ),
      'p1',
      1000,
    );
    introPred.recordInputFrame(makeInput(20, { jump: true }));
    for (let seq = 21; seq <= 81; seq++) {
      introPred.recordInputFrame(makeInput(seq, { jump: false }));
      if (seq % 20 === 0) {
        introPred.onServerSnapshot(
          makeDeckSnapshot(
            seq,
            [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: seq - 1 })],
            { phase: 'ROUND_INTRO' },
          ),
          'p1',
          1000 + seq * 33,
        );
      }
    }
    introPred.onServerSnapshot(
      makeDeckSnapshot(
        82,
        [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 80 })],
        {
          phase: 'ROUND_ACTIVE',
        },
      ),
      'p1',
      3700,
    );
    const idleOnStart = introPred.sample(3734, DT, 'p1')!;
    expect(idleOnStart.grounded).toBe(true);
    expect(idleOnStart.y).toBeCloseTo(178, 3);

    // Counterexample A2: Space tapped on tick 1 of 15-tick hitstun must not fire on tick 15
    const stunPred = new LocalPlayerPredictor();
    stunPred.onServerSnapshot(
      makeDeckSnapshot(1, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, hitstunTicks: 15, lastAckSeq: 1 }),
      ]),
      'p1',
      1000,
    );
    stunPred.recordInputFrame(makeInput(2, { jump: true }));
    stunPred.recordInputFrame(makeInput(3, { jump: false }));
    stunPred.onServerSnapshot(
      makeDeckSnapshot(15, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, hitstunTicks: 0, lastAckSeq: 2 }),
      ]),
      'p1',
      1500,
    );
    const afterStun = stunPred.sample(1534, DT, 'p1')!;
    expect(afterStun.grounded).toBe(true);
    expect(afterStun.y).toBeCloseTo(178, 3);

    // Counterexample B: Space held at disconnect (prevJump=true), released offline, reconnect resets lastAckSeq -> undefined
    const reconPred = new LocalPlayerPredictor();
    reconPred.onServerSnapshot(
      makeDeckSnapshot(50, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 50, connected: true }),
      ]),
      'p1',
      1000,
    );
    reconPred.recordInputFrame(makeInput(50, { jump: true })); // prevJump becomes true
    // Reconnect snapshot omits lastAckSeq (server roomRoster reset lastAckSeq = -1, prevJump = false)
    reconPred.onServerSnapshot(
      makeDeckSnapshot(60, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, connected: true }),
      ]),
      'p1',
      2000,
    );
    // Re-anchor with seq=50 heartbeat, then press Space on seq=51 (no intermediate jump:false frame!)
    reconPred.onServerSnapshot(
      makeDeckSnapshot(61, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 50, connected: true }),
      ]),
      'p1',
      2033,
    );
    reconPred.recordInputFrame(makeInput(51, { jump: true }));
    const reconJump = reconPred.sample(2067, DT, 'p1')!;
    expect(reconJump.grounded).toBe(false);
    expect(reconJump.y).toBeLessThan(178);
    expect(reconJump.actionState).toBe('jump');
  });

  it('gates getJumpFeedbackContext on neutral playable states and preserves remote & up_special jump SFX (#32.3)', () => {
    const predictor = new LocalPlayerPredictor();
    // Non-playable phase or busy/yielded action must never emit local jump SFX context
    const blockedCases: ServerSnapshot[] = [
      makeDeckSnapshot(1, [makePlayer({ id: 'p1', grounded: true, lastAckSeq: 1 })], {
        phase: 'ROUND_INTRO',
      }),
      makeDeckSnapshot(2, [
        makePlayer({ id: 'p1', grounded: true, actionState: 'shield', lastAckSeq: 2 }),
      ]),
      makeDeckSnapshot(3, [
        makePlayer({ id: 'p1', grounded: true, actionState: 'jab_1', lastAckSeq: 3 }),
      ]),
      makeDeckSnapshot(4, [
        makePlayer({ id: 'p1', grounded: true, hitstunTicks: 12, lastAckSeq: 4 }),
      ]),
      makeDeckSnapshot(5, [
        makePlayer({ id: 'p1', grounded: true, actionState: 'special', lastAckSeq: 5 }),
      ]),
    ];
    for (const snap of blockedCases) {
      predictor.onServerSnapshot(snap, 'p1', 1000);
      expect(predictor.getJumpFeedbackContext(snap.players[0]!)).toBeNull();
    }

    // In-flight pre-ack snapshot containing nearby remote jump (80px away) must NOT steal p1's echo,
    // and pitched up_special jump_whoosh (pitch: 1.25) must NEVER be silenced!
    const interp = new SnapshotInterpolator(20, 75);
    const echoPred = new LocalPlayerPredictor();
    interp.attachLocalPredictor(echoPred);
    const sfxPlay = vi.fn();
    const deps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: null },
        sampledLocalPlayerRef: { current: null },
        lastSensoryFrameRef: { current: null },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'ROUND_ACTIVE' as const },
        isPveModeRef: { current: false },
        rendererRef: { current: null },
        localeRef: { current: 'en' as const },
        messagesRef: { current: getMessages('en') },
      },
      sfx: { play: sfxPlay, playAnnouncer: vi.fn() },
      interpolator: interp,
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setRevealCards: vi.fn(),
      setHudSnapshot: vi.fn(),
    } as unknown as TransportCallbackDeps;

    // Baseline: p1 has sent seq=10, server acked seq=9
    echoPred.onServerSnapshot(
      makeDeckSnapshot(10, [makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, lastAckSeq: 9 })]),
      'p1',
      1000,
    );
    echoPred.recordInputFrame(makeInput(10, { moveX: 0 }));

    // p1 presses Space (will emit seq=11) -> records echo requiring ackSeq >= 11
    const now = performance.now();
    echoPred.recordLocalJumpSfx('jump_whoosh', 0, 178, now);
    echoPred.recordInputFrame(makeInput(11, { jump: true }));

    // In-flight snapshot from before seq=11 arrives with lastAckSeq=10 and remote p2 jumping 80px away
    handleIncomingSnapshot(
      deps,
      makeDeckSnapshot(11, [makePlayer({ id: 'p1', x: 0, y: 178, lastAckSeq: 10 })], {
        events: [{ k: 'sfx', id: 'jump_whoosh', x: 80, y: 178 }],
      }),
    );
    expect(sfxPlay).toHaveBeenCalledTimes(1);
    expect(sfxPlay).toHaveBeenCalledWith('jump_whoosh', { x: 80, y: 178 });

    // Next snapshot acks seq=11 and contains BOTH up_special (pitch: 1.25) AND local jump echo
    sfxPlay.mockClear();
    handleIncomingSnapshot(
      deps,
      makeDeckSnapshot(
        12,
        [makePlayer({ id: 'p1', x: 0, y: 158, grounded: false, lastAckSeq: 11 })],
        {
          events: [
            { k: 'sfx', id: 'jump_whoosh', x: 0, y: 158, pitch: 1.25 }, // up_special -> MUST play!
            { k: 'sfx', id: 'jump_whoosh', x: 0, y: 158 }, // local jump echo -> MUST suppress!
          ],
        },
      ),
    );
    expect(sfxPlay).toHaveBeenCalledTimes(1);
    expect(sfxPlay).toHaveBeenCalledWith('jump_whoosh', { x: 0, y: 158, pitch: 1.25 });
  });

  it('recognizes tilted packed arcade_seesaw without isSeesaw wire field and yields cleanly instead of free-falling (#32.4)', () => {
    const predictor = new LocalPlayerPredictor();
    const tilt = -0.24;
    const dx = -100;
    const topY = 70 - 20 * 0.5; // 60
    const surfaceY = topY + Math.tan(tilt) * dx; // ~84.47
    const radius = 22;

    const seesawSnap = makeDeckSnapshot(
      48,
      [
        makePlayer({
          id: 'p1',
          x: dx,
          y: surfaceY - radius,
          radius,
          grounded: true,
          lastAckSeq: 48,
        }),
      ],
      {
        arena: {
          ...makeDeckSnapshot(48, []).arena,
          platforms: [
            {
              id: 'arcade_seesaw',
              x: 0,
              y: 70,
              w: 260,
              h: 20,
              kind: 'moving',
              passThrough: true,
              vx: 0.9,
              vy: 0,
              tilt,
              state: 'intact',
            },
          ],
        },
      },
    );

    predictor.onServerSnapshot(seesawSnap, 'p1', 1600);
    // Must detect standing on tilted seesaw (|tilt| = 0.24 > 1e-4) and yield instead of predicting free-fall
    expect(predictor.isPredicting()).toBe(false);
    expect(predictor.sample(1633, DT, 'p1')).toBeNull();
  });

  it('preserves authoritative dropThroughTicks and coyoteTicks when matched === null on partial ack or < 33ms LAN snapshots (#39.1)', () => {
    const balcony = {
      id: 'balcony',
      x: 0,
      y: 70,
      w: 260,
      h: 20,
      kind: 'passthrough' as const,
      passThrough: true,
      vx: 0,
      vy: 0,
      state: 'intact' as const,
    };
    const makeBalconySnap = (tick: number, player: PackedPlayer) =>
      makeDeckSnapshot(tick, [player], {
        arena: { ...makeDeckSnapshot(tick, []).arena, platforms: [balcony] },
      });

    // Counterexample 1A: Partial ack [10, 11] with lastAckSeq=10 after dropping through 'balcony'
    const partialDrop = new LocalPlayerPredictor();
    partialDrop.onServerSnapshot(
      makeBalconySnap(
        10,
        makePlayer({ id: 'p1', x: 0, y: 38, vy: 0, grounded: true, lastAckSeq: 9 }),
      ),
      'p1',
      1000,
    );
    partialDrop.recordInputFrame(makeInput(10, { moveY: 1 }));
    partialDrop.recordInputFrame(makeInput(11, { moveY: 0 }));
    partialDrop.sample(1034, DT, 'p1'); // commits slot0 [10, 11]

    partialDrop.onServerSnapshot(
      makeBalconySnap(
        11,
        makePlayer({
          id: 'p1',
          x: 0,
          y: 47.3,
          vy: 160,
          grounded: false,
          actionState: 'fall',
          lastAckSeq: 10,
        }),
      ),
      'p1',
      1058,
    );
    const after1A = partialDrop.sample(1058, 0, 'p1')!;
    // Must continue falling through 'balcony', NOT re-land at y = 38 / vy = 0!
    expect(after1A.grounded).toBe(false);
    expect(after1A.y).toBeGreaterThan(47);
    expect(after1A.vy).toBeGreaterThan(180);
    const after1ANext = partialDrop.sample(1091, DT, 'p1')!;
    expect(after1ANext.grounded).toBe(false);
    expect(after1ANext.y).toBeGreaterThan(55);
    expect(after1ANext.vy).toBeGreaterThan(230);

    // Counterexample 1B: < 33.3ms LAN RTT before commitOneTick (rt.slots empty, matched === null)
    const lanDrop = new LocalPlayerPredictor();
    lanDrop.onServerSnapshot(
      makeBalconySnap(
        10,
        makePlayer({ id: 'p1', x: 0, y: 38, vy: 0, grounded: true, lastAckSeq: 9 }),
      ),
      'p1',
      2000,
    );
    lanDrop.recordInputFrame(makeInput(10, { moveY: 1 }));
    lanDrop.sample(2020, 0.02, 'p1'); // accSec < DT, rt.slots is still empty
    lanDrop.onServerSnapshot(
      makeBalconySnap(
        11,
        makePlayer({
          id: 'p1',
          x: 0,
          y: 47.3,
          vy: 160,
          grounded: false,
          actionState: 'fall',
          lastAckSeq: 10,
        }),
      ),
      'p1',
      2020,
    );
    const after1B = lanDrop.sample(2054, DT, 'p1')!;
    expect(after1B.grounded).toBe(false);
    expect(after1B.y).toBeGreaterThan(50);
    expect(after1B.vy).toBeGreaterThan(180);

    // Counterexample 1C: Walk-off coyoteTicks preserved across partial ack [10, 11] -> coyote ground jump
    const coyotePred = new LocalPlayerPredictor();
    coyotePred.onServerSnapshot(
      makeBalconySnap(
        10,
        makePlayer({
          id: 'p1',
          x: 132,
          y: 38,
          vx: 300,
          vy: 0,
          grounded: true,
          jumpsLeft: 1,
          lastAckSeq: 9,
        }),
      ),
      'p1',
      3000,
    );
    coyotePred.recordInputFrame(makeInput(10, { moveX: 1 }));
    coyotePred.recordInputFrame(makeInput(11, { moveX: 1 }));
    coyotePred.sample(3034, DT, 'p1'); // commits slot0 [10, 11]
    coyotePred.onServerSnapshot(
      makeBalconySnap(
        11,
        makePlayer({
          id: 'p1',
          x: 145,
          y: 39.7,
          vx: 300,
          vy: 50,
          grounded: false,
          jumpsLeft: 1,
          actionState: 'fall',
          lastAckSeq: 10,
        }),
      ),
      'p1',
      3058,
    );
    expect(coyotePred.getJumpFeedbackContext(null)?.sfxId).toBe('jump_whoosh');
    coyotePred.recordInputFrame(makeInput(12, { moveX: 1, jump: true }));
    const coyoteJump = coyotePred.sample(3092, DT, 'p1')!;
    // Coyote ground jump preserves air jump (jumpsLeft === 1, NOT 0!)
    expect(coyoteJump.jumpsLeft).toBe(1);
    expect(coyoteJump.vy).toBeLessThan(-500);
  });

  it('binds jump echo minAckSeq across synthetic jump:false reset edges and accounts for uncommitted pending jumps (#39.2)', () => {
    // Counterexample 2A: Space double-tap emits seq=11 (jump:false reset edge) + seq=12 (jump:true)
    const interp = new SnapshotInterpolator(20, 75);
    const echoPred = new LocalPlayerPredictor();
    interp.attachLocalPredictor(echoPred);
    const sfxPlay = vi.fn();
    const deps = {
      refs: {
        localPlayerIdRef: { current: 'p1' },
        latestLocalPlayerRef: { current: null },
        sampledLocalPlayerRef: { current: null },
        lastSensoryFrameRef: { current: null },
        lastCountdownSecRef: { current: null },
        pendingDeckConfigRef: { current: null },
        lastNarrationKeyRef: { current: null },
        currentPhaseRef: { current: 'ROUND_ACTIVE' as const },
        isPveModeRef: { current: false },
        rendererRef: { current: null },
        localeRef: { current: 'en' as const },
        messagesRef: { current: getMessages('en') },
      },
      sfx: { play: sfxPlay, playAnnouncer: vi.fn() },
      interpolator: interp,
      mergeServerPveProgress: vi.fn(),
      pushToast: vi.fn(),
      setRevealCards: vi.fn(),
      setHudSnapshot: vi.fn(),
    } as unknown as TransportCallbackDeps;

    echoPred.onServerSnapshot(
      makeDeckSnapshot(10, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 9 }),
      ]),
      'p1',
      1000,
    );
    // Ground jump emitted at seq=10 with jump:true (Space leaves prevJump=true after keyup)
    echoPred.recordInputFrame(makeInput(10, { jump: true }));
    echoPred.sample(1034, DT, 'p1'); // commits slot0 -> predState now airborne (jumpsLeft=1)

    // Rapid 2nd Space tap: onLocalJump fires BEFORE dispatchWithRisingEdge emits seq=11(false) + seq=12(true)
    const now = performance.now();
    expect(echoPred.getJumpFeedbackContext(null)?.sfxId).toBe('double_jump');
    echoPred.recordLocalJumpSfx('double_jump', 0, 158, now);
    echoPred.recordInputFrame(makeInput(11, { jump: false })); // synthetic reset edge
    echoPred.recordInputFrame(makeInput(12, { jump: true })); // actual air double-jump

    // Snapshot acking seq=11 carries a nearby remote double_jump -> must NOT steal p1's echo (minAckSeq=12)!
    handleIncomingSnapshot(
      deps,
      makeDeckSnapshot(
        11,
        [makePlayer({ id: 'p1', x: 0, y: 158, grounded: false, jumpsLeft: 1, lastAckSeq: 11 })],
        {
          events: [{ k: 'sfx', id: 'double_jump', x: 40, y: 158 }],
        },
      ),
    );
    expect(sfxPlay).toHaveBeenCalledTimes(1);
    expect(sfxPlay).toHaveBeenCalledWith('double_jump', { x: 40, y: 158 });

    // Snapshot acking seq=12 carries p1's real double_jump echo -> suppressed cleanly!
    sfxPlay.mockClear();
    handleIncomingSnapshot(
      deps,
      makeDeckSnapshot(
        12,
        [makePlayer({ id: 'p1', x: 0, y: 140, grounded: false, jumpsLeft: 0, lastAckSeq: 12 })],
        {
          events: [{ k: 'sfx', id: 'double_jump', x: 0, y: 140 }],
        },
      ),
    );
    expect(sfxPlay).not.toHaveBeenCalled();

    // Counterexample 2B: < 33.3ms double-taps before commitOneTick must account for uncommitted jumps
    const airTap = new LocalPlayerPredictor();
    airTap.onServerSnapshot(
      makeDeckSnapshot(20, [
        makePlayer({ id: 'p1', x: 0, y: 120, grounded: false, jumpsLeft: 1, lastAckSeq: 19 }),
      ]),
      'p1',
      2000,
    );
    expect(airTap.getJumpFeedbackContext(null)?.sfxId).toBe('double_jump');
    airTap.recordLocalJumpSfx('double_jump', 0, 120, 2005);
    airTap.recordInputFrame(makeInput(20, { jump: true }));
    // 2nd tap 10ms later before commitOneTick must return null (no phantom 2nd double_jump!)
    expect(airTap.getJumpFeedbackContext(null)).toBeNull();

    // From ground: 1st tap -> 'jump_whoosh', 2nd tap (< 33.3ms) -> 'double_jump', 3rd tap -> null
    const groundTap = new LocalPlayerPredictor();
    groundTap.onServerSnapshot(
      makeDeckSnapshot(30, [
        makePlayer({ id: 'p1', x: 0, y: 178, grounded: true, jumpsLeft: 1, lastAckSeq: 29 }),
      ]),
      'p1',
      3000,
    );
    expect(groundTap.getJumpFeedbackContext(null)?.sfxId).toBe('jump_whoosh');
    groundTap.recordLocalJumpSfx('jump_whoosh', 0, 178, 3005);
    groundTap.recordInputFrame(makeInput(30, { jump: true }));
    expect(groundTap.getJumpFeedbackContext(null)?.sfxId).toBe('double_jump');
    groundTap.recordLocalJumpSfx('double_jump', 0, 178, 3015);
    groundTap.recordInputFrame(makeInput(31, { jump: false }));
    groundTap.recordInputFrame(makeInput(32, { jump: true }));
    expect(groundTap.getJumpFeedbackContext(null)).toBeNull();
  });
});
