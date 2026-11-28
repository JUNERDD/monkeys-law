import type { GraphicsQualityTier } from '../graphicsSettings.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import type { ArenaCamera } from './arenaCamera.js';

const BADGE_FONT = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

const TIER_LABEL: Record<GraphicsQualityTier, string> = {
  high: 'HIGH',
  medium: 'MED',
  low: 'LOW',
};

function measureLabelWidth(ctx: CanvasRenderingContext2D, text: string): number {
  const measured = typeof ctx.measureText === 'function' ? ctx.measureText(text).width : 0;
  return Math.max(measured, text.length * 6.8);
}

export interface CanvasFpsBadgeRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const COMPACT_BADGE_WIDTH_PX = 960;
const COMPACT_BADGE_HEIGHT_PX = 500;

/**
 * Computes zero-collision coordinates for the canvas telemetry plaque across desktop & mobile:
 * - Desktop (>= 960x500): bottom-right (symmetric with BottomUtilityRail on bottom-left, lifted
 *   above LobbyDesktopBar when `safeInsets.bottom >= 120`), staying clear of WalkableTownTopBar,
 *   PveObjectiveHud, PvePartyHudCards, pvp-match-banner, and minimap.
 * - Mobile Lobby / Walkable Town (`safeInsets.top >= 96` or `safeInsets.bottom >= 54`): top-left
 *   cleanly below lobby-mobile-top-bar / WalkableTownTopBar.
 * - Mobile Combat / Cutscenes: bottom-center between VirtualJoystick and CombatActionPad, clear of
 *   TouchHudHeader, pve-objective-compact, and cutscene speaker tags.
 */
export function resolveCanvasFpsBadgeRect(
  camera: Pick<ArenaCamera, 'width' | 'height' | 'safeInsets'>,
  w: number,
  h = 24,
): CanvasFpsBadgeRect {
  const isCompact =
    camera.width < COMPACT_BADGE_WIDTH_PX || camera.height < COMPACT_BADGE_HEIGHT_PX;

  if (isCompact) {
    if (camera.safeInsets.top >= 96 || camera.safeInsets.bottom >= 54) {
      const x = Math.max(12, camera.safeInsets.left + 12);
      const y = Math.max(12, camera.safeInsets.top + 6);
      return { x, y, w, h };
    }
    const x = Math.max(12, Math.round((camera.width - w) * 0.5));
    const y = Math.max(12, camera.height - h - Math.max(6, camera.safeInsets.bottom));
    return { x, y, w, h };
  }

  const rightPad = Math.max(12, camera.safeInsets.right + 12);
  const bottomPad = camera.safeInsets.bottom >= 120 ? 78 : 10;
  const x = Math.max(12, camera.width - rightPad - w);
  const y = Math.max(12, camera.height - bottomPad - h);
  return { x, y, w, h };
}

/**
 * Draws a lightweight, zero-DOM-mutation hand-inked dark-lacquer & riveted-brass
 * telemetry plaque in a HUD-safe corner for FPS and/or Packet Loss Rate.
 */
export function drawCanvasFpsBadge(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  fps: number | null,
  tier: GraphicsQualityTier,
  packetLossPct: number | null = null,
  locale: 'en' | 'zh-CN' = 'en',
  isLiveLoss = packetLossPct !== null,
): void {
  if (fps === null && packetLossPct === null) return;

  const safeFps = fps !== null ? Math.max(0, Math.round(fps)) : null;
  const safeLoss = packetLossPct !== null ? Math.min(100, Math.max(0, packetLossPct)) : null;

  const fpsLabel = safeFps !== null ? `${safeFps} FPS · ${TIER_LABEL[tier]}` : null;
  const lossPrefix = locale === 'zh-CN' ? '丢包' : 'LOSS';
  const lossLabel = safeLoss !== null ? `${lossPrefix} ${safeLoss.toFixed(1)}%` : null;

  const h = 24;
  const padX = 10;
  const pipBlockW = 11;
  const dividerGap = 14;

  ctx.save();
  ctx.font = BADGE_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const fpsTextW = fpsLabel !== null ? measureLabelWidth(ctx, fpsLabel) : 0;
  const lossTextW = lossLabel !== null ? measureLabelWidth(ctx, lossLabel) : 0;
  const fpsSegW = fpsLabel !== null ? pipBlockW + fpsTextW : 0;
  const lossSegW = lossLabel !== null ? pipBlockW + lossTextW : 0;
  const hasBoth = fpsLabel !== null && lossLabel !== null;
  const w = Math.ceil(padX * 2 + fpsSegW + lossSegW + (hasBoth ? dividerGap : 0));
  const { x, y } = resolveCanvasFpsBadgeRect(camera, w, h);

  // Crisp cel-ink drop bevel shadow
  ctx.fillStyle = '#0c0e0c';
  ctx.beginPath();
  ctx.roundRect(x, y + 2, w, h, 7);
  ctx.fill();

  // Dark obsidian lacquer plaque with canonical warm-ink contour
  ctx.fillStyle = 'rgba(20, 24, 21, 0.92)';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.stroke();

  // Warm-brass inner trim highlight
  ctx.strokeStyle = 'rgba(212, 164, 74, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, 5.5);
  ctx.stroke();

  // Subtle riveted-brass corner pins
  ctx.fillStyle = 'rgba(212, 164, 74, 0.65)';
  const rivetInset = 4;
  ctx.beginPath();
  ctx.arc(x + rivetInset, y + rivetInset, 1, 0, Math.PI * 2);
  ctx.arc(x + w - rivetInset, y + rivetInset, 1, 0, Math.PI * 2);
  ctx.arc(x + rivetInset, y + h - rivetInset, 1, 0, Math.PI * 2);
  ctx.arc(x + w - rivetInset, y + h - rivetInset, 1, 0, Math.PI * 2);
  ctx.fill();

  const cy = y + h * 0.5;
  let cursorX = x + padX;

  if (fpsLabel !== null && safeFps !== null) {
    const fpsColor = safeFps >= 55 ? '#4ADE80' : safeFps >= 40 ? '#FACC15' : '#F87171';
    ctx.fillStyle = fpsColor;
    ctx.beginPath();
    ctx.arc(cursorX + 3, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(fpsLabel, cursorX + pipBlockW, cy + 0.5);
    cursorX += fpsSegW;
  }

  if (hasBoth) {
    const divX = cursorX + dividerGap * 0.5;
    ctx.strokeStyle = 'rgba(212, 164, 74, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(divX, y + 5.5);
    ctx.lineTo(divX, y + h - 5.5);
    ctx.stroke();
    cursorX += dividerGap;
  }

  if (lossLabel !== null && safeLoss !== null) {
    const lossColor = !isLiveLoss
      ? '#34D399'
      : safeLoss < 1
        ? '#4ADE80'
        : safeLoss < 5
          ? '#FACC15'
          : '#F87171';
    ctx.fillStyle = lossColor;
    ctx.beginPath();
    ctx.arc(cursorX + 3, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(lossLabel, cursorX + pipBlockW, cy + 0.5);
  }

  ctx.restore();
}
