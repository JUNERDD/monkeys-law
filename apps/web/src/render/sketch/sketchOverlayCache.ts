import {
  SKETCH_ATTACHMENT_LABELS,
  SKETCH_KINDS,
  SKETCH_KIND_LABELS,
  buildCanonicalSketchStrokes,
} from '@monkeys-law/shared';
import type { SketchAttachment, SketchKind, SketchPoint } from '@monkeys-law/shared';

export const BADGE_PILL_FONT = '900 12px "Fredoka", "Nunito", system-ui, sans-serif';
export const WHEEL_SELECTED_FONT = '900 11px "Fredoka", system-ui, sans-serif';
export const WHEEL_IDLE_FONT = '700 10px "Fredoka", system-ui, sans-serif';
export const INK_GUARD_DASH: readonly number[] = [10, 7];
export const DRAFT_BOUNDS_DASH: readonly number[] = [6, 5];
export const SOLID_LINE_DASH: readonly number[] = [];

export const WHEEL_RADIUS = 76;
const WHEEL_LABEL_RADIUS = WHEEL_RADIUS * 0.62;
const WHEEL_STEP = (Math.PI * 2) / SKETCH_KINDS.length;

export interface WheelSectorGeom {
  readonly startA: number;
  readonly endA: number;
  readonly edgeX: number;
  readonly edgeY: number;
  readonly labelX: number;
  readonly labelY: number;
}

export const WHEEL_SECTORS: readonly WheelSectorGeom[] = SKETCH_KINDS.map((_, i) => {
  const startA = i * WHEEL_STEP - Math.PI * 0.5 - WHEEL_STEP * 0.5;
  const endA = startA + WHEEL_STEP;
  const midA = (startA + endA) * 0.5;
  return {
    startA,
    endA,
    edgeX: Math.cos(startA) * WHEEL_RADIUS,
    edgeY: Math.sin(startA) * WHEEL_RADIUS,
    labelX: Math.cos(midA) * WHEEL_LABEL_RADIUS,
    labelY: Math.sin(midA) * WHEEL_LABEL_RADIUS,
  };
});

const MAX_TEXT_WIDTH_CACHE = 64;
const textWidthCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<string, number>>();
const wheelTintCache = new Map<string, string>();
const canonicalStrokeCache = new Map<
  SketchKind,
  Map<SketchAttachment, readonly (readonly SketchPoint[])[]>
>();

let cachedFreehandKind: SketchKind | null = null;
let cachedFreehandAtt: SketchAttachment | null = null;
let cachedFreehandCost = -1;
let cachedFreehandPeeled = false;
let cachedFreehandAfford = false;
let cachedFreehandLocale: 'en' | 'zh-CN' = 'en';
let cachedFreehandText = '';

let cachedWheelKind: SketchKind | null = null;
let cachedWheelAtt: SketchAttachment | null = null;
let cachedWheelCost = -1;
let cachedWheelLocale: 'en' | 'zh-CN' = 'en';
let cachedWheelText = '';

export function getWheelTintColor(color: string): string {
  let tint = wheelTintCache.get(color);
  if (tint === undefined) {
    tint = `${color}40`;
    if (wheelTintCache.size >= 32) {
      wheelTintCache.clear();
    }
    wheelTintCache.set(color, tint);
  }
  return tint;
}

export function getCachedCanonicalStrokes(
  kind: SketchKind,
  attachment: SketchAttachment,
): readonly (readonly SketchPoint[])[] {
  let byAtt = canonicalStrokeCache.get(kind);
  if (!byAtt) {
    byAtt = new Map();
    canonicalStrokeCache.set(kind, byAtt);
  }
  let strokes = byAtt.get(attachment);
  if (!strokes) {
    strokes = buildCanonicalSketchStrokes(kind, attachment);
    byAtt.set(attachment, strokes);
  }
  return strokes;
}

export function measureCachedTextWidth(ctx: CanvasRenderingContext2D, text: string): number {
  let cache = textWidthCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map();
    textWidthCacheByCtx.set(ctx, cache);
  }
  const key = `${ctx.font}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) {
    return hit;
  }
  const width = ctx.measureText(text).width;
  if (cache.size >= MAX_TEXT_WIDTH_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
  cache.set(key, width);
  return width;
}

export function getFreehandBadgeText(
  kind: SketchKind,
  attachment: SketchAttachment,
  chalkCost: number,
  peeledFromWall: boolean,
  canAfford: boolean,
  locale: 'en' | 'zh-CN',
): string {
  if (
    cachedFreehandKind === kind &&
    cachedFreehandAtt === attachment &&
    cachedFreehandCost === chalkCost &&
    cachedFreehandPeeled === peeledFromWall &&
    cachedFreehandAfford === canAfford &&
    cachedFreehandLocale === locale
  ) {
    return cachedFreehandText;
  }
  const kindLabel = SKETCH_KIND_LABELS[kind][locale];
  const attLabel =
    attachment !== 'none' ? ` · ${SKETCH_ATTACHMENT_LABELS[attachment][locale]}` : '';
  const wallTag = peeledFromWall ? ' -25%' : '';
  cachedFreehandKind = kind;
  cachedFreehandAtt = attachment;
  cachedFreehandCost = chalkCost;
  cachedFreehandPeeled = peeledFromWall;
  cachedFreehandAfford = canAfford;
  cachedFreehandLocale = locale;
  cachedFreehandText = canAfford
    ? `${kindLabel}${attLabel} · ${chalkCost}${wallTag}`
    : locale === 'zh-CN'
      ? `灵墨不足 (${chalkCost})`
      : `LOW INK (${chalkCost})`;
  return cachedFreehandText;
}

export function getWheelBadgeText(
  kind: SketchKind,
  attachment: SketchAttachment,
  chalkCost: number,
  locale: 'en' | 'zh-CN',
): string {
  if (
    cachedWheelKind === kind &&
    cachedWheelAtt === attachment &&
    cachedWheelCost === chalkCost &&
    cachedWheelLocale === locale
  ) {
    return cachedWheelText;
  }
  const att = attachment !== 'none' ? ` · ${SKETCH_ATTACHMENT_LABELS[attachment][locale]}` : '';
  cachedWheelKind = kind;
  cachedWheelAtt = attachment;
  cachedWheelCost = chalkCost;
  cachedWheelLocale = locale;
  cachedWheelText = `${SKETCH_KIND_LABELS[kind][locale]}${att} · ${chalkCost}`;
  return cachedWheelText;
}
