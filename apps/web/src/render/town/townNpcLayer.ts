import type {
  PackedPlayer,
  TownCycleLayer,
  TownNpcScheduleDef,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { prefersReducedMotion } from '../attractMode.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import {
  drawWalkableTownNpcBarks,
  layoutNpcBarkBubble,
  resolveTownNpcPosition,
  selectTownNpcBark,
} from './townNpcBarks.js';
import { drawTownNpcRig } from './townNpcRigs.js';

export {
  drawTownNpcRig,
  drawWalkableTownNpcBarks,
  layoutNpcBarkBubble,
  resolveTownNpcPosition,
  selectTownNpcBark,
};

export interface DrawWalkableTownNpcsOptions {
  /**
   * When `true`, renders only the NPC character rigs and skips ambient bark bubbles so
   * the caller can invoke `drawWalkableTownNpcBarks(...)` on a higher pass (above the
   * local player's overhead chevron). Defaults to `false` for backward compatibility.
   */
  readonly skipBarks?: boolean;
}

interface VisibleNpcEntry {
  readonly schedule: TownNpcScheduleDef;
  readonly x: number;
  readonly wy: number;
  readonly facing: 1 | -1;
}

const scratchVisibleNpcs: VisibleNpcEntry[] = [];

/**
 * Draws all scheduled Guild NPCs & local town residents with depth sorting and patrol motion.
 * Pass `{ skipBarks: true }` when invoking `drawWalkableTownNpcBarks(...)` on a higher pass.
 */
export function drawWalkableTownNpcs(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  localPlayer: PackedPlayer | null,
  viewport: WorldBounds | undefined,
  nowMs: number,
  locale: 'en' | 'zh-CN',
  options?: DrawWalkableTownNpcsOptions,
): number {
  const time = nowMs * 0.001;
  const poseTime = prefersReducedMotion() ? 0 : time;
  scratchVisibleNpcs.length = 0;

  for (let i = 0; i < town.npcSchedules.length; i++) {
    const schedule = town.npcSchedules[i]!;
    const pos = resolveTownNpcPosition(schedule, time);
    const wy = town.groundY + pos.z;
    if (isOutsideViewport(viewport, pos.x, wy - 32, 120, 120)) continue;
    scratchVisibleNpcs.push({ schedule, x: pos.x, wy, facing: pos.facing });
  }

  // Depth-sort visible NPCs by ground Y so nearer residents naturally overlap farther ones
  for (let i = 1; i < scratchVisibleNpcs.length; i++) {
    const cur = scratchVisibleNpcs[i]!;
    let j = i - 1;
    while (j >= 0 && scratchVisibleNpcs[j]!.wy > cur.wy) {
      scratchVisibleNpcs[j + 1] = scratchVisibleNpcs[j]!;
      j -= 1;
    }
    scratchVisibleNpcs[j + 1] = cur;
  }

  for (let i = 0; i < scratchVisibleNpcs.length; i++) {
    const entry = scratchVisibleNpcs[i]!;
    drawTownNpcRig(ctx, entry.schedule.npcId, entry.x, entry.wy, entry.facing, poseTime);
  }
  const rendered = scratchVisibleNpcs.length;
  scratchVisibleNpcs.length = 0;

  if (!options?.skipBarks) {
    drawWalkableTownNpcBarks(ctx, town, cycleLayer, localPlayer, viewport, nowMs, locale);
  }
  return rendered;
}
