import { clamp } from '../prng.js';
import {
  SKETCH_MAX_POINTS_PER_STROKE,
  SKETCH_MAX_TOTAL_POINTS,
  type SketchAttachment,
  type SketchBounds,
  type SketchKind,
  type SketchPoint,
} from './types.js';

// ---------------------------------------------------------------------------
// Deterministic Polyline Simplification, Normalization & Stylized Templates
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
  const stack: [number, number][] = [[0, points.length - 1]];
  const epsSq = epsilon * epsilon;

  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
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
      stack.push([start, maxIdx], [maxIdx, end]);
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
  const out: SketchPoint[] = [{ x: points[0]!.x, y: points[0]!.y }];
  let acc = 0;
  let prev = points[0]!;

  for (let i = 1; i < points.length; i++) {
    const curr = points[i]!;
    let segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    while (acc + segLen >= step && out.length < count - 1) {
      const remain = step - acc;
      const ratio = segLen > 1e-6 ? remain / segLen : 0;
      const nx = prev.x + (curr.x - prev.x) * ratio;
      const ny = prev.y + (curr.y - prev.y) * ratio;
      out.push({ x: nx, y: ny });
      prev = { x: nx, y: ny };
      segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
      acc = 0;
    }
    acc += segLen;
    prev = curr;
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

export function computeStrokesBounds(strokes: readonly (readonly SketchPoint[])[]): SketchBounds {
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

/**
 * Generates clean hand-drawn-feel canonical normalized strokes (`[-1, 1]`) for
 * gamepad presets and `'stylized'` public-room safe rendering.
 */
export function buildCanonicalSketchStrokes(
  kind: SketchKind,
  attachment: SketchAttachment = 'none',
): SketchPoint[][] {
  switch (kind) {
    case 'platform':
      return [
        [
          { x: -0.95, y: 0.04 },
          { x: -0.45, y: -0.04 },
          { x: 0.1, y: 0.02 },
          { x: 0.95, y: -0.02 },
        ],
      ];
    case 'wall':
      return [
        [
          { x: -0.06, y: -0.95 },
          { x: 0.12, y: -0.35 },
          { x: 0.14, y: 0.32 },
          { x: -0.05, y: 0.95 },
        ],
      ];
    case 'spring':
      return [
        [
          { x: -0.85, y: 0.55 },
          { x: -0.35, y: -0.55 },
          { x: 0, y: 0.35 },
          { x: 0.35, y: -0.55 },
          { x: 0.85, y: 0.55 },
        ],
      ];
    case 'ranged': {
      const body: SketchPoint[] = [
        { x: -0.78, y: 0.65 },
        { x: -0.62, y: -0.1 },
        { x: 0.92, y: -0.14 },
        { x: 0.92, y: 0.14 },
        { x: -0.34, y: 0.14 },
        { x: -0.48, y: 0.68 },
      ];
      if (attachment === 'scope') {
        return [
          body,
          [
            { x: -0.18, y: -0.46 },
            { x: 0.18, y: -0.54 },
            { x: 0.36, y: -0.34 },
            { x: 0.14, y: -0.22 },
            { x: -0.18, y: -0.24 },
            { x: -0.18, y: -0.46 },
          ],
        ];
      }
      return [body];
    }
    case 'explosive': {
      const orb: SketchPoint[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        orb.push({ x: quantize2(Math.cos(a) * 0.72), y: quantize2(Math.sin(a) * 0.72 + 0.1) });
      }
      if (attachment === 'fuse_mine') {
        return [
          orb,
          [
            { x: -0.45, y: -0.32 },
            { x: 0.45, y: 0.52 },
          ],
        ];
      }
      return [
        orb,
        [
          { x: 0.08, y: -0.62 },
          { x: 0.32, y: -0.92 },
          { x: 0.56, y: -0.82 },
        ],
      ];
    }
    case 'melee': {
      if (attachment === 'heavy_head') {
        return [
          [
            { x: -0.92, y: 0.05 },
            { x: 0.48, y: -0.02 },
          ],
          [
            { x: 0.34, y: -0.62 },
            { x: 0.92, y: -0.58 },
            { x: 0.92, y: 0.58 },
            { x: 0.34, y: 0.62 },
            { x: 0.34, y: -0.62 },
          ],
        ];
      }
      return [
        [
          { x: -0.92, y: 0.18 },
          { x: -0.42, y: 0.12 },
          { x: 0.92, y: -0.24 },
          { x: 0.72, y: 0.08 },
          { x: -0.42, y: 0.24 },
        ],
      ];
    }
  }
}
