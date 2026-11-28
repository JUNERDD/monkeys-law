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

export interface WrappedBubbleLayout {
  readonly line1: string;
  readonly line2: string | null;
  readonly maxLineWidth: number;
  readonly boxW: number;
}

export interface WrappedBubbleOptions {
  readonly horizontalPad: number;
  readonly minBoxW: number;
  readonly maxBoxW: number;
}

function fitLineWithEllipsis(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string,
  maxWidth: number,
): string {
  if (measureCachedTextWidth(ctx, font, text) <= maxWidth) return text;
  let end = text.length;
  while (
    end > 1 &&
    measureCachedTextWidth(ctx, font, `${text.slice(0, end - 1).trimEnd()}…`) > maxWidth
  ) {
    end -= 1;
  }
  return `${text.slice(0, Math.max(1, end - 1)).trimEnd()}…`;
}

/**
 * Sets `ctx.font = font`, wraps `rawText` into 1–2 lines that fit strictly within
 * `maxBoxW - horizontalPad` measured pixels, and guarantees `boxW >= maxLineWidth + horizontalPad`.
 */
export function layoutWrappedBubbleText(
  ctx: CanvasRenderingContext2D,
  font: string,
  rawText: string,
  options: WrappedBubbleOptions,
): WrappedBubbleLayout {
  const text = rawText.trim();
  ctx.font = font;
  const maxBoxW = Math.max(options.minBoxW, options.maxBoxW);
  const maxContentW = Math.max(40, maxBoxW - options.horizontalPad);
  const fullW = measureCachedTextWidth(ctx, font, text);
  if (fullW <= maxContentW) {
    const boxW = Math.min(
      maxBoxW,
      Math.max(options.minBoxW, Math.ceil(fullW) + options.horizontalPad),
    );
    return { line1: text, line2: null, maxLineWidth: fullW, boxW };
  }

  let breakIdx = text.length;
  while (
    breakIdx > 1 &&
    measureCachedTextWidth(ctx, font, text.slice(0, breakIdx).trimEnd()) > maxContentW
  ) {
    breakIdx -= 1;
  }
  const spaceIdx = text.lastIndexOf(' ', breakIdx);
  if (spaceIdx > 0 && spaceIdx >= Math.floor(breakIdx * 0.45)) {
    breakIdx = spaceIdx;
  }

  const line1 = text.slice(0, breakIdx).trimEnd();
  const rest = text.slice(breakIdx).trimStart();
  const line2 = rest.length > 0 ? fitLineWithEllipsis(ctx, font, rest, maxContentW) : null;
  const w1 = measureCachedTextWidth(ctx, font, line1);
  const w2 = line2 ? measureCachedTextWidth(ctx, font, line2) : 0;
  const maxLineWidth = Math.max(w1, w2);
  const boxW = Math.min(
    maxBoxW,
    Math.max(options.minBoxW, Math.ceil(maxLineWidth) + options.horizontalPad),
  );
  return { line1, line2, maxLineWidth, boxW };
}
