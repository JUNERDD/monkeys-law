import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createActionLatchState, latchActionPress, latchMoveAxis } from '../input/actionLatch.js';
import { createGamepadState } from '../input/gamepad.js';
import {
  AIM_CHANGE_EPSILON,
  DEFAULT_IDLE_KEEPALIVE_MS,
  IdleInputGate,
  hasActiveGamepadInput,
} from '../input/idleThrottle.js';
import { InputController, isEditableElement } from '../input/inputController.js';
import type { InputFramePayload } from '../input/inputController.js';

function keyEv(
  code: string,
  repeat = false,
  mods: { metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean } = {},
) {
  return {
    code,
    repeat,
    preventDefault: vi.fn(),
    target: null,
    ...mods,
  };
}

describe('InputController (Arena Platform Fighter)', () => {
  it('keeps UI activation and held menu movement out of the simulation across focus changes', () => {
    const onLocalSpecial = vi.fn();
    const controller = new InputController({ onInputFrame: vi.fn(), onLocalSpecial });
    const button = { tagName: 'BUTTON' } as HTMLButtonElement;
    controller.handleKeyDown(keyEv('KeyD'));
    expect(controller.sampleFrame().moveX).toBe(1);
    controller.handleFocusIn({ target: button } as unknown as FocusEvent);
    controller.handleKeyDown({ ...keyEv('Space'), target: button });
    controller.handleKeyDown({ ...keyEv('KeyE'), defaultPrevented: true });
    controller.handleKeyDown(keyEv('KeyD', true));
    expect(controller.sampleFrame()).toMatchObject({ moveX: 0, jump: false, special: false });
    expect(onLocalSpecial).not.toHaveBeenCalled();

    controller.handleKeyUp(keyEv('KeyD'));
    controller.handleKeyDown(keyEv('KeyD'));
    controller.handleKeyDown(keyEv('KeyE'));
    expect(controller.sampleFrame()).toMatchObject({ moveX: 1, special: true });
    expect(onLocalSpecial).toHaveBeenCalledOnce();
  });

  it('emits full moveX/moveY axes with W tap-jump and Up+K special support', () => {
    const onLocalJump = vi.fn();
    const onLocalSpecial = vi.fn();
    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalJump,
      onLocalSpecial,
    });

    // Press W + D -> full moveX = 1, moveY = -1 AND jump latch on initial press!
    controller.handleKeyDown(keyEv('KeyW'));
    controller.handleKeyDown(keyEv('KeyD'));

    const f1 = controller.sampleFrame();
    expect(f1.moveX).toBe(1);
    expect(f1.moveY).toBe(-1);
    expect(f1.jump).toBe(true);
    expect(onLocalJump).toHaveBeenCalledTimes(1);

    // Next tick while still holding W + pressing K -> moveY = -1, jump = false, special = true (Up-Special!)
    controller.handleKeyDown(keyEv('KeyK'));
    const f2 = controller.sampleFrame();
    expect(f2.moveY).toBe(-1);
    expect(f2.jump).toBe(false);
    expect(f2.special).toBe(true);
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);

    // Opposite horizontal keys cancel to zero
    controller.handleKeyDown(keyEv('KeyA'));
    controller.handleKeyUp(keyEv('KeyW'));
    const canceled = controller.sampleFrame();
    expect(canceled.moveX).toBe(0);
    expect(canceled.moveY).toBe(0);
  });

  it('supports held Attack (Smash Charge), held Shield, Space Jump, and Right-Click Special with contextmenu suppression', () => {
    const onLocalAttack = vi.fn();
    const onLocalSpecial = vi.fn();
    const onLocalShield = vi.fn();
    const onLocalJump = vi.fn();

    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalAttack,
      onLocalSpecial,
      onLocalShield,
      onLocalJump,
    });

    // Hold J for Smash Charge across multiple ticks
    controller.handleKeyDown(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(true);
    expect(controller.sampleFrame().attack).toBe(true);
    controller.handleKeyUp(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(false);

    // Hold LMB for Smash Charge & RMB for Special
    const preventRight = vi.fn();
    controller.handleMouseDown({ button: 0, clientX: 100, clientY: 100 });
    controller.handleMouseDown({
      button: 2,
      clientX: 100,
      clientY: 100,
      preventDefault: preventRight,
    });
    const fMouse = controller.sampleFrame();
    expect(fMouse.attack).toBe(true);
    expect(fMouse.special).toBe(true);
    expect(preventRight).toHaveBeenCalledTimes(1);
    controller.handleMouseUp({ button: 0 });
    expect(controller.sampleFrame().attack).toBe(false);

    // Contextmenu suppression
    const preventMenu = vi.fn();
    controller.handleContextMenu({ preventDefault: preventMenu });
    expect(preventMenu).toHaveBeenCalledTimes(1);

    // Shield held with ShiftLeft
    controller.handleKeyDown(keyEv('ShiftLeft'));
    expect(controller.sampleFrame().shield).toBe(true);
    expect(controller.sampleFrame().shield).toBe(true);
    controller.handleKeyUp(keyEv('ShiftLeft'));
    expect(controller.sampleFrame().shield).toBe(false);

    // Dedicated Space jump
    controller.handleKeyDown(keyEv('Space'));
    expect(controller.sampleFrame().jump).toBe(true);
    expect(controller.sampleFrame().jump).toBe(false);

    expect(onLocalAttack).toHaveBeenCalledTimes(2);
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);
    expect(onLocalShield).toHaveBeenCalledTimes(1);
    expect(onLocalJump).toHaveBeenCalledTimes(1);
  });

  it('guarantees a false -> true rising edge for consecutive-tick jump, attack, and special taps while preserving Smash Charge holds', () => {
    const controller = new InputController({ onInputFrame: vi.fn() });

    // Tick 1: Tap KeyW -> jump: true
    controller.handleKeyDown(keyEv('KeyW'));
    expect(controller.sampleFrame().jump).toBe(true);

    // Tick 2: Immediately press Space on the very next tick -> inserts false frame while retaining latch
    controller.handleKeyDown(keyEv('Space'));
    expect(controller.sampleFrame().jump).toBe(false);
    // Tick 3: Emits clean rising-edge true for double jump!
    expect(controller.sampleFrame().jump).toBe(true);
    expect(controller.sampleFrame().jump).toBe(false);

    // Rapid consecutive KeyJ jab taps across adjacent ticks produce true -> false -> true
    controller.handleKeyDown(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(true);
    controller.handleKeyUp(keyEv('KeyJ'));
    controller.handleKeyDown(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(false);
    expect(controller.sampleFrame().attack).toBe(true);
    // Continuing to hold KeyJ without new press stays true for Smash Charge!
    expect(controller.sampleFrame().attack).toBe(true);
    controller.handleKeyUp(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(false);

    // Consecutive-tick special taps (KeyK then RMB) also guarantee rising edge
    controller.handleKeyDown(keyEv('KeyK'));
    expect(controller.sampleFrame().special).toBe(true);
    controller.handleMouseDown({ button: 2, clientX: 50, clientY: 50 });
    expect(controller.sampleFrame().special).toBe(false);
    expect(controller.sampleFrame().special).toBe(true);
    expect(controller.sampleFrame().special).toBe(false);
  });

  it('ignores OS/browser modifier shortcuts (Cmd/Ctrl/Alt) and clears stuck keys on modifier release or blur', () => {
    const onLocalShield = vi.fn();
    const controller = new InputController({ onInputFrame: vi.fn(), onLocalShield });

    const cmdL = keyEv('KeyL', false, { metaKey: true });
    const ctrlC = keyEv('KeyC', false, { ctrlKey: true });
    const altD = keyEv('KeyD', false, { altKey: true });

    controller.handleKeyDown(cmdL);
    controller.handleKeyDown(ctrlC);
    controller.handleKeyDown(altD);

    expect(cmdL.preventDefault).not.toHaveBeenCalled();
    expect(ctrlC.preventDefault).not.toHaveBeenCalled();
    expect(altD.preventDefault).not.toHaveBeenCalled();
    expect(onLocalShield).not.toHaveBeenCalled();

    const f1 = controller.sampleFrame();
    expect(f1.shield).toBe(false);
    expect(f1.moveX).toBe(0);

    // Holding KeyD then releasing MetaLeft clears pressedKeys so macOS never gets stuck
    controller.handleKeyDown(keyEv('KeyD'));
    expect(controller.sampleFrame().moveX).toBe(1);
    controller.handleKeyUp(keyEv('MetaLeft'));
    expect(controller.sampleFrame().moveX).toBe(0);

    // KeyS drop/fast-fall, alt bindings (ArrowLeft, KeyZ, KeyX, KeyE, KeyC, ShiftRight), and blur reset
    controller.handleKeyDown(keyEv('KeyS'));
    controller.handleKeyDown(keyEv('ArrowLeft'));
    controller.handleKeyDown(keyEv('KeyZ'));
    controller.handleKeyDown(keyEv('KeyE'));
    controller.handleKeyDown(keyEv('KeyC'));
    const fAlt = controller.sampleFrame();
    expect(fAlt.moveX).toBe(-1);
    expect(fAlt.moveY).toBe(1);
    expect(fAlt.attack).toBe(true);
    expect(fAlt.special).toBe(true);
    expect(fAlt.shield).toBe(true);

    controller.handleBlur();
    const afterBlur = controller.sampleFrame();
    expect(afterBlur.moveX).toBe(0);
    expect(afterBlur.moveY).toBe(0);
    expect(afterBlur.attack).toBe(false);
    expect(afterBlur.shield).toBe(false);
  });

  it('polls standard Gamepad API axes and ergonomic buttons (LB/LT shield, RB downSkill, RT throwItem, L3/R3/LB+RB ultimate)', () => {
    const onLocalJump = vi.fn();
    const onLocalDownSkill = vi.fn();
    const onLocalUltimate = vi.fn();
    const onLocalThrowItem = vi.fn();
    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalJump,
      onLocalDownSkill,
      onLocalUltimate,
      onLocalThrowItem,
    });

    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    buttons[0]!.pressed = true; // A -> jump
    buttons[2]!.pressed = true; // X -> attack
    buttons[1]!.pressed = true; // B -> special
    buttons[4]!.pressed = true; // LB -> shield
    buttons[7]!.pressed = true; // RT -> throwItem

    vi.stubGlobal('navigator', {
      getGamepads: () => [
        {
          connected: true,
          axes: [0.85, -0.5],
          buttons,
        },
      ],
    });

    try {
      const f1 = controller.sampleFrame();
      expect(f1.moveX).toBeCloseTo(0.85, 5);
      expect(f1.moveY).toBeCloseTo(-0.5, 5);
      expect(f1.jump).toBe(true);
      expect(f1.attack).toBe(true);
      expect(f1.special).toBe(true);
      expect(f1.shield).toBe(true);
      expect(f1.downSkill).toBe(false);
      expect(f1.ultimate).toBe(false);
      expect(f1.throwItem).toBe(true);
      expect(onLocalJump).toHaveBeenCalledTimes(1);
      expect(onLocalThrowItem).toHaveBeenCalledTimes(1);

      // Holding A/B/RT does NOT re-trigger tap buttons on tick 2, while X/LB stay held
      const f2 = controller.sampleFrame();
      expect(f2.jump).toBe(false);
      expect(f2.special).toBe(false);
      expect(f2.throwItem).toBe(false);
      expect(f2.attack).toBe(true);
      expect(f2.shield).toBe(true);

      // Release LB, press RB (5) -> downSkill!
      buttons[4]!.pressed = false;
      buttons[5]!.pressed = true;
      const f3 = controller.sampleFrame();
      expect(f3.downSkill).toBe(true);
      expect(f3.shield).toBe(false);
      expect(f3.ultimate).toBe(false);
      expect(onLocalDownSkill).toHaveBeenCalledTimes(1);

      // Press LB (4) + RB (5) chord -> ultimate!
      buttons[4]!.pressed = true;
      buttons[5]!.pressed = true;
      const f4 = controller.sampleFrame();
      expect(f4.ultimate).toBe(true);
      expect(onLocalUltimate).toHaveBeenCalledTimes(1);

      // Release chord & press L3 (10) -> ultimate again cleanly
      buttons[4]!.pressed = false;
      buttons[5]!.pressed = false;
      controller.sampleFrame();
      buttons[10]!.pressed = true;
      const f5 = controller.sampleFrame();
      expect(f5.ultimate).toBe(true);
      expect(onLocalUltimate).toHaveBeenCalledTimes(2);

      // Release L3 & press R3 (11) -> ultimate triggers once on fresh press, not while held
      buttons[10]!.pressed = false;
      controller.sampleFrame();
      buttons[11]!.pressed = true;
      const f6 = controller.sampleFrame();
      expect(f6.ultimate).toBe(true);
      expect(onLocalUltimate).toHaveBeenCalledTimes(3);
      const f7 = controller.sampleFrame();
      expect(f7.ultimate).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('latches LB+RB Ultimate chord until both shoulder buttons release so staggered release never misfires Shield or Down-Skill (B7)', () => {
    const onLocalShield = vi.fn();
    const onLocalDownSkill = vi.fn();
    const onLocalUltimate = vi.fn();
    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalShield,
      onLocalDownSkill,
      onLocalUltimate,
    });

    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    vi.stubGlobal('navigator', {
      getGamepads: () => [{ connected: true, axes: [0, 0], buttons }],
    });

    try {
      // Case 1: LB+RB chord -> release LB 1 tick before RB -> must NOT fire downSkill
      buttons[4]!.pressed = true;
      buttons[5]!.pressed = true;
      const chord1 = controller.sampleFrame();
      expect(chord1.ultimate).toBe(true);
      expect(chord1.shield).toBe(false);
      expect(chord1.downSkill).toBe(false);

      buttons[4]!.pressed = false; // LB released first while RB still held
      const staggerLbFirst = controller.sampleFrame();
      expect(staggerLbFirst.downSkill).toBe(false);
      expect(staggerLbFirst.shield).toBe(false);
      expect(staggerLbFirst.ultimate).toBe(false);
      expect(onLocalDownSkill).not.toHaveBeenCalled();
      expect(onLocalShield).not.toHaveBeenCalled();

      // Release RB -> latch clears; subsequent fresh RB press works normally
      buttons[5]!.pressed = false;
      controller.sampleFrame();
      buttons[5]!.pressed = true;
      const freshRb = controller.sampleFrame();
      expect(freshRb.downSkill).toBe(true);
      expect(onLocalDownSkill).toHaveBeenCalledTimes(1);

      // Reset before Case 2
      buttons[5]!.pressed = false;
      controller.sampleFrame();

      // Case 2: LB+RB chord -> release RB 1 tick before LB -> must NOT fire shield
      buttons[4]!.pressed = true;
      buttons[5]!.pressed = true;
      const chord2 = controller.sampleFrame();
      expect(chord2.ultimate).toBe(true);
      expect(chord2.shield).toBe(false);
      expect(chord2.downSkill).toBe(false);

      buttons[5]!.pressed = false; // RB released first while LB still held
      const staggerRbFirst = controller.sampleFrame();
      expect(staggerRbFirst.shield).toBe(false);
      expect(staggerRbFirst.downSkill).toBe(false);
      expect(staggerRbFirst.ultimate).toBe(false);
      expect(onLocalShield).not.toHaveBeenCalled();

      // Release LB -> latch clears; subsequent fresh LB press works normally
      buttons[4]!.pressed = false;
      controller.sampleFrame();
      buttons[4]!.pressed = true;
      const freshLb = controller.sampleFrame();
      expect(freshLb.shield).toBe(true);
      expect(onLocalShield).toHaveBeenCalledTimes(1);
      expect(onLocalUltimate).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('supports dedicated downSkill (I/Q), ultimate (U/R/MMB), and throwItem (O/F) with OS guard & rising edges', () => {
    const onLocalDownSkill = vi.fn();
    const onLocalUltimate = vi.fn();
    const onLocalThrowItem = vi.fn();
    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalDownSkill,
      onLocalUltimate,
      onLocalThrowItem,
    });

    // OS shortcuts Cmd+Q, Cmd+R, Ctrl+F must NEVER trigger actions
    const cmdQ = keyEv('KeyQ', false, { metaKey: true });
    const cmdR = keyEv('KeyR', false, { metaKey: true });
    const ctrlF = keyEv('KeyF', false, { ctrlKey: true });
    controller.handleKeyDown(cmdQ);
    controller.handleKeyDown(cmdR);
    controller.handleKeyDown(ctrlF);
    expect(cmdQ.preventDefault).not.toHaveBeenCalled();
    expect(cmdR.preventDefault).not.toHaveBeenCalled();
    expect(ctrlF.preventDefault).not.toHaveBeenCalled();
    expect(onLocalDownSkill).not.toHaveBeenCalled();
    expect(onLocalUltimate).not.toHaveBeenCalled();
    expect(onLocalThrowItem).not.toHaveBeenCalled();

    // Keyboard right-hand I/U/O bindings
    controller.handleKeyDown(keyEv('KeyI'));
    controller.handleKeyDown(keyEv('KeyU'));
    controller.handleKeyDown(keyEv('KeyO'));
    const f1 = controller.sampleFrame();
    expect(f1.downSkill).toBe(true);
    expect(f1.ultimate).toBe(true);
    expect(f1.throwItem).toBe(true);
    expect(onLocalDownSkill).toHaveBeenCalledTimes(1);
    expect(onLocalUltimate).toHaveBeenCalledTimes(1);
    expect(onLocalThrowItem).toHaveBeenCalledTimes(1);

    // Consecutive-tick taps via left-hand Q/R/F guarantee false -> true rising edge
    controller.handleKeyDown(keyEv('KeyQ'));
    controller.handleKeyDown(keyEv('KeyR'));
    controller.handleKeyDown(keyEv('KeyF'));
    const fGap = controller.sampleFrame();
    expect(fGap.downSkill).toBe(false);
    expect(fGap.ultimate).toBe(false);
    expect(fGap.throwItem).toBe(false);

    const fRise = controller.sampleFrame();
    expect(fRise.downSkill).toBe(true);
    expect(fRise.ultimate).toBe(true);
    expect(fRise.throwItem).toBe(true);

    // Clear lastSent before testing MMB
    controller.sampleFrame();

    // Middle mouse button (button === 1) triggers ultimate + preventDefault
    const preventMiddle = vi.fn();
    controller.handleMouseDown({
      button: 1,
      clientX: 120,
      clientY: 80,
      preventDefault: preventMiddle,
    });
    const fMmb = controller.sampleFrame();
    expect(fMmb.ultimate).toBe(true);
    expect(preventMiddle).toHaveBeenCalledTimes(1);
    expect(onLocalUltimate).toHaveBeenCalledTimes(3);
  });

  it('computes normalized mouse aim relative to local player screen position', () => {
    const controller = new InputController({
      onInputFrame: vi.fn(),
      getLocalPlayerScreenPos: () => ({ x: 500, y: 300 }),
    });

    controller.handleMouseMove({ clientX: 500, clientY: 200 });
    const frame = controller.sampleFrame();
    expect(frame.aimX).toBeCloseTo(0, 5);
    expect(frame.aimY).toBeCloseTo(-1, 5);
  });

  it('pauses movement and actions when modal pause is enabled or editable input is focused', () => {
    const onLocalJump = vi.fn();
    const controller = new InputController({
      onInputFrame: vi.fn(),
      onLocalJump,
    });

    controller.handleKeyDown(keyEv('KeyD'));
    controller.setPaused(true);

    controller.handleKeyDown(keyEv('Space'));
    expect(onLocalJump).not.toHaveBeenCalled();

    const frame = controller.sampleFrame();
    expect(frame.moveX).toBe(0);
    expect(frame.moveY).toBe(0);
    expect(frame.jump).toBe(false);
    expect(frame.attack).toBe(false);
    expect(frame.special).toBe(false);
    expect(frame.shield).toBe(false);

    expect(isEditableElement({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableElement({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isEditableElement({ tagName: 'INPUT', type: 'password' })).toBe(true);
    expect(isEditableElement({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableElement({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableElement({ tagName: 'CANVAS' })).toBe(false);
    expect(isEditableElement({ tagName: 'INPUT', type: 'checkbox' })).toBe(false);

    controller.setPaused(false);
    controller.handleKeyDown({
      code: 'Space',
      repeat: false,
      preventDefault: vi.fn(),
      target: { tagName: 'TEXTAREA' } as unknown as EventTarget,
    });
    expect(onLocalJump).not.toHaveBeenCalled();
    expect(controller.sampleFrame().jump).toBe(false);
  });

  describe('30Hz scheduled emission gating', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function createFakeWindow(): Window {
      return {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      } as unknown as Window;
    }

    it('keeps menu listeners attached while polling only the active room and clears stale inputs', () => {
      const send = vi.fn();
      const canEmit = vi.fn(() => true);
      const controller = new InputController({
        onInputFrame: send,
        canEmitInput: canEmit,
        tickMs: 33,
      });
      const win = createFakeWindow();
      controller.attach(win, null, false);
      expect(win.addEventListener).toHaveBeenCalled();
      const boundListeners = vi.mocked(win.addEventListener).mock.calls.length;
      controller.handleKeyDown(keyEv('KeyD'));
      vi.advanceTimersByTime(250);
      expect(vi.getTimerCount()).toBe(0);
      expect(canEmit).not.toHaveBeenCalled();
      controller.setFramePolling(true);
      vi.advanceTimersByTime(33);
      expect(send.mock.lastCall?.[0]).toMatchObject({ moveX: 0 });
      controller.setTouchStick(1, 0, 1);
      vi.advanceTimersByTime(33);
      expect(send.mock.lastCall?.[0]).toMatchObject({ moveX: 1 });
      const buttons = Array.from({ length: 16 }, () => ({ pressed: true }));
      vi.stubGlobal('navigator', {
        getGamepads: () => [{ connected: true, axes: [1, 1], buttons }],
      });
      try {
        controller.handleBlur();
        const countAfterBlur = send.mock.calls.length;
        expect(send.mock.lastCall?.[0]).toMatchObject({
          moveX: 0,
          moveY: 0,
          attack: false,
          special: false,
          shield: false,
          jump: false,
          downSkill: false,
          ultimate: false,
          throwItem: false,
        });
        controller.setFramePolling(false);
        expect(send).toHaveBeenCalledTimes(countAfterBlur);
      } finally {
        vi.unstubAllGlobals();
      }
      send.mockClear();
      vi.advanceTimersByTime(250);
      expect(send).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      controller.setFramePolling(true);
      vi.advanceTimersByTime(33);
      expect(send.mock.lastCall?.[0]).toMatchObject({ moveX: 0 });
      expect(win.addEventListener).toHaveBeenCalledTimes(boundListeners);
      expect(win.removeEventListener).not.toHaveBeenCalled();
      controller.detach();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('emits ZERO INPUT frames before canEmitInput() returns true (pre-WELCOME)', () => {
      let joined = false;
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => joined,
        tickMs: 33,
      });

      controller.attach(createFakeWindow(), null);
      controller.handleKeyDown(keyEv('KeyD'));

      vi.advanceTimersByTime(330);
      expect(emitted).toHaveLength(0);

      joined = true;
      vi.advanceTimersByTime(33);
      expect(emitted).toHaveLength(1);
      expect(emitted[0]?.moveX).toBe(1);

      controller.detach();
    });

    it('sends at most one zero-input stop frame when pausing from motion, then stays silent while paused', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
      });

      controller.attach(createFakeWindow(), null);

      controller.setPaused(true);
      vi.advanceTimersByTime(165);
      expect(emitted).toHaveLength(0);

      controller.setPaused(false);
      controller.handleKeyDown(keyEv('KeyD'));
      // Event-driven immediate flush emits the keydown frame right away (0ms polling delay!)
      expect(emitted).toHaveLength(1);
      expect(emitted[0]?.moveX).toBe(1);

      controller.setPaused(true);
      // Pausing from active motion immediately sends at most one zero-input stop frame
      expect(emitted).toHaveLength(2);
      expect(emitted[1]?.moveX).toBe(0);
      expect(emitted[1]?.jump).toBe(false);
      expect(emitted[1]?.attack).toBe(false);

      vi.advanceTimersByTime(330);
      expect(emitted).toHaveLength(2);

      // Pause after pressing downSkill/ultimate/throwItem also emits a clean stop frame
      controller.setPaused(false);
      vi.advanceTimersByTime(10);
      controller.handleKeyDown(keyEv('KeyI'));
      expect(emitted).toHaveLength(3);
      expect(emitted[2]?.downSkill).toBe(true);

      controller.setPaused(true);
      expect(emitted).toHaveLength(4);
      expect(emitted[3]?.downSkill).toBe(false);
      expect(emitted[3]?.ultimate).toBe(false);
      expect(emitted[3]?.throwItem).toBe(false);

      vi.advanceTimersByTime(330);
      expect(emitted).toHaveLength(4);

      controller.detach();
    });

    it('flushes button presses immediately, dispatches consecutive taps without 66.7ms ceiling, and coalesces <8ms chords', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
      });

      const win = createFakeWindow();
      const canvas = {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      } as unknown as HTMLElement;
      controller.attach(win, canvas);

      // DOM UI handlers can consume a key before the game receives the same event
      expect(win.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));

      // Immediate flush on keydown (0ms wait!)
      controller.handleKeyDown(keyEv('KeyW'));
      expect(emitted).toHaveLength(1);
      expect(emitted[0]?.jump).toBe(true);

      // Pressing Space 10ms later emits reset (false) + rise (true) immediately without waiting 66.7ms!
      vi.advanceTimersByTime(10);
      controller.handleKeyDown(keyEv('Space'));
      expect(emitted).toHaveLength(3);
      expect(emitted[1]?.jump).toBe(false);
      expect(emitted[2]?.jump).toBe(true);

      // Simultaneous chord (<8ms apart) coalesces into a single deferred flush
      vi.advanceTimersByTime(2);
      controller.handleKeyDown(keyEv('KeyD'));
      controller.handleKeyDown(keyEv('KeyK'));
      expect(emitted).toHaveLength(3);
      vi.advanceTimersByTime(8);
      expect(emitted).toHaveLength(4);
      expect(emitted[3]?.moveX).toBe(1);
      expect(emitted[3]?.special).toBe(true);

      controller.detach();
    });

    it('clears transient keys and flushes a zero stop frame on visibilitychange to hidden', () => {
      const emitted: InputFramePayload[] = [];
      let visibilityState: 'visible' | 'hidden' = 'visible';
      const visHandlers: Array<() => void> = [];
      const fakeDoc = {
        get visibilityState() {
          return visibilityState;
        },
        addEventListener: vi.fn((ev: string, cb: () => void) => {
          if (ev === 'visibilitychange') visHandlers.push(cb);
        }),
        removeEventListener: vi.fn(),
      };
      const win = {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        document: fakeDoc,
      } as unknown as Window;

      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
      });

      controller.attach(win, null);
      controller.handleKeyDown(keyEv('KeyD'));
      expect(emitted).toHaveLength(1);
      expect(emitted[0]?.moveX).toBe(1);

      visibilityState = 'hidden';
      for (const cb of visHandlers) cb();
      expect(emitted).toHaveLength(2);
      expect(emitted[1]?.moveX).toBe(0);

      controller.detach();
      expect(fakeDoc.removeEventListener).toHaveBeenCalledWith(
        'visibilitychange',
        expect.any(Function),
      );
    });

    it('emits both reset and rising-edge frames when a 30Hz scheduled tick cancels a deferred tap flush (B13)', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
      });

      controller.attach(createFakeWindow(), null);

      // Advance to t=29ms (4ms before the 33ms heartbeat) and tap Space -> immediate jump: true
      vi.advanceTimersByTime(29);
      controller.handleKeyDown(keyEv('Space'));
      expect(emitted).toHaveLength(1);
      expect(emitted[0]?.jump).toBe(true);

      // 2ms later (t=31ms, inside <8ms coalesce window), tap Space again -> deferred flush scheduled
      vi.advanceTimersByTime(2);
      controller.handleKeyDown(keyEv('Space'));
      controller.handleKeyUp(keyEv('Space'));
      expect(emitted).toHaveLength(1);

      // 2ms later (t=33ms), scheduled 30Hz tick fires and cancels deferredFlushTimer:
      // it MUST emit both jump: false (valley) and jump: true (rising edge) immediately!
      vi.advanceTimersByTime(2);
      expect(emitted).toHaveLength(3);
      expect(emitted[1]?.jump).toBe(false);
      expect(emitted[2]?.jump).toBe(true);

      // Repeat for KeyK (special) right before the next heartbeat at t=66ms
      vi.advanceTimersByTime(29); // t=62ms
      controller.handleKeyDown(keyEv('KeyK'));
      expect(emitted).toHaveLength(4);
      expect(emitted[3]?.special).toBe(true);

      vi.advanceTimersByTime(2); // t=64ms (<8ms after t=62ms)
      controller.handleKeyDown(keyEv('KeyK'));
      controller.handleKeyUp(keyEv('KeyK'));
      expect(emitted).toHaveLength(4);

      vi.advanceTimersByTime(2); // t=66ms heartbeat
      expect(emitted).toHaveLength(6);
      expect(emitted[4]?.special).toBe(false);
      expect(emitted[5]?.special).toBe(true);

      controller.detach();
    });

    it('suppresses redundant idle C2S frames to ~4Hz keepalive (>=85% reduction) without seq gaps and wakes in <8ms on input', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
      });

      controller.attach(createFakeWindow(), null);

      // 2000ms idle (~60 scheduled ticks at 33ms): should emit ~8 frames (>=85% reduction!)
      vi.advanceTimersByTime(2000);
      const idleCount = emitted.length;
      expect(idleCount).toBeGreaterThanOrEqual(7);
      expect(idleCount).toBeLessThanOrEqual(9);
      // Skipped idle ticks must NOT increment seq
      for (let i = 0; i < emitted.length; i++) {
        expect(emitted[i]?.seq).toBe(i + 1);
      }

      // Pressing KeyD while idle wakes immediately (0ms < 8ms latency!)
      controller.handleKeyDown(keyEv('KeyD'));
      expect(emitted).toHaveLength(idleCount + 1);
      expect(emitted[idleCount]?.moveX).toBe(1);

      // While actively holding KeyD, full 30Hz streaming continues
      const beforeHold = emitted.length;
      vi.advanceTimersByTime(330);
      expect(emitted.length - beforeHold).toBeGreaterThanOrEqual(9);

      // Releasing KeyD immediately emits a neutral stop frame (0ms delay), then drops back to 4Hz idle
      const beforeRelease = emitted.length;
      vi.advanceTimersByTime(10); // > 8ms after last scheduled tick so release flushes immediately
      controller.handleKeyUp(keyEv('KeyD'));
      expect(emitted).toHaveLength(beforeRelease + 1);
      expect(emitted[beforeRelease]?.moveX).toBe(0);
      expect(emitted[beforeRelease]?.moveY).toBe(0);

      const afterStop = emitted.length;
      vi.advanceTimersByTime(1000);
      const keepaliveAfterStop = emitted.length - afterStop;
      expect(keepaliveAfterStop).toBeGreaterThanOrEqual(3);
      expect(keepaliveAfterStop).toBeLessThanOrEqual(4);

      controller.detach();
    });

    it('supports idleKeepaliveMs: 0 for legacy unthrottled 30Hz idle heartbeats', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        tickMs: 33,
        idleKeepaliveMs: 0,
      });

      controller.attach(createFakeWindow(), null);
      vi.advanceTimersByTime(660);
      expect(emitted).toHaveLength(20);
      controller.detach();
    });

    it('wakes immediately on next scheduled tick when local mouse aim changes >1e-3 or gamepad input becomes active while idle', () => {
      const emitted: InputFramePayload[] = [];
      const controller = new InputController({
        onInputFrame: (frame) => emitted.push(frame),
        canEmitInput: () => true,
        getLocalPlayerScreenPos: () => ({ x: 500, y: 300 }),
        tickMs: 33,
      });

      controller.attach(createFakeWindow(), null);
      // Initial keepalive at t=33ms
      vi.advanceTimersByTime(33);
      expect(emitted).toHaveLength(1);

      // Stay idle for 66ms -> suppressed
      vi.advanceTimersByTime(66);
      expect(emitted).toHaveLength(1);

      // Move mouse upward -> aim changes from (1, 0) to (0, -1), wakes on next 33ms tick
      controller.handleMouseMove({ clientX: 500, clientY: 200 });
      vi.advanceTimersByTime(33);
      expect(emitted).toHaveLength(2);
      expect(emitted[1]?.aimX).toBeCloseTo(0, 5);
      expect(emitted[1]?.aimY).toBeCloseTo(-1, 5);

      // Stationary mouse stays suppressed again for 165ms (< 250ms keepalive)
      vi.advanceTimersByTime(165);
      expect(emitted).toHaveLength(2);

      // Connected gamepad wakes immediately on stick or button press without dropping rising edge
      const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
      const axes: [number, number] = [0, 0];
      vi.stubGlobal('navigator', {
        getGamepads: () => [{ connected: true, axes, buttons }],
      });
      try {
        // Neutral gamepad stays suppressed
        vi.advanceTimersByTime(33);
        expect(emitted).toHaveLength(2);

        // Press A button + tilt stick right -> wakes immediately on next 33ms tick with jump: true
        buttons[0]!.pressed = true;
        axes[0] = 0.8;
        vi.advanceTimersByTime(33);
        expect(emitted).toHaveLength(3);
        expect(emitted[2]?.jump).toBe(true);
        expect(emitted[2]?.moveX).toBeCloseTo(0.8, 5);

        // Release stick & button -> next tick emits neutral stop frame, then returns to 4Hz idle
        buttons[0]!.pressed = false;
        axes[0] = 0;
        vi.advanceTimersByTime(33);
        expect(emitted).toHaveLength(4);
        expect(emitted[3]?.jump).toBe(false);
        expect(emitted[3]?.moveX).toBe(0);

        vi.advanceTimersByTime(165);
        expect(emitted).toHaveLength(4);
      } finally {
        vi.unstubAllGlobals();
      }

      controller.detach();
    });
  });

  it('preserves Smash Charge when an alternate attack binding is pressed, applies shield rising edges, preserves sub-tick movement taps & direction-at-press, and enforces IME/modifier/LMB guards', () => {
    const onLocalAttack = vi.fn();
    const controller = new InputController({ onInputFrame: vi.fn(), onLocalAttack });

    // 1. Holding KeyJ (Smash Charge) then pressing LMB MUST NOT emit attack: false!
    controller.handleKeyDown(keyEv('KeyJ'));
    expect(controller.sampleFrame().attack).toBe(true);
    const preventLeft = vi.fn();
    controller.handleMouseDown({
      button: 0,
      clientX: 100,
      clientY: 100,
      preventDefault: preventLeft,
    });
    expect(preventLeft).toHaveBeenCalledTimes(1);
    expect(controller.sampleFrame().attack).toBe(true);
    controller.handleKeyUp(keyEv('KeyJ'));
    controller.handleMouseUp({ button: 0 });
    expect(controller.sampleFrame().attack).toBe(false);

    // 2. Rapid consecutive Shield release+press produces clean false -> true rising edge for air-dodge/parry
    controller.handleKeyDown(keyEv('ShiftLeft'));
    expect(controller.sampleFrame().shield).toBe(true);
    controller.handleKeyUp(keyEv('ShiftLeft'));
    controller.handleKeyDown(keyEv('ShiftLeft'));
    expect(controller.sampleFrame().shield).toBe(false);
    expect(controller.sampleFrame().shield).toBe(true);
    controller.handleKeyUp(keyEv('ShiftLeft'));
    expect(controller.sampleFrame().shield).toBe(false);

    // 3. Sub-tick movement tap (S down + S up before sampleFrame) is preserved for 1 frame
    controller.handleKeyDown(keyEv('KeyS'));
    controller.handleKeyUp(keyEv('KeyS'));
    expect(controller.sampleFrame().moveY).toBe(1);
    expect(controller.sampleFrame().moveY).toBe(0);

    // 4. Direction-at-press capture: hold W, press K, release W before sampleFrame -> still emits moveY=-1 + special=true!
    controller.handleKeyDown(keyEv('KeyW'));
    controller.sampleFrame(); // consume initial W jump
    controller.handleKeyDown(keyEv('KeyK'));
    controller.handleKeyUp(keyEv('KeyW'));
    const upSpecFrame = controller.sampleFrame();
    expect(upSpecFrame.special).toBe(true);
    expect(upSpecFrame.moveY).toBe(-1);

    // 5. Releasing unrelated ControlLeft / AltLeft does NOT wipe held movement KeyD
    controller.handleKeyDown(keyEv('KeyD'));
    controller.handleKeyUp(keyEv('ControlLeft'));
    controller.handleKeyUp(keyEv('AltLeft'));
    expect(controller.sampleFrame().moveX).toBe(1);
    controller.handleKeyUp(keyEv('KeyD'));
    expect(controller.sampleFrame().moveX).toBe(0);

    // 6. IME composition guards ignore isComposing, keyCode 229, Process key, and active composition session
    const countBeforeIme = onLocalAttack.mock.calls.length;
    controller.handleKeyDown({ ...keyEv('KeyJ'), isComposing: true });
    controller.handleKeyDown({ ...keyEv('KeyJ'), keyCode: 229 });
    controller.handleKeyDown({ ...keyEv('KeyJ'), key: 'Process' });
    controller.handleCompositionStart();
    controller.handleKeyDown(keyEv('KeyJ'));
    controller.handleCompositionEnd();
    expect(onLocalAttack).toHaveBeenCalledTimes(countBeforeIme);
    expect(controller.sampleFrame().attack).toBe(false);
  });

  it('splits KeyW/ArrowUp to 2.5D depth moveY without jumping when beltScrollMode is enabled, while Space still jumps', () => {
    const onLocalJump = vi.fn();
    const controller = new InputController({
      onInputFrame: () => {},
      onLocalJump,
    });

    // Enable 2.5D belt-scroll mode
    controller.setBeltScrollMode(true);
    expect(controller.isBeltScrollMode()).toBe(true);

    controller.handleKeyDown(keyEv('KeyW'));
    const upFrame = controller.sampleFrame();
    expect(upFrame.moveY).toBe(-1);
    expect(upFrame.jump).toBe(false);
    expect(onLocalJump).not.toHaveBeenCalled();
    controller.handleKeyUp({ code: 'KeyW' });

    controller.handleKeyDown(keyEv('ArrowUp'));
    const arrowUpFrame = controller.sampleFrame();
    expect(arrowUpFrame.moveY).toBe(-1);
    expect(arrowUpFrame.jump).toBe(false);
    expect(onLocalJump).not.toHaveBeenCalled();
    controller.handleKeyUp({ code: 'ArrowUp' });

    controller.handleKeyDown(keyEv('KeyS'));
    const downFrame = controller.sampleFrame();
    expect(downFrame.moveY).toBe(1);
    expect(downFrame.jump).toBe(false);
    controller.handleKeyUp({ code: 'KeyS' });

    // Space still triggers jump in belt-scroll mode
    controller.handleKeyDown(keyEv('Space'));
    const spaceFrame = controller.sampleFrame();
    expect(spaceFrame.jump).toBe(true);
    expect(onLocalJump).toHaveBeenCalledTimes(1);
    controller.handleKeyUp({ code: 'Space' });
    expect(controller.sampleFrame().jump).toBe(false);

    // Disabling beltScrollMode restores standard PvP KeyW/ArrowUp jump behavior
    controller.setBeltScrollMode(false);
    expect(controller.isBeltScrollMode()).toBe(false);
    controller.handleKeyDown(keyEv('KeyW'));
    const pvpFrame = controller.sampleFrame();
    expect(pvpFrame.moveY).toBe(-1);
    expect(pvpFrame.jump).toBe(true);
    expect(onLocalJump).toHaveBeenCalledTimes(2);
  });

  describe('IdleInputGate & hasActiveGamepadInput direct unit tests', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('suppresses only genuinely idle ticks within keepaliveMs and wakes on keys, mouse, latches, aim delta, or gamepad activity', () => {
      expect(new IdleInputGate().keepaliveMs).toBe(DEFAULT_IDLE_KEEPALIVE_MS);
      expect(new IdleInputGate(Number.NaN).keepaliveMs).toBe(DEFAULT_IDLE_KEEPALIVE_MS);
      expect(new IdleInputGate(-50).keepaliveMs).toBe(0);

      const gate = new IdleInputGate(250);
      const idleFrame: InputFramePayload = {
        seq: 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
        aimX: 1,
        aimY: 0,
      };
      const pressedKeys = new Set<string>();
      const latches = createActionLatchState();
      const padState = createGamepadState();
      const aim = {
        pointerX: null as number | null,
        pointerY: null as number | null,
        aimX: 1,
        aimY: 0,
        hasAim: false,
      };
      const opts = {
        onInputFrame: vi.fn(),
        getLocalPlayerScreenPos: () => ({ x: 500, y: 300 }),
      };

      // Before first emit, elapsed is Infinity >= keepaliveMs -> do not suppress
      expect(
        gate.shouldSuppress(100, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);

      // Record idle emit at t=100 -> suppressed until t=350
      gate.recordEmitted(idleFrame, 100);
      expect(
        gate.shouldSuppress(200, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(true);
      expect(
        gate.shouldSuppress(350, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);

      // keepaliveMs=0 disables suppression
      const zeroGate = new IdleInputGate(0);
      zeroGate.recordEmitted(idleFrame, 100);
      expect(
        zeroGate.shouldSuppress(110, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);

      // Active last emit or deferred flush never suppresses
      gate.recordEmitted({ ...idleFrame, moveX: 1 }, 100);
      expect(
        gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);
      gate.recordEmitted(idleFrame, 100);
      expect(gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, true)).toBe(
        false,
      );

      // Held keys or LMB never suppress
      pressedKeys.add('KeyD');
      expect(
        gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);
      pressedKeys.clear();
      expect(gate.shouldSuppress(120, pressedKeys, true, latches, padState, aim, opts, false)).toBe(
        false,
      );

      // Latched move axis or rising-edge action never suppresses
      latchMoveAxis(latches, 'x', 1);
      expect(
        gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);
      latches.hasLatchedMoveX = false;
      latchActionPress(latches, 'jump', 0, 0);
      expect(
        gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);
      latches.pendingCount.jump = 0;
      latches.hasActionDir = false;

      // Aim delta > AIM_CHANGE_EPSILON wakes gate
      aim.pointerX = 500;
      aim.pointerY = 200;
      expect(AIM_CHANGE_EPSILON).toBe(1e-3);
      expect(
        gate.shouldSuppress(120, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(false);
      gate.recordEmitted({ ...idleFrame, aimX: aim.aimX, aimY: aim.aimY }, 120);
      expect(
        gate.shouldSuppress(150, pressedKeys, false, latches, padState, aim, opts, false),
      ).toBe(true);

      // reset() restores initial state
      gate.reset();
      expect(gate.lastEmitMs).toBe(Number.NEGATIVE_INFINITY);
      expect(gate.lastEmittedActive).toBe(false);
    });

    it('detects active gamepad state flags, axes above deadzone, and pressed buttons while safely ignoring deadzone drift or throwing navigator', () => {
      const state = createGamepadState();
      expect(hasActiveGamepadInput(state)).toBe(false);

      state.ultChordLatched = true;
      expect(hasActiveGamepadInput(state)).toBe(true);
      state.ultChordLatched = false;

      const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
      const axes: [number, number] = [0.1, -0.1];
      vi.stubGlobal('navigator', {
        getGamepads: () => [{ connected: true, axes, buttons }],
      });
      expect(hasActiveGamepadInput(state)).toBe(false);

      axes[0] = 0.3;
      expect(hasActiveGamepadInput(state)).toBe(true);
      axes[0] = 0;

      buttons[5]!.pressed = true;
      expect(hasActiveGamepadInput(state)).toBe(true);
      buttons[5]!.pressed = false;
      expect(hasActiveGamepadInput(state)).toBe(false);

      vi.stubGlobal('navigator', {
        getGamepads: () => {
          throw new Error('blocked');
        },
      });
      expect(hasActiveGamepadInput(state)).toBe(false);
    });
  });
});
