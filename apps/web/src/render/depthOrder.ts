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
