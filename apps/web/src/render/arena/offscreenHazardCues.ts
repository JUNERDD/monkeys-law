import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import type { ArenaCamera } from './arenaCamera.js';
import {
  drawCompactEdgeMarker,
  resolveIndicatorScreenPos,
  type MagnifierLayoutBounds,
} from './offscreenMagnifierLayout.js';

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
        true,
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
      const pos = resolveIndicatorScreenPos(centerSx, lavaSy, bounds, false, touchSafeZones, true);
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
      const pos = resolveIndicatorScreenPos(sx, sy, bounds, false, touchSafeZones, true);
      const angle = Math.atan2(sy - pos.y, sx - pos.x);
      const fill = prop.corrupted ? '#4C1D95' : '#7C2D12';
      const accent = prop.corrupted ? '#C084FC' : '#FB923C';
      drawCompactEdgeMarker(ctx, pos.x, pos.y, angle, fill, accent, '!');
      drawn += 1;
    }
  }
}
