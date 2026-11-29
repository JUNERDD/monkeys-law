import type { GamePhase, PackedArena, PackedPlayer } from '@monkeys-law/shared';
import { detectTouchCapabilities } from '../../input/touchCapabilities.js';
import { getActiveInputMode } from '../../ui/mobile/touchHudMode.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CANVAS_INK, arenaAssets } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';
import { isCompactCameraViewport } from './arenaCameraFraming.js';
import { drawEdgePortraitFallback } from './edgePortraitDraw.js';
import { drawMagnifierPortrait } from './magnifierPortraitCache.js';
import {
  computeMagnifierLayoutBounds,
  drawCompactEdgeMarker,
  drawOffscreenLedgeAndHazardCues,
  resolveIndicatorScreenPos,
} from './offscreenMagnifierLayout.js';
import { canRenderStageMinimap } from './minimapLayout.js';

export interface OffscreenMagnifierOptions {
  readonly showMinimap?: boolean;
  readonly arena?: PackedArena | null;
  readonly touchSafeZones?: boolean;
  readonly localPlayerId?: string | null;
  readonly phase?: GamePhase;
}

/**
 * Resolves explicit magnifier options from the live graphics profile, viewport minimap gate, and
 * active touch state so `!showMinimap` PvE cues and bottom touch-corner avoidance stay accurate
 * across `1024x768` iPad landscape, `375x667` portrait, desktop `showMinimap: false`, and mobile.
 */
export function resolveOffscreenMagnifierOptions(
  profile: { readonly showMinimap: boolean },
  hasBeltPlane: boolean,
  arena?: PackedArena | null,
  localPlayerId?: string | null,
  camera?: Pick<ArenaCamera, 'width' | 'height'>,
  phase?: GamePhase,
): OffscreenMagnifierOptions {
  const inputMode = getActiveInputMode();
  const { isTouchPrimary } = detectTouchCapabilities();
  const touchSafeZones = inputMode === 'touch' || (isTouchPrimary && inputMode !== 'gamepad');
  const minimapFits = camera
    ? arena
      ? canRenderStageMinimap(camera, arena, phase)
      : camera.width >= 560 && camera.height >= 360
    : true;
  return {
    showMinimap: hasBeltPlane ? false : profile.showMinimap && minimapFits,
    touchSafeZones,
    ...(arena !== undefined ? { arena } : {}),
    ...(localPlayerId !== undefined ? { localPlayerId } : {}),
    ...(phase !== undefined ? { phase } : {}),
  };
}

const MAX_OFFSCREEN_PVE_MINION_CUES = 4;

interface MinionCueCandidate {
  readonly sx: number;
  readonly sy: number;
  readonly distSq: number;
  readonly isElite: boolean;
}

const scratchMinionCandidates: MinionCueCandidate[] = [];
const scratchPlacedEdgeYs: number[] = [];
const scratchPlacedEdgeSides: number[] = [];

function separateStackedEdgeMarkerY(
  x: number,
  y: number,
  bounds: ReturnType<typeof computeMagnifierLayoutBounds>,
  touchSafeZones: boolean,
): number {
  const side = x <= bounds.compactMinX + 6 ? -1 : x >= bounds.compactMaxX - 6 ? 1 : 0;
  if (side === 0) return y;
  const maxAllowedY =
    touchSafeZones && (x < bounds.touchLeftEdge || x > bounds.touchRightEdge)
      ? bounds.touchTopY
      : bounds.compactMaxY;
  const minGap = 28;
  let adjusted = Math.min(y, maxAllowedY);
  for (let pass = 0; pass < 3; pass++) {
    let shifted = false;
    for (let i = 0; i < scratchPlacedEdgeYs.length; i++) {
      if (scratchPlacedEdgeSides[i] !== side) continue;
      const otherY = scratchPlacedEdgeYs[i]!;
      const dy = adjusted - otherY;
      if (Math.abs(dy) < minGap) {
        const nextUp = otherY - minGap;
        const nextDown = otherY + minGap;
        if (nextUp >= bounds.compactMinY) adjusted = nextUp;
        else if (nextDown <= maxAllowedY) adjusted = nextDown;
        shifted = true;
      }
    }
    if (!shifted) break;
  }
  adjusted = Math.max(bounds.compactMinY, Math.min(maxAllowedY, adjusted));
  scratchPlacedEdgeYs.push(adjusted);
  scratchPlacedEdgeSides.push(side);
  return adjusted;
}

/**
 * Layer 7: Platform-Fighter Off-Screen Magnifying Indicator Bubbles for alive contenders,
 * bosses, minibosses, neutral couriers, and—when the minimap is hidden—off-screen PvE
 * enemies, recovery ledges, and hazards with touch-safe corner avoidance.
 */
export function drawOffScreenMagnifiers(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  players: readonly PackedPlayer[],
  nowMs: number,
  isPve = false,
  simplifyClip = false,
  hasBeltPlane = false,
  options?: OffscreenMagnifierOptions,
): void {
  const { width, height, activeCenterX, activeCenterY, camWorldX, camWorldY, activeScale } = camera;
  const compactViewport = isCompactCameraViewport(width, height);
  const touchSafeZones = options?.touchSafeZones ?? compactViewport;
  const arena = options?.arena ?? camera.lastArena;
  const localPlayerId = options?.localPlayerId ?? camera.lastLocalPlayerId;
  const minimapCanRender =
    !hasBeltPlane &&
    (arena ? canRenderStageMinimap(camera, arena, options?.phase) : width >= 560 && height >= 360);
  const minimapHidden =
    options?.showMinimap !== undefined
      ? !options.showMinimap || !minimapCanRender
      : !minimapCanRender || compactViewport;

  const bounds = computeMagnifierLayoutBounds(camera, touchSafeZones);
  const avoidPveTopLeft = isPve && !hasBeltPlane;

  scratchMinionCandidates.length = 0;

  try {
    for (const p of players) {
      if (p.lifecycle !== 'ALIVE') continue;
      const isMinorPveEnemy =
        p.team === 'enemies' && p.role !== 'boss' && p.role !== 'miniboss' && p.role !== 'courier';

      const zOff = hasBeltPlane && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
      const sx = activeCenterX + (p.x - camWorldX) * activeScale;
      const sy = activeCenterY + (p.y + zOff - camWorldY) * activeScale;

      if (
        sx >= bounds.safeLeft &&
        sx <= bounds.safeRight &&
        sy >= bounds.safeTop &&
        sy <= bounds.safeBottom
      ) {
        continue;
      }

      if (isMinorPveEnemy) {
        if (isPve && minimapHidden) {
          const dx = sx - activeCenterX;
          const dy = sy - activeCenterY;
          scratchMinionCandidates.push({
            sx,
            sy,
            distSq: dx * dx + dy * dy,
            isElite: p.role === 'elite',
          });
        }
        continue;
      }

      const pos = resolveIndicatorScreenPos(sx, sy, bounds, avoidPveTopLeft, touchSafeZones);
      const bx = pos.x;
      const by = pos.y;
      const angle = Math.atan2(sy - by, sx - bx);
      const isBossLike = p.role === 'boss' || p.role === 'miniboss';
      const r = isBossLike ? 27 : 24;

      ctx.save();
      ctx.translate(bx, by);

      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = isBossLike ? CANVAS_GOLD : p.color;
      ctx.strokeStyle = CANVAS_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(r + 13, 0);
      ctx.lineTo(r - 2, -8);
      ctx.lineTo(r - 2, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#111C15';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      const portrait = simplifyClip
        ? arenaAssets.getReadyPortrait(p.fighterId, p.enemyKind)
        : p.enemyKind
          ? arenaAssets.getBossPortrait(p.enemyKind)
          : arenaAssets.getFighterPortrait(p.fighterId);
      if (portrait && typeof ctx.drawImage === 'function') {
        if (simplifyClip) {
          // Transparent portrait corners stay inside the badge without a mask or another surface.
          const halfSize = (r - 1) * Math.SQRT1_2;
          ctx.drawImage(portrait, -halfSize, -halfSize, halfSize * 2, halfSize * 2);
        } else {
          drawMagnifierPortrait(ctx, portrait, r - 3, width);
        }
      } else {
        drawEdgePortraitFallback(ctx, p, r - 3);
      }

      const pulse = 0.7 + Math.sin(nowMs * 0.015) * 0.3;
      ctx.strokeStyle = isBossLike
        ? p.bossEnraged
          ? `rgba(239, 68, 68, ${pulse.toFixed(2)})`
          : CANVAS_GOLD
        : p.damagePct >= 100
          ? `rgba(239, 68, 68, ${pulse.toFixed(2)})`
          : p.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      const showHpPct =
        (p.team === 'enemies' || p.team === 'neutral') &&
        p.maxHp !== undefined &&
        p.maxHp > 0 &&
        p.hp !== undefined;
      const pillText = showHpPct
        ? `${Math.max(0, Math.round(((p.hp ?? 0) / (p.maxHp ?? 1)) * 100))}%`
        : `${Math.round(p.damagePct)}%`;
      ctx.font = CANVAS_FONT_BADGE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(17, 28, 21, 0.92)';
      ctx.beginPath();
      ctx.roundRect(-20, r - 6, 40, 16, 5);
      ctx.fill();
      ctx.fillStyle = showHpPct
        ? isBossLike
          ? '#FEF08A'
          : '#FDA4AF'
        : p.damagePct >= 120
          ? '#FF8C8C'
          : p.damagePct >= 60
            ? '#FDE047'
            : '#FFFFFF';
      ctx.fillText(pillText, 0, r + 2);

      ctx.restore();
    }

    // When minimap is hidden, indicate nearest off-screen PvE enemies and stage ledges/hazards.
    if (minimapHidden) {
      if (scratchMinionCandidates.length > 0) {
        scratchMinionCandidates.sort((a, b) => a.distSq - b.distSq);
        scratchPlacedEdgeYs.length = 0;
        scratchPlacedEdgeSides.length = 0;
        const count = Math.min(MAX_OFFSCREEN_PVE_MINION_CUES, scratchMinionCandidates.length);
        for (let i = 0; i < count; i++) {
          const item = scratchMinionCandidates[i]!;
          const pos = resolveIndicatorScreenPos(
            item.sx,
            item.sy,
            bounds,
            avoidPveTopLeft,
            touchSafeZones,
            true,
          );
          const by = separateStackedEdgeMarkerY(pos.x, pos.y, bounds, touchSafeZones);
          const angle = Math.atan2(item.sy - by, item.sx - pos.x);
          drawCompactEdgeMarker(
            ctx,
            pos.x,
            by,
            angle,
            item.isElite ? '#5B21B6' : '#7F1D1D',
            item.isElite ? '#EAB308' : '#EF4444',
            item.isElite ? '★' : '!',
          );
        }
      }

      if (arena) {
        drawOffscreenLedgeAndHazardCues(
          ctx,
          camera,
          arena,
          players,
          bounds,
          hasBeltPlane,
          touchSafeZones,
          localPlayerId,
        );
      }
    }
  } finally {
    scratchMinionCandidates.length = 0;
    scratchPlacedEdgeYs.length = 0;
    scratchPlacedEdgeSides.length = 0;
  }
}
