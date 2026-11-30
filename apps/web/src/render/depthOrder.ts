interface DepthPoint {
  readonly y: number;
  readonly z?: number;
}

/** Stable ordering on the lane first, then height for occupants of the same lane. */
export function sortBackToFront<T extends DepthPoint>(items: T[]): void {
  for (let i = 1; i < items.length; i++) {
    const item = items[i]!;
    const z = Number.isFinite(item.z) ? item.z! : 0;
    let j = i - 1;
    while (j >= 0) {
      const other = items[j]!;
      const otherZ = Number.isFinite(other.z) ? other.z! : 0;
      if (otherZ < z || (otherZ === z && other.y <= item.y)) break;
      items[j + 1] = other;
      j--;
    }
    items[j + 1] = item;
  }
}

export function depthSortIfNeeded<T extends DepthPoint>(
  source: readonly T[],
  scratch: T[],
  hasBeltPlane: boolean,
): readonly T[] {
  if (!hasBeltPlane || source.length <= 1) return source;
  let hasZ = false;
  for (let i = 0; i < source.length; i++) {
    const z = source[i]!.z;
    if (typeof z === 'number' && z !== 0) {
      hasZ = true;
      break;
    }
  }
  if (!hasZ) return source;
  scratch.length = 0;
  for (let i = 0; i < source.length; i++) {
    scratch.push(source[i]!);
  }
  sortBackToFront(scratch);
  return scratch;
}
