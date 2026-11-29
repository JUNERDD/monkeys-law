import { CEL_INK } from '../arenaTheme.js';
import type { ResolvedGraphicsProfile } from './types.js';

export interface Offscreen2dSurface {
  readonly surface: CanvasImageSource;
  readonly ctx: CanvasRenderingContext2D;
}

export function quantizeBeltBakeScale(dpr: number, profile?: ResolvedGraphicsProfile): number {
  if (profile && profile.tier !== 'high') return 1;
  const maxScale = profile?.spriteCacheMaxScale ?? 2;
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const quantized = Math.ceil(safeDpr * 2) / 2;
  return Math.min(maxScale, Math.max(1.5, Math.min(2, quantized)));
}

export function createOffscreen2d(
  width: number,
  height: number,
  options?: CanvasRenderingContext2DSettings,
): Offscreen2dSurface | null {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(w, h);
      const ctx = surface.getContext('2d', options) as unknown as CanvasRenderingContext2D | null;
      if (ctx) return { surface: surface as unknown as CanvasImageSource, ctx };
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = w;
      surface.height = h;
      const ctx = surface.getContext('2d', options);
      if (ctx) return { surface, ctx };
    }
  } catch {
    // Graceful headless/Vitest fallback
  }
  return null;
}

export function releaseOffscreenSurface(surface: CanvasImageSource | undefined): void {
  if (!surface) return;
  const s = surface as { width?: number; height?: number } | null;
  try {
    if (s && typeof s.width === 'number') s.width = 0;
    if (s && typeof s.height === 'number') s.height = 0;
  } catch {
    // Ignore read-only surface stubs in tests
  }
}

export function hashUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function fillStrokeClosed(
  ctx: CanvasRenderingContext2D,
  fill: string,
  stroke?: string,
  lw = 2.6,
): void {
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/**
 * Draws crisp hand-inked diagonal shadow cross-hatching inside recessed corners or masonry facets.
 */
export function drawInkCrossHatch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  step = 8,
  alpha = 0.24,
): void {
  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let dx = -h; dx < w; dx += step) {
    const x0 = Math.max(x, x + dx);
    const y0 = y + Math.max(0, -dx);
    const len = Math.min(x + w - x0, y + h - y0);
    if (len > 3) {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + len, y0 + len);
    }
  }
  ctx.stroke();
  ctx.restore();
}
