import { clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import { CANVAS_FONT_BADGE, CANVAS_INK } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';

export interface MagnifierLayoutBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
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
): { readonly x: number; readonly y: number } {
  const { minX, maxX, minY, maxY, topLeftAvoidX, topLeftAvoidY } = bounds;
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
  const r = 14;
  ctx.save();
  ctx.translate(bx, by);

  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = accentHex;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r + 9, 0);
  ctx.lineTo(r - 1, -6);
  ctx.lineTo(r - 1, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = fillHex;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFDF5';
  ctx.fillText(badgeLabel, 0, 0.5);
  ctx.restore();
}

/**
 * Draws off-screen recovery ledge and arena hazard (rising lava / ignited barrel / corrupted prop)
 * directional indicators when the minimap is hidden.
 */
export function drawOffscreenLedgeAndHazardCues(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  arena: PackedArena,
  players: readonly PackedPlayer[],
  bounds: MagnifierLayoutBounds,
  hasBeltPlane: boolean,
  touchSafeZones: boolean,
  localPlayerId: string | null,
): void {
  const { activeCenterX, activeCenterY, camWorldX, camWorldY, activeScale } = camera;

  // 1) Recovery ledge cue when off-stage or when no intact platform is currently on-screen.
  if (!hasBeltPlane && arena.platforms.length > 0) {
    let anyPlatformVisible = false;
    let stageMinX = Infinity;
    let stageMaxX = -Infinity;
    let bestLedgeSx = 0;
    let bestLedgeSy = 0;
    let bestDistSq = Infinity;

    const localPlayer =
      localPlayerId !== null
        ? (players.find((p) => p.id === localPlayerId && p.lifecycle === 'ALIVE') ?? null)
        : null;
    const refX = localPlayer ? localPlayer.x : camWorldX;
    const refY = localPlayer ? localPlayer.y : camWorldY;

    for (let i = 0; i < arena.platforms.length; i++) {
      const plat = arena.platforms[i]!;
      if (plat.state === 'broken') continue;
      const leftX = plat.x - plat.w * 0.5;
      const rightX = plat.x + plat.w * 0.5;
      if (leftX < stageMinX) stageMinX = leftX;
      if (rightX > stageMaxX) stageMaxX = rightX;

      const psx = activeCenterX + (plat.x - camWorldX) * activeScale;
      const psy = activeCenterY + (plat.y - camWorldY) * activeScale;
      const halfScreenW = plat.w * 0.5 * activeScale;
      if (
        psx + halfScreenW >= bounds.safeLeft &&
        psx - halfScreenW <= bounds.safeRight &&
        psy >= bounds.safeTop &&
        psy <= bounds.safeBottom
      ) {
        anyPlatformVisible = true;
      }

      const edgeX = refX < leftX ? leftX : refX > rightX ? rightX : plat.x;
      const edgeY = plat.y - plat.h * 0.5;
      const esx = activeCenterX + (edgeX - camWorldX) * activeScale;
      const esy = activeCenterY + (edgeY - camWorldY) * activeScale;
      if (
        esx < bounds.safeLeft ||
        esx > bounds.safeRight ||
        esy < bounds.safeTop ||
        esy > bounds.safeBottom
      ) {
        const dx = edgeX - refX;
        const dy = edgeY - refY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestLedgeSx = esx;
          bestLedgeSy = esy;
        }
      }
    }

    const localOffStage =
      localPlayer !== null &&
      Number.isFinite(stageMinX) &&
      (localPlayer.x < stageMinX - 80 || localPlayer.x > stageMaxX + 80);

    if (bestDistSq < Infinity && (!anyPlatformVisible || localOffStage)) {
      const pos = resolveIndicatorScreenPos(
        bestLedgeSx,
        bestLedgeSy,
        bounds,
        false,
        touchSafeZones,
      );
      const angle = Math.atan2(bestLedgeSy - pos.y, bestLedgeSx - pos.x);
      drawCompactEdgeMarker(ctx, pos.x, pos.y, angle, '#14532D', '#5EE08D', '▲');
    }
  }

  // 2) Rising lava hazard warning when lava sits off-screen below within danger range.
  if (arena.lavaY !== null) {
    const lavaSy = activeCenterY + (arena.lavaY - camWorldY) * activeScale;
    const lavaWorldDist = arena.lavaY - (camWorldY + (camera.height - activeCenterY) / activeScale);
    if (lavaSy > bounds.safeBottom && lavaWorldDist < 520) {
      const centerSx = camera.width * 0.5;
      const pos = resolveIndicatorScreenPos(centerSx, lavaSy, bounds, false, touchSafeZones);
      drawCompactEdgeMarker(ctx, pos.x, pos.y, Math.PI * 0.5, '#7F1D1D', '#FF6E4A', '!');
    }
  }

  // 3) Off-screen active hazard props (ignited blast barrels / corrupted hazard crystals), max 2.
  const props = arena.props;
  if (props && props.length > 0) {
    let drawn = 0;
    for (let i = 0; i < props.length && drawn < 2; i++) {
      const prop = props[i]!;
      const isHazardProp =
        prop.corrupted === true || (prop.kind === 'barrel' && prop.state === 'ignited');
      if (!isHazardProp) continue;
      const sx = activeCenterX + (prop.x - camWorldX) * activeScale;
      const sy = activeCenterY + (prop.y - camWorldY) * activeScale;
      if (
        sx >= bounds.safeLeft &&
        sx <= bounds.safeRight &&
        sy >= bounds.safeTop &&
        sy <= bounds.safeBottom
      ) {
        continue;
      }
      const pos = resolveIndicatorScreenPos(sx, sy, bounds, false, touchSafeZones);
      const angle = Math.atan2(sy - pos.y, sx - pos.x);
      const fill = prop.corrupted ? '#4C1D95' : '#7C2D12';
      const accent = prop.corrupted ? '#C084FC' : '#FB923C';
      drawCompactEdgeMarker(ctx, pos.x, pos.y, angle, fill, accent, '!');
      drawn += 1;
    }
  }
}
