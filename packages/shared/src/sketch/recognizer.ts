import type { MapPickupKind } from '../maps/types.js';
import { clamp } from '../prng.js';
import {
  computeSingleStrokeBounds,
  computeStrokeLength,
  computeStrokesBounds,
  simplifyStrokeRdp,
} from './rdpSimplify.js';
import {
  SKETCH_MIN_SPAN_PX,
  type SketchAttachment,
  type SketchBounds,
  type SketchGamepadPreset,
  type SketchKind,
  type SketchPoint,
  type SketchRecognitionResult,
} from './types.js';

// ---------------------------------------------------------------------------
// Pure Deterministic Geometric Sketch Recognizer (0ms Client/Server Parity)
// ---------------------------------------------------------------------------

interface StrokeMetrics {
  readonly pathLen: number;
  readonly chordLen: number;
  readonly closedRatio: number;
  readonly startToEndAngleDeg: number;
  readonly curvature: number;
  readonly verticalReversals: number;
  readonly maxCornerDeg: number;
  readonly maxCornerIndexRatio: number;
  readonly totalTurningDeg: number;
  readonly xMonotonicRatio: number;
}

function analyzePrimaryStroke(stroke: readonly SketchPoint[]): StrokeMetrics {
  const pathLen = Math.max(1e-4, computeStrokeLength(stroke));
  const first = stroke[0]!;
  const last = stroke[stroke.length - 1]!;
  const chordDx = last.x - first.x;
  const chordDy = last.y - first.y;
  const chordLen = Math.hypot(chordDx, chordDy);
  const closedRatio = chordLen / pathLen;
  const startToEndAngleDeg = (Math.atan2(chordDy, chordDx) * 180) / Math.PI;

  // Max perpendicular deviation from chord (captures shield arc curvature)
  let maxPerp = 0;
  if (chordLen > 1e-4) {
    for (let i = 1; i < stroke.length - 1; i++) {
      const p = stroke[i]!;
      const cross = Math.abs((p.x - first.x) * chordDy - (p.y - first.y) * chordDx);
      const perp = cross / chordLen;
      if (perp > maxPerp) maxPerp = perp;
    }
  }
  const curvature = chordLen > 1e-4 ? maxPerp / chordLen : 0;

  // Coarse RDP corners for clean V/L/turning detection
  const coarseEps = Math.max(8, pathLen * 0.065);
  const coarse = simplifyStrokeRdp(stroke, coarseEps, 10);

  let verticalReversals = 0;
  let prevSignY = 0;
  let maxCornerDeg = 0;
  let maxCornerIndexRatio = 0.5;
  let totalTurningDeg = 0;

  for (let i = 1; i < coarse.length; i++) {
    const dy = coarse[i]!.y - coarse[i - 1]!.y;
    if (Math.abs(dy) >= 10) {
      const signY = dy > 0 ? 1 : -1;
      if (prevSignY !== 0 && signY !== prevSignY) verticalReversals++;
      prevSignY = signY;
    }
  }

  for (let i = 1; i < coarse.length - 1; i++) {
    const a = coarse[i - 1]!;
    const b = coarse[i]!;
    const c = coarse[i + 1]!;
    const v1x = b.x - a.x;
    const v1y = b.y - a.y;
    const v2x = c.x - b.x;
    const v2y = c.y - b.y;
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    if (l1 < 8 || l2 < 8) continue;
    const dot = clamp((v1x * v2x + v1y * v2y) / (l1 * l2), -1, 1);
    const turnDeg = (Math.acos(dot) * 180) / Math.PI;
    totalTurningDeg += turnDeg;
    if (turnDeg > maxCornerDeg) {
      maxCornerDeg = turnDeg;
      maxCornerIndexRatio = i / Math.max(1, coarse.length - 1);
    }
  }

  // Horizontal monotonicity check (helps separate clean flat ledges from zigzags)
  let totalAbsDx = 0;
  let netDx = 0;
  for (let i = 1; i < stroke.length; i++) {
    const dx = stroke[i]!.x - stroke[i - 1]!.x;
    totalAbsDx += Math.abs(dx);
    netDx += dx;
  }
  const xMonotonicRatio = totalAbsDx > 1e-4 ? Math.abs(netDx) / totalAbsDx : 0;

  return {
    pathLen,
    chordLen,
    closedRatio,
    startToEndAngleDeg,
    curvature,
    verticalReversals,
    maxCornerDeg,
    maxCornerIndexRatio,
    totalTurningDeg,
    xMonotonicRatio,
  };
}

function detectSecondaryAttachment(
  kind: SketchKind,
  primaryBounds: SketchBounds,
  secBounds: SketchBounds | null,
): SketchAttachment {
  if (!secBounds) return 'none';
  const secSpan = Math.max(secBounds.width, secBounds.height);
  if (secSpan < 10) return 'none';

  if (kind === 'ranged') {
    // Small mark or loop drawn above/near top of the gun barrel = scope
    const nearTop = secBounds.centerY <= primaryBounds.centerY + primaryBounds.height * 0.15;
    if (nearTop && secSpan <= Math.max(primaryBounds.width, primaryBounds.height) * 0.72) {
      return 'scope';
    }
  }
  if (kind === 'melee') {
    // Wide cap/block near either end of a handle = heavy hammer head
    const distFromCenter = Math.hypot(
      secBounds.centerX - primaryBounds.centerX,
      secBounds.centerY - primaryBounds.centerY,
    );
    const primarySpan = Math.max(primaryBounds.width, primaryBounds.height, 1);
    if (distFromCenter >= primarySpan * 0.18 || secSpan >= primarySpan * 0.28) return 'heavy_head';
  }
  if (kind === 'explosive') {
    // Crossing line inside the circle = snap mine; outside tip line = normal bomb fuse
    const insideX =
      secBounds.centerX >= primaryBounds.minX + primaryBounds.width * 0.15 &&
      secBounds.centerX <= primaryBounds.maxX - primaryBounds.width * 0.15;
    const insideY =
      secBounds.centerY >= primaryBounds.minY + primaryBounds.height * 0.15 &&
      secBounds.centerY <= primaryBounds.maxY - primaryBounds.height * 0.15;
    if (insideX && insideY) return 'fuse_mine';
  }
  return 'none';
}

export function resolveWeaponKindForSketch(
  kind: SketchKind,
  attachment: SketchAttachment,
  sizeRatio: number,
  aspectRatio: number,
): MapPickupKind | null {
  if (kind === 'melee') {
    if (attachment === 'heavy_head') return 'hammer';
    if (aspectRatio >= 2.2 || aspectRatio <= 0.45) {
      return sizeRatio >= 0.66 ? 'greatsword' : 'katana';
    }
    return sizeRatio >= 0.52 ? 'hammer' : 'greatsword';
  }
  if (kind === 'ranged') {
    if (attachment === 'scope' || sizeRatio >= 0.72) return 'railgun';
    return 'slime_blaster';
  }
  if (kind === 'explosive') {
    return attachment === 'fuse_mine' ? 'spring_mine' : 'bomb';
  }
  return null;
}

/**
 * Classifies 1–2 world-space strokes into a deterministic `SketchRecognitionResult`.
 * Returns `null` when the drawing is too tiny (accidental micro-click).
 */
export function recognizeSketchStrokes(
  strokes: readonly (readonly SketchPoint[])[],
): SketchRecognitionResult | null {
  const primary = strokes[0];
  if (!primary || primary.length < 2) return null;
  const primaryBounds = computeSingleStrokeBounds(primary);
  const primarySpan = Math.max(primaryBounds.width, primaryBounds.height);
  if (primarySpan < SKETCH_MIN_SPAN_PX) return null;
  const secondary = strokes[1];
  const secondaryBounds =
    secondary && secondary.length >= 2 ? computeSingleStrokeBounds(secondary) : null;
  const allBounds = strokes.length === 1 ? primaryBounds : computeStrokesBounds(strokes);

  const m = analyzePrimaryStroke(primary);
  const aspectRatio = clamp(primaryBounds.width / Math.max(12, primaryBounds.height), 0.15, 6.0);
  const absAngle = Math.abs(m.startToEndAngleDeg);
  const horizTilt = Math.min(absAngle, Math.abs(180 - absAngle));
  const vertTilt = Math.abs(90 - absAngle);

  // Normalize visual size to [0, 1] across typical 36px..260px hand-drawn spans
  const diagSpan = Math.hypot(allBounds.width, allBounds.height);
  const sizeRatio = clamp((diagSpan - 36) / 224, 0, 1);

  let kind: SketchKind = 'melee';
  let confidence = 0.72;

  const isClosedLoop =
    (m.closedRatio <= 0.34 && m.totalTurningDeg >= 200) ||
    (m.closedRatio <= 0.24 && m.pathLen >= primarySpan * 2.2);

  if (isClosedLoop) {
    kind = 'explosive';
    confidence = 0.92;
  } else if (
    strokes.length === 1 &&
    primaryBounds.width >= 42 &&
    primaryBounds.height <= Math.max(36, primaryBounds.width * 0.36) &&
    horizTilt <= 24 &&
    m.xMonotonicRatio >= 0.72 &&
    m.verticalReversals === 0
  ) {
    kind = 'platform';
    confidence = 0.94;
  } else if (
    strokes.length === 1 &&
    primaryBounds.height >= 44 &&
    primaryBounds.width <= Math.max(38, primaryBounds.height * 0.44) &&
    vertTilt <= 26 &&
    m.verticalReversals === 0
  ) {
    kind = 'wall';
    confidence = 0.92;
  } else if (
    m.verticalReversals >= 1 &&
    primaryBounds.width >= 28 &&
    primaryBounds.height >= 24 &&
    m.maxCornerDeg >= 72 &&
    (m.verticalReversals >= 2 || (m.maxCornerDeg >= 92 && m.xMonotonicRatio >= 0.65))
  ) {
    kind = 'spring';
    confidence = 0.88;
  } else if (
    (m.maxCornerDeg >= 62 &&
      m.maxCornerDeg <= 135 &&
      m.maxCornerIndexRatio >= 0.2 &&
      m.maxCornerIndexRatio <= 0.82 &&
      primaryBounds.width >= 30 &&
      primaryBounds.height >= 24) ||
    (strokes.length === 2 &&
      secondaryBounds !== null &&
      primaryBounds.width >= primaryBounds.height * 1.15 &&
      secondaryBounds.height > secondaryBounds.width * 0.85 &&
      secondaryBounds.centerY > primaryBounds.centerY)
  ) {
    kind = 'ranged';
    confidence = 0.86;
  } else {
    kind = 'melee';
    confidence = 0.8;
  }

  const attachment = detectSecondaryAttachment(kind, primaryBounds, secondaryBounds);
  const weaponKind = resolveWeaponKindForSketch(kind, attachment, sizeRatio, aspectRatio);

  return {
    kind,
    attachment,
    weaponKind,
    confidence,
    bounds: allBounds,
    aspectRatio,
    sizeRatio,
    angleRad: Math.atan2(
      primary[primary.length - 1]!.y - primary[0]!.y,
      primary[primary.length - 1]!.x - primary[0]!.x,
    ),
    curvature: m.curvature,
    closedRatio: m.closedRatio,
  };
}

/** Converts a gamepad wheel + stick-stretch preset into an identical recognition record. */
export function recognizeGamepadSketchPreset(
  preset: SketchGamepadPreset,
  anchorX: number,
  anchorY: number,
): SketchRecognitionResult {
  const sizeRatio = clamp(preset.sizeRatio, 0, 1);
  const attachment = preset.attachment ?? 'none';
  const span = 54 + sizeRatio * 186;
  const cx = anchorX + (preset.offsetX ?? 0);
  const cy = anchorY + (preset.offsetY ?? 0);

  let width = span;
  let height = span * 0.36;
  let aspectRatio = 2.6;
  let curvature = 0;
  if (preset.kind === 'wall') {
    width = 24;
    height = span;
    aspectRatio = 0.25;
    curvature = sizeRatio >= 0.45 ? 0.18 : 0.08;
  } else if (preset.kind === 'spring') {
    width = 64 + sizeRatio * 56;
    height = 38 + sizeRatio * 34;
    aspectRatio = width / height;
  } else if (preset.kind === 'explosive') {
    width = 48 + sizeRatio * 96;
    height = width;
    aspectRatio = 1.0;
  } else if (preset.kind === 'ranged') {
    width = 64 + sizeRatio * 120;
    height = 36 + sizeRatio * 48;
    aspectRatio = width / height;
  } else if (preset.kind === 'melee') {
    width = 58 + sizeRatio * 140;
    height = attachment === 'heavy_head' ? 48 + sizeRatio * 46 : 24 + sizeRatio * 24;
    aspectRatio = width / Math.max(12, height);
  }

  const weaponKind = resolveWeaponKindForSketch(preset.kind, attachment, sizeRatio, aspectRatio);
  return {
    kind: preset.kind,
    attachment,
    weaponKind,
    confidence: 1,
    bounds: {
      minX: cx - width * 0.5,
      maxX: cx + width * 0.5,
      minY: cy - height * 0.5,
      maxY: cy + height * 0.5,
      width,
      height,
      centerX: cx,
      centerY: cy,
    },
    aspectRatio,
    sizeRatio,
    angleRad: preset.angleRad,
    curvature,
    closedRatio: preset.kind === 'explosive' ? 0.05 : 0.85,
  };
}
