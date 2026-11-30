import type { PackedProp } from '../maps/types.js';

export type BeltPillarProp = Pick<PackedProp, 'id' | 'kind' | 'x' | 'y' | 'z' | 'w' | 'h' | 'hp'>;
type FighterFootprint = {
  readonly x: number;
  readonly y: number;
  readonly z?: number | undefined;
  readonly radius: number;
};

const PILLAR_TOP_HALF_DEPTH = 10;
const CONTACT_TOLERANCE = 1;

/** The small cap is a stable landing surface through a stationary tick. */
export function findBeltPillarSupport<Prop extends BeltPillarProp>(
  fighter: FighterFootprint,
  previousY: number,
  props: readonly Prop[],
): Prop | undefined {
  let support: Prop | undefined;
  let highestTop = Infinity;
  for (const prop of props) {
    if (
      prop.kind !== 'pillar' ||
      prop.hp <= 0 ||
      Math.abs((fighter.z ?? 0) - (prop.z ?? 0)) > PILLAR_TOP_HALF_DEPTH ||
      Math.abs(fighter.x - prop.x) > prop.w * 0.5 + fighter.radius * 0.35
    )
      continue;
    const top = prop.y - prop.h * 0.5;
    if (
      top < highestTop &&
      previousY + fighter.radius <= top + CONTACT_TOLERANCE &&
      fighter.y + fighter.radius >= top - CONTACT_TOLERANCE
    ) {
      support = prop;
      highestTop = top;
    }
  }
  return support;
}
