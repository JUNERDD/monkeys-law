import {
  CHALK_PALETTE,
  SKETCH_KINDS,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  SKETCH_WALL_PROXIMITY_PX,
  clamp,
  isSketchConstructKind,
  recognizeGamepadSketchPreset,
  synthesizeSketchStats,
} from '@monkeys-law/shared';
import type {
  PackedPlatform,
  PackedPlayer,
  SketchAttachment,
  SketchCommitPayload,
  SketchKind,
} from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';

const WHEEL_STICK_DEADZONE = 0.28;

export function isNearStageSurface(
  worldX: number,
  worldY: number,
  platforms: readonly PackedPlatform[],
): boolean {
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i]!;
    if (plat.state === 'broken' || plat.id.startsWith('skp_')) continue;
    const dx = Math.max(0, Math.abs(worldX - plat.x) - plat.w * 0.5);
    const dy = Math.max(0, Math.abs(worldY - plat.y) - plat.h * 0.5);
    if (Math.hypot(dx, dy) <= SKETCH_WALL_PROXIMITY_PX) {
      return true;
    }
  }
  return false;
}

function defaultAttachmentForKind(kind: SketchKind, enabled: boolean): SketchAttachment {
  if (!enabled) return 'none';
  if (kind === 'ranged') return 'scope';
  if (kind === 'melee') return 'heavy_head';
  if (kind === 'explosive') return 'fuse_mine';
  return 'none';
}

export interface SketchGamepadWheelState {
  open: boolean;
  selectedIndex: number;
  sizeRatio: number;
  angleRad: number;
  attachmentOn: boolean;
  prevCycleBtn: boolean;
}

export function createSketchGamepadWheelState(): SketchGamepadWheelState {
  return {
    open: false,
    selectedIndex: 0,
    sizeRatio: 0.52,
    angleRad: 0,
    attachmentOn: false,
    prevCycleBtn: false,
  };
}

export interface PollSketchWheelDeps {
  readonly enabled: boolean;
  readonly state: SketchGamepadWheelState;
  readonly getSwatchIndex: () => number;
  readonly advanceSwatch: () => void;
  readonly getLocalPlayer: () => PackedPlayer | null;
  readonly getStagePlatforms: () => readonly PackedPlatform[];
  readonly onCommitSketch: (payload: SketchCommitPayload) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
  readonly getGamepads?: () => readonly (Gamepad | null)[];
}

export function pollSketchGamepadWheel(deps: PollSketchWheelDeps): void {
  const { state } = deps;
  if (!deps.enabled) {
    if (state.open) {
      state.open = false;
      setActiveSketchDraft(null);
    }
    return;
  }

  const pads = deps.getGamepads
    ? deps.getGamepads()
    : typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
      ? Array.from(navigator.getGamepads())
      : [];
  const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
  if (!pad) {
    if (state.open) {
      state.open = false;
      setActiveSketchDraft(null);
    }
    return;
  }

  const lb = Boolean(pad.buttons[4]?.pressed);
  const rb = Boolean(pad.buttons[5]?.pressed);
  const backBtn = Boolean(pad.buttons[8]?.pressed);
  const cycleBtn = Boolean(pad.buttons[3]?.pressed);
  const rx = pad.axes[2] ?? 0;
  const ry = pad.axes[3] ?? 0;
  const mag = Math.hypot(rx, ry);

  const wheelTrigger = backBtn || (lb && !rb && (state.open || mag >= WHEEL_STICK_DEADZONE));
  const swatch = CHALK_PALETTE[deps.getSwatchIndex()] ?? CHALK_PALETTE[0]!;

  if (!wheelTrigger) {
    if (state.open) {
      const kind = SKETCH_KINDS[state.selectedIndex] ?? 'platform';
      const attachment = defaultAttachmentForKind(kind, state.attachmentOn);
      const offsetDist = isSketchConstructKind(kind) ? 92 + state.sizeRatio * 74 : 0;
      const offsetX = clamp(
        Math.cos(state.angleRad) * offsetDist,
        -SKETCH_MAX_COMMIT_DISTANCE_PX,
        SKETCH_MAX_COMMIT_DISTANCE_PX,
      );
      const offsetY = clamp(
        Math.sin(state.angleRad) * offsetDist,
        -SKETCH_MAX_COMMIT_DISTANCE_PX,
        SKETCH_MAX_COMMIT_DISTANCE_PX,
      );
      state.open = false;
      setActiveSketchDraft(null);
      deps.onCommitSketch({
        gamepadPreset: {
          kind,
          sizeRatio: state.sizeRatio,
          angleRad: state.angleRad,
          attachment,
          offsetX,
          offsetY,
        },
        color: swatch.color,
      });
    }
    state.prevCycleBtn = cycleBtn;
    return;
  }

  if (!state.open) {
    state.open = true;
    deps.onPlaySfx?.('chalk_draw');
  }

  if (cycleBtn && !state.prevCycleBtn) {
    state.attachmentOn = !state.attachmentOn;
    deps.advanceSwatch();
    deps.onPlaySfx?.('chalk_draw');
  }
  state.prevCycleBtn = cycleBtn;

  if (mag >= WHEEL_STICK_DEADZONE) {
    state.angleRad = Math.atan2(ry, rx);
    const normAngle = (state.angleRad + Math.PI * 2.5) % (Math.PI * 2);
    state.selectedIndex =
      Math.floor((normAngle / (Math.PI * 2)) * SKETCH_KINDS.length) % SKETCH_KINDS.length;
    state.sizeRatio = clamp((mag - WHEEL_STICK_DEADZONE) / (1 - WHEEL_STICK_DEADZONE), 0.15, 1);
  }

  const local = deps.getLocalPlayer();
  const kind = SKETCH_KINDS[state.selectedIndex] ?? 'platform';
  const attachment = defaultAttachmentForKind(kind, state.attachmentOn);
  const offsetDist = isSketchConstructKind(kind) ? 92 + state.sizeRatio * 74 : 0;
  const offsetX = Math.cos(state.angleRad) * offsetDist;
  const offsetY = Math.sin(state.angleRad) * offsetDist;
  const worldX = (local?.x ?? 0) + offsetX;
  const worldY = (local?.y ?? 0) + offsetY;
  const rec = recognizeGamepadSketchPreset(
    {
      kind,
      sizeRatio: state.sizeRatio,
      angleRad: state.angleRad,
      attachment,
      offsetX,
      offsetY,
    },
    local?.x ?? 0,
    local?.y ?? 0,
  );
  const nearSurface = isNearStageSurface(worldX, worldY, deps.getStagePlatforms());
  const stats = synthesizeSketchStats(rec, nearSurface);
  const nextSwatch = CHALK_PALETTE[deps.getSwatchIndex()] ?? CHALK_PALETTE[0]!;

  setActiveSketchDraft({
    mode: 'wheel',
    selectedIndex: state.selectedIndex,
    kind,
    attachment,
    sizeRatio: state.sizeRatio,
    angleRad: state.angleRad,
    offsetX,
    offsetY,
    color: nextSwatch.color,
    accentColor: nextSwatch.accent,
    chalkCost: stats.chalkCost,
    peeledFromWall: stats.peeledFromWall,
    canAfford: (local?.chalk ?? 0) >= stats.chalkCost,
  });
}
