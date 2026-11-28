import { clamp } from '@monkeys-law/shared';
import type { GamePhase, PackedArena } from '@monkeys-law/shared';

export interface MinimapViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface MinimapPlaqueLayout {
  readonly x0: number;
  readonly y0: number;
  readonly mapW: number;
  readonly mapH: number;
  readonly bzW: number;
  readonly bzH: number;
}

/**
 * Computes the tactical minimap plaque rect or returns `null` when the viewport is too narrow/short
 * (`< 560×360` or `y0 + mapH + 104 > height`) to render it cleanly.
 */
export function resolveStageMinimapLayout(
  camera: MinimapViewportSize,
  arena: PackedArena | null,
  phase?: GamePhase,
): MinimapPlaqueLayout | null {
  if (!arena || arena.platforms.length === 0 || camera.width < 560 || camera.height < 360) {
    return null;
  }
  const bz = arena.blastZone;
  const bzW = Math.max(200, bz.right - bz.left);
  const bzH = Math.max(200, bz.bottom - bz.top);
  const aspect = bzW / bzH;
  const sizeBonus = clamp((bzW - 4400) / 3200, 0, 1) * 32;
  const aspectBonus = clamp((aspect - 1.9) * 24, 0, 18);
  const mapW = clamp(
    Math.round(camera.width * 0.145 + sizeBonus + aspectBonus),
    156,
    Math.min(236, Math.round(camera.width * 0.24)),
  );
  const mapH = clamp(Math.round(mapW / Math.max(1.2, aspect)), 82, 126);
  const y0 = phase === 'LOBBY_WARMUP' || camera.width >= 1280 ? 60 : 106;
  if (y0 + mapH + 104 > camera.height) return null;
  return { x0: camera.width - mapW - 14, y0, mapW, mapH, bzW, bzH };
}

/** Shared viewport/geometry gate matching `drawStageMinimap` so fallback cues activate when minimap skips. */
export function canRenderStageMinimap(
  camera: MinimapViewportSize,
  arena: PackedArena | null,
  phase?: GamePhase,
): boolean {
  return resolveStageMinimapLayout(camera, arena, phase) !== null;
}
