import { clamp } from '../prng.js';
import {
  SKETCH_MAX_POINTS_PER_STROKE,
  SKETCH_MAX_TOTAL_POINTS,
  type SketchBounds,
  type SketchPoint,
} from './types.js';

export { buildCanonicalSketchStrokes, type ReadonlySketchStrokes } from './canonicalStrokes.js';

// ---------------------------------------------------------------------------
// Deterministic Polyline Simplification, Normalization & Bounds
// ---------------------------------------------------------------------------

function quantize2(v: number): number {
  return Math.round(v * 100) / 100;
}

function pointSegmentDistSq(p: SketchPoint, a: SketchPoint, b: SketchPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) {
    const px = p.x - a.x;
    const py = p.y - a.y;
    return px * px + py * py;
  }
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  const ex = p.x - projX;
  const ey = p.y - projY;
  return ex * ex + ey * ey;
}

/** Deterministic iterative Ramer-Douglas-Peucker simplification. */
export function simplifyStrokeRdp(
  points: readonly SketchPoint[],
  epsilon: number,
  maxPoints = SKETCH_MAX_POINTS_PER_STROKE,
): SketchPoint[] {
  if (points.length <= 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: number[] = [0, points.length - 1];
  const epsSq = epsilon * epsilon;

  while (stack.length > 0) {
    const end = stack.pop()!;
    const start = stack.pop()!;
    if (end - start <= 1) continue;
    let maxDistSq = -1;
    let maxIdx = -1;
    const a = points[start]!;
    const b = points[end]!;
    for (let i = start + 1; i < end; i++) {
      const dSq = pointSegmentDistSq(points[i]!, a, b);
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }
    if (maxIdx !== -1 && maxDistSq > epsSq) {
      keep[maxIdx] = 1;
      stack.push(start, maxIdx, maxIdx, end);
    }
  }

  const simplified: SketchPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) simplified.push({ x: points[i]!.x, y: points[i]!.y });
  }

  if (simplified.length <= maxPoints) {
    return simplified;
  }
  return resampleStroke(simplified, maxPoints);
}

/** Uniformly resamples a polyline to `targetCount` vertices preserving endpoints. */
export function resampleStroke(points: readonly SketchPoint[], targetCount: number): SketchPoint[] {
  const count = Math.max(2, Math.trunc(targetCount));
  if (points.length <= 1) {
    const p = points[0] ?? { x: 0, y: 0 };
    return [
      { x: p.x, y: p.y },
      { x: p.x, y: p.y },
    ];
  }
  const totalLen = computeStrokeLength(points);
  if (totalLen <= 1e-4) {
    return [
      { x: points[0]!.x, y: points[0]!.y },
      { x: points[points.length - 1]!.x, y: points[points.length - 1]!.y },
    ];
  }

  const step = totalLen / (count - 1);
  const first = points[0]!;
  const out: SketchPoint[] = [{ x: first.x, y: first.y }];
  let acc = 0;
  let prevX = first.x;
  let prevY = first.y;

  for (let i = 1; i < points.length; i++) {
    const curr = points[i]!;
    let segLen = Math.hypot(curr.x - prevX, curr.y - prevY);
    while (acc + segLen >= step && out.length < count - 1) {
      const remain = step - acc;
      const ratio = segLen > 1e-6 ? remain / segLen : 0;
      const nx = prevX + (curr.x - prevX) * ratio;
      const ny = prevY + (curr.y - prevY) * ratio;
      out.push({ x: nx, y: ny });
      prevX = nx;
      prevY = ny;
      segLen = Math.hypot(curr.x - prevX, curr.y - prevY);
      acc = 0;
    }
    acc += segLen;
    prevX = curr.x;
    prevY = curr.y;
  }

  const last = points[points.length - 1]!;
  while (out.length < count) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

export function computeStrokeLength(points: readonly SketchPoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  return len;
}

function finalizeBounds(minX: number, maxX: number, minY: number, maxY: number): SketchBounds {
  if (!Number.isFinite(minX)) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0, centerX: 0, centerY: 0 };
  }
  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
  };
}

export function computeSingleStrokeBounds(stroke: readonly SketchPoint[]): SketchBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < stroke.length; i++) {
    const p = stroke[i]!;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return finalizeBounds(minX, maxX, minY, maxY);
}

export function computeStrokesBounds(strokes: readonly (readonly SketchPoint[])[]): SketchBounds {
  if (strokes.length === 1) {
    return computeSingleStrokeBounds(strokes[0]!);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    for (const p of stroke) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return finalizeBounds(minX, maxX, minY, maxY);
}

/**
 * Normalizes multi-stroke geometry into aspect-preserving `[-1, 1]` quantized coordinates
 * suitable for `SKETCH_DEFINED` broadcast and `OffscreenCanvas` sprite baking.
 */
export function normalizeStrokesForStorage(
  strokes: readonly (readonly SketchPoint[])[],
): SketchPoint[][] {
  const bounds = computeStrokesBounds(strokes);
  const halfExtent = Math.max(bounds.width, bounds.height, 1) * 0.5;
  const maxPerStroke =
    strokes.length > 1
      ? Math.floor(SKETCH_MAX_TOTAL_POINTS / strokes.length)
      : SKETCH_MAX_POINTS_PER_STROKE;

  return strokes.slice(0, 2).map((stroke) => {
    const eps = Math.max(2, halfExtent * 0.045);
    const simplified = simplifyStrokeRdp(stroke, eps, maxPerStroke);
    return simplified.map((p) => ({
      x: quantize2(clamp((p.x - bounds.centerX) / halfExtent, -1, 1)),
      y: quantize2(clamp((p.y - bounds.centerY) / halfExtent, -1, 1)),
    }));
  });
}
