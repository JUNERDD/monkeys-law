import {
  computeSurfaceBytes,
  registerVramSurface,
  touchVramSurface,
  unregisterVramSurface,
  zeroOffscreenSurface,
} from '../vramBudget.js';
import { createOffscreen2d } from './beltCanvasUtils.js';
import type { FloatTextStyleKind } from './particleSpawner.js';

type GradientKind = Exclude<FloatTextStyleKind, 'callout'>;
type TextSurface = HTMLCanvasElement | OffscreenCanvas;

const FONT = '900 25px "Impact", "Arial Narrow", "Bricolage Grotesque", system-ui, sans-serif';
const INK = '#141110';
const OUTLINE = 4.2;
const MAX_ENTRIES = 64;
const MAX_BYTES = 4 * 1024 * 1024;
const SOFTWARE_2D = { willReadFrequently: true } as const;
const STOPS = {
  damage: [
    [0, '#FFE14D'],
    [0.42, '#FF8C1A'],
    [1, '#E52222'],
  ],
  gold: [
    [0, '#FFF8B8'],
    [0.5, '#FFE14D'],
    [1, '#D97706'],
  ],
  heal: [
    [0, '#BBF7D0'],
    [1, '#16A34A'],
  ],
} as const;

interface TextSprite {
  readonly surface: TextSurface;
  readonly id: string;
  readonly text: string;
  readonly kind: GradientKind;
  readonly fontRevision: number;
  readonly scale: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  used: number;
}

interface TextCache {
  readonly entries: Map<string, TextSprite>;
  bytes: number;
  clock: number;
}

const caches = new WeakMap<CanvasRenderingContext2D, TextCache>();
const fallbackGradients = new WeakMap<
  CanvasRenderingContext2D,
  Partial<Record<GradientKind, CanvasGradient>>
>();
let fontRevision = 0;
if (typeof document !== 'undefined') {
  document.fonts?.addEventListener('loadingdone', () => {
    fontRevision += 1;
  });
}

function makeGradient(ctx: CanvasRenderingContext2D, kind: GradientKind): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, -13, 0, 12);
  for (const [offset, color] of STOPS[kind]) gradient.addColorStop(offset, color);
  return gradient;
}

function setTextLayout(ctx: CanvasRenderingContext2D): void {
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

function bake(text: string, kind: GradientKind, scale: number): TextSprite | null {
  const off = createOffscreen2d(1, 1, SOFTWARE_2D);
  if (!off) return null;
  const { surface, ctx } = off;
  if (
    !('getContext' in surface) ||
    typeof ctx.measureText !== 'function' ||
    typeof ctx.setTransform !== 'function' ||
    typeof ctx.strokeText !== 'function' ||
    typeof ctx.fillText !== 'function' ||
    typeof ctx.createLinearGradient !== 'function'
  )
    return null;
  setTextLayout(ctx);
  const metrics = ctx.measureText(text);
  // Round joins extend half the stroke width. Leave an extra pixel for filtering at cell edges.
  const pad = Math.ceil(OUTLINE / 2) + 1;
  const left = Math.floor(-metrics.actualBoundingBoxLeft) - pad;
  const top = Math.floor(-metrics.actualBoundingBoxAscent) - pad;
  const width = Math.ceil(metrics.actualBoundingBoxRight) + pad - left;
  const height = Math.ceil(metrics.actualBoundingBoxDescent) + pad - top;
  const pixelsWide = width * scale;
  const pixelsHigh = height * scale * 2;
  if (!(pixelsWide > 0 && pixelsHigh > 0 && pixelsWide * pixelsHigh * 4 <= MAX_BYTES)) return null;

  surface.width = pixelsWide;
  surface.height = pixelsHigh;
  setTextLayout(ctx);
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = OUTLINE;
  ctx.strokeText(text, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, -left * scale, (height - top) * scale);
  ctx.fillStyle = makeGradient(ctx, kind);
  ctx.fillText(text, 0, 0);
  return {
    surface,
    id: 'float-text:' + text,
    text,
    kind,
    fontRevision,
    scale,
    left,
    top,
    width,
    height,
    bytes: computeSurfaceBytes(pixelsWide, pixelsHigh),
    used: 0,
  };
}

function discard(ctx: CanvasRenderingContext2D, cache: TextCache, sprite: TextSprite): void {
  unregisterVramSurface(ctx, sprite.id);
  zeroOffscreenSurface(sprite.surface);
  cache.entries.delete(sprite.text);
  cache.bytes -= sprite.bytes;
}

export function clearGradientFloatTextCache(ctx: CanvasRenderingContext2D): void {
  const cache = caches.get(ctx);
  if (cache) {
    for (const sprite of cache.entries.values()) discard(ctx, cache, sprite);
    caches.delete(ctx);
  }
  fallbackGradients.delete(ctx);
}

function getSprite(
  ctx: CanvasRenderingContext2D,
  text: string,
  kind: GradientKind,
): TextSprite | null {
  // The camera fits at least 540 world units on the short side. Allow for its maximum zoom
  // and impulse (1.59), as well as the numeral's 1.24 pop and 1.08 vertical stretch.
  const shortSide = ctx.canvas ? Math.min(ctx.canvas.width, ctx.canvas.height) : 0;
  const scale = Math.max(2, Math.ceil(shortSide / 250));
  let cache = caches.get(ctx);
  const existing = cache?.entries.get(text);
  if (
    cache &&
    existing &&
    existing.kind === kind &&
    existing.scale === scale &&
    existing.fontRevision === fontRevision
  ) {
    existing.used = ++cache.clock;
    touchVramSurface(ctx, existing.id);
    return existing;
  }
  const sprite = bake(text, kind, scale);
  if (!sprite) return null;
  if (!cache) {
    cache = { entries: new Map(), bytes: 0, clock: 0 };
    caches.set(ctx, cache);
  }
  if (existing) discard(ctx, cache, existing);
  while (cache.entries.size >= MAX_ENTRIES || cache.bytes + sprite.bytes > MAX_BYTES) {
    let oldest: TextSprite | undefined;
    for (const entry of cache.entries.values()) {
      if (!oldest || entry.used < oldest.used) oldest = entry;
    }
    if (!oldest) break;
    discard(ctx, cache, oldest);
  }
  cache.entries.set(text, sprite);
  cache.bytes += sprite.bytes;
  sprite.used = ++cache.clock;
  registerVramSurface(ctx, {
    id: sprite.id,
    surface: sprite.surface,
    bytes: sprite.bytes,
    onEvict: () => {
      cache.entries.delete(text);
      cache.bytes -= sprite.bytes;
    },
  });
  return sprite;
}

export function drawGradientFloatText(
  ctx: CanvasRenderingContext2D,
  text: string,
  kind: GradientKind,
): void {
  const sprite = typeof ctx.drawImage === 'function' ? getSprite(ctx, text, kind) : null;
  if (sprite) {
    // Keep the three source-over operations independent: their overlapping ink also fades.
    const { surface, left, top, width, height } = sprite;
    const w = surface.width;
    const h = surface.height / 2;
    ctx.drawImage(surface, 0, 0, w, h, left + 1.5, top + 2, width, height);
    ctx.drawImage(surface, 0, 0, w, h, left, top, width, height);
    ctx.drawImage(surface, 0, h, w, h, left, top, width, height);
    return;
  }
  let gradients = fallbackGradients.get(ctx);
  if (!gradients) {
    gradients = {};
    fallbackGradients.set(ctx, gradients);
  }
  ctx.font = FONT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = OUTLINE;
  ctx.strokeText(text, 1.5, 2);
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = gradients[kind] ??= makeGradient(ctx, kind);
  ctx.fillText(text, 0, 0);
}
