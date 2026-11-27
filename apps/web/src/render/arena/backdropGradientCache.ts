import type { MapId } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';

interface BackdropGradientCache {
  skyKey: string;
  skyGrad: CanvasGradient | null;
  vigKey: string;
  vigGrad: CanvasGradient | null;
  dangerKey: string;
  dangerGrad: CanvasGradient | null;
}

const backdropGradCacheByCtx = new WeakMap<CanvasRenderingContext2D, BackdropGradientCache>();

function getGradCache(ctx: CanvasRenderingContext2D): BackdropGradientCache {
  let entry = backdropGradCacheByCtx.get(ctx);
  if (!entry) {
    entry = {
      skyKey: '',
      skyGrad: null,
      vigKey: '',
      vigGrad: null,
      dangerKey: '',
      dangerGrad: null,
    };
    backdropGradCacheByCtx.set(ctx, entry);
  }
  return entry;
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

export function getCachedVignetteGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mapId: MapId,
  vignetteEdge: string,
): CanvasGradient {
  const cache = getGradCache(ctx);
  const key = `${mapId}:${width}x${height}`;
  if (cache.vigGrad && cache.vigKey === key) {
    return cache.vigGrad;
  }
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.74,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, vignetteEdge);
  cache.vigKey = key;
  cache.vigGrad = grad;
  return grad;
}

export function getCachedDangerGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): CanvasGradient {
  const cache = getGradCache(ctx);
  const key = `${width}x${height}`;
  if (cache.dangerGrad && cache.dangerKey === key) {
    return cache.dangerGrad;
  }
  const outerR = Math.hypot(width, height) * 0.6;
  const innerR = Math.min(width, height) * 0.44;
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    innerR,
    width * 0.5,
    height * 0.5,
    outerR,
  );
  grad.addColorStop(0, 'rgba(212, 59, 24, 0)');
  grad.addColorStop(1, 'rgba(212, 59, 24, 1)');
  cache.dangerKey = key;
  cache.dangerGrad = grad;
  return grad;
}
