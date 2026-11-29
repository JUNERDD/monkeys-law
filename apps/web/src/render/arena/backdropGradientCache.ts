import type { MapId } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import { createOffscreen2d, releaseOffscreenSurface } from './beltCanvasUtils.js';

interface Vignette {
  width: number;
  height: number;
  color: string;
  image: CanvasImageSource | null;
  fallback: CanvasGradient | null;
}

interface BackdropGradientCache {
  skyKey: string;
  skyGrad: CanvasGradient | null;
  backdrop?: Vignette;
  danger?: Vignette;
}

const backdropGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, BackdropGradientCache>();

function getGradCache(ctx: CanvasRenderingContext2D): BackdropGradientCache {
  let entry = backdropGradCacheByCtx.get(ctx);
  if (!entry) {
    entry = { skyKey: '', skyGrad: null };
    backdropGradCacheByCtx.set(ctx, entry);
  }
  return entry;
}

export function clearBackdropGradients(ctx: CanvasRenderingContext2D): void {
  const cache = backdropGradCacheByCtx.get(ctx);
  releaseOffscreenSurface(cache?.backdrop?.image ?? undefined);
  releaseOffscreenSurface(cache?.danger?.image ?? undefined);
  backdropGradCacheByCtx.delete(ctx);
}

export function getCachedSkyGradient(
  ctx: CanvasRenderingContext2D,
  height: number,
  mapId: MapId,
  theme: MapVisualTheme,
): CanvasGradient {
  const cache = getGradCache(ctx);
  const key = `${mapId}:${height}`;
  if (cache.skyGrad && cache.skyKey === key) {
    return cache.skyGrad;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, theme.skyStops[0]);
  grad.addColorStop(0.55, theme.skyStops[1]);
  grad.addColorStop(1, theme.skyStops[2]);
  cache.skyKey = key;
  cache.skyGrad = grad;
  return grad;
}

const DANGER_COLOR = 'rgb(212, 59, 24)';

export function drawCachedVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  edgeColor?: string,
): void {
  if (width <= 0 || height <= 0) return;
  const kind = edgeColor === undefined ? 'danger' : 'backdrop';
  const color = edgeColor ?? DANGER_COLOR;
  const cache = getGradCache(ctx);
  let entry = cache[kind];
  if (!entry || width !== entry.width || height !== entry.height || color !== entry.color) {
    releaseOffscreenSurface(entry?.image ?? undefined);
    // This smooth, screen-space mask has no sharp edges. Keep at most two small masks per arena.
    const scale = Math.min(1, 512 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const off =
      typeof ctx.drawImage === 'function'
        ? createOffscreen2d(w, h, { willReadFrequently: true })
        : null;
    const canBake =
      off &&
      typeof off.ctx.createRadialGradient === 'function' &&
      typeof off.ctx.fillRect === 'function';
    const paint = canBake ? off.ctx : ctx;
    const paintW = canBake ? w : width;
    const paintH = canBake ? h : height;
    const inner = Math.min(paintW, paintH) * (kind === 'danger' ? 0.44 : 0.34);
    const outer =
      kind === 'danger' ? Math.hypot(paintW, paintH) * 0.6 : Math.max(paintW, paintH) * 0.74;
    const x = paintW / 2;
    const y = paintH / 2;
    const grad = paint.createRadialGradient(x, y, inner, x, y, outer);
    grad.addColorStop(0, kind === 'danger' ? 'rgba(212, 59, 24, 0)' : 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, color);
    if (canBake) {
      paint.fillStyle = grad;
      paint.fillRect(0, 0, paintW, paintH);
    } else {
      releaseOffscreenSurface(off?.surface);
    }
    entry = {
      width,
      height,
      color,
      image: canBake ? off.surface : null,
      fallback: canBake ? null : grad,
    };
    cache[kind] = entry;
  }

  if (entry.image) {
    ctx.drawImage(entry.image, 0, 0, width, height);
  } else if (entry.fallback) {
    ctx.fillStyle = entry.fallback;
    ctx.fillRect(0, 0, width, height);
  }
}
