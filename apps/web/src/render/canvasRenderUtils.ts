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
  readonly leadingTrimChars?: number;
  readonly lineGapChars?: number;
  readonly truncated?: boolean;
}

export interface WrappedBubbleOptions {
  readonly horizontalPad: number;
  readonly minBoxW: number;
  readonly maxBoxW: number;
}

export interface VisibleTypewriterLines {
  readonly line1: string;
  readonly line2: string | null;
}

/**
 * Truncates `rawText` with a trailing `…` when it exceeds `maxWidth` measured pixels under `font`,
 * guaranteeing the returned string fits strictly within `maxWidth` whenever `…` itself fits.
 */
export function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  font: string,
  rawText: string,
  maxWidth: number,
): string {
  const text = rawText.trim();
  if (text.length === 0 || maxWidth <= 0) return '';
  if (measureCachedTextWidth(ctx, font, text) <= maxWidth) return text;

  const ellipsisW = measureCachedTextWidth(ctx, font, '…');
  if (ellipsisW > maxWidth) return '…';

  let low = 0;
  let high = text.length - 1;
  let best = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const candidate = `${text.slice(0, mid).trimEnd()}…`;
    if (measureCachedTextWidth(ctx, font, candidate) <= maxWidth) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return `${text.slice(0, best).trimEnd()}…`;
}

/**
 * Maps a raw-text typewriter reveal count (`revealedChars`) accurately onto wrapped `line1`/`line2`,
 * accounting for leading trimmed whitespace, trimmed inter-line spaces, and ellipsized `line2`
 * so characters are never dropped, prematurely revealed, or overflowed past line bounds.
 */
export function sliceWrappedTypewriterText(
  line1: string,
  line2: string | null,
  revealedChars: number,
  fullText: string,
  leadingTrimChars?: number,
  lineGapChars?: number,
  truncated?: boolean,
): VisibleTypewriterLines {
  const safeReveal = Math.max(0, Math.floor(revealedChars));
  if (safeReveal >= fullText.length) {
    return { line1, line2 };
  }

  const leading =
    leadingTrimChars !== undefined
      ? Math.max(0, leadingTrimChars)
      : fullText.length - fullText.trimStart().length;
  const eff = Math.max(0, safeReveal - leading);
  const vis1 = line1.slice(0, Math.min(line1.length, eff));
  if (line2 === null) {
    return { line1: vis1, line2: null };
  }

  let gap = lineGapChars;
  if (gap === undefined) {
    const afterLine1 = leading + line1.length;
    gap = 0;
    while (afterLine1 + gap < fullText.length && /\s/.test(fullText[afterLine1 + gap]!)) {
      gap += 1;
    }
  }

  const line2Start = line1.length + Math.max(0, gap);
  if (eff <= line2Start) {
    return { line1: vis1, line2: null };
  }

  const line2Count = eff - line2Start;
  const isEllipsized =
    truncated === true ||
    (truncated === undefined && line2.endsWith('…') && !fullText.endsWith('…'));
  let vis2: string;
  if (isEllipsized && line2.endsWith('…')) {
    const bodyLen = Math.max(0, line2.length - 1);
    vis2 = line2Count <= bodyLen ? line2.slice(0, line2Count) : line2;
  } else {
    vis2 = line2.slice(0, Math.min(line2.length, line2Count));
  }
  return { line1: vis1, line2: vis2.length > 0 ? vis2 : null };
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
  const leadingTrimChars = rawText.length - rawText.trimStart().length;
  const text = rawText.trim();
  ctx.font = font;
  const maxBoxW = Math.max(options.minBoxW, Math.floor(options.maxBoxW));
  const maxContentW = Math.max(40, Math.floor(maxBoxW - options.horizontalPad));
  const fullW = measureCachedTextWidth(ctx, font, text);
  if (Math.ceil(fullW) <= maxContentW) {
    const boxW = Math.min(
      maxBoxW,
      Math.max(options.minBoxW, Math.ceil(fullW) + options.horizontalPad),
    );
    return {
      line1: text,
      line2: null,
      maxLineWidth: fullW,
      boxW,
      leadingTrimChars,
      lineGapChars: 0,
      truncated: false,
    };
  }

  let breakIdx = text.length;
  while (
    breakIdx > 1 &&
    Math.ceil(measureCachedTextWidth(ctx, font, text.slice(0, breakIdx).trimEnd())) > maxContentW
  ) {
    breakIdx -= 1;
  }
  const spaceIdx = text.lastIndexOf(' ', breakIdx);
  if (spaceIdx > 0 && spaceIdx >= Math.floor(breakIdx * 0.45)) {
    breakIdx = spaceIdx;
  }

  const line1 = text.slice(0, breakIdx).trimEnd();
  const restRaw = text.slice(breakIdx);
  const rest = restRaw.trimStart();
  const lineGapChars = breakIdx - line1.length + (restRaw.length - rest.length);
  const line2 = rest.length > 0 ? fitTextWithEllipsis(ctx, font, rest, maxContentW) : null;
  const truncated = line2 !== null && line2 !== rest;
  const w1 = measureCachedTextWidth(ctx, font, line1);
  const w2 = line2 ? measureCachedTextWidth(ctx, font, line2) : 0;
  const maxLineWidth = Math.max(w1, w2);
  const boxW = Math.min(
    maxBoxW,
    Math.max(options.minBoxW, Math.ceil(maxLineWidth) + options.horizontalPad),
  );
  return {
    line1,
    line2,
    maxLineWidth,
    boxW,
    leadingTrimChars,
    lineGapChars,
    truncated,
  };
}

export interface AabbRepulsionBuffers {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly top: Float32Array;
  readonly bottom: Float32Array;
}

export interface AabbRepulsionInput {
  readonly initX: number;
  readonly initY: number;
  readonly halfW: number;
  readonly topExt: number;
  readonly botExt: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly gap: number;
  readonly placed: number;
  readonly maxPlaced: number;
}

function findOverlappingAabb(
  buf: AabbRepulsionBuffers,
  cx: number,
  cy: number,
  halfW: number,
  topExt: number,
  botExt: number,
  placed: number,
): number {
  const l = cx - halfW;
  const r = cx + halfW;
  const t = cy - topExt;
  const bot = cy + botExt;
  for (let j = 0; j < placed; j++) {
    if (l < buf.right[j]! && r > buf.left[j]! && t < buf.bottom[j]! && bot > buf.top[j]!) {
      return j;
    }
  }
  return -1;
}

function clampFinite(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Zero-GC 2-direction AABB repulsion (upward when room exists, downward when blocked by top
 * bounds, lateral fallback when vertically saturated) clamped within `[minX..maxX] x [minY..maxY]`.
 */
export function resolveAabbRepulsion(
  buf: AabbRepulsionBuffers,
  req: AabbRepulsionInput,
  out: { x: number; y: number },
): void {
  const { halfW, topExt, botExt, minX, maxX, minY, maxY, gap, placed, maxPlaced } = req;
  const bx = clampFinite(req.initX, minX, maxX);
  const by = clampFinite(req.initY, minY, maxY);
  if (findOverlappingAabb(buf, bx, by, halfW, topExt, botExt, placed) < 0) {
    out.x = bx;
    out.y = by;
    return;
  }

  let upY = by;
  for (let iter = 0; iter < maxPlaced; iter++) {
    const hit = findOverlappingAabb(buf, bx, upY, halfW, topExt, botExt, placed);
    if (hit < 0) {
      out.x = bx;
      out.y = upY;
      return;
    }
    const nextY = buf.top[hit]! - gap - botExt;
    if (nextY < minY) break;
    upY = nextY;
  }

  let downY = by;
  for (let iter = 0; iter < maxPlaced; iter++) {
    const hit = findOverlappingAabb(buf, bx, downY, halfW, topExt, botExt, placed);
    if (hit < 0) {
      out.x = bx;
      out.y = downY;
      return;
    }
    const nextY = buf.bottom[hit]! + gap + topExt;
    if (nextY > maxY) break;
    downY = nextY;
  }

  const firstHit = findOverlappingAabb(buf, bx, by, halfW, topExt, botExt, placed);
  if (firstHit >= 0) {
    const rightX = buf.right[firstHit]! + gap + halfW;
    if (rightX <= maxX && findOverlappingAabb(buf, rightX, by, halfW, topExt, botExt, placed) < 0) {
      out.x = rightX;
      out.y = by;
      return;
    }
    const leftX = buf.left[firstHit]! - gap - halfW;
    if (leftX >= minX && findOverlappingAabb(buf, leftX, by, halfW, topExt, botExt, placed) < 0) {
      out.x = leftX;
      out.y = by;
      return;
    }
  }

  out.x = bx;
  out.y = clampFinite(downY, minY, maxY);
}
