import {
  getPlatformSurfaceYAtX,
  type PackedEntity,
  type PackedPlatform,
} from '@monkeys-law/shared';
import { isRangeSurface } from '../props/surfaceRange.js';

export const PYLON_FOOT_HEIGHT = 0.46;

/** A road supports the cast in its own depth lane. Individual decks are drawn at their map y. */
export function findPylonSupport(
  ent: PackedEntity,
  renderY: number,
  w: number,
  h: number,
  roadOffsetY?: number,
  platforms?: readonly PackedPlatform[],
): PackedPlatform | number | undefined {
  if (Math.abs(ent.rotation ?? 0) > 0.0005) return undefined;
  const foot = h * PYLON_FOOT_HEIGHT;
  const tolerance = Math.min(7, h * 0.12);
  const roadY = roadOffsetY === undefined ? undefined : ent.y + roadOffsetY;
  let nearest = Math.abs((roadOffsetY ?? Infinity) - foot);
  let support: PackedPlatform | number | undefined = nearest <= tolerance ? roadOffsetY : undefined;
  if (!platforms) return support;
  for (let i = 0; i < platforms.length; i++) {
    const platform = platforms[i]!;
    if (
      Math.abs(ent.x - platform.x) + w * 0.34 > platform.w * 0.5 ||
      !isRangeSurface(platform, roadY)
    )
      continue;
    const surface = getPlatformSurfaceYAtX(platform, ent.x);
    if (Math.abs(surface - (ent.y + foot)) > tolerance) continue;
    const distance = Math.abs(surface - (renderY + foot));
    if (distance <= tolerance && distance < nearest) {
      support = platform;
      nearest = distance;
    }
  }
  return support;
}
