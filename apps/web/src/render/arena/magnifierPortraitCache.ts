import type { RenderImageSource } from '../arenaAssets.js';
import { createOffscreen2d, releaseOffscreenSurface } from './beltCanvasUtils.js';

interface MagnifierPortrait {
  readonly source: RenderImageSource;
  readonly radius: number;
  readonly pixels: number;
  readonly surface: CanvasImageSource;
}

const portraitsByArena = new WeakMap<CanvasRenderingContext2D, MagnifierPortrait[]>();
const MAX_PORTRAITS = 16;
const MAX_PORTRAIT_PIXELS = 128;

function getPortraitSurface(
  ctx: CanvasRenderingContext2D,
  source: RenderImageSource,
  radius: number,
  viewportWidth: number,
): CanvasImageSource | null {
  const backingWidth = ctx.canvas?.width || viewportWidth;
  const pixels = Math.round((radius * 2 * backingWidth) / viewportWidth);
  if (!(pixels > 0 && pixels <= MAX_PORTRAIT_PIXELS)) return null;

  let entries = portraitsByArena.get(ctx);
  if (entries) {
    for (const entry of entries) {
      if (entry.source === source && entry.radius === radius && entry.pixels === pixels) {
        return entry.surface;
      }
    }
  }

  // Keep the circular image clip on a CPU surface. The scene samples a regular RGBA image.
  const target = createOffscreen2d(pixels, pixels, { willReadFrequently: true });
  if (!target) return null;
  const paint = target.ctx;
  try {
    paint.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    paint.imageSmoothingQuality = ctx.imageSmoothingQuality;
    paint.beginPath();
    paint.arc(pixels / 2, pixels / 2, pixels / 2, 0, Math.PI * 2);
    paint.clip();
    paint.drawImage(source, 0, 0, pixels, pixels);
  } catch {
    releaseOffscreenSurface(target.surface);
    return null;
  }

  if (!entries) {
    entries = [];
    portraitsByArena.set(ctx, entries);
  }
  if (entries.length === MAX_PORTRAITS) releaseOffscreenSurface(entries.shift()?.surface);
  entries.push({ source, radius, pixels, surface: target.surface });
  return target.surface;
}

export function drawMagnifierPortrait(
  ctx: CanvasRenderingContext2D,
  source: RenderImageSource,
  radius: number,
  viewportWidth: number,
): void {
  const surface = getPortraitSurface(ctx, source, radius, viewportWidth);
  if (surface) {
    ctx.drawImage(surface, -radius, -radius, radius * 2, radius * 2);
    return;
  }
  ctx.save();
  try {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(source, -radius, -radius, radius * 2, radius * 2);
  } finally {
    ctx.restore();
  }
}

export function clearMagnifierPortraitCache(ctx: CanvasRenderingContext2D): void {
  const entries = portraitsByArena.get(ctx);
  if (!entries) return;
  for (const { surface } of entries) releaseOffscreenSurface(surface);
  portraitsByArena.delete(ctx);
}
