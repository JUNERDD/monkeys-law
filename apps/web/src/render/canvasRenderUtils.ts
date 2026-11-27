import type { WorldBounds } from './arena/types.js';

const MAX_TEXT_WIDTH_CACHE = 256;
const textWidthCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<string, number>>();

export function isOutsideViewport(
  viewport: WorldBounds | undefined,
  x: number,
  y: number,
  halfW: number,
  halfH = halfW,
): boolean {
  if (!viewport) {
    return false;
  }
  return (
    x + halfW < viewport.left ||
    x - halfW > viewport.right ||
    y + halfH < viewport.top ||
    y - halfH > viewport.bottom
  );
}

export function measureCachedTextWidth(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string,
): number {
  let cache = textWidthCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map<string, number>();
    textWidthCacheByCtx.set(ctx, cache);
  }
  const key = `${font}\0${text}`;
  const cached = cache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  ctx.font = font;
  const width = ctx.measureText(text).width;
  if (cache.size >= MAX_TEXT_WIDTH_CACHE) {
    const oldestKey = cache.keys().next().value as string | undefined;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, width);
  return width;
}
