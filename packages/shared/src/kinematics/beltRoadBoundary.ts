import type { BlastZone, PackedProp } from '../maps/types.js';

interface BeltRoadBody {
  x: number;
  vx: number;
  readonly radius: number;
}

export type BeltRoadProp = Pick<PackedProp, 'kind' | 'x' | 'w' | 'hp'>;

export function clampBeltRoadX(
  body: BeltRoadBody,
  bounds: Pick<BlastZone, 'left' | 'right'>,
): void {
  const left = bounds.left + body.radius;
  const right = bounds.right - body.radius;
  if (body.x <= left) {
    body.x = left;
    body.vx = Math.max(0, body.vx);
  } else if (body.x >= right) {
    body.x = right;
    body.vx = Math.min(0, body.vx);
  }
}

export function clampBeltGateX(
  body: BeltRoadBody,
  previousX: number,
  props: readonly BeltRoadProp[],
): void {
  const desiredX = body.x;
  for (const prop of props) {
    if (prop.kind !== 'castle_gate' || prop.hp <= 0) continue;
    const clearance = prop.w * 0.5 + body.radius;
    body.x =
      previousX <= prop.x
        ? Math.min(body.x, prop.x - clearance)
        : Math.max(body.x, prop.x + clearance);
  }
  if ((desiredX - body.x) * body.vx > 0) body.vx = 0;
}
