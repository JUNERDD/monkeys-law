import {
  SKETCH_ATTACHMENTS,
  SKETCH_KINDS,
  type SketchAttachment,
  type SketchKind,
  type SketchPoint,
} from './types.js';

// ---------------------------------------------------------------------------
// Precomputed Deeply-Frozen Canonical Sketch Strokes (Zero Runtime Allocations)
// ---------------------------------------------------------------------------

export type ReadonlySketchStrokes = readonly (readonly Readonly<SketchPoint>[])[];

function quantize2(v: number): number {
  return Math.round(v * 100) / 100;
}

function freezeStrokes(strokes: readonly (readonly SketchPoint[])[]): ReadonlySketchStrokes {
  return Object.freeze(
    strokes.map((stroke) => Object.freeze(stroke.map((pt) => Object.freeze({ x: pt.x, y: pt.y })))),
  );
}

function computeCanonicalSketchStrokes(
  kind: SketchKind,
  attachment: SketchAttachment,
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

const CANONICAL_SKETCH_STROKES: Readonly<
  Record<SketchKind, Readonly<Record<SketchAttachment, ReadonlySketchStrokes>>>
> = (() => {
  const table = {} as Record<SketchKind, Record<SketchAttachment, ReadonlySketchStrokes>>;
  for (const kind of SKETCH_KINDS) {
    const byAttachment = {} as Record<SketchAttachment, ReadonlySketchStrokes>;
    for (const attachment of SKETCH_ATTACHMENTS) {
      byAttachment[attachment] = freezeStrokes(computeCanonicalSketchStrokes(kind, attachment));
    }
    table[kind] = Object.freeze(byAttachment);
  }
  return Object.freeze(table);
})();

/**
 * Returns precomputed deeply-frozen canonical normalized strokes (`[-1, 1]`) for
 * gamepad presets and `'stylized'` public-room safe rendering (zero runtime allocations).
 */
export function buildCanonicalSketchStrokes(
  kind: SketchKind,
  attachment: SketchAttachment = 'none',
): ReadonlySketchStrokes {
  return CANONICAL_SKETCH_STROKES[kind][attachment];
}
