import type { PackedPlayer } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';

/**
 * Adds a restrained cel-shaded rim highlight over procedural vector puppets so characters pop
 * crisply against warm stone ramparts, lava, or dark crypts without neon halos.
 */
export function drawVectorCelRimAccent(
  ctx: CanvasRenderingContext2D,
  r: number,
  theme?: MapVisualTheme,
): void {
  if (!theme) return;
  ctx.save();
  ctx.globalAlpha *= 0.18;
  ctx.strokeStyle = theme.solidLedgeGlow;
  ctx.lineWidth = Math.max(1.5, r * 0.065);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -r * 0.16, r * 0.68, -Math.PI * 0.72, -Math.PI * 0.22);
  ctx.stroke();
  ctx.restore();
}

function getActorDepthKey(p: PackedPlayer): number {
  const z = (p as unknown as { readonly z?: number }).z;
  return (typeof z === 'number' && Number.isFinite(z) ? z * 1000 : 0) + p.y;
}

/**
 * Zero-allocation in-place insertion sort by 2.5D `(z, y)` depth so belt-scroller lanes
 * sort cleanly back-to-front while keeping O(N) performance on small rosters.
 */
export function sortMascotBucketByDepth(bucket: PackedPlayer[]): void {
  for (let i = 1; i < bucket.length; i++) {
    const cur = bucket[i]!;
    const curKey = getActorDepthKey(cur);
    let j = i - 1;
    while (j >= 0 && getActorDepthKey(bucket[j]!) > curKey) {
      bucket[j + 1] = bucket[j]!;
      j -= 1;
    }
    bucket[j + 1] = cur;
  }
}
