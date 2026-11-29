import { MAGMA_GEYSER_GEOMETRY, type PackedEntity, type PackedZone } from '@monkeys-law/shared';

export const SKY_SOURCE_PADDING = 140;

export function hasWorldBox({ shape, w, h }: PackedZone | PackedEntity): boolean {
  return (
    w !== undefined &&
    h !== undefined &&
    (shape === 'rect' || shape === 'beam' || shape === 'column')
  );
}

export function visibleColumnTop(hh: number, viewTop: number, tip: number): number {
  return Math.max(-hh, viewTop + Math.min(SKY_SOURCE_PADDING, Math.max(0, tip - viewTop) * 0.16));
}

export function eventSurfaceY(hh: number, floor: number | undefined, fallback: number): number {
  return floor !== undefined && Math.abs(floor) <= hh ? floor : fallback;
}

export function magmaVentSurfaceY(zone: PackedZone, hh: number, floor?: number): number {
  const markerSurface = -MAGMA_GEYSER_GEOMETRY.markerOffsetY;
  if (
    zone.ownerModId === '__engine__' &&
    (zone.tag === 'magma_vent' || zone.visualKind === 'magma_vent') &&
    markerSurface <= hh
  )
    return markerSurface;
  return eventSurfaceY(hh, floor, hh * 0.32);
}

export function overdriveLampScale(hw: number, hh: number, charge: number): number {
  return Math.min(1.16, hw / 57, hh / 74) * (0.76 + 0.24 * charge);
}

const CARDINAL_X = [1, 0, -1, 0] as const;
const CARDINAL_Y = [0, 1, 0, -1] as const;
const MARGIN_LENGTH = [0.89, 0.54, 1, 0.72] as const;
const MARGIN_POSITION = [-0.18, 0.08, 0.24, -0.12] as const;
const CIRCLE_HANDLE = 0.55228475;

/** The engine uses a centered AABB for dimensioned beams/columns/rects, otherwise a radius. */
export function traceEventFootprint(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  rectangular: boolean,
): void {
  ctx.beginPath();
  if (rectangular) {
    ctx.rect(-hw, -hh, hw * 2, hh * 2);
  } else {
    const x = CIRCLE_HANDLE * hw;
    const y = CIRCLE_HANDLE * hh;
    ctx.moveTo(hw, 0);
    ctx.bezierCurveTo(hw, y, x, hh, 0, hh);
    ctx.bezierCurveTo(-x, hh, -hw, y, -hw, 0);
    ctx.bezierCurveTo(-hw, -y, -x, -hh, 0, -hh);
    ctx.bezierCurveTo(x, -hh, hw, -y, hw, 0);
    ctx.closePath();
  }
}

/** Four tapering brushstrokes touch the true extrema, leaving sightlines through the field. */
export function fillEventMargins(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  rectangular: boolean,
  charge: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const nx = CARDINAL_X[i]!;
    const ny = CARDINAL_Y[i]!;
    const span = i % 2 === 0 ? hh : hw;
    const offset = rectangular ? span * MARGIN_POSITION[i]! : 0;
    const cx = nx * hw - ny * offset;
    const cy = ny * hh + nx * offset;
    const reach = Math.min(span, 155) * (0.13 + 0.22 * charge) * MARGIN_LENGTH[i]!;
    const tx = -ny * reach;
    const ty = nx * reach;
    const inset = rectangular ? 0 : (reach * reach) / (2 * (i % 2 === 0 ? hh : hw));
    const tipX = cx - nx * inset;
    const tipY = cy - ny * inset;
    const thick = Math.min(3.6, hw * 0.13, hh * 0.13);
    ctx.moveTo(tipX - tx, tipY - ty);
    ctx.quadraticCurveTo(cx - tx * 0.42, cy - ty * 0.42, cx, cy);
    ctx.quadraticCurveTo(cx + tx * 0.31, cy + ty * 0.31, tipX + tx * 0.68, tipY + ty * 0.68);
    ctx.quadraticCurveTo(cx - nx * thick * 1.8, cy - ny * thick * 1.8, tipX - tx, tipY - ty);
    ctx.closePath();
  }
  ctx.fill();
}

/** Comets travel inside the axis of a charged beam or current. Their blunt heads indicate flow. */
export function drawFlowStrands(
  ctx: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  time: number,
  count: number,
  tilt = 0,
): void {
  ctx.beginPath();
  const length = Math.min(hw * 0.53, 74);
  const tailOffset = tilt * Math.min(hh * 0.19, length * 0.14);
  for (let i = 0; i < count; i++) {
    const t = (((time + i * 0.618) % 1) + 1) % 1;
    const x = -hw + t * (hw * 2 - length);
    const y = Math.sin(i * 2.1 + time * 0.47) * hh * 0.64;
    const bend = Math.cos(time * 2.2 + i) * Math.min(9, hh * 0.32);
    const width = Math.min(3.1, hh * 0.26) * Math.sin(t * Math.PI);
    ctx.moveTo(x, y + bend + tailOffset);
    ctx.quadraticCurveTo(x + length * 0.56, y - bend, x + length, y);
    ctx.quadraticCurveTo(x + length * 0.91, y + width, x + length * 0.73, y + width - bend * 0.25);
    ctx.quadraticCurveTo(x + length * 0.49, y - bend * 0.67, x, y + bend + tailOffset);
  }
  ctx.fill();
}
