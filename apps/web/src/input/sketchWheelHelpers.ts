import {
  CHALK_PALETTE,
  SKETCH_KINDS,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  clamp,
  isSketchConstructKind,
  recognizeGamepadSketchPreset,
  resolveChalkSwatch,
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
import type { ActiveGamepadWheelDraft } from '../render/sketch/sketchStore.js';
import { clampSketchAnchor, isNearStageSurface } from './sketchInputHelpers.js';
import type { MutableWorldPoint } from './sketchInputHelpers.js';

export const TOUCH_SKETCH_HOLD_MS = 170;
export const TOUCH_SKETCH_DRAG_PX = 14;
export const TOUCH_WHEEL_DEADZONE_PX = 14;
export const TOUCH_WHEEL_RADIUS_PX = 86;
export const MIN_TOUCH_SKETCH_CHALK = 12;

const WHEEL_HALF_SECTOR_RAD = Math.PI / SKETCH_KINDS.length;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export interface TouchWheelPresetInput {
  readonly kind: SketchKind;
  readonly sizeRatio?: number;
  readonly angleRad?: number;
  readonly attachment?: SketchAttachment;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly color?: string;
}

export function defaultAttachmentForKind(kind: SketchKind, enabled: boolean): SketchAttachment {
  if (!enabled) return 'none';
  if (kind === 'ranged') return 'scope';
  if (kind === 'melee') return 'heavy_head';
  if (kind === 'explosive') return 'fuse_mine';
  return 'none';
}

/** Applies user-chosen touch attachment to weapon kinds; constructs stay `'none'` to avoid wasted chalk. */
export function resolveTouchWheelAttachment(
  kind: SketchKind,
  selected: SketchAttachment,
): SketchAttachment {
  if (selected === 'none' || isSketchConstructKind(kind)) return 'none';
  return selected;
}

/** Maps a radial offset vector `(dx, dy)` to the canonical 6-way sector index matching `WHEEL_SECTORS`. */
export function resolveWheelSectorIndex(dx: number, dy: number): number {
  const angleRad = Math.atan2(dy, dx);
  const normAngle = (angleRad + Math.PI * 2.5 + WHEEL_HALF_SECTOR_RAD) % (Math.PI * 2);
  return Math.floor((normAngle / (Math.PI * 2)) * SKETCH_KINDS.length) % SKETCH_KINDS.length;
}

/** Converts screen-space drag radius from wheel center into a bounded `[0.25, 1]` preset size ratio. */
export function resolveTouchWheelSizeRatio(distPx: number): number {
  if (!Number.isFinite(distPx)) return 0.52;
  const span = Math.max(1, TOUCH_WHEEL_RADIUS_PX - TOUCH_WHEEL_DEADZONE_PX);
  return clamp((distPx - TOUCH_WHEEL_DEADZONE_PX) / span, 0.25, 1);
}

export function normalizeWheelAngleRad(angleRad: number | undefined): number {
  if (angleRad === undefined || !Number.isFinite(angleRad)) return 0;
  return clamp(Math.atan2(Math.sin(angleRad), Math.cos(angleRad)), -Math.PI, Math.PI);
}

export function computeWheelPresetOffset(
  kind: SketchKind,
  sizeRatio: number,
  angleRad: number,
  explicitOffsetX?: number,
  explicitOffsetY?: number,
): { readonly offsetX: number; readonly offsetY: number } {
  const defaultDist = isSketchConstructKind(kind) ? 92 + sizeRatio * 74 : 0;
  const rawOffsetX =
    explicitOffsetX !== undefined && Number.isFinite(explicitOffsetX)
      ? explicitOffsetX
      : Math.cos(angleRad) * defaultDist;
  const rawOffsetY =
    explicitOffsetY !== undefined && Number.isFinite(explicitOffsetY)
      ? explicitOffsetY
      : Math.sin(angleRad) * defaultDist;
  return {
    offsetX: clamp(rawOffsetX, -SKETCH_MAX_COMMIT_DISTANCE_PX, SKETCH_MAX_COMMIT_DISTANCE_PX),
    offsetY: clamp(rawOffsetY, -SKETCH_MAX_COMMIT_DISTANCE_PX, SKETCH_MAX_COMMIT_DISTANCE_PX),
  };
}

/** Builds a wire-safe `SketchCommitPayload` from a touch wheel preset selection. */
export function buildSanitizedTouchWheelCommit(
  preset: TouchWheelPresetInput,
  fallbackColor: string,
): SketchCommitPayload {
  const sizeRatio = clamp(
    preset.sizeRatio !== undefined && Number.isFinite(preset.sizeRatio) ? preset.sizeRatio : 0.52,
    0,
    1,
  );
  const angleRad = normalizeWheelAngleRad(preset.angleRad);
  const attachment: SketchAttachment = preset.attachment ?? 'none';
  const { offsetX, offsetY } = computeWheelPresetOffset(
    preset.kind,
    sizeRatio,
    angleRad,
    preset.offsetX,
    preset.offsetY,
  );
  const color = preset.color && HEX_COLOR_RE.test(preset.color) ? preset.color : fallbackColor;

  return {
    gamepadPreset: { kind: preset.kind, sizeRatio, angleRad, attachment, offsetX, offsetY },
    color,
  };
}

export interface BuildWheelDraftPreviewParams {
  readonly selectedIndex: number;
  readonly kind: SketchKind;
  readonly attachment: SketchAttachment;
  readonly sizeRatio: number;
  readonly angleRad: number;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly swatchIndex: number;
  readonly preferredColor?: string;
  readonly localPlayer: PackedPlayer | null;
  readonly platforms: readonly PackedPlatform[];
  readonly blastZone: BlastZone | null;
  readonly anchorScratch: MutableWorldPoint;
  readonly hideWorldWheel?: boolean;
}

/** Builds a server-parity `ActiveGamepadWheelDraft` for either gamepad or screen-space touch wheels. */
export function buildWheelDraftPreview(
  params: BuildWheelDraftPreviewParams,
): ActiveGamepadWheelDraft {
  const {
    selectedIndex,
    kind,
    attachment,
    sizeRatio,
    angleRad,
    swatchIndex,
    preferredColor,
    localPlayer,
    platforms,
    blastZone,
    anchorScratch,
    hideWorldWheel,
  } = params;
  const clampedSize = clamp(Number.isFinite(sizeRatio) ? sizeRatio : 0.52, 0, 1);
  const normAngle = normalizeWheelAngleRad(angleRad);
  const { offsetX, offsetY } = computeWheelPresetOffset(
    kind,
    clampedSize,
    normAngle,
    params.offsetX,
    params.offsetY,
  );
  const localX = localPlayer?.x ?? 0;
  const localY = localPlayer?.y ?? 0;
  const rec = recognizeGamepadSketchPreset(
    { kind, sizeRatio: clampedSize, angleRad: normAngle, attachment, offsetX, offsetY },
    localX,
    localY,
  );
  const anchor = clampSketchAnchor(
    localPlayer,
    localX + offsetX,
    localY + offsetY,
    blastZone,
    anchorScratch,
  );
  const nearSurface = isNearStageSurface(anchor.x, anchor.y, platforms);
  const stats = synthesizeSketchStats(rec, nearSurface);
  const fallbackSwatch = CHALK_PALETTE[swatchIndex] ?? CHALK_PALETTE[0]!;
  const swatch =
    preferredColor && HEX_COLOR_RE.test(preferredColor)
      ? resolveChalkSwatch(preferredColor, swatchIndex)
      : fallbackSwatch;

  return {
    mode: 'wheel',
    selectedIndex,
    kind,
    attachment,
    sizeRatio: clampedSize,
    angleRad: normAngle,
    offsetX,
    offsetY,
    color: swatch.color,
    accentColor: swatch.accent,
    chalkCost: stats.chalkCost,
    peeledFromWall: stats.peeledFromWall,
    canAfford: (localPlayer?.chalk ?? 0) >= stats.chalkCost,
    ...(hideWorldWheel ? { hideWorldWheel: true } : {}),
  };
}
