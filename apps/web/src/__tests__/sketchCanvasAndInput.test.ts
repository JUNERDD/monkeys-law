import { describe, expect, it, vi } from 'vitest';
import { buildCanonicalSketchStrokes } from '@monkeys-law/shared';
import type { PackedPlayer, SketchCommitPayload, SketchVectorDef } from '@monkeys-law/shared';
import { isWorldAndActionSfxId } from '../audio/synthWorldAndAction.js';
import { SketchInputController } from '../input/sketchInputController.js';
import {
  clearSketchRenderStore,
  getActiveSketchDraft,
  getSketchDefById,
  getSketchDefForPlatformId,
  getSketchDisplayMode,
  pruneAndGetPeelEffects,
  registerDefinedSketch,
  setSketchDisplayMode,
  syncRoomSketches,
} from '../render/sketch/sketchStore.js';
import {
  clearSketchSpriteCache,
  drawHeldSketchWeapon,
  drawInkSketchPlatform,
} from '../render/sketch/sketchSpriteCache.js';
import { drawSketchWorldOverlays } from '../render/sketch/sketchOverlayDraw.js';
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
    clearSketchRenderStore();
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

    // Cycle chalk swatch with KeyB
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

    // Draw a wide horizontal platform stroke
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

  it('supports gamepad LB + right-stick radial wheel selection and release commit', () => {
    clearSketchRenderStore();
    const commits: SketchCommitPayload[] = [];
    let padState: Gamepad | null = {
      connected: true,
      axes: [0, 0, 0.85, 0.1],
      buttons: Array.from({ length: 16 }, (_, idx) => ({
        pressed: idx === 4,
        touched: false,
        value: idx === 4 ? 1 : 0,
      })),
    } as unknown as Gamepad;

    const controller = new SketchInputController({
      isEnabled: () => true,
      getActivePhase: () => 'ROUND_ACTIVE',
      getLocalPlayer: () => makePlayer({ chalk: 80 }),
      getStagePlatforms: () => [],
      screenToWorld: (sx, sy) => ({ x: sx, y: sy }),
      onCommitSketch: (p) => commits.push(p),
      onSuppressMouseAttack: vi.fn(),
      getGamepads: () => [padState],
    });

    controller.tickGamepad();
    const draft = getActiveSketchDraft();
    expect(draft?.mode).toBe('wheel');

    // Release LB to commit preset
    padState = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
    } as unknown as Gamepad;
    controller.tickGamepad();

    expect(commits).toHaveLength(1);
    expect(commits[0]?.gamepadPreset).toBeDefined();
    expect(getActiveSketchDraft()).toBeNull();
  });
});
