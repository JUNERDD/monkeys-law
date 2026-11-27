/**
 * Shared OffscreenCanvas HiDPI sprite cache utilities for cel-vector entities
 * (platforms, weapons, PvE loot, destructible props).
 * Provides WeakMap-per-context isolation, LRU eviction with explicit VRAM release
 * (`width = height = 0`), quantized HiDPI scale buckets, and an aggregate registry
 * so renderer dispose/tier changes can flush all entity caches in one call.
 */

export interface CachedCelSprite {
  readonly surface: CanvasImageSource;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly rasterScale: number;
  lastUsedSeq: number;
}

export interface OffscreenSurface2D {
  readonly surface: CanvasImageSource;
  readonly ctx: CanvasRenderingContext2D;
}

export interface CelSpriteBakeSpec {
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly rasterScale: number;
  readonly requireFullCanvas2d?: boolean;
}

export const DEFAULT_MAX_OFFSCREEN_PIXEL_W = 2048;
export const DEFAULT_MAX_OFFSCREEN_PIXEL_H = 1024;

type SpriteCacheClearFn = (ctx?: CanvasRenderingContext2D) => void;

const registeredCacheClearers = new Set<SpriteCacheClearFn>();
let globalSpriteCacheAccessSeq = 0;

export function nextCelSpriteAccessSeq(): number {
  globalSpriteCacheAccessSeq += 1;
  return globalSpriteCacheAccessSeq;
}

export function registerEntitySpriteCache(clearFn: SpriteCacheClearFn): void {
  registeredCacheClearers.add(clearFn);
}

/**
 * Releases VRAM (`width = height = 0`) for every registered cel-vector entity sprite cache
 * (static platforms, dynamic platforms, weapons, PvE loot, destructible props).
 */
export function clearAllEntitySpriteCaches(ctx?: CanvasRenderingContext2D): void {
  for (const clearFn of registeredCacheClearers) {
    clearFn(ctx);
  }
}

export function releaseCelSpriteSurface(sprite: CachedCelSprite): void {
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

export function resolveCelContextScale(ctx: CanvasRenderingContext2D, pixelScale?: number): number {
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

/**
 * Quantizes effective HiDPI scale into discrete crisp buckets (`1`, `1.5`, `2`)
 * clamped by `maxScale` and maximum surface pixel budget so offscreen sprites stay
 * razor-sharp without thrashing or oversized surfaces.
 */
export function quantizeEntityRasterScale(
  rawScale: number,
  worldW: number,
  worldH: number,
  maxScale = 2,
  maxPixelW = DEFAULT_MAX_OFFSCREEN_PIXEL_W,
  maxPixelH = DEFAULT_MAX_OFFSCREEN_PIXEL_H,
): number {
  const safe = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
  let bucket = 1;
  if (safe > 1.65) {
    bucket = 2;
  } else if (safe > 1.2) {
    bucket = 1.5;
  }
  const capScale = Number.isFinite(maxScale) && maxScale > 0 ? Math.min(2, maxScale) : 2;
  const maxByW = maxPixelW / Math.max(1, worldW);
  const maxByH = maxPixelH / Math.max(1, worldH);
  const maxSafeScale = Math.max(1, Math.min(capScale, maxByW, maxByH));
  if (bucket > maxSafeScale) {
    if (maxSafeScale >= 1.5) return 1.5;
    return 1;
  }
  return bucket;
}

export function createCelOffscreenSurface(
  width: number,
  height: number,
  requireFullCanvas2d = false,
): OffscreenSurface2D | null {
  const safeW = Math.max(1, Math.ceil(width));
  const safeH = Math.max(1, Math.ceil(height));
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(safeW, safeH);
      const ctx = surface.getContext('2d') as unknown as CanvasRenderingContext2D | null;
      if (ctx && (!requireFullCanvas2d || hasFullCanvas2dApi(ctx))) {
        return { surface: surface as unknown as CanvasImageSource, ctx };
      }
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = safeW;
      surface.height = safeH;
      const ctx = surface.getContext('2d');
      if (ctx && (!requireFullCanvas2d || hasFullCanvas2dApi(ctx))) {
        return { surface, ctx };
      }
    }
  } catch {
    // Graceful Node/Vitest fallback
  }
  return null;
}

function hasFullCanvas2dApi(ctx: CanvasRenderingContext2D): boolean {
  return (
    typeof ctx.beginPath === 'function' &&
    typeof ctx.moveTo === 'function' &&
    typeof ctx.lineTo === 'function' &&
    typeof ctx.arc === 'function' &&
    typeof ctx.fill === 'function' &&
    typeof ctx.stroke === 'function' &&
    typeof ctx.fillRect === 'function'
  );
}

/**
 * Per-context LRU sprite cache with automatic VRAM release and aggregate registry hook.
 */
export class CelSpriteLruCache {
  private readonly maxEntries: number;
  private readonly cacheByCtx = new WeakMap<
    CanvasRenderingContext2D,
    Map<string, CachedCelSprite>
  >();
  private lastCacheRef: WeakRef<Map<string, CachedCelSprite>> | null = null;

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(1, maxEntries);
    registerEntitySpriteCache((ctx) => this.clear(ctx));
  }

  private getOrCreate(ctx: CanvasRenderingContext2D): Map<string, CachedCelSprite> {
    let cache = this.cacheByCtx.get(ctx);
    if (!cache) {
      cache = new Map<string, CachedCelSprite>();
      this.cacheByCtx.set(ctx, cache);
    }
    this.lastCacheRef = new WeakRef(cache);
    return cache;
  }

  private evictLru(cache: Map<string, CachedCelSprite>): void {
    let oldestKey: string | undefined;
    let oldestSprite: CachedCelSprite | undefined;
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
        releaseCelSpriteSurface(oldestSprite);
      }
      cache.delete(oldestKey);
    }
  }

  getOrBake(
    ctx: CanvasRenderingContext2D,
    key: string,
    spec: CelSpriteBakeSpec,
    bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  ): CachedCelSprite | null {
    if (typeof ctx.drawImage !== 'function') {
      return null;
    }
    const cache = this.getOrCreate(ctx);
    const existing = cache.get(key);
    if (existing) {
      existing.lastUsedSeq = nextCelSpriteAccessSeq();
      return existing;
    }
    const pixelW = Math.ceil(spec.width * spec.rasterScale);
    const pixelH = Math.ceil(spec.height * spec.rasterScale);
    const offscreen = createCelOffscreenSurface(pixelW, pixelH, spec.requireFullCanvas2d ?? true);
    if (!offscreen) {
      return null;
    }
    if (spec.rasterScale !== 1 && typeof offscreen.ctx.scale === 'function') {
      offscreen.ctx.scale(spec.rasterScale, spec.rasterScale);
    }
    offscreen.ctx.translate(spec.originX, spec.originY);
    bakeFn(offscreen.ctx);

    const sprite: CachedCelSprite = {
      surface: offscreen.surface,
      offsetX: -spec.originX,
      offsetY: -spec.originY,
      width: spec.width,
      height: spec.height,
      rasterScale: spec.rasterScale,
      lastUsedSeq: nextCelSpriteAccessSeq(),
    };
    if (cache.size >= this.maxEntries) {
      this.evictLru(cache);
    }
    cache.set(key, sprite);
    return sprite;
  }

  drawOrBake(
    ctx: CanvasRenderingContext2D,
    key: string,
    spec: CelSpriteBakeSpec,
    bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  ): boolean {
    const sprite = this.getOrBake(ctx, key, spec, bakeFn);
    if (!sprite) {
      return false;
    }
    ctx.drawImage(sprite.surface, sprite.offsetX, sprite.offsetY, sprite.width, sprite.height);
    return true;
  }

  clear(ctx?: CanvasRenderingContext2D): void {
    if (ctx) {
      const cache = this.cacheByCtx.get(ctx);
      if (cache) {
        for (const sprite of cache.values()) {
          releaseCelSpriteSurface(sprite);
        }
        cache.clear();
      }
      this.cacheByCtx.delete(ctx);
      return;
    }
    const latest = this.lastCacheRef?.deref();
    if (latest) {
      for (const sprite of latest.values()) {
        releaseCelSpriteSurface(sprite);
      }
      latest.clear();
    }
    this.lastCacheRef = null;
  }

  size(ctx?: CanvasRenderingContext2D): number {
    const cache = ctx ? this.cacheByCtx.get(ctx) : this.lastCacheRef?.deref();
    return cache?.size ?? 0;
  }
}
