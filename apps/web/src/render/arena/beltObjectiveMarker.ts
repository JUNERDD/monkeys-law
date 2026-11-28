import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import type { WorldBounds } from './types.js';

/** An in-world road marking at the next encounter's actual approach point. */
export function drawBeltObjectiveMarker(
  ctx: CanvasRenderingContext2D,
  state: PackedPveState | undefined,
  local: PackedPlayer | null,
  viewport: WorldBounds,
): void {
  const focus = state?.objective;
  if (
    !state?.scrollBounds?.goArrow ||
    !local ||
    local.lifecycle !== 'ALIVE' ||
    focus?.focusX === undefined ||
    focus.focusY === undefined
  )
    return;
  const x = focus.focusX;
  const y = focus.focusY;
  if (isOutsideViewport(viewport, x, y, 36, 16)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(local.x > x ? -1 : 1, 1);
  ctx.fillStyle = '#E7BF77';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.25;
  ctx.lineJoin = 'round';
  ctx.globalAlpha *= 0.9;
  for (let i = 0; i < 2; i++) {
    const offset = i * 20 - 19;
    ctx.beginPath();
    ctx.moveTo(offset - 9, -8);
    ctx.lineTo(offset + 2, -8);
    ctx.lineTo(offset + 16, 0);
    ctx.lineTo(offset + 2, 8);
    ctx.lineTo(offset - 9, 8);
    ctx.lineTo(offset + 4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
