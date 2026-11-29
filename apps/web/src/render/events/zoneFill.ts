import { createOffscreen2d, releaseOffscreenSurface } from '../arena/beltCanvasUtils.js';

const PAINTS = {
  beacon: ['rgba(244,196,48,0.08)', '#A855F7', '#F4C430', 0.55],
  magma: ['#DC2626', '#F97316', '#FDE047', 0.55],
  ice: ['#E0F2FE', '#38BDF8', '#0284C7', 0.5],
  acid: ['#BEF264', '#84CC16', '#365314', 0.45],
  blossom: ['#FFB5C2', '#FB7185', 'rgba(255,181,194,0.1)', 0.65],
  gravity: ['#3B0764', '#7E22CE', 'rgba(168,85,247,0.15)', 0.55],
} as const;

type LinearPaint = 'beacon' | 'magma' | 'ice' | 'acid';
type RadialPaint = 'blossom' | 'gravity';
type ZonePaint = LinearPaint | RadialPaint;
const SIZE = 128;
const tilesByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Partial<Record<ZonePaint, CanvasImageSource | null>>
>();

export function clearZoneFillTiles(ctx: CanvasRenderingContext2D): void {
  const tiles = tilesByCtx.get(ctx);
  if (!tiles) return;
  for (const tile of Object.values(tiles)) releaseOffscreenSurface(tile ?? undefined);
  tilesByCtx.delete(ctx);
}

function getTile(ctx: CanvasRenderingContext2D, id: ZonePaint): CanvasImageSource | null {
  let tiles = tilesByCtx.get(ctx);
  if (!tiles) {
    tiles = {};
    tilesByCtx.set(ctx, tiles);
  }
  const existing = tiles[id];
  if (existing !== undefined) return existing;
  const radial = id === 'blossom' || id === 'gravity';
  const height = radial ? SIZE : 1;
  const target = createOffscreen2d(SIZE, height, { willReadFrequently: true });
  if (!target) return (tiles[id] = null);
  const { surface, ctx: paint } = target;
  const [start, middle, end, stop] = PAINTS[id];
  const half = SIZE / 2;
  const shade = radial
    ? paint.createRadialGradient(
        half,
        half,
        half * (id === 'blossom' ? 0.1 : 0.08),
        half,
        half,
        half,
      )
    : paint.createLinearGradient(SIZE / 4, 0, (SIZE * 3) / 4, 0);
  shade.addColorStop(0, start);
  shade.addColorStop(stop, middle);
  shade.addColorStop(1, end);
  paint.fillStyle = shade;
  paint.fillRect(0, 0, SIZE, height);
  tiles[id] = surface;
  return surface;
}

/** Fill the caller's current path once, preserving both its contour and its translucent opacity. */
export function fillLinearZone(
  ctx: CanvasRenderingContext2D,
  id: LinearPaint,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfBreadth: number,
): void {
  const tile = getTile(ctx, id);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy);
  ctx.save();
  ctx.clip();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(dy, dx));
  const height = 2 * halfBreadth;
  if (tile) {
    // The end colors extend past the ramp, including the tips of animated acid waves.
    ctx.drawImage(tile, -length / 2, -halfBreadth, length * 2, height);
  } else {
    const [start, middle, end, stop] = PAINTS[id];
    const first = (length * stop) / 2;
    const last = (length * (stop + 1)) / 2;
    ctx.fillStyle = start;
    ctx.fillRect(-length / 2, -halfBreadth, length / 2 + first, height);
    ctx.fillStyle = middle;
    ctx.fillRect(first, -halfBreadth, last - first, height);
    ctx.fillStyle = end;
    ctx.fillRect(last, -halfBreadth, length * 1.5 - last, height);
  }
  ctx.restore();
}

export function fillRadialZone(ctx: CanvasRenderingContext2D, id: RadialPaint, r: number): void {
  const tile = getTile(ctx, id);
  ctx.save();
  ctx.clip();
  if (tile) {
    ctx.drawImage(tile, -r, -r, r * 2, r * 2);
  } else {
    const [inner, middle, edge, stop] = PAINTS[id];
    const ring = r * (1 + stop) * 0.5;
    const core = r * stop * 0.5;
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.rect(-r, -r, r * 2, r * 2);
    ctx.moveTo(ring, 0);
    ctx.arc(0, 0, ring, 0, Math.PI * 2);
    ctx.fill('evenodd');
    ctx.fillStyle = middle;
    ctx.beginPath();
    ctx.arc(0, 0, ring, 0, Math.PI * 2);
    ctx.moveTo(core, 0);
    ctx.arc(0, 0, core, 0, Math.PI * 2);
    ctx.fill('evenodd');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(0, 0, core, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
