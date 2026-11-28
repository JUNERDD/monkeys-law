import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLAST_ZONE_DEFAULT,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  SKETCH_MAX_TOTAL_POINTS,
  SKETCH_MAX_WORLD_COORD,
  SKETCH_WALL_PROXIMITY_PX,
  SketchCommitPayloadSchema,
  buildCanonicalSketchStrokes,
} from '@monkeys-law/shared';
import type {
  BlastZone,
  GamePhase,
  PackedPlatform,
  PackedPlayer,
  SketchCommitPayload,
  SketchPoint,
  SketchVectorDef,
} from '@monkeys-law/shared';
import { isWorldAndActionSfxId } from '../audio/synthWorldAndAction.js';
import { InputController } from '../input/inputController.js';
import {
  createSketchGamepadWheelState,
  pollSketchGamepadWheel,
  resetSketchGamepadWheelState,
} from '../input/sketchGamepadWheel.js';
import { SketchInputController } from '../input/sketchInputController.js';
import {
  SketchDraftRafBatcher,
  appendSampledStrokePoint,
  buildFreehandSketchDraft,
  clampSketchAnchor,
  clampSketchPoint,
  clampSketchWorldCoord,
  isNearStageSurface,
  prepareFreehandCommitStrokes,
} from '../input/sketchInputHelpers.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
import {
  clearSketchSpriteCache,
  drawHeldSketchWeapon,
  drawInkSketchPlatform,
} from '../render/sketch/sketchSpriteCache.js';
import {
  clearSketchRenderStore,
  getActiveSketchDraft,
  getSketchDefById,
  getSketchDefForPlatformId,
  getSketchDisplayMode,
  pruneAndGetPeelEffects,
  registerDefinedSketch,
  setActiveSketchDraft,
  setSketchDisplayMode,
  syncRoomSketches,
} from '../render/sketch/sketchStore.js';
import { resolveLobbyModeGroup } from '../ui/lobby/lobbyRoomView.js';

function makeMockCtx(): CanvasRenderingContext2D {
  const noop = vi.fn();
  return {
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    transform: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    arc: noop,
    ellipse: noop,
    roundRect: noop,
    fillRect: noop,
    strokeRect: noop,
    fill: noop,
    stroke: noop,
    drawImage: noop,
    setLineDash: noop,
    fillText: noop,
    measureText: vi.fn(() => ({ width: 80 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
  } as unknown as CanvasRenderingContext2D;
}

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return {
    id: 'p1',
    name: 'Inker',
    color: '#FDE047',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 20,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 2,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
    chalk: 75,
    ...overrides,
  };
}

interface ListenerRecord {
  readonly fn: EventListener;
  readonly capture: boolean;
}

interface DispatchableMockTarget {
  addEventListener: (
    type: string,
    fn: EventListener,
    capture?: boolean | AddEventListenerOptions,
  ) => void;
  removeEventListener: (
    type: string,
    fn: EventListener,
    capture?: boolean | EventListenerOptions,
  ) => void;
  dispatch: (type: string, event?: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Minimal DOM event target modeling true capture-then-bubble order and
 * `stopImmediatePropagation()` semantics so `SketchInputController` and
 * `InputController` interact identically to a browser canvas/window.
 */
function createMockTarget(): DispatchableMockTarget {
  const listeners = new Map<string, ListenerRecord[]>();
  const toCapture = (opt?: boolean | AddEventListenerOptions | EventListenerOptions): boolean =>
    typeof opt === 'boolean' ? opt : Boolean(opt?.capture);

  return {
    addEventListener(type, fn, opt) {
      const capture = toCapture(opt);
      const list = listeners.get(type) ?? [];
      list.push({ fn, capture });
      listeners.set(type, list);
    },
    removeEventListener(type, fn, opt) {
      const capture = toCapture(opt);
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.findIndex((item) => item.fn === fn && item.capture === capture);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatch(type, event = {}) {
      let immediateStopped = false;
      const ev: Record<string, unknown> = {
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
        stopImmediatePropagation: vi.fn(() => {
          immediateStopped = true;
        }),
        ...event,
      };
      const list = [...(listeners.get(type) ?? [])];
      for (const phaseCapture of [true, false]) {
        for (const item of list) {
          if (item.capture !== phaseCapture) continue;
          if (immediateStopped) return ev;
          item.fn(ev as unknown as Event);
        }
      }
      return ev;
    },
  };
}

function createSharedDomHarness() {
  let hidden = false;
  const docTarget = createMockTarget();
  const doc = {
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatch: docTarget.dispatch,
    get hidden() {
      return hidden;
    },
    get visibilityState() {
      return hidden ? 'hidden' : 'visible';
    },
    setHidden(next: boolean) {
      hidden = next;
    },
  };

  let nextRafId = 1;
  const rafQueue = new Map<number, FrameRequestCallback>();
  const winTarget = createMockTarget();
  const win = {
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatch: winTarget.dispatch,
    document: doc,
    requestAnimationFrame: vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    }),
    cancelAnimationFrame: vi.fn((id: number) => {
      rafQueue.delete(id);
    }),
    flushRaf(timestamp = 16) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      for (const [, cb] of entries) cb(timestamp);
    },
    pendingRafCount() {
      return rafQueue.size;
    },
  };

  const canvas = createMockTarget();
  return { win, doc, canvas };
}

function createMockGamepad() {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const pad = { connected: true, axes, buttons } as unknown as Gamepad;
  const setButton = (idx: number, pressed: boolean) => {
    buttons[idx]!.pressed = pressed;
    buttons[idx]!.value = pressed ? 1 : 0;
  };
  const setRightStick = (x: number, y: number) => {
    axes[2] = x;
    axes[3] = y;
  };
  return { pad, buttons, axes, setButton, setRightStick };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSketchRenderStore();
});

describe('Ink Forge web store, sprite renderer, SFX, and input controller', () => {
  it('registers sketches, resolves platform IDs, tracks peel FX, and renders stylized & raw sprites', () => {
    clearSketchRenderStore();
    clearSketchSpriteCache();

    const def: SketchVectorDef = {
      id: 'sk_demo_1',
      ownerId: 'p1',
      kind: 'ranged',
      attachment: 'scope',
      weaponKind: 'railgun',
      color: '#67E8F9',
      accentColor: '#0EA5E9',
      sizeRatio: 0.7,
      aspectRatio: 2.1,
      peeledFromWall: true,
      strokes: buildCanonicalSketchStrokes('ranged', 'scope'),
    };

    syncRoomSketches([def], 'stylized');
    expect(getSketchDisplayMode()).toBe('stylized');
    expect(getSketchDefById('sk_demo_1')?.id).toBe('sk_demo_1');
    expect(getSketchDefForPlatformId('skp_sk_demo_1')?.id).toBe('sk_demo_1');

    registerDefinedSketch(def, 120, -40, 1000);
    expect(pruneAndGetPeelEffects(1100)).toHaveLength(1);
    expect(pruneAndGetPeelEffects(2000)).toHaveLength(0);

    const ctx = makeMockCtx();
    const drawn = drawHeldSketchWeapon(
      ctx,
      'sk_demo_1',
      20,
      {
        back: { x: -10, y: 0, angle: 0, scale: 1, style: 'grip' },
        front: { x: 10, y: 0, angle: 0, scale: 1, style: 'grip' },
        weaponAnchorX: 12,
        weaponAnchorY: 2,
        weaponAngle: 0,
        weaponSwingActive: false,
        weaponSwingFade: 0,
      },
      1.2,
    );
    expect(drawn).toBe(true);

    setSketchDisplayMode('raw');
    expect(getSketchDisplayMode()).toBe('raw');
    drawInkSketchPlatform(
      ctx,
      {
        id: 'skp_sk_demo_1',
        x: 0,
        y: 120,
        w: 140,
        h: 18,
        kind: 'passthrough',
        passThrough: true,
        vx: 0,
        vy: 0,
        state: 'intact',
        styleTag: 'ink_platform',
        destructible: true,
        hp: 30,
        maxHp: 30,
      },
      1.2,
    );
    drawSketchWorldOverlays(ctx, makePlayer(), 1100, 'zh-CN');

    expect(isWorldAndActionSfxId('chalk_draw')).toBe(true);
    expect(isWorldAndActionSfxId('chalk_peel')).toBe(true);
    expect(isWorldAndActionSfxId('chalk_erase')).toBe(true);
    expect(resolveLobbyModeGroup('sketch_brawl')).toBe('sketch_brawl');
  });

  it('captures mouse drag strokes on KeyV hold and commits constructs on mouseup without attack leak', () => {
    const commits: SketchCommitPayload[] = [];
    const suppressCalls: boolean[] = [];

    const controller = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer(),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: (s) => suppressCalls.push(s),
    });

    controller.handleKeyDown({
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(suppressCalls.at(-1)).toBe(true);

    const initialColor = controller.getSelectedColor();
    controller.handleKeyDown({
      code: 'KeyB',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(controller.getSelectedColor()).not.toBe(initialColor);

    controller.handleMouseDown({
      button: 0,
      clientX: -90,
      clientY: 60,
      preventDefault: vi.fn(),
      stopImmediatePropagation: vi.fn(),
    } as unknown as MouseEvent);
    controller.handleMouseMove({ clientX: 0, clientY: 61 } as MouseEvent);
    controller.handleMouseMove({ clientX: 90, clientY: 60 } as MouseEvent);
    expect(getActiveSketchDraft()?.mode).toBe('freehand');

    controller.handleMouseUp({ button: 0 } as MouseEvent);
    expect(commits).toHaveLength(1);
    expect(commits[0]?.strokes?.[0]?.length).toBeGreaterThanOrEqual(2);
    expect(commits[0]?.color).toBe(controller.getSelectedColor());

    controller.handleKeyUp({ code: 'KeyV' } as KeyboardEvent);
    expect(suppressCalls.at(-1)).toBe(false);
    expect(getActiveSketchDraft()).toBeNull();
  });

  it('B7 + PM-3: suppresses InputController shield/jump/special/ultimate during gamepad radial wheel, supports B cancel & RB confirm, catches SecurityError, and skips 0-gamepad polling', () => {
    const { win, canvas } = createSharedDomHarness();
    const commits: SketchCommitPayload[] = [];
    const sfxCalls: string[] = [];
    const onLocalJump = vi.fn();
    const onLocalSpecial = vi.fn();
    const onLocalShield = vi.fn();
    const onLocalDownSkill = vi.fn();
    const onLocalUltimate = vi.fn();

    const inputCtrl = new InputController({
      onInputFrame: vi.fn(),
      onLocalJump,
      onLocalSpecial,
      onLocalShield,
      onLocalDownSkill,
      onLocalUltimate,
    });
    inputCtrl.setSketchGamepadMode(true);

    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ chalk: 80 }),
      getStagePlatforms: () => [],
      getBlastZone: () => BLAST_ZONE_DEFAULT,
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: (s) => inputCtrl.setSuppressMouseAttack(s),
      onSuppressGamepadWheel: (open, held) => inputCtrl.setSuppressGamepadWheel(open, held),
      onPlaySfx: (id) => sfxCalls.push(id),
    });

    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    inputCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // PM-3: 0 gamepads connected -> lazy probe once, then skip navigator.getGamepads() completely
    const emptyGetGamepads = vi.fn(() => [null, null, null, null]);
    vi.stubGlobal('navigator', { getGamepads: emptyGetGamepads });
    sketchCtrl.tickGamepad();
    sketchCtrl.tickGamepad();
    sketchCtrl.tickGamepad();
    expect(emptyGetGamepads).toHaveBeenCalledTimes(1);

    // Plug in mock gamepad and fire gamepadconnected
    const gp = createMockGamepad();
    const liveGetGamepads = vi.fn(() => [gp.pad]);
    vi.stubGlobal('navigator', { getGamepads: liveGetGamepads });
    win.dispatch('gamepadconnected');

    // 1. Holding LB alone in Sketch Brawl must NEVER trigger shield/air-dodge (LT still shields!)
    gp.setButton(4, true); // LB
    const lbOnlyFrame = inputCtrl.sampleFrame();
    expect(lbOnlyFrame.shield).toBe(false);
    expect(onLocalShield).not.toHaveBeenCalled();

    gp.setButton(6, true); // LT
    expect(inputCtrl.sampleFrame().shield).toBe(true);
    gp.setButton(6, false);
    inputCtrl.sampleFrame();

    // 2. Tilt right stick while holding LB — even if InputController polls BEFORE tickGamepad
    gp.setRightStick(0.85, 0.1);
    const raceFrame = inputCtrl.sampleFrame();
    expect(raceFrame.shield).toBe(false);
    expect(raceFrame.ultimate).toBe(false);

    sketchCtrl.tickGamepad();
    const firstDraft = getActiveSketchDraft();
    expect(firstDraft?.mode).toBe('wheel');

    // PM-3: steady-state open wheel reuses the exact same draft object (no redundant recomputation)
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBe(firstDraft);

    // 3. Press Y (buttons[3]) while wheel is open -> cycles swatch & attachment with ZERO jump!
    const colorBeforeCycle = sketchCtrl.getSelectedColor();
    gp.setButton(3, true); // Y
    sketchCtrl.tickGamepad();
    expect(sketchCtrl.getSelectedColor()).not.toBe(colorBeforeCycle);
    const yFrame = inputCtrl.sampleFrame();
    expect(yFrame.jump).toBe(false);
    expect(onLocalJump).not.toHaveBeenCalled();

    // Release LB to commit while Y is still held for 1 tick -> commits sketch, ZERO jump leak!
    gp.setButton(4, false);
    gp.setRightStick(0, 0);
    sketchCtrl.tickGamepad();
    expect(commits).toHaveLength(1);
    expect(getActiveSketchDraft()).toBeNull();
    expect(inputCtrl.sampleFrame().jump).toBe(false);
    expect(onLocalJump).not.toHaveBeenCalled();

    // Release Y -> latch clears
    gp.setButton(3, false);
    inputCtrl.sampleFrame();
    sketchCtrl.tickGamepad();

    // 4. Open aimed wheel & press RB (buttons[5]) -> cancels/suppresses with ZERO commit, ZERO ultimate/downSkill/shield!
    gp.setButton(4, true);
    gp.setRightStick(-0.85, 0.1);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()?.mode).toBe('wheel');

    gp.setButton(5, true); // RB while aimed wheel is open
    sketchCtrl.tickGamepad();
    expect(commits).toHaveLength(1);
    expect(getActiveSketchDraft()).toBeNull();
    expect(sfxCalls.at(-1)).toBe('chalk_erase');

    const rbCancelFrame = inputCtrl.sampleFrame();
    expect(rbCancelFrame.ultimate).toBe(false);
    expect(rbCancelFrame.downSkill).toBe(false);
    expect(rbCancelFrame.shield).toBe(false);

    // Staggered release (RB released before LB) must NOT reopen wheel or fire shield/downSkill/ultimate
    gp.setButton(5, false);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    const staggerFrame = inputCtrl.sampleFrame();
    expect(staggerFrame.shield).toBe(false);
    expect(staggerFrame.downSkill).toBe(false);
    expect(staggerFrame.ultimate).toBe(false);

    gp.setButton(4, false);
    gp.setRightStick(0, 0);
    sketchCtrl.tickGamepad();
    inputCtrl.sampleFrame();

    // 4b. Simultaneous LB+RB Ultimate chord with staggered RB-first release fires ultimate with 0 sketch commits!
    gp.setButton(4, true);
    gp.setButton(5, true);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    expect(inputCtrl.sampleFrame().ultimate).toBe(true);
    expect(onLocalUltimate).toHaveBeenCalledTimes(1);

    gp.setButton(5, false); // RB lifts 1 frame before LB
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    expect(inputCtrl.sampleFrame().shield).toBe(false);
    gp.setButton(4, false);
    sketchCtrl.tickGamepad();
    inputCtrl.sampleFrame();
    expect(commits).toHaveLength(1);

    // 4c. 1-frame staggered LB -> RB press (<90ms grace, neutral stick) silently aborts wheel & fires ultimate with 0 commits!
    let nowMs = 10_000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => nowMs);
    gp.setButton(4, true); // Frame 1: LB down first
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()?.mode).toBe('wheel');
    expect(inputCtrl.sampleFrame().shield).toBe(false);

    nowMs += 16; // Frame 2 (16ms < 90ms): RB completes LB+RB Ultimate chord
    gp.setButton(5, true);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    expect(commits).toHaveLength(1);
    expect(inputCtrl.sampleFrame().ultimate).toBe(true);
    expect(onLocalUltimate).toHaveBeenCalledTimes(2);

    // Release RB before LB -> must NOT reopen wheel or commit
    gp.setButton(5, false);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    gp.setButton(4, false);
    sketchCtrl.tickGamepad();
    inputCtrl.sampleFrame();
    expect(commits).toHaveLength(1);
    nowSpy.mockRestore();

    // 5. Open wheel again & press B (buttons[1]) to cancel -> chalk_erase SFX, ZERO commit, ZERO special!
    // Also verify 30° sector alignment with WHEEL_SECTORS: (-0.15, -0.95) (~-99°) selects Sector 0 'platform'!
    gp.setButton(4, true);
    gp.setRightStick(-0.15, -0.95);
    sketchCtrl.tickGamepad();
    const sector0Draft = getActiveSketchDraft();
    expect(sector0Draft?.mode).toBe('wheel');
    if (sector0Draft?.mode === 'wheel') {
      expect(sector0Draft.selectedIndex).toBe(0);
      expect(sector0Draft.kind).toBe('platform');
    }
    // Upper-right (0.87, -0.5) (-30°) selects Sector 1 'wall'
    gp.setRightStick(0.87, -0.5);
    sketchCtrl.tickGamepad();
    const sector1Draft = getActiveSketchDraft();
    if (sector1Draft?.mode === 'wheel') {
      expect(sector1Draft.selectedIndex).toBe(1);
      expect(sector1Draft.kind).toBe('wall');
    }
    // Reset to Sector 0 before cancelling
    gp.setRightStick(-0.15, -0.95);
    sketchCtrl.tickGamepad();

    gp.setButton(1, true); // B cancel
    sketchCtrl.tickGamepad();
    expect(commits).toHaveLength(1);
    expect(getActiveSketchDraft()).toBeNull();
    expect(sfxCalls.at(-1)).toBe('chalk_erase');

    const cancelFrame = inputCtrl.sampleFrame();
    expect(cancelFrame.special).toBe(false);
    expect(onLocalSpecial).not.toHaveBeenCalled();

    // Wheel stays closed while LB/B remain held, and B still doesn't fire special
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()).toBeNull();
    expect(inputCtrl.sampleFrame().special).toBe(false);

    // Release LB & B -> fresh B press triggers special normally again
    gp.setButton(4, false);
    gp.setButton(1, false);
    gp.setRightStick(0, 0);
    sketchCtrl.tickGamepad();
    inputCtrl.sampleFrame();

    gp.setButton(1, true);
    expect(inputCtrl.sampleFrame().special).toBe(true);
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);
    expect(onLocalUltimate).toHaveBeenCalledTimes(2);
    expect(onLocalDownSkill).not.toHaveBeenCalled();
    expect(onLocalJump).not.toHaveBeenCalled();
    gp.setButton(1, false);
    inputCtrl.sampleFrame();

    // 6. Neutral right-stick (0, 0) + LB opens radial wheel immediately for visibility/quick-cast;
    // releasing LB commits selectedIndex, while B cancels cleanly without firing special or shield
    gp.setRightStick(0, 0);
    gp.setButton(4, true); // LB with neutral right stick
    expect(inputCtrl.sampleFrame().shield).toBe(false);
    sketchCtrl.tickGamepad();
    const neutralDraft = getActiveSketchDraft();
    expect(neutralDraft?.mode).toBe('wheel');
    const selectedKind = neutralDraft?.mode === 'wheel' ? neutralDraft.kind : null;
    expect(selectedKind).toBe('platform');

    gp.setButton(4, false); // release LB -> quick-cast commits selectedIndex
    sketchCtrl.tickGamepad();
    expect(commits).toHaveLength(2);
    expect(commits[1]?.gamepadPreset?.kind).toBe('platform');
    expect(getActiveSketchDraft()).toBeNull();

    // Neutral stick LB open -> B cancel produces zero commit and zero special
    gp.setButton(4, true);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()?.mode).toBe('wheel');
    gp.setButton(1, true); // B cancel
    sketchCtrl.tickGamepad();
    expect(commits).toHaveLength(2);
    expect(getActiveSketchDraft()).toBeNull();
    expect(sfxCalls.at(-1)).toBe('chalk_erase');
    expect(inputCtrl.sampleFrame().special).toBe(false);
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);
    gp.setButton(4, false);
    gp.setButton(1, false);
    sketchCtrl.tickGamepad();
    inputCtrl.sampleFrame();

    // 7. Throwing navigator.getGamepads (Permissions-Policy SecurityError) never throws
    gp.setButton(4, true);
    gp.setRightStick(0.9, 0);
    sketchCtrl.tickGamepad();
    expect(getActiveSketchDraft()?.mode).toBe('wheel');

    vi.stubGlobal('navigator', {
      getGamepads: () => {
        throw new Error('SecurityError: Gamepad blocked');
      },
    });
    expect(() => sketchCtrl.tickGamepad()).not.toThrow();
    expect(() => inputCtrl.sampleFrame()).not.toThrow();
    expect(getActiveSketchDraft()).toBeNull();

    sketchCtrl.detach();
    inputCtrl.detach();
  });

  it('B12: right-click cancel suppresses bubble-phase special on shared canvas and OS key repeat does not reopen cancelled draft', () => {
    const { win, canvas } = createSharedDomHarness();
    const commits: SketchCommitPayload[] = [];
    const sfxCalls: string[] = [];
    const onLocalSpecial = vi.fn();

    const emittedFrames: ReturnType<InputController['sampleFrame']>[] = [];
    const inputCtrl = new InputController({
      onInputFrame: (frame) => emittedFrames.push(frame),
      onLocalSpecial,
    });
    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer(),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: (s) => inputCtrl.setSuppressMouseAttack(s),
      onPlaySfx: (id) => sfxCalls.push(id),
    });

    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    inputCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // Hold KeyV & start drawing
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    canvas.dispatch('mousedown', { button: 0, clientX: -60, clientY: 20 });
    win.dispatch('mousemove', { clientX: 60, clientY: 20 });
    win.flushRaf();
    expect(getActiveSketchDraft()?.mode).toBe('freehand');

    // Right-click cancel on the shared canvas MUST stop propagation so InputController never fires 'special'
    canvas.dispatch('mousedown', { button: 2, clientX: 60, clientY: 20 });
    expect(getActiveSketchDraft()).toBeNull();
    expect(sfxCalls.at(-1)).toBe('chalk_erase');
    expect(commits).toHaveLength(0);
    expect(onLocalSpecial).not.toHaveBeenCalled();
    expect(emittedFrames.some((f) => f.special)).toBe(false);
    expect(inputCtrl.sampleFrame().special).toBe(false);

    // Holding KeyV after cancel emits OS repeat keydown -> must NOT reopen draft or block combat
    const repeatEv = win.dispatch('keydown', {
      code: 'KeyV',
      repeat: true,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    expect(repeatEv['preventDefault']).toHaveBeenCalled();
    expect(getActiveSketchDraft()).toBeNull();

    // Fresh right-click when NOT sketching still triggers normal fighter special immediately
    canvas.dispatch('mousedown', { button: 2, clientX: 60, clientY: 20 });
    expect(onLocalSpecial).toHaveBeenCalledTimes(1);
    expect(emittedFrames.some((f) => f.special)).toBe(true);

    sketchCtrl.detach();
    inputCtrl.detach();
  });

  it('B13: restores mouse combat after Tab phase transition, KeyV+Tab chord release, macOS Meta chord, and visibilitychange hidden', () => {
    const { win, doc, canvas } = createSharedDomHarness();
    let activePhase: GamePhase = 'ROUND_ACTIVE';
    const onLocalAttack = vi.fn();

    const inputCtrl = new InputController({
      onInputFrame: vi.fn(),
      onLocalAttack,
    });
    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => activePhase,
      getLocalPlayer: () => makePlayer(),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: vi.fn(),
      onSuppressMouseAttack: (s) => inputCtrl.setSuppressMouseAttack(s),
    });

    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
    inputCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // 1. Tab pressed in ROUND_ACTIVE, match aborts to LOBBY_WARMUP, then Tab released
    win.dispatch('keydown', {
      code: 'Tab',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(0);

    activePhase = 'LOBBY_WARMUP';
    win.dispatch('keyup', { code: 'Tab' });
    expect(getActiveSketchDraft()).toBeNull();

    // Mouse attack MUST now work again in LOBBY_WARMUP!
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(1);
    win.dispatch('mouseup', { button: 0 });
    inputCtrl.sampleFrame();

    // 2. Chord KeyV + Tab in ROUND_ACTIVE -> releasing KeyV keeps Tab active until Tab releases
    activePhase = 'ROUND_ACTIVE';
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    win.dispatch('keydown', {
      code: 'Tab',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    win.dispatch('keyup', { code: 'KeyV' });
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(1); // still suppressed while Tab held
    win.dispatch('mouseup', { button: 0 });
    win.dispatch('keyup', { code: 'Tab' });
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(2);
    win.dispatch('mouseup', { button: 0 });
    inputCtrl.sampleFrame();

    // 3. macOS MetaLeft chord cancels stuck KeyV suppression
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    win.dispatch('keydown', {
      code: 'MetaLeft',
      repeat: false,
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    expect(getActiveSketchDraft()).toBeNull();
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(3);
    win.dispatch('mouseup', { button: 0 });
    inputCtrl.sampleFrame();

    // 4. document visibilitychange -> hidden cancels draft and restores mouse attack
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    doc.setHidden(true);
    doc.dispatch('visibilitychange');
    expect(getActiveSketchDraft()).toBeNull();
    doc.setHidden(false);
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    expect(onLocalAttack).toHaveBeenCalledTimes(4);

    sketchCtrl.detach();
    inputCtrl.detach();
  });

  it('B18 + PM-4: clamps sampled points to ±5000, matches server 440px+blastZone AABB wall proximity, and coalesces mousemove previews via rAF', () => {
    const { win, canvas } = createSharedDomHarness();
    const commits: SketchCommitPayload[] = [];
    const farWall: PackedPlatform = {
      id: 'plat_far_wall',
      x: 700,
      y: 0,
      w: 100,
      h: 220,
      kind: 'solid',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
    };
    const nearWall: PackedPlatform = {
      id: 'plat_near_wall',
      x: 200,
      y: 0,
      w: 40,
      h: 40,
      kind: 'solid',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
    };
    const brokenAndInkPlatforms: PackedPlatform[] = [
      { ...nearWall, id: 'plat_broken', state: 'broken' },
      { ...nearWall, id: 'skp_sk_1', styleTag: 'ink_wall' },
    ];
    let stagePlatforms: PackedPlatform[] = [farWall];

    const sketchCtrl = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ x: 0, y: 0, chalk: 80 }),
      getStagePlatforms: () => stagePlatforms,
      getBlastZone: () => ({ left: -1200, right: 1200, top: -900, bottom: 900 }),
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: vi.fn(),
    });
    sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);

    // 1. Far wall at x=700 (>440px away): clamped anchor at x=440 is 210px from wall edge (650) -> peeledFromWall === false!
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    canvas.dispatch('mousedown', { button: 0, clientX: 660, clientY: 0 });
    // PM-4: multiple rapid mousemove events coalesce into a single pending rAF
    for (let dx = 10; dx <= 80; dx += 10) {
      win.dispatch('mousemove', { clientX: 660 + dx, clientY: 0 });
    }
    expect(win.pendingRafCount()).toBe(1);
    win.flushRaf();
    const farDraft = getActiveSketchDraft();
    expect(farDraft?.mode).toBe('freehand');
    if (farDraft?.mode === 'freehand') {
      expect(farDraft.previewStats?.peeledFromWall).toBe(false);
    }
    win.dispatch('mouseup', { button: 0 });
    expect(commits).toHaveLength(1);

    // 2. Corner AABB proximity on nearWall (center 200,0, half 20x20 -> corner at 220,20; point at 300,100 has dx=80, dy=80: AABB<=96, hypot=113>96)
    stagePlatforms = [nearWall];
    canvas.dispatch('mousedown', { button: 0, clientX: 250, clientY: 100 });
    win.dispatch('mousemove', { clientX: 350, clientY: 100 });
    win.flushRaf();
    const cornerDraft = getActiveSketchDraft();
    expect(cornerDraft?.mode).toBe('freehand');
    if (cornerDraft?.mode === 'freehand') {
      expect(cornerDraft.previewStats?.peeledFromWall).toBe(true);
    }
    canvas.dispatch('mousedown', { button: 2, clientX: 350, clientY: 100 }); // cancel

    // 3. Broken or ink_* platforms must NOT grant wall-peel discount
    stagePlatforms = brokenAndInkPlatforms;
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    canvas.dispatch('mousedown', { button: 0, clientX: 160, clientY: 0 });
    win.dispatch('mousemove', { clientX: 240, clientY: 0 });
    win.flushRaf();
    const brokenDraft = getActiveSketchDraft();
    if (brokenDraft?.mode === 'freehand') {
      expect(brokenDraft.previewStats?.peeledFromWall).toBe(false);
    }
    canvas.dispatch('mousedown', { button: 2, clientX: 240, clientY: 0 });

    // 4. Out-of-bounds world coordinates clamp to ±SKETCH_MAX_WORLD_COORD (±5000) and pass Zod wire schema
    win.dispatch('keydown', {
      code: 'KeyV',
      repeat: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      target: null,
    });
    canvas.dispatch('mousedown', { button: 0, clientX: -9500, clientY: 7200 });
    win.dispatch('mousemove', { clientX: 8400, clientY: 7200 });
    // Release mouseup BEFORE rAF runs -> flushes synchronously and commits clamped horizontal construct!
    win.dispatch('mouseup', { button: 0 });
    expect(commits).toHaveLength(2);
    const clampedCommit = commits[1]!;
    expect(SketchCommitPayloadSchema.safeParse(clampedCommit).success).toBe(true);
    for (const stroke of clampedCommit.strokes ?? []) {
      for (const pt of stroke) {
        expect(Math.abs(pt.x)).toBeLessThanOrEqual(SKETCH_MAX_WORLD_COORD);
        expect(Math.abs(pt.y)).toBeLessThanOrEqual(SKETCH_MAX_WORLD_COORD);
      }
    }
    win.dispatch('keyup', { code: 'KeyV' });

    sketchCtrl.detach();
  });
});

describe('Direct coverage: sketchInputHelpers and sketchGamepadWheel', () => {
  it('sketchInputHelpers: caps raw points at 192 by overwriting last slot, clamps coords/440px/blastZone±80, tests surface AABB, and covers rAF batcher fallback + cancel', () => {
    // 1. World coord / point clamping including non-finite values
    expect(clampSketchWorldCoord(Number.NaN)).toBe(0);
    expect(clampSketchWorldCoord(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampSketchWorldCoord(-99999)).toBe(-SKETCH_MAX_WORLD_COORD);
    expect(clampSketchPoint({ x: 99999, y: -99999 })).toEqual({
      x: SKETCH_MAX_WORLD_COORD,
      y: -SKETCH_MAX_WORLD_COORD,
    });

    // 2. appendSampledStrokePoint: <8px skip + 192-point MAX_RAW_POINTS cap overwrite
    const stroke: SketchPoint[] = [];
    expect(appendSampledStrokePoint(stroke, 0, 0)).toBe(true);
    expect(appendSampledStrokePoint(stroke, 5, 5)).toBe(false); // distSq 50 < 64
    expect(stroke).toHaveLength(1);

    for (let i = 1; i < 192; i++) {
      expect(appendSampledStrokePoint(stroke, i * 20, 0)).toBe(true);
    }
    expect(stroke).toHaveLength(192);
    expect(stroke[190]).toEqual({ x: 190 * 20, y: 0 });
    expect(stroke[191]).toEqual({ x: 191 * 20, y: 0 });

    // 193rd & 194th points keep length strictly 192 and overwrite index 191
    expect(appendSampledStrokePoint(stroke, 4000, 100)).toBe(true);
    expect(stroke).toHaveLength(192);
    expect(stroke[190]).toEqual({ x: 190 * 20, y: 0 });
    expect(stroke[191]).toEqual({ x: 4000, y: 100 });

    expect(appendSampledStrokePoint(stroke, 4040, 140)).toBe(true);
    expect(stroke).toHaveLength(192);
    expect(stroke[191]).toEqual({ x: 4040, y: 140 });

    // 3. clampSketchAnchor: 440px Euclidean clamp, blastZone ± 80 clamp, and out scratch reuse
    const player = makePlayer({ x: 100, y: 50 });
    const out = { x: 0, y: 0 };
    const clampedEuclidean = clampSketchAnchor(player, 100 + 600, 50 + 800, null, out);
    expect(clampedEuclidean).toBe(out);
    expect(Math.hypot(clampedEuclidean.x - 100, clampedEuclidean.y - 50)).toBeCloseTo(
      SKETCH_MAX_COMMIT_DISTANCE_PX,
      5,
    );
    expect(clampedEuclidean.x).toBeCloseTo(100 + 264, 5);
    expect(clampedEuclidean.y).toBeCloseTo(50 + 352, 5);

    const tightBlast = { left: -500, right: 500, top: -400, bottom: 400 };
    expect(clampSketchAnchor(null, -900, -700, tightBlast)).toEqual({ x: -420, y: -320 });
    expect(clampSketchAnchor(null, 900, 700, tightBlast)).toEqual({ x: 420, y: 320 });
    // Combined Euclidean + blastZone clamp when player stands near right blast edge
    const edgePlayer = makePlayer({ x: 350, y: 0 });
    const edgeClamped = clampSketchAnchor(edgePlayer, 900, 0, tightBlast);
    expect(edgeClamped).toEqual({ x: 420, y: 0 });

    // 4. isNearStageSurface: intact solid vs broken vs skp_* vs ink_* platforms
    const solidPlat: PackedPlatform = {
      id: 'plat_solid',
      x: 100,
      y: 0,
      w: 40,
      h: 40,
      kind: 'solid',
      passThrough: false,
      vx: 0,
      vy: 0,
      state: 'intact',
    };
    const brokenPlat: PackedPlatform = { ...solidPlat, id: 'plat_broken', state: 'broken' };
    const skpPlat: PackedPlatform = { ...solidPlat, id: 'skp_sk_77' };
    const inkStyledPlat: PackedPlatform = {
      ...solidPlat,
      id: 'stage_ink_override',
      styleTag: 'ink_platform',
    };

    expect(
      isNearStageSurface(120 + SKETCH_WALL_PROXIMITY_PX, 20 + SKETCH_WALL_PROXIMITY_PX, [
        solidPlat,
      ]),
    ).toBe(true);
    expect(isNearStageSurface(120 + SKETCH_WALL_PROXIMITY_PX + 1, 0, [solidPlat])).toBe(false);
    expect(isNearStageSurface(100, 0, [brokenPlat])).toBe(false);
    expect(isNearStageSurface(100, 0, [skpPlat])).toBe(false);
    expect(isNearStageSurface(100, 0, [inkStyledPlat])).toBe(false);
    expect(isNearStageSurface(100, 0, [brokenPlat, skpPlat, inkStyledPlat, solidPlat])).toBe(true);

    // 5. buildFreehandSketchDraft & prepareFreehandCommitStrokes
    const freehandDraft = buildFreehandSketchDraft({
      strokes: [
        [
          { x: 60, y: 0 },
          { x: 140, y: 0 },
        ],
      ],
      swatchIndex: 0,
      localPlayer: makePlayer({ x: 100, y: 0, chalk: 80 }),
      platforms: [solidPlat],
      blastZone: tightBlast,
      awaitingSecondStroke: true,
      secondStrokeTimeLeftRatio: 0.5,
      anchorScratch: { x: 0, y: 0 },
    });
    expect(freehandDraft.previewStats?.peeledFromWall).toBe(true);
    expect(freehandDraft.awaitingSecondStroke).toBe(true);
    expect(freehandDraft.canAfford).toBe(true);

    expect(prepareFreehandCommitStrokes([])).toBeNull();
    expect(
      prepareFreehandCommitStrokes([
        [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
        ],
      ]),
    ).toBeNull();
    const multiSimplified = prepareFreehandCommitStrokes([
      Array.from({ length: 30 }, (_, i) => ({ x: i * 4, y: 0 })),
      Array.from({ length: 30 }, (_, i) => ({ x: 60, y: -40 + i * 3 })),
    ]);
    expect(multiSimplified).not.toBeNull();
    const totalPts = (multiSimplified ?? []).reduce((sum, s) => sum + s.length, 0);
    expect(totalPts).toBeLessThanOrEqual(SKETCH_MAX_TOTAL_POINTS);

    // 6. SketchDraftRafBatcher: synchronous fallback when rAF is absent, plus rAF coalescing & cancel
    vi.stubGlobal('requestAnimationFrame', undefined);
    vi.stubGlobal('cancelAnimationFrame', undefined);
    const syncFlush = vi.fn();
    const syncBatcher = new SketchDraftRafBatcher(syncFlush);
    syncBatcher.schedule();
    expect(syncFlush).toHaveBeenCalledTimes(1);
    syncBatcher.flushNow(); // already flushed synchronously, must not double-flush
    expect(syncFlush).toHaveBeenCalledTimes(1);

    const { win } = createSharedDomHarness();
    const rafFlush = vi.fn();
    const rafBatcher = new SketchDraftRafBatcher(rafFlush);
    rafBatcher.setWindow(win as unknown as Window);
    rafBatcher.schedule();
    rafBatcher.schedule();
    expect(win.pendingRafCount()).toBe(1);
    rafBatcher.cancel();
    expect(win.cancelAnimationFrame).toHaveBeenCalledTimes(1);
    expect(win.pendingRafCount()).toBe(0);
    rafBatcher.flushNow();
    expect(rafFlush).not.toHaveBeenCalled();

    rafBatcher.schedule();
    expect(win.pendingRafCount()).toBe(1);
    rafBatcher.flushNow();
    expect(win.cancelAnimationFrame).toHaveBeenCalledTimes(2);
    expect(rafFlush).toHaveBeenCalledTimes(1);

    rafBatcher.schedule();
    win.flushRaf();
    expect(rafFlush).toHaveBeenCalledTimes(2);

    // Global rAF fallback when batcher window is null
    const globalQueue = new Map<number, FrameRequestCallback>();
    let nextGlobalId = 100;
    const globalRaf = vi.fn((cb: FrameRequestCallback) => {
      const id = nextGlobalId++;
      globalQueue.set(id, cb);
      return id;
    });
    const globalCancel = vi.fn((id: number) => {
      globalQueue.delete(id);
    });
    vi.stubGlobal('requestAnimationFrame', globalRaf);
    vi.stubGlobal('cancelAnimationFrame', globalCancel);
    rafBatcher.setWindow(null);
    rafBatcher.schedule();
    expect(globalRaf).toHaveBeenCalledTimes(1);
    rafBatcher.cancel();
    expect(globalCancel).toHaveBeenCalledWith(100);
    expect(globalQueue.size).toBe(0);
  });

  it('sketchGamepadWheel: hits quantized memo cache with 0 redundant setActiveSketchDraft writes and cleans up on disconnect or reset', () => {
    const state = createSketchGamepadWheelState();
    const gp = createMockGamepad();
    let enabled = true;
    let connected = true;
    let swatchIndex = 0;
    let localPlayer = makePlayer({ x: 0, y: 0, chalk: 80.2 });
    let platforms: PackedPlatform[] = [];
    let blastZone: BlastZone = BLAST_ZONE_DEFAULT;
    const onCommitSketch = vi.fn();
    const onSuppressGamepadWheel = vi.fn();
    const onPlaySfx = vi.fn();

    const deps = {
      isEnabled: () => enabled,
      state,
      getSwatchIndex: () => swatchIndex,
      advanceSwatch: () => {
        swatchIndex += 1;
      },
      getLocalPlayer: () => localPlayer,
      getStagePlatforms: () => platforms,
      getBlastZone: () => blastZone,
      onCommitSketch,
      onSuppressGamepadWheel,
      onPlaySfx,
      getGamepads: () => (connected ? [gp.pad] : [null]),
    };

    // 1. Open wheel with LB + stick -> sets initial wheel draft
    gp.setButton(4, true);
    gp.setRightStick(0.85, 0);
    expect(pollSketchGamepadWheel(deps)).toBe(true);
    const firstDraft = getActiveSketchDraft();
    expect(firstDraft?.mode).toBe('wheel');
    expect(state.open).toBe(true);

    // 2. Memoized quantized cache hit: identical stick + sub-quantized player x/chalk + new empty [] array
    // Clearing store to null proves pollSketchGamepadWheel performs ZERO redundant setActiveSketchDraft calls!
    localPlayer = makePlayer({ x: 1, y: -1, chalk: 80.9 });
    platforms = [];
    setActiveSketchDraft(null);
    expect(pollSketchGamepadWheel(deps)).toBe(true);
    expect(getActiveSketchDraft()).toBeNull();

    // Restoring draft and polling again preserves exact object reference
    setActiveSketchDraft(firstDraft);
    expect(pollSketchGamepadWheel(deps)).toBe(true);
    expect(getActiveSketchDraft()).toBe(firstDraft);

    // 3. Crossing quantization boundary (x -> 12 or chalk -> 79 or blastZone change) invalidates cache & updates draft
    localPlayer = makePlayer({ x: 12, y: 0, chalk: 79.4 });
    blastZone = { ...BLAST_ZONE_DEFAULT, right: 1100 };
    expect(pollSketchGamepadWheel(deps)).toBe(true);
    const updatedDraft = getActiveSketchDraft();
    expect(updatedDraft?.mode).toBe('wheel');
    expect(updatedDraft).not.toBe(firstDraft);

    // 4. Disconnect while wheel is open -> resets state, unsuppresses wheel, clears active draft, returns false
    onSuppressGamepadWheel.mockClear();
    connected = false;
    expect(pollSketchGamepadWheel(deps)).toBe(false);
    expect(state.open).toBe(false);
    expect(state.lastSelectedIndex).toBe(-1);
    expect(state.lastPlatformsRef).toBeNull();
    expect(state.lastBlastZoneRef).toBeNull();
    expect(onSuppressGamepadWheel).toHaveBeenCalledWith(false);
    expect(getActiveSketchDraft()).toBeNull();

    // 5. Disabling while wheel is open triggers the same cleanup path
    connected = true;
    enabled = true;
    expect(pollSketchGamepadWheel(deps)).toBe(true);
    expect(state.open).toBe(true);
    expect(getActiveSketchDraft()?.mode).toBe('wheel');

    onSuppressGamepadWheel.mockClear();
    enabled = false;
    expect(pollSketchGamepadWheel(deps)).toBe(false);
    expect(state.open).toBe(false);
    expect(onSuppressGamepadWheel).toHaveBeenCalledWith(false);
    expect(getActiveSketchDraft()).toBeNull();

    // 6. Direct resetSketchGamepadWheelState clears all transient & memoization fields
    state.open = true;
    state.waitForTriggerRelease = true;
    state.openedAtMs = 12345;
    state.aimedOrCycled = true;
    state.prevCycleBtn = true;
    state.lastSelectedIndex = 3;
    state.lastPlatformsRef = platforms;
    state.lastBlastZoneRef = blastZone;

    resetSketchGamepadWheelState(state);
    expect(state.open).toBe(false);
    expect(state.waitForTriggerRelease).toBe(false);
    expect(state.openedAtMs).toBe(0);
    expect(state.aimedOrCycled).toBe(false);
    expect(state.prevCycleBtn).toBe(false);
    expect(state.lastSelectedIndex).toBe(-1);
    expect(state.lastPlatformsRef).toBeNull();
    expect(state.lastBlastZoneRef).toBeNull();
  });

  it('clears released sketch*Latched flags across wheelSuppressAll and 250ms IdleInputGate scheduled ticks so fast post-wheel Y/B/RB combat presses never drop', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const { win, canvas } = createSharedDomHarness();
      const gp = createMockGamepad();
      vi.stubGlobal('navigator', { getGamepads: vi.fn(() => [gp.pad]) });

      const emittedFrames: ReturnType<InputController['sampleFrame']>[] = [];
      const commits: SketchCommitPayload[] = [];
      const onLocalJump = vi.fn();
      const onLocalSpecial = vi.fn();
      const onLocalShield = vi.fn();
      const onLocalDownSkill = vi.fn();

      const inputCtrl = new InputController({
        tickMs: 33,
        idleKeepaliveMs: 250,
        onInputFrame: (frame) => emittedFrames.push(frame),
        onLocalJump,
        onLocalSpecial,
        onLocalShield,
        onLocalDownSkill,
      });
      inputCtrl.setSketchGamepadMode(true);

      const sketchCtrl = new SketchInputController({
        isEnabled: () => true,
        getActivePhase: () => 'ROUND_ACTIVE',
        getLocalPlayer: () => makePlayer({ chalk: 80 }),
        getStagePlatforms: () => [],
        getBlastZone: () => BLAST_ZONE_DEFAULT,
        screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
        onCommitSketch: (p) => commits.push(p),
        onSuppressMouseAttack: (s) => inputCtrl.setSuppressMouseAttack(s),
        onSuppressGamepadWheel: (open, held) => inputCtrl.setSuppressGamepadWheel(open, held),
      });

      sketchCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
      inputCtrl.attach(win as unknown as Window, canvas as unknown as HTMLElement);
      win.dispatch('gamepadconnected');

      const stepScheduledTick = () => {
        sketchCtrl.tickGamepad();
        vi.advanceTimersByTime(33);
      };

      // Counterexample 1a: LB opens wheel, tap+release Y while LB still held, release LB to commit,
      // then press Y <250ms later during neutral IdleInputGate suppression -> MUST fire jump!
      gp.setButton(4, true); // LB down
      gp.setRightStick(0.85, 0);
      stepScheduledTick();
      expect(getActiveSketchDraft()?.mode).toBe('wheel');

      gp.setButton(3, true); // Y down (cycles swatch, no jump)
      stepScheduledTick();
      expect(onLocalJump).not.toHaveBeenCalled();

      gp.setButton(3, false); // Y released while LB is still held (wheelSuppressAll === true)
      stepScheduledTick();
      expect(onLocalJump).not.toHaveBeenCalled();

      gp.setButton(4, false); // LB released -> commits sketch
      gp.setRightStick(0, 0);
      stepScheduledTick();
      expect(commits).toHaveLength(1);
      expect(getActiveSketchDraft()).toBeNull();

      // Neutral idle tick (<250ms): IdleInputGate suppresses emission; then fresh Y press fires jump!
      const framesBeforeIdle1 = emittedFrames.length;
      stepScheduledTick();
      expect(emittedFrames).toHaveLength(framesBeforeIdle1);

      gp.setButton(3, true); // Fresh Y press ~66ms after commit (<250ms)
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.jump).toBe(true);
      expect(onLocalJump).toHaveBeenCalledTimes(1);
      gp.setButton(3, false);
      stepScheduledTick();

      // Counterexample 1b: Y still held when LB commits (sketchYLatched === true), then Y released
      // during IdleInputGate-suppressed neutral tick, then Y pressed again <250ms later -> fires jump!
      gp.setButton(4, true);
      gp.setRightStick(0.85, 0);
      stepScheduledTick();
      gp.setButton(3, true);
      stepScheduledTick();
      gp.setButton(4, false); // commit while Y still held
      gp.setRightStick(0, 0);
      stepScheduledTick();
      expect(commits).toHaveLength(2);
      expect(onLocalJump).toHaveBeenCalledTimes(1);

      gp.setButton(3, false); // release Y in neutral stance -> IdleInputGate suppresses frame, clears latch
      const framesBeforeIdle1b = emittedFrames.length;
      stepScheduledTick();
      expect(emittedFrames).toHaveLength(framesBeforeIdle1b);

      gp.setButton(3, true); // fresh Y press 33ms later (<250ms)
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.jump).toBe(true);
      expect(onLocalJump).toHaveBeenCalledTimes(2);
      gp.setButton(3, false);
      stepScheduledTick();

      // Counterexample 2a: LB + B cancel, release B 1 tick before LB, release LB, press B <250ms -> fires special!
      gp.setButton(4, true);
      gp.setRightStick(-0.85, 0);
      stepScheduledTick();
      expect(getActiveSketchDraft()?.mode).toBe('wheel');

      gp.setButton(1, true); // B cancel
      stepScheduledTick();
      expect(getActiveSketchDraft()).toBeNull();
      expect(onLocalSpecial).not.toHaveBeenCalled();

      gp.setButton(1, false); // B released while LB still held (preOpenWheelActive keeps wheelSuppressAll true)
      stepScheduledTick();
      gp.setButton(4, false); // LB released
      gp.setRightStick(0, 0);
      stepScheduledTick();

      gp.setButton(1, true); // fresh B press <250ms later
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.special).toBe(true);
      expect(onLocalSpecial).toHaveBeenCalledTimes(1);
      gp.setButton(1, false);
      stepScheduledTick();

      // Counterexample 2b: LB + RB cancel, release RB 1 tick before LB, release LB, press RB <250ms -> fires downSkill!
      gp.setButton(4, true);
      gp.setRightStick(0.85, 0.2);
      stepScheduledTick();
      expect(getActiveSketchDraft()?.mode).toBe('wheel');

      gp.setButton(5, true); // RB cancel on aimed wheel
      stepScheduledTick();
      expect(getActiveSketchDraft()).toBeNull();
      expect(onLocalDownSkill).not.toHaveBeenCalled();

      gp.setButton(5, false); // RB released while LB still held
      stepScheduledTick();
      gp.setButton(4, false); // LB released
      gp.setRightStick(0, 0);
      stepScheduledTick();

      gp.setButton(5, true); // fresh RB press <250ms later
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.downSkill).toBe(true);
      expect(onLocalDownSkill).toHaveBeenCalledTimes(1);
      gp.setButton(5, false);
      stepScheduledTick();

      // Counterexample 3: setSketchGamepadMode(false) while holding ONLY LB (Y/B/RB never pressed) ->
      // LB stays latched until released (no shield misfire), then releasing LB + pressing Y/B/RB <250ms fires all 3!
      gp.setButton(4, true); // hold only LB
      stepScheduledTick();
      expect(getActiveSketchDraft()?.mode).toBe('wheel');

      inputCtrl.setSketchGamepadMode(false);
      sketchCtrl.cancelDraft(false);
      stepScheduledTick(); // LB still held -> must NOT misfire shield!
      expect(emittedFrames.at(-1)?.shield).toBe(false);
      expect(onLocalShield).not.toHaveBeenCalled();

      gp.setButton(4, false); // release LB during neutral idle (<250ms)
      stepScheduledTick();

      gp.setButton(3, true); // Y <250ms later -> Jump
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.jump).toBe(true);
      expect(onLocalJump).toHaveBeenCalledTimes(3);
      gp.setButton(3, false);
      stepScheduledTick();

      gp.setButton(1, true); // B <250ms later -> Special
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.special).toBe(true);
      expect(onLocalSpecial).toHaveBeenCalledTimes(2);
      gp.setButton(1, false);
      stepScheduledTick();

      gp.setButton(5, true); // RB <250ms later -> Down-Skill
      stepScheduledTick();
      expect(emittedFrames.at(-1)?.downSkill).toBe(true);
      expect(onLocalDownSkill).toHaveBeenCalledTimes(2);
      gp.setButton(5, false);
      stepScheduledTick();

      sketchCtrl.detach();
      inputCtrl.detach();
    } finally {
      vi.useRealTimers();
    }
  });
});
