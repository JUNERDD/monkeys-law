/**
 * Spec-compliant `roundRect(x, y, w, h, radii)` polyfill installed on both
 * `CanvasRenderingContext2D.prototype` and `OffscreenCanvasRenderingContext2D.prototype`
 * when native support is missing (older iOS Safari / Chromium WebViews).
 *
 * Preserves multi-subpath drawing (`moveTo` without `beginPath`), supports negative dimensions
 * with corner/winding normalization, scalar/1..4-element array/`DOMPointInit` radii, and
 * proportional corner clamping when adjacent radii exceed side lengths.
 */

interface CornerRadius {
  x: number;
  y: number;
}

type RoundRectRadiiInput = number | DOMPointInit | Iterable<number | DOMPointInit> | undefined;

interface CanvasPathTarget {
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  closePath: () => void;
  ellipse?: (
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ) => void;
  quadraticCurveTo?: (cpx: number, cpy: number, x: number, y: number) => void;
}

function parseSingleRadius(raw: number | DOMPointInit): CornerRadius | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    if (raw < 0) {
      throw new RangeError('roundRect radius value must be non-negative');
    }
    return { x: raw, y: raw };
  }
  if (raw && typeof raw === 'object') {
    const rx = raw.x ?? 0;
    const ry = raw.y ?? 0;
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) return null;
    if (rx < 0 || ry < 0) {
      throw new RangeError('roundRect radius value must be non-negative');
    }
    return { x: rx, y: ry };
  }
  return null;
}

function cloneCorner(c: CornerRadius): CornerRadius {
  return { x: c.x, y: c.y };
}

function normalizeCornerRadii(
  radii: RoundRectRadiiInput,
): [CornerRadius, CornerRadius, CornerRadius, CornerRadius] | null {
  if (radii === undefined) {
    return [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
  }

  let list: Array<number | DOMPointInit>;
  if (
    typeof radii === 'object' &&
    radii !== null &&
    Symbol.iterator in radii &&
    typeof (radii as Iterable<number | DOMPointInit>)[Symbol.iterator] === 'function'
  ) {
    list = Array.from(radii as Iterable<number | DOMPointInit>);
  } else {
    list = [radii as number | DOMPointInit];
  }

  if (list.length === 0 || list.length > 4) {
    throw new RangeError(`roundRect requires 1 to 4 radii, received ${list.length}`);
  }

  const parsed: CornerRadius[] = [];
  for (let i = 0; i < list.length; i++) {
    const corner = parseSingleRadius(list[i]!);
    if (!corner) return null;
    parsed.push(corner);
  }

  if (parsed.length === 1) {
    const a = parsed[0]!;
    return [cloneCorner(a), cloneCorner(a), cloneCorner(a), cloneCorner(a)];
  }
  if (parsed.length === 2) {
    const a = parsed[0]!;
    const b = parsed[1]!;
    return [cloneCorner(a), cloneCorner(b), cloneCorner(a), cloneCorner(b)];
  }
  if (parsed.length === 3) {
    const a = parsed[0]!;
    const b = parsed[1]!;
    const c = parsed[2]!;
    return [cloneCorner(a), cloneCorner(b), cloneCorner(c), cloneCorner(b)];
  }
  return [
    cloneCorner(parsed[0]!),
    cloneCorner(parsed[1]!),
    cloneCorner(parsed[2]!),
    cloneCorner(parsed[3]!),
  ];
}

function traceCornerArc(
  ctx: CanvasPathTarget,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  ccw: boolean,
  cornerX: number,
  cornerY: number,
  endX: number,
  endY: number,
): void {
  if (rx <= 0 || ry <= 0) {
    ctx.lineTo(cornerX, cornerY);
    return;
  }
  if (typeof ctx.ellipse === 'function') {
    ctx.ellipse(cx, cy, rx, ry, 0, startAngle, endAngle, ccw);
    return;
  }
  if (typeof ctx.quadraticCurveTo === 'function') {
    ctx.quadraticCurveTo(cornerX, cornerY, endX, endY);
    return;
  }
  ctx.lineTo(cornerX, cornerY);
  ctx.lineTo(endX, endY);
}

export function roundRectPolyfill(
  this: CanvasPathTarget,
  x: number,
  y: number,
  w: number,
  h: number,
  radii?: RoundRectRadiiInput,
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) {
    return;
  }
  const corners = normalizeCornerRadii(radii);
  if (!corners) return;

  let [ul, ur, lr, ll] = corners;
  let nx = x;
  let ny = y;
  let nw = w;
  let nh = h;
  const flipX = nw < 0;
  const flipY = nh < 0;

  if (flipX) {
    nx += nw;
    nw = -nw;
    [ul, ur, lr, ll] = [ur, ul, ll, lr];
  }
  if (flipY) {
    ny += nh;
    nh = -nh;
    [ul, ur, lr, ll] = [ll, lr, ur, ul];
  }

  for (const c of [ul, ur, lr, ll]) {
    if (c.x === 0 || c.y === 0) {
      c.x = 0;
      c.y = 0;
    }
  }

  const topSum = ul.x + ur.x;
  const rightSum = ur.y + lr.y;
  const bottomSum = lr.x + ll.x;
  const leftSum = ll.y + ul.y;
  const scale = Math.min(
    1,
    topSum > 0 ? nw / topSum : 1,
    rightSum > 0 ? nh / rightSum : 1,
    bottomSum > 0 ? nw / bottomSum : 1,
    leftSum > 0 ? nh / leftSum : 1,
  );
  if (scale < 1) {
    for (const c of [ul, ur, lr, ll]) {
      c.x *= scale;
      c.y *= scale;
    }
  }

  const x0 = nx;
  const y0 = ny;
  const x1 = nx + nw;
  const y1 = ny + nh;
  const halfPi = Math.PI * 0.5;
  const ccw = flipX !== flipY;

  if (!ccw) {
    this.moveTo(x0 + ul.x, y0);
    this.lineTo(x1 - ur.x, y0);
    traceCornerArc(
      this,
      x1 - ur.x,
      y0 + ur.y,
      ur.x,
      ur.y,
      -halfPi,
      0,
      false,
      x1,
      y0,
      x1,
      y0 + ur.y,
    );
    this.lineTo(x1, y1 - lr.y);
    traceCornerArc(this, x1 - lr.x, y1 - lr.y, lr.x, lr.y, 0, halfPi, false, x1, y1, x1 - lr.x, y1);
    this.lineTo(x0 + ll.x, y1);
    traceCornerArc(
      this,
      x0 + ll.x,
      y1 - ll.y,
      ll.x,
      ll.y,
      halfPi,
      Math.PI,
      false,
      x0,
      y1,
      x0,
      y1 - ll.y,
    );
    this.lineTo(x0, y0 + ul.y);
    traceCornerArc(
      this,
      x0 + ul.x,
      y0 + ul.y,
      ul.x,
      ul.y,
      Math.PI,
      Math.PI * 1.5,
      false,
      x0,
      y0,
      x0 + ul.x,
      y0,
    );
    this.closePath();
    return;
  }

  this.moveTo(x0, y0 + ul.y);
  this.lineTo(x0, y1 - ll.y);
  traceCornerArc(
    this,
    x0 + ll.x,
    y1 - ll.y,
    ll.x,
    ll.y,
    Math.PI,
    halfPi,
    true,
    x0,
    y1,
    x0 + ll.x,
    y1,
  );
  this.lineTo(x1 - lr.x, y1);
  traceCornerArc(this, x1 - lr.x, y1 - lr.y, lr.x, lr.y, halfPi, 0, true, x1, y1, x1, y1 - lr.y);
  this.lineTo(x1, y0 + ur.y);
  traceCornerArc(this, x1 - ur.x, y0 + ur.y, ur.x, ur.y, 0, -halfPi, true, x1, y0, x1 - ur.x, y0);
  this.lineTo(x0 + ul.x, y0);
  traceCornerArc(
    this,
    x0 + ul.x,
    y0 + ul.y,
    ul.x,
    ul.y,
    -halfPi,
    -Math.PI,
    true,
    x0,
    y0,
    x0,
    y0 + ul.y,
  );
  this.closePath();
}

interface GlobalCanvasConstructors {
  CanvasRenderingContext2D?: { prototype?: Record<string, unknown> };
  OffscreenCanvasRenderingContext2D?: { prototype?: Record<string, unknown> };
}

function patchPrototype(ctor: { prototype?: Record<string, unknown> } | undefined): void {
  const proto = ctor?.prototype;
  if (!proto || typeof proto.roundRect === 'function') {
    return;
  }
  Object.defineProperty(proto, 'roundRect', {
    value: roundRectPolyfill,
    writable: true,
    configurable: true,
  });
}

export function installCanvasRoundRectPolyfill(
  target: GlobalCanvasConstructors = globalThis as unknown as GlobalCanvasConstructors,
): void {
  patchPrototype(target.CanvasRenderingContext2D);
  patchPrototype(target.OffscreenCanvasRenderingContext2D);
}

installCanvasRoundRectPolyfill();
