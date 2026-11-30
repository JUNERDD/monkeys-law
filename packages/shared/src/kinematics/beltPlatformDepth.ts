import type { PackedPlatform } from '../maps/types.js';

/** Half the walkable depth of the elevated deck centered on the middle lane. */
export function getBeltPlatformHalfDepth(platform: Pick<PackedPlatform, 'styleTag'>): number {
  return platform.styleTag === 'catwalk' ? 28 : Infinity;
}

export function isWithinBeltPlatformDepth(
  platform: Pick<PackedPlatform, 'styleTag'>,
  depth: number | undefined,
): boolean {
  return depth === undefined || Math.abs(depth) <= getBeltPlatformHalfDepth(platform);
}
