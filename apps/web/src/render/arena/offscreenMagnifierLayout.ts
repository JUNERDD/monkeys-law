import { clamp } from '@monkeys-law/shared';
import { CANVAS_FONT_BADGE, CANVAS_INK } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
export { drawOffscreenLedgeAndHazardCues } from './offscreenHazardCues.js';

export interface MagnifierLayoutBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly compactMinX: number;
  readonly compactMaxX: number;
  readonly compactMinY: number;
  readonly compactMaxY: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  readonly safeTop: number;
  readonly safeBottom: number;
  readonly topLeftAvoidX: number;
  readonly topLeftAvoidY: number;
  readonly touchLeftEdge: number;
  readonly touchRightEdge: number;
  readonly touchTopY: number;
}

const scratchPos = { x: 0, y: 0 };

/**
 * Computes screen clamping bounds, proportional top-left PvE HUD avoidance box (replacing
 * hardcoded `bx = 296`), and bottom-left/bottom-right touch control corner exclusion zones.
 */
export function computeMagnifierLayoutBounds(
  camera: ArenaCamera,
  touchSafeZones: boolean,
): MagnifierLayoutBounds {
  const { width, height, safeInsets } = camera;
  const padX = touchSafeZones ? Math.max(36, safeInsets.left + 26) : 44;
  const padRight = touchSafeZones ? Math.max(36, safeInsets.right + 26) : 44;
  const padTop = Math.max(touchSafeZones ? 54 : 66, safeInsets.top + (touchSafeZones ? 24 : 32));
  const padBottom = Math.max(
    touchSafeZones ? 44 : 96,
    safeInsets.bottom + (touchSafeZones ? 26 : 36),
  );

  const rawMinX = padX;
  const rawMaxX = width - padRight;
  const rawMinY = padTop;
  const rawMaxY = height - padBottom;
  const minX = rawMinX <= rawMaxX ? rawMinX : width * 0.5;
  const maxX = rawMinX <= rawMaxX ? rawMaxX : width * 0.5;
  const minY = rawMinY <= rawMaxY ? rawMinY : height * 0.5;
  const maxY = rawMinY <= rawMaxY ? rawMaxY : height * 0.5;

  // Compact threat '!' / '★' badges hug the outer viewport margin clear of right-edge chests/pillars
  const compactPadLeft = Math.max(20, safeInsets.left + 18);
  const compactPadRight = Math.max(20, safeInsets.right + 18);
  const compactMinX = compactPadLeft <= width - compactPadRight ? compactPadLeft : width * 0.5;
  const compactMaxX =
    compactPadLeft <= width - compactPadRight ? width - compactPadRight : width * 0.5;
  const compactMinY = minY;
  const compactMaxY = maxY;

  const rawSafeLeft = safeInsets.left + 8;
  const rawSafeRight = width - safeInsets.right - 8;
  const rawSafeTop = safeInsets.top + 8;
  const rawSafeBottom = height - safeInsets.bottom - 8;
  const safeLeft = Math.min(rawSafeLeft, rawSafeRight);
  const safeRight = Math.max(rawSafeLeft, rawSafeRight);
  const safeTop = Math.min(rawSafeTop, rawSafeBottom);
  const safeBottom = Math.max(rawSafeTop, rawSafeBottom);

  // Proportional top-left PvE HUD avoidance: equals 296x140 at 1280x720 and scales down cleanly on phones.
  const topLeftAvoidX = Math.min(296, Math.max(132, Math.round(width * 0.24)));
  const topLeftAvoidY = Math.min(140, Math.max(88, Math.round(height * 0.2)));

  // Bottom corner touch-control exclusion zones (virtual joystick bottom-left, 5-key arc bottom-right).
  const touchCornerW = Math.min(196, Math.max(96, Math.round(width * 0.26)));
  const touchCornerH = Math.min(168, Math.max(112, Math.round(height * 0.42)));
  const touchLeftEdge = Math.min(maxX, Math.max(minX, safeInsets.left + touchCornerW));
  const touchRightEdge = Math.max(minX, Math.min(maxX, width - safeInsets.right - touchCornerW));
  const touchTopY = Math.max(minY, height - Math.max(safeInsets.bottom, 12) - touchCornerH);

  return {
    minX,
    maxX,
    minY,
    maxY,
    compactMinX,
    compactMaxX,
    compactMinY,
    compactMaxY,
    safeLeft,
    safeRight,
    safeTop,
    safeBottom,
    topLeftAvoidX,
    topLeftAvoidY,
    touchLeftEdge,
    touchRightEdge,
    touchTopY,
  };
}

/**
 * Clamps an off-screen screen-space target `(sx, sy)` onto the edge rail while dodging
 * both the proportional top-left PvE card and mobile bottom-left/bottom-right touch control zones.
 */
export function resolveIndicatorScreenPos(
  sx: number,
  sy: number,
  bounds: MagnifierLayoutBounds,
  avoidPveTopLeft: boolean,
  touchSafeZones: boolean,
  compactEdge = false,
): { readonly x: number; readonly y: number } {
  const minX = compactEdge ? bounds.compactMinX : bounds.minX;
  const maxX = compactEdge ? bounds.compactMaxX : bounds.maxX;
  const minY = compactEdge ? bounds.compactMinY : bounds.minY;
  const maxY = compactEdge ? bounds.compactMaxY : bounds.maxY;
  const { topLeftAvoidX, topLeftAvoidY } = bounds;
  let bx = clamp(sx, minX, maxX);
  let by = clamp(sy, minY, maxY);

  if (avoidPveTopLeft && bx < topLeftAvoidX - 4 && by < topLeftAvoidY - 4) {
    const canPushRight = maxX >= topLeftAvoidX;
    const canPushDown = maxY >= topLeftAvoidY;
    if (sy <= minY && sx > minX && canPushRight) {
      bx = topLeftAvoidX;
    } else if (sx <= minX && sy > minY && canPushDown) {
      by = topLeftAvoidY;
    } else if (canPushDown && (!canPushRight || topLeftAvoidY - by <= topLeftAvoidX - bx)) {
      by = topLeftAvoidY;
    } else if (canPushRight) {
      bx = topLeftAvoidX;
    } else {
      by = Math.min(maxY, topLeftAvoidY);
    }
  }

  if (touchSafeZones && by > bounds.touchTopY) {
    if (bx < bounds.touchLeftEdge) {
      const canShiftInward =
        sy > maxY &&
        bounds.touchLeftEdge <= bounds.touchRightEdge &&
        bounds.touchLeftEdge - bx < by - bounds.touchTopY;
      if (canShiftInward) {
        bx = bounds.touchLeftEdge;
      } else {
        by = bounds.touchTopY;
      }
    } else if (bx > bounds.touchRightEdge) {
      const canShiftInward =
        sy > maxY &&
        bounds.touchLeftEdge <= bounds.touchRightEdge &&
        bx - bounds.touchRightEdge < by - bounds.touchTopY;
      if (canShiftInward) {
        bx = bounds.touchRightEdge;
      } else {
        by = bounds.touchTopY;
      }
    }
  }

  scratchPos.x = bx;
  scratchPos.y = by;
  return scratchPos;
}

export function drawCompactEdgeMarker(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  angle: number,
  fillHex: string,
  accentHex: string,
  badgeLabel: string,
): void {
  const r = 11.5;
  ctx.save();
  ctx.translate(bx, by);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Subtle dark contact shadow for readability over bright or dark backdrops
  ctx.fillStyle = 'rgba(24, 20, 18, 0.32)';
  ctx.beginPath();
  ctx.arc(0, 2, r + 1, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = accentHex;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(r + 7, 0);
  ctx.lineTo(r - 1.5, -5);
  ctx.lineTo(r - 1.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = fillHex;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 253, 245, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r - 2.4, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFDF5';
  ctx.fillText(badgeLabel, 0, 0.5);
  ctx.restore();
}
