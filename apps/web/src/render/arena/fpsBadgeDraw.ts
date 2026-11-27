import type { GraphicsQualityTier } from '../graphicsSettings.js';
import type { ArenaCamera } from './arenaCamera.js';

const FPS_BADGE_FONT = '700 11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

const TIER_LABEL: Record<GraphicsQualityTier, string> = {
  high: 'HIGH',
  medium: 'MED',
  low: 'LOW',
};

/**
 * Draws a lightweight, zero-DOM-mutation Canvas FPS & quality tier badge in the
 * top-left safe region when `profile.showFps` is enabled.
 */
export function drawCanvasFpsBadge(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  fps: number,
  tier: GraphicsQualityTier,
): void {
  const safeFps = Math.max(0, Math.round(fps));
  const label = `${safeFps} FPS · ${TIER_LABEL[tier]}`;
  const x = Math.max(12, camera.safeInsets.left + 12);
  const y = Math.max(12, camera.safeInsets.top + 8);
  const w = 104;
  const h = 22;

  const statusColor = safeFps >= 55 ? '#4ADE80' : safeFps >= 40 ? '#FACC15' : '#F87171';

  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 15, 0.82)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = statusColor;
  ctx.beginPath();
  ctx.arc(x + 11, y + h * 0.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = FPS_BADGE_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(label, x + 19, y + h * 0.5 + 0.5);
  ctx.restore();
}
