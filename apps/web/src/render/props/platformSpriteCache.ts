import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { arenaAssets } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';

export interface CachedPlatformSprite {
  readonly surface: CanvasImageSource;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly rasterScale: number;
  lastUsedSeq: number;
}

export interface StaticPlatformCacheOptions {
  readonly maxScale?: number;
  readonly cacheVariant?: string;
  readonly allowAnimatedStyleTag?: boolean;
  readonly padBottom?: number;
}

export const MAX_STATIC_PLATFORM_CACHE = 48;
const MAX_OFFSCREEN_PIXEL_W = 2048;
const MAX_OFFSCREEN_PIXEL_H = 1024;
const staticPlatformCacheByCtx = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CachedPlatformSprite>
>();
const staticPlatformTileRevByCtx = new WeakMap<CanvasRenderingContext2D, number>();
let lastPlatformCacheRef: WeakRef<Map<string, CachedPlatformSprite>> | null = null;
let spriteCacheAccessSeq = 0;

function releaseSpriteSurface(sprite: CachedPlatformSprite): void {
  const surface = sprite.surface as { width?: number; height?: number } | null;
  if (!surface) return;
  try {
    if (typeof surface.width === 'number') {
      surface.width = 0;
    }
    if (typeof surface.height === 'number') {
      surface.height = 0;
    }
  } catch {
    // Ignore read-only surface implementations in test stubs
  }
}

function releaseAllEntries(cache: Map<string, CachedPlatformSprite>): void {
  for (const sprite of cache.values()) {
    releaseSpriteSurface(sprite);
  }
  cache.clear();
}

function evictLeastRecentlyUsed(cache: Map<string, CachedPlatformSprite>): void {
  let oldestKey: string | undefined;
  let oldestSprite: CachedPlatformSprite | undefined;
  let oldestSeq = Infinity;
  for (const [key, sprite] of cache.entries()) {
    if (sprite.lastUsedSeq < oldestSeq) {
      oldestSeq = sprite.lastUsedSeq;
      oldestKey = key;
      oldestSprite = sprite;
    }
  }
  if (oldestKey !== undefined) {
    if (oldestSprite) {
      releaseSpriteSurface(oldestSprite);
    }
    cache.delete(oldestKey);
  }
}

function getOrCreatePlatformCache(
  ctx: CanvasRenderingContext2D,
): Map<string, CachedPlatformSprite> {
  const currentTileRev = arenaAssets.getTileAssetRevision();
  let cache = staticPlatformCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map<string, CachedPlatformSprite>();
    staticPlatformCacheByCtx.set(ctx, cache);
    staticPlatformTileRevByCtx.set(ctx, currentTileRev);
  } else if (staticPlatformTileRevByCtx.get(ctx) !== currentTileRev) {
    releaseAllEntries(cache);
    staticPlatformTileRevByCtx.set(ctx, currentTileRev);
  }
  lastPlatformCacheRef = new WeakRef(cache);
  return cache;
}

export function clearStaticPlatformCache(ctx?: CanvasRenderingContext2D): void {
  if (ctx) {
    const cache = staticPlatformCacheByCtx.get(ctx);
    if (cache) {
      releaseAllEntries(cache);
    }
    staticPlatformCacheByCtx.delete(ctx);
    staticPlatformTileRevByCtx.delete(ctx);
    return;
  }
  const latest = lastPlatformCacheRef?.deref();
  if (latest) {
    releaseAllEntries(latest);
  }
  lastPlatformCacheRef = null;
}

export function getStaticPlatformCacheSize(ctx?: CanvasRenderingContext2D): number {
  const cache = ctx ? staticPlatformCacheByCtx.get(ctx) : lastPlatformCacheRef?.deref();
  return cache?.size ?? 0;
}

/**
 * Quantizes effective `dpr * activeScale` into crisp discrete raster buckets
 * (`1`, `1.35`, `1.5`, `2`, `3`), capped by `maxScale` and pixel budget so
 * offscreen sprites stay razor-sharp without thrashing or oversized 8MB surfaces.
 */
export function quantizePlatformRasterScale(
  rawScale: number,
  worldW: number,
  worldH: number,
  maxScale = 3,
): number {
  const safe = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
  let bucket = 1;
  if (safe > 2.35) {
    bucket = 3;
  } else if (safe > 1.65) {
    bucket = 2;
  } else if (safe > 1.38) {
    bucket = 1.5;
  } else if (safe > 1.15) {
    bucket = maxScale >= 1.5 ? 1.5 : 1.35;
  }
  const capScale = Number.isFinite(maxScale) && maxScale > 0 ? Math.min(3, maxScale) : 3;
  const maxByW = MAX_OFFSCREEN_PIXEL_W / Math.max(1, worldW);
  const maxByH = MAX_OFFSCREEN_PIXEL_H / Math.max(1, worldH);
  const maxSafeScale = Math.max(1, Math.min(capScale, maxByW, maxByH));
  if (bucket > maxSafeScale) {
    if (maxSafeScale >= 2) return 2;
    if (maxSafeScale >= 1.5) return 1.5;
    if (maxSafeScale >= 1.35) return 1.35;
    return 1;
  }
  return bucket;
}

function resolveContextScale(ctx: CanvasRenderingContext2D, pixelScale?: number): number {
  if (pixelScale !== undefined && Number.isFinite(pixelScale) && pixelScale > 0) {
    return pixelScale;
  }
  if (typeof ctx.getTransform === 'function') {
    const m = ctx.getTransform();
    const sx = Math.hypot(m.a, m.b);
    const sy = Math.hypot(m.c, m.d);
    const maxAxis = Math.max(sx, sy);
    if (Number.isFinite(maxAxis) && maxAxis > 0) {
      return maxAxis;
    }
  }
  return 1;
}

function createOffscreenSurface(
  width: number,
  height: number,
): { surface: CanvasImageSource; ctx: CanvasRenderingContext2D } | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(width, height);
      const ctx = surface.getContext('2d') as unknown as CanvasRenderingContext2D | null;
      if (ctx) {
        return { surface: surface as unknown as CanvasImageSource, ctx };
      }
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const ctx = surface.getContext('2d');
      if (ctx) {
        return { surface, ctx };
      }
    }
  } catch {
    // Graceful Node/Vitest fallback
  }
  return null;
}

function isCacheablePlatformKind(plat: PackedPlatform): boolean {
  if (plat.kind === 'solid' || plat.kind === 'passthrough') {
    return true;
  }
  if (plat.kind === 'breakable_floor' || plat.kind === 'breakable_wall') {
    const undamaged =
      plat.state === 'intact' &&
      (plat.hp === undefined || plat.maxHp === undefined || plat.hp >= plat.maxHp);
    return undamaged;
  }
  return false;
}

export function drawOrCacheStaticPlatformSprite(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  renderBody: (targetCtx: CanvasRenderingContext2D) => void,
  pixelScale?: number,
  options?: StaticPlatformCacheOptions,
): boolean {
  const allowIsland = options?.allowAnimatedStyleTag === true;
  const canCache =
    isCacheablePlatformKind(plat) &&
    (allowIsland || plat.styleTag !== 'island') &&
    plat.w <= 1600 &&
    plat.h <= 400 &&
    typeof ctx.drawImage === 'function';
  if (!canCache) {
    return false;
  }

  const padX = 24;
  const padTop = 20;
  const padBottom = options?.padBottom ?? (plat.kind === 'solid' ? 86 : 18);
  const cw = Math.ceil(plat.w + padX * 2);
  const ch = Math.ceil(plat.h + padTop + padBottom);
  const rasterScale = quantizePlatformRasterScale(
    resolveContextScale(ctx, pixelScale),
    cw,
    ch,
    options?.maxScale,
  );

  const cache = getOrCreatePlatformCache(ctx);
  const variant = options?.cacheVariant ?? '';
  const key = `${theme.id}:${plat.kind}:${material}:${plat.styleTag ?? ''}:${variant}:${Math.round(plat.w)}x${Math.round(plat.h)}@${rasterScale}`;
  let sprite = cache.get(key);
  if (sprite) {
    sprite.lastUsedSeq = ++spriteCacheAccessSeq;
  } else {
    const pixelW = Math.ceil(cw * rasterScale);
    const pixelH = Math.ceil(ch * rasterScale);
    const offscreen = createOffscreenSurface(pixelW, pixelH);
    if (!offscreen) {
      return false;
    }
    const ox = plat.w * 0.5 + padX;
    const oy = plat.h * 0.5 + padTop;
    if (rasterScale !== 1 && typeof offscreen.ctx.scale === 'function') {
      offscreen.ctx.scale(rasterScale, rasterScale);
    }
    offscreen.ctx.translate(ox, oy);
    renderBody(offscreen.ctx);
    sprite = {
      surface: offscreen.surface,
      offsetX: -ox,
      offsetY: -oy,
      width: cw,
      height: ch,
      rasterScale,
      lastUsedSeq: ++spriteCacheAccessSeq,
    };
    if (cache.size >= MAX_STATIC_PLATFORM_CACHE) {
      evictLeastRecentlyUsed(cache);
    }
    cache.set(key, sprite);
  }

  ctx.drawImage(sprite.surface, sprite.offsetX, sprite.offsetY, sprite.width, sprite.height);
  return true;
}
