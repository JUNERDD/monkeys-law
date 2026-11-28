import {
  CHALK_PALETTE,
  SKETCH_KINDS,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  clamp,
  isSketchConstructKind,
  recognizeGamepadSketchPreset,
  synthesizeSketchStats,
} from '@monkeys-law/shared';
import type {
  BlastZone,
  PackedPlatform,
  PackedPlayer,
  SketchAttachment,
  SketchCommitPayload,
  SketchKind,
} from '@monkeys-law/shared';
import { setActiveSketchDraft } from '../render/sketch/sketchStore.js';
import { findConnectedGamepad } from './gamepad.js';
import type { SketchGamepadLatchMask } from './gamepad.js';
import { clampSketchAnchor, isNearStageSurface } from './sketchInputHelpers.js';
import type { MutableWorldPoint } from './sketchInputHelpers.js';

export { isNearStageSurface };

const WHEEL_STICK_DEADZONE = 0.28;
const ULTIMATE_CHORD_GRACE_MS = 90;
const WHEEL_HALF_SECTOR_RAD = Math.PI / SKETCH_KINDS.length;

function defaultAttachmentForKind(kind: SketchKind, enabled: boolean): SketchAttachment {
  if (!enabled) return 'none';
  if (kind === 'ranged') return 'scope';
  if (kind === 'melee') return 'heavy_head';
  if (kind === 'explosive') return 'fuse_mine';
  return 'none';
}

export interface SketchGamepadWheelState {
  open: boolean;
  waitForTriggerRelease: boolean;
  openedAtMs: number;
  aimedOrCycled: boolean;
  selectedIndex: number;
  sizeRatio: number;
  angleRad: number;
  attachmentOn: boolean;
  prevCycleBtn: boolean;
  lastSelectedIndex: number;
  lastQuantizedSize: number;
  lastQuantizedAngle: number;
  lastAttachmentOn: boolean;
  lastSwatchIndex: number;
  lastQuantizedX: number;
  lastQuantizedY: number;
  lastQuantizedChalk: number;
  lastPlatformsRef: readonly PackedPlatform[] | null;
  lastBlastZoneRef: BlastZone | null;
  readonly anchorScratch: MutableWorldPoint;
}

export function createSketchGamepadWheelState(): SketchGamepadWheelState {
  return {
    open: false,
    waitForTriggerRelease: false,
    openedAtMs: 0,
    aimedOrCycled: false,
    selectedIndex: 0,
    sizeRatio: 0.52,
    angleRad: 0,
    attachmentOn: false,
    prevCycleBtn: false,
    lastSelectedIndex: -1,
    lastQuantizedSize: -1,
    lastQuantizedAngle: 0,
    lastAttachmentOn: false,
    lastSwatchIndex: -1,
    lastQuantizedX: 0,
    lastQuantizedY: 0,
    lastQuantizedChalk: -1,
    lastPlatformsRef: null,
    lastBlastZoneRef: null,
    anchorScratch: { x: 0, y: 0 },
  };
}

export function resetSketchGamepadWheelState(state: SketchGamepadWheelState): void {
  state.open = false;
  state.waitForTriggerRelease = false;
  state.openedAtMs = 0;
  state.aimedOrCycled = false;
  state.prevCycleBtn = false;
  state.lastSelectedIndex = -1;
  state.lastPlatformsRef = null;
  state.lastBlastZoneRef = null;
}

export interface PollSketchWheelDeps {
  readonly isEnabled: () => boolean;
  readonly state: SketchGamepadWheelState;
  readonly getSwatchIndex: () => number;
  readonly advanceSwatch: () => void;
  readonly getLocalPlayer: () => PackedPlayer | null;
  readonly getStagePlatforms: () => readonly PackedPlatform[];
  readonly getBlastZone?: () => BlastZone | null;
  readonly onCommitSketch: (payload: SketchCommitPayload) => void;
  readonly onSuppressGamepadWheel?: (open: boolean, heldButtons?: SketchGamepadLatchMask) => void;
  readonly onPlaySfx?: (id: 'chalk_draw' | 'chalk_peel' | 'chalk_erase') => void;
  readonly getGamepads?: () => ArrayLike<Gamepad | null>;
}

/**
 * Polls the active gamepad radial sketch wheel with zero steady-state allocations.
 * Returns `true` if a connected gamepad was observed, `false` otherwise.
 */
export function pollSketchGamepadWheel(deps: PollSketchWheelDeps): boolean {
  const { state } = deps;
  const pad = deps.isEnabled() ? findConnectedGamepad(deps.getGamepads) : null;
  if (!pad) {
    if (state.open) {
      resetSketchGamepadWheelState(state);
      deps.onSuppressGamepadWheel?.(false);
      setActiveSketchDraft(null);
    } else {
      state.waitForTriggerRelease = false;
      state.prevCycleBtn = false;
    }
    return false;
  }

  const cancelBtn = Boolean(pad.buttons[1]?.pressed);
  const cycleBtn = Boolean(pad.buttons[3]?.pressed);
  const lb = Boolean(pad.buttons[4]?.pressed);
  const rb = Boolean(pad.buttons[5]?.pressed);
  const backBtn = Boolean(pad.buttons[8]?.pressed);
  const rx = pad.axes[2] ?? 0;
  const ry = pad.axes[3] ?? 0;
  const mag = Math.hypot(rx, ry);
  const nowMs = Date.now();

  if (state.waitForTriggerRelease) {
    if (!lb && !rb && !backBtn && !cancelBtn) {
      state.waitForTriggerRelease = false;
    }
    state.prevCycleBtn = cycleBtn;
    return true;
  }

  // Simultaneous LB+RB while wheel is closed is always the Ultimate chord; latch until release
  // so 1-frame staggered RB-first release never opens or commits the radial wheel.
  if (!state.open && lb && rb) {
    state.waitForTriggerRelease = true;
    state.prevCycleBtn = cycleBtn;
    deps.onSuppressGamepadWheel?.(false, { releaseUltimateChord: true });
    return true;
  }

  if (state.open && cancelBtn) {
    state.open = false;
    state.waitForTriggerRelease = lb || rb || backBtn || cancelBtn;
    state.lastSelectedIndex = -1;
    state.prevCycleBtn = cycleBtn;
    deps.onSuppressGamepadWheel?.(false, { lb, rb, y: cycleBtn, b: true });
    setActiveSketchDraft(null);
    deps.onPlaySfx?.('chalk_erase');
    return true;
  }

  // RB while wheel is open NEVER commits a sketch: within <90ms grace (unaimed/uncycled LB->RB),
  // silently abort and release LB/RB latches so Ultimate fires; otherwise cancel/suppress cleanly.
  if (state.open && rb) {
    const withinChordGrace =
      lb && !state.aimedOrCycled && nowMs - state.openedAtMs < ULTIMATE_CHORD_GRACE_MS;
    state.open = false;
    state.waitForTriggerRelease = lb || rb || backBtn || cancelBtn;
    state.lastSelectedIndex = -1;
    state.prevCycleBtn = cycleBtn;
    setActiveSketchDraft(null);
    if (withinChordGrace) {
      deps.onSuppressGamepadWheel?.(false, {
        y: cycleBtn,
        b: cancelBtn,
        releaseUltimateChord: true,
      });
    } else {
      deps.onSuppressGamepadWheel?.(false, { lb, rb: true, y: cycleBtn, b: cancelBtn });
      deps.onPlaySfx?.('chalk_erase');
    }
    return true;
  }

  const wheelTrigger = backBtn || lb;
  const swatchIndex = deps.getSwatchIndex();
  const swatch = CHALK_PALETTE[swatchIndex] ?? CHALK_PALETTE[0]!;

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
      state.waitForTriggerRelease = false;
      state.lastSelectedIndex = -1;
      deps.onSuppressGamepadWheel?.(false, { lb: false, rb: false, y: cycleBtn, b: cancelBtn });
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
    return true;
  }

  if (!state.open) {
    state.open = true;
    state.openedAtMs = nowMs;
    state.aimedOrCycled = mag >= WHEEL_STICK_DEADZONE;
    state.lastSelectedIndex = -1;
    deps.onSuppressGamepadWheel?.(true, { lb, rb, y: cycleBtn, b: cancelBtn });
    deps.onPlaySfx?.('chalk_draw');
  }

  if (cycleBtn && !state.prevCycleBtn) {
    state.aimedOrCycled = true;
    state.attachmentOn = !state.attachmentOn;
    deps.advanceSwatch();
    deps.onPlaySfx?.('chalk_draw');
  }
  state.prevCycleBtn = cycleBtn;

  if (mag >= WHEEL_STICK_DEADZONE) {
    state.aimedOrCycled = true;
    state.angleRad = Math.atan2(ry, rx);
    const normAngle = (state.angleRad + Math.PI * 2.5 + WHEEL_HALF_SECTOR_RAD) % (Math.PI * 2);
    state.selectedIndex =
      Math.floor((normAngle / (Math.PI * 2)) * SKETCH_KINDS.length) % SKETCH_KINDS.length;
    state.sizeRatio = clamp((mag - WHEEL_STICK_DEADZONE) / (1 - WHEEL_STICK_DEADZONE), 0.15, 1);
  }

  const local = deps.getLocalPlayer();
  const platforms = deps.getStagePlatforms();
  const blastZone = deps.getBlastZone?.() ?? null;
  const nextSwatchIndex = deps.getSwatchIndex();
  const qSize = Math.round(state.sizeRatio * 100);
  const qAngle = Math.round(state.angleRad * 100);
  const qX = Math.round((local?.x ?? 0) / 4);
  const qY = Math.round((local?.y ?? 0) / 4);
  const qChalk = Math.floor(local?.chalk ?? 0);

  const samePlatforms =
    state.lastPlatformsRef === platforms ||
    (state.lastPlatformsRef !== null &&
      state.lastPlatformsRef.length === 0 &&
      platforms.length === 0);

  if (
    state.lastSelectedIndex === state.selectedIndex &&
    state.lastQuantizedSize === qSize &&
    state.lastQuantizedAngle === qAngle &&
    state.lastAttachmentOn === state.attachmentOn &&
    state.lastSwatchIndex === nextSwatchIndex &&
    state.lastQuantizedX === qX &&
    state.lastQuantizedY === qY &&
    state.lastQuantizedChalk === qChalk &&
    samePlatforms &&
    state.lastBlastZoneRef === blastZone
  ) {
    return true;
  }

  state.lastSelectedIndex = state.selectedIndex;
  state.lastQuantizedSize = qSize;
  state.lastQuantizedAngle = qAngle;
  state.lastAttachmentOn = state.attachmentOn;
  state.lastSwatchIndex = nextSwatchIndex;
  state.lastQuantizedX = qX;
  state.lastQuantizedY = qY;
  state.lastQuantizedChalk = qChalk;
  state.lastPlatformsRef = platforms;
  state.lastBlastZoneRef = blastZone;

  const kind = SKETCH_KINDS[state.selectedIndex] ?? 'platform';
  const attachment = defaultAttachmentForKind(kind, state.attachmentOn);
  const offsetDist = isSketchConstructKind(kind) ? 92 + state.sizeRatio * 74 : 0;
  const offsetX = Math.cos(state.angleRad) * offsetDist;
  const offsetY = Math.sin(state.angleRad) * offsetDist;
  const localX = local?.x ?? 0;
  const localY = local?.y ?? 0;
  const rec = recognizeGamepadSketchPreset(
    {
      kind,
      sizeRatio: state.sizeRatio,
      angleRad: state.angleRad,
      attachment,
      offsetX,
      offsetY,
    },
    localX,
    localY,
  );
  const anchor = clampSketchAnchor(
    local,
    localX + offsetX,
    localY + offsetY,
    blastZone,
    state.anchorScratch,
  );
  const nearSurface = isNearStageSurface(anchor.x, anchor.y, platforms);
  const stats = synthesizeSketchStats(rec, nearSurface);
  const nextSwatch = CHALK_PALETTE[nextSwatchIndex] ?? CHALK_PALETTE[0]!;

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
  return true;
}
