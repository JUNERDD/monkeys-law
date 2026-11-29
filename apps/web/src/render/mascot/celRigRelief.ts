import { CEL_INK } from './celArtStyle.js';

type PenContext = CanvasRenderingContext2D;
type Mark = readonly number[];
const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const CUBIC = 3;
const CLOSE = 4;
const COMMANDS = { M: MOVE, L: LINE, Q: CURVE, C: CUBIC, Z: CLOSE };

/** Authored contours are decoded once, then replayed on both offscreen and live Canvas contexts. */
export function contour(source: string): Mark {
  return (source.match(/[MLQCZ]|-?\d*\.?\d+/g) ?? []).map((token) =>
    Object.hasOwn(COMMANDS, token) ? COMMANDS[token as keyof typeof COMMANDS] : Number(token),
  );
}

export function ink(
  c: PenContext,
  path: Mark,
  face: string | null,
  edge = 0,
  line = CEL_INK,
): void {
  c.beginPath();
  for (let i = 0; i < path.length;) {
    switch (path[i++]) {
      case MOVE:
        c.moveTo(path[i++]!, path[i++]!);
        break;
      case LINE:
        c.lineTo(path[i++]!, path[i++]!);
        break;
      case CURVE:
        c.quadraticCurveTo(path[i++]!, path[i++]!, path[i++]!, path[i++]!);
        break;
      case CUBIC:
        c.bezierCurveTo(path[i++]!, path[i++]!, path[i++]!, path[i++]!, path[i++]!, path[i++]!);
        break;
      case CLOSE:
        c.closePath();
        break;
    }
  }
  if (face !== null) {
    c.fillStyle = face;
    c.fill();
  }
  if (edge > 0) {
    c.lineWidth = edge;
    c.strokeStyle = line;
    c.stroke();
  }
}

/** Local drawings use 48 units per fighter radius so authored contour weights scale with the rig. */
export function enterRelief(c: PenContext, r: number): void {
  c.save();
  c.scale(r / 48, r / 48);
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

export function rivet(c: PenContext, x: number, y: number, r: number, metal: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = metal;
  c.fill();
  c.lineWidth = 1.2;
  c.strokeStyle = CEL_INK;
  c.stroke();
}

type PaintedSurface = readonly [Mark, string | null, number, string];
export function surface(
  source: string,
  color: string | null,
  width = 2.4,
  line = CEL_INK,
): PaintedSurface {
  return [contour(source), color, width, line];
}

/** A small actor's hand-painted planes can be baked together without baking its weapon or windup. */
export function paintSurfaces(c: PenContext, surfaces: readonly PaintedSurface[]): void {
  for (const [path, color, width, line] of surfaces) ink(c, path, color, width, line);
}
