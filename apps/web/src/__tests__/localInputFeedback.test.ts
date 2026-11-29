import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputController } from '../input/inputController.js';
import type { InputFramePayload } from '../input/types.js';
import { LocalFeedbackController } from '../render/arena/localFeedbackFx.js';
import {
  LocalInputFeedbackTracker,
  isNeutralLocomotionState,
} from '../render/arena/localInputFeedbackTracker.js';
import { drawActorPowerFront } from '../render/mascot/mascotActorOverlays.js';
import { computeHandRig } from '../render/mascot/mascotHandRigUnarmed.js';
import { MascotSpringStore } from '../render/mascotDraw.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

function createFakeWindow(): Window {
  return {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as Window;
}

describe('LocalInputFeedbackTracker & LocalFeedbackController (B2/B12)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('prevents sticky localFacing after release/respawn/ledge-hang and gates localDashing to rising-edge airborne shield', () => {
    const tracker = new LocalInputFeedbackTracker();
    const groundedRight = makePlayer({ id: 'p1', facing: 1, grounded: true, actionState: 'idle' });

    tracker.onInputFrame({ moveX: 1, shield: false }, groundedRight, 1000);
    expect(tracker.sampleFeedback(1020, groundedRight).localFacing).toBe(1);

    tracker.onInputFrame({ moveX: 0, shield: false }, groundedRight, 1030);
    expect(tracker.sampleFeedback(1030, groundedRight).localFacing).toBeUndefined();

    const facingLeft = makePlayer({ id: 'p1', facing: -1, grounded: true, actionState: 'idle' });
    tracker.onInputFrame({ moveX: 1, shield: false }, facingLeft, 1100);
    expect(tracker.sampleFeedback(1110, facingLeft).localFacing).toBe(1);

    const ledgeRight = makePlayer({
      id: 'p1',
      facing: -1,
      grounded: false,
      actionState: 'ledge_hang',
    });
    expect(tracker.sampleFeedback(1120, ledgeRight).localFacing).toBeUndefined();

    const afterClimb = makePlayer({ id: 'p1', facing: -1, grounded: true, actionState: 'idle' });
    tracker.onInputFrame({ moveX: 0, shield: false }, afterClimb, 1140);
    expect(tracker.sampleFeedback(1145, afterClimb).localFacing).toBeUndefined();

    tracker.onInputFrame({ moveX: 1, shield: false }, afterClimb, 1200);
    expect(tracker.sampleFeedback(1210, afterClimb).localFacing).toBe(1);
    const respawned = makePlayer({ id: 'p1', facing: -1, stocks: 2, x: 300, y: -150 });
    expect(tracker.sampleFeedback(1220, respawned).localFacing).toBeUndefined();

    const groundedPlayer = makePlayer({ grounded: true, dashCooldownRatio: 0 });
    tracker.onInputFrame({ moveX: 0, shield: true }, groundedPlayer, 1300);
    const airbornePlayer = makePlayer({
      grounded: false,
      dashCooldownRatio: 0,
      actionState: 'fall',
    });
    tracker.onInputFrame({ moveX: 0, shield: true }, airbornePlayer, 1333);
    expect(tracker.sampleFeedback(1340, airbornePlayer).localDashing).toBe(false);

    tracker.onInputFrame({ moveX: 0, shield: false }, airbornePlayer, 1366);
    tracker.onInputFrame({ moveX: 0, shield: true }, airbornePlayer, 1400);
    expect(tracker.sampleFeedback(1420, airbornePlayer).localDashing).toBe(true);
    expect(tracker.sampleFeedback(1440, groundedPlayer).localDashing).toBe(false);
  });

  it('shows the ultimate glint immediately on the predicted weapon hand and yields to the authoritative pose', () => {
    const feedback = new LocalFeedbackController();
    const springs = new MascotSpringStore();
    const postActor = { save: vi.fn() };
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      globalAlpha: 1,
    };
    for (const facing of [-1, 1] as const) {
      const player = makePlayer({
        x: 20,
        y: -30,
        z: 45,
        heldItem: facing < 0 ? 'greatsword' : null,
      });
      feedback.trigger('ultimate', facing, player.color);
      const pose = feedback.step(0, player, springs);
      expect(pose).toMatchObject({ x: 20, y: -30, z: 45, actionState: 'ultimate', facing });
      const hand = computeHandRig(pose!, player.radius, player.heldItem, 0).front;
      ctx.translate.mockClear();
      drawActorPowerFront(
        ctx as unknown as CanvasRenderingContext2D,
        pose!,
        player.radius,
        0,
        hand,
      );
      expect(ctx.translate).toHaveBeenCalledWith(hand.x, hand.y);
      expect(ctx.quadraticCurveTo).toHaveBeenCalled();
      feedback.drawOverlay(postActor as unknown as CanvasRenderingContext2D, player, true);
      expect(postActor.save).not.toHaveBeenCalled();
      expect(feedback.step(0.016, { ...player, actionState: 'ultimate' }, springs)).toBeNull();
      expect(feedback.step(0.016, player, springs)).toBeNull();
    }
  });

  it('B2: mirrors active invertControls modifier on localFacing preview and clears override on modifier toggle', () => {
    const tracker = new LocalInputFeedbackTracker();
    const invertedRight = makePlayer({
      id: 'p1',
      facing: 1,
      grounded: true,
      actionState: 'idle',
      invertControls: true,
    });

    tracker.onInputFrame({ moveX: 1, shield: false }, invertedRight, 2000);
    expect(tracker.sampleFeedback(2015, invertedRight).localFacing).toBe(-1);

    tracker.onInputFrame({ moveX: -1, shield: false }, invertedRight, 2030);
    expect(tracker.sampleFeedback(2040, invertedRight).localFacing).toBe(1);

    tracker.onInputFrame({ moveX: 0, shield: false }, invertedRight, 2050);
    expect(tracker.sampleFeedback(2050, invertedRight).localFacing).toBeUndefined();

    tracker.onInputFrame({ moveX: 1, shield: false }, invertedRight, 2100);
    expect(tracker.sampleFeedback(2110, invertedRight).localFacing).toBe(-1);
    const normalAgain = makePlayer({ ...invertedRight, invertControls: false });
    expect(tracker.sampleFeedback(2120, normalAgain).localFacing).toBeUndefined();
  });

  it('B2/F9: resolves inverted press-time facing on <8ms deferred keyboard chord and Gamepad triggers before onInputFrame runs', () => {
    vi.useFakeTimers();
    vi.setSystemTime(100);

    const tracker = new LocalInputFeedbackTracker();
    const feedback = new LocalFeedbackController();
    const springs = new MascotSpringStore();
    const triggerImpulseSpy = vi.spyOn(springs, 'triggerLocalImpulse');
    const stationaryInverted = makePlayer({
      id: 'p1',
      facing: 1,
      grounded: true,
      actionState: 'idle',
      invertControls: true,
    });

    const emittedFrames: InputFramePayload[] = [];
    const callOrder: string[] = [];
    const input = new InputController({
      tickMs: 33,
      canEmitInput: () => true,
      onInputFrame: (frame) => {
        callOrder.push('onInputFrame');
        emittedFrames.push(frame);
        tracker.onInputFrame(frame, stationaryInverted, Date.now());
      },
      onLocalAttack: (ctx) => {
        callOrder.push('onLocalAttack');
        const facing = tracker.resolveActionFacing(ctx?.moveX, stationaryInverted, Date.now());
        feedback.trigger('attack', facing, stationaryInverted.color);
      },
    });
    input.attach(createFakeWindow(), null);

    // 1) Fire a heartbeat at t=133ms so lastEmitMs = 133ms
    vi.advanceTimersByTime(33);
    expect(emittedFrames).toHaveLength(1);

    // 2) Inside the <8ms MIN_IMMEDIATE_FLUSH_MS window (t=135ms KeyD, t=136ms KeyJ),
    //    onInputFrame is deferred until t=141ms, yet rAF renders at t=138ms!
    vi.advanceTimersByTime(2); // t=135ms
    input.handleKeyDown({ code: 'KeyD', repeat: false, preventDefault: vi.fn() });
    vi.advanceTimersByTime(1); // t=136ms
    input.handleKeyDown({ code: 'KeyJ', repeat: false, preventDefault: vi.fn() });
    vi.advanceTimersByTime(2); // t=138ms (intervening rAF before deferredFlushTimer fires!)

    expect(emittedFrames).toHaveLength(1);
    expect(tracker.sampleFeedback(138, stationaryInverted).localFacing).toBe(-1);

    // Both spring lunge AND anticipation pose AND slash overlay MUST face -1 (not stale +1)!
    const poseOverride = feedback.step(0.016, stationaryInverted, springs);
    expect(poseOverride?.facing).toBe(-1);
    expect(triggerImpulseSpy).toHaveBeenCalledTimes(1);
    expect(triggerImpulseSpy).toHaveBeenCalledWith('p1', 'attack', -1);

    const quadCalls: Array<[number, number, number, number]> = [];
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn((cx: number, cy: number, ex: number, ey: number) => {
        quadCalls.push([cx, cy, ex, ey]);
      }),
      fill: vi.fn(),
      stroke: vi.fn(),
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    } as unknown as CanvasRenderingContext2D;
    feedback.drawOverlay(mockCtx, stationaryInverted);
    expect(quadCalls.length).toBeGreaterThanOrEqual(4);
    // Left-facing (-1) tapered cel slash ribbon sweeps into negative X (not stale +1!)
    expect(quadCalls[0]![0]).toBeLessThan(0);
    expect(quadCalls[0]![2]).toBeLessThan(0);

    // 3) Gamepad trigger order: onLocalAttack fires inside buildSampledInputFrame BEFORE onInputFrame,
    //    yet receives press-time stick axis (moveX = +1 -> inverted facing -1) immediately!
    input.detach();
    tracker.reset();
    feedback.clear();
    triggerImpulseSpy.mockClear();
    callOrder.length = 0;

    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    buttons[2] = { pressed: true }; // X / attack button
    vi.stubGlobal('navigator', {
      getGamepads: () => [{ connected: true, axes: [1, 0], buttons }],
    });

    const gpInput = new InputController({
      tickMs: 33,
      canEmitInput: () => true,
      onInputFrame: (frame) => {
        callOrder.push('onInputFrame');
        tracker.onInputFrame(frame, stationaryInverted, Date.now());
      },
      onLocalAttack: (ctx) => {
        callOrder.push('onLocalAttack');
        const facing = tracker.resolveActionFacing(ctx?.moveX, stationaryInverted, Date.now());
        feedback.trigger('attack', facing, stationaryInverted.color);
      },
    });
    gpInput.attach(createFakeWindow(), null);
    vi.advanceTimersByTime(33);

    expect(callOrder).toEqual(['onLocalAttack', 'onInputFrame']);
    const gpPose = feedback.step(0.016, stationaryInverted, springs);
    expect(gpPose?.facing).toBe(-1);
    expect(triggerImpulseSpy).toHaveBeenCalledWith('p1', 'attack', -1);
    gpInput.detach();
  });

  it('B12: LocalFeedbackController clears pulses and skips spring impulses on authoritative actions, KO, and locked states', () => {
    const controller = new LocalFeedbackController();
    const springs = new MascotSpringStore();
    const triggerImpulseSpy = vi.spyOn(springs, 'triggerLocalImpulse');
    const idleLocal = makePlayer({ id: 'p1', facing: -1, actionState: 'idle' });

    expect(isNeutralLocomotionState('idle')).toBe(true);
    expect(isNeutralLocomotionState('hitstun')).toBe(false);
    expect(isNeutralLocomotionState('shield')).toBe(false);
    expect(isNeutralLocomotionState('ledge_hang')).toBe(false);

    controller.trigger('attack', -1, '#FF595E');
    const override = controller.step(0.016, idleLocal, springs);
    expect(override?.actionState).toBe('jab_1');
    expect(triggerImpulseSpy).toHaveBeenCalledTimes(1);
    expect(triggerImpulseSpy).toHaveBeenCalledWith('p1', 'attack', -1);

    expect(
      controller.step(0.016, makePlayer({ ...idleLocal, actionState: 'jab_1' }), springs),
    ).toBeNull();
    expect(controller.step(0.016, idleLocal, springs)).toBeNull();

    triggerImpulseSpy.mockClear();
    for (const locked of [
      makePlayer({ ...idleLocal, lifecycle: 'ELIMINATED' }),
      makePlayer({ ...idleLocal, lifecycle: 'FALLING' }),
      makePlayer({ ...idleLocal, actionState: 'hitstun' }),
      makePlayer({ ...idleLocal, actionState: 'dizzy' }),
      makePlayer({ ...idleLocal, actionState: 'shield' }),
      makePlayer({ ...idleLocal, actionState: 'ledge_hang' }),
    ]) {
      controller.trigger('special', -1, '#38BDF8');
      expect(controller.step(0.016, locked, springs)).toBeNull();
      expect(controller.step(0.016, idleLocal, springs)).toBeNull();
    }
    expect(triggerImpulseSpy).not.toHaveBeenCalled();
  });
});
