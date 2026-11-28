import type { PackedPlayer } from '@monkeys-law/shared';
import type { ChapterBossId } from './celArtStyle.js';
import { drawBespokeBossRig } from './celBossRigRegistry.js';

export { isChapterBossId } from './celArtStyle.js';
export type { ChapterBossId } from './celArtStyle.js';

/**
 * Legacy bridge for the 8 core chapter bosses — delegates directly to the new
 * Tier-3 bespoke multi-part cel-vector boss rigs (zero shared hero/brute template).
 */
export function drawChapterBossBody(
  ctx: CanvasRenderingContext2D,
  kind: ChapterBossId,
  r: number,
  p: PackedPlayer,
  time: number,
  forceDeadEyes = false,
): void {
  drawBespokeBossRig(ctx, p, kind, r, time, forceDeadEyes);
}
