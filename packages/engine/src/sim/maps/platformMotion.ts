import type { PlatformState } from '../world.js';

export function movingPlatformPositionAt(
  platform: PlatformState,
  elapsedSec: number,
  out: { x: number; y: number },
): boolean {
  if (
    platform.state === 'broken' ||
    platform.kind !== 'moving' ||
    platform.moveFreq === undefined ||
    platform.moveFreq <= 0
  )
    return false;
  const phase = (platform.movePhase ?? 0) + elapsedSec * platform.moveFreq;
  const displacement = Math.sin(phase);
  out.x = platform.originX + (platform.moveAmpX ?? 0) * displacement;
  out.y = platform.originY + (platform.moveAmpY ?? 0) * displacement;
  return true;
}
