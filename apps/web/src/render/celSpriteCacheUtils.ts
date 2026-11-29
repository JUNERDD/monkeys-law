/**
 * Shared OffscreenCanvas HiDPI sprite cache utilities for cel-vector entities.
 * Provides per-context WeakMap isolation, VRAM budget accounting with same-frame eviction
 * protection, mobile surface clamping (`1024x512` vs desktop `2048x1024`), and aggregate flush.
 */

import {
  DESKTOP_MAX_OFFSCREEN_PIXEL_H,
  DESKTOP_MAX_OFFSCREEN_PIXEL_W,
  MOBILE_MAX_OFFSCREEN_PIXEL_H,
  MOBILE_MAX_OFFSCREEN_PIXEL_W,
  clampOffscreenDimensions,
  computeSurfaceBytes,
  getActiveVramFrame,
  isVramExplicitFrameActive,
  onVramFrameClose,
  registerVramSurface,
  resolveMaxOffscreenPixels,
  touchVramSurface,
  unregisterVramSurface,
  zeroOffscreenSurface,
} from './vramBudget.js';

export interface CachedCelSprite {
  readonly vramId: string;
  readonly surface: CanvasImageSource;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly rasterScale: number;
  lastUsedSeq: number;
  lastUsedFrame?: number;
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

export const DEFAULT_MAX_OFFSCREEN_PIXEL_W = DESKTOP_MAX_OFFSCREEN_PIXEL_W;
export const DEFAULT_MAX_OFFSCREEN_PIXEL_H = DESKTOP_MAX_OFFSCREEN_PIXEL_H;
export { MOBILE_MAX_OFFSCREEN_PIXEL_W, MOBILE_MAX_OFFSCREEN_PIXEL_H, resolveMaxOffscreenPixels };

type SpriteCacheClearFn = (ctx?: CanvasRenderingContext2D) => void;

const registeredCacheClearers = new Set<SpriteCacheClearFn>();
let globalSpriteCacheAccessSeq = 0;
let nextCacheInstanceId = 0;

export function nextCelSpriteAccessSeq(): number {
  globalSpriteCacheAccessSeq += 1;
  return globalSpriteCacheAccessSeq;
}

export function registerEntitySpriteCache(clearFn: SpriteCacheClearFn): void {
  registeredCacheClearers.add(clearFn);
}

export function clearAllEntitySpriteCaches(ctx?: CanvasRenderingContext2D): void {
  for (const clearFn of registeredCacheClearers) clearFn(ctx);
}

export function releaseCelSpriteSurface(sprite: CachedCelSprite): void {
  zeroOffscreenSurface(sprite.surface);
}

export function resolveCelContextScale(ctx: CanvasRenderingContext2D, pixelScale?: number): number {
  if (pixelScale !== undefined && Number.isFinite(pixelScale) && pixelScale > 0) return pixelScale;
  if (typeof ctx.getTransform === 'function') {
    const m = ctx.getTransform();
    const maxAxis = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    if (Number.isFinite(maxAxis) && maxAxis > 0) return maxAxis;
  }
  return 1;
}

export function quantizeEntityRasterScale(
  rawScale: number,
  worldW: number,
  worldH: number,
  maxScale = 2,
  maxPixelW?: number,
  maxPixelH?: number,
): number {
  const limits = resolveMaxOffscreenPixels();
  const capW = maxPixelW ?? limits.maxWidth;
  const capH = maxPixelH ?? limits.maxHeight;
  const safe = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
  const bucket = safe > 1.65 ? 2 : safe > 1.2 ? 1.5 : 1;
  const capScale = Number.isFinite(maxScale) && maxScale > 0 ? Math.min(2, maxScale) : 2;
  const maxSafeScale = Math.max(
    1,
    Math.min(capScale, capW / Math.max(1, worldW), capH / Math.max(1, worldH)),
  );
  if (bucket > maxSafeScale) return maxSafeScale >= 1.5 ? 1.5 : 1;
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
 * Per-context LRU sprite cache with automatic VRAM release, per-context VRAM budget
 * accounting, mobile surface clamping, and aggregate registry hook.
 */
export class CelSpriteLruCache {
  private readonly maxEntries: number;
  private readonly cacheTag: string;
  private readonly cacheByCtx = new WeakMap<
    CanvasRenderingContext2D,
    Map<string, CachedCelSprite>
  >();
  private readonly activeCtxRefs = new Set<WeakRef<CanvasRenderingContext2D>>();
  private lastCacheRef: WeakRef<Map<string, CachedCelSprite>> | null = null;

  constructor(maxEntries: number, cacheName?: string) {
    this.maxEntries = Math.max(1, maxEntries);
    nextCacheInstanceId += 1;
    this.cacheTag = cacheName
      ? `cel:${cacheName}:${nextCacheInstanceId}`
      : `cel:${nextCacheInstanceId}`;
    registerEntitySpriteCache((ctx) => this.clear(ctx));
  }

  private vramId(key: string): string {
    return `${this.cacheTag}:${key}`;
  }

  private getOrCreate(ctx: CanvasRenderingContext2D): Map<string, CachedCelSprite> {
    let cache = this.cacheByCtx.get(ctx);
    if (!cache) {
      cache = new Map<string, CachedCelSprite>();
      this.cacheByCtx.set(ctx, cache);
      if (this.activeCtxRefs.size > 16) {
        for (const ref of this.activeCtxRefs) {
          if (ref.deref() === undefined) this.activeCtxRefs.delete(ref);
        }
      }
      this.activeCtxRefs.add(new WeakRef(ctx));
    }
    if (this.lastCacheRef?.deref() !== cache) this.lastCacheRef = new WeakRef(cache);
    return cache;
  }

  private evictOldestEntry(
    ctx: CanvasRenderingContext2D,
    cache: Map<string, CachedCelSprite>,
    protectFrame: number | null,
  ): boolean {
    let oldestKey: string | undefined;
    let oldestSprite: CachedCelSprite | undefined;
    let oldestSeq = Infinity;
    for (const [key, sprite] of cache.entries()) {
      if (protectFrame !== null && (sprite.lastUsedFrame ?? 0) >= protectFrame) continue;
      if (sprite.lastUsedSeq < oldestSeq) {
        oldestSeq = sprite.lastUsedSeq;
        oldestKey = key;
        oldestSprite = sprite;
      }
    }
    if (oldestKey === undefined) return false;
    unregisterVramSurface(ctx, this.vramId(oldestKey));
    if (oldestSprite) releaseCelSpriteSurface(oldestSprite);
    cache.delete(oldestKey);
    return true;
  }

  private trimToMaxEntries(ctx: CanvasRenderingContext2D): void {
    const cache = this.cacheByCtx.get(ctx);
    if (!cache) return;
    while (cache.size > this.maxEntries) {
      if (!this.evictOldestEntry(ctx, cache, null)) break;
    }
  }

  private evictLru(
    ctx: CanvasRenderingContext2D,
    cache: Map<string, CachedCelSprite>,
    currentFrame: number,
  ): void {
    const protectSameFrame = isVramExplicitFrameActive(ctx);
    if (this.evictOldestEntry(ctx, cache, protectSameFrame ? currentFrame : null)) {
      return;
    }
    // Every entry in this cache was already touched in the active render pass: defer trimming
    // until frame close so no surface drawn earlier in this pass is zeroed mid-frame.
    onVramFrameClose(ctx, () => this.trimToMaxEntries(ctx));
  }

  getCached(ctx: CanvasRenderingContext2D, key: string): CachedCelSprite | undefined {
    const existing = this.cacheByCtx.get(ctx)?.get(key);
    if (existing) {
      existing.lastUsedSeq = nextCelSpriteAccessSeq();
      touchVramSurface(ctx, existing.vramId);
      existing.lastUsedFrame = getActiveVramFrame(ctx);
    }
    return existing;
  }

  getOrBake(
    ctx: CanvasRenderingContext2D,
    key: string,
    spec: CelSpriteBakeSpec,
    bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  ): CachedCelSprite | null {
    if (typeof ctx.drawImage !== 'function') return null;
    const existing = this.getCached(ctx, key);
    if (existing) return existing;
    const cache = this.getOrCreate(ctx);
    const rawPixelW = Math.max(1, Math.ceil(spec.width * spec.rasterScale));
    const rawPixelH = Math.max(1, Math.ceil(spec.height * spec.rasterScale));
    const dims = clampOffscreenDimensions(rawPixelW, rawPixelH);
    const offscreen = createCelOffscreenSurface(
      dims.width,
      dims.height,
      spec.requireFullCanvas2d ?? true,
    );
    if (!offscreen) return null;
    if (typeof offscreen.ctx.scale === 'function') {
      if (dims.clamped) {
        offscreen.ctx.scale(
          dims.width / Math.max(1, spec.width),
          dims.height / Math.max(1, spec.height),
        );
      } else if (spec.rasterScale !== 1) {
        offscreen.ctx.scale(spec.rasterScale, spec.rasterScale);
      }
    }
    offscreen.ctx.translate(spec.originX, spec.originY);
    bakeFn(offscreen.ctx);

    const currentFrame = getActiveVramFrame(ctx);
    const sprite: CachedCelSprite = {
      vramId: this.vramId(key),
      surface: offscreen.surface,
      offsetX: -spec.originX,
      offsetY: -spec.originY,
      width: spec.width,
      height: spec.height,
      rasterScale: dims.clamped ? dims.width / Math.max(1, spec.width) : spec.rasterScale,
      lastUsedSeq: nextCelSpriteAccessSeq(),
      lastUsedFrame: currentFrame,
    };
    if (cache.size >= this.maxEntries) this.evictLru(ctx, cache, currentFrame);
    cache.set(key, sprite);
    registerVramSurface(ctx, {
      id: sprite.vramId,
      surface: offscreen.surface,
      bytes: computeSurfaceBytes(dims.width, dims.height),
      onEvict: () => {
        if (cache.get(key) === sprite) cache.delete(key);
      },
    });
    return sprite;
  }

  drawOrBake(
    ctx: CanvasRenderingContext2D,
    key: string,
    spec: CelSpriteBakeSpec,
    bakeFn: (targetCtx: CanvasRenderingContext2D) => void,
  ): boolean {
    const sprite = this.getOrBake(ctx, key, spec, bakeFn);
    if (!sprite) return false;
    ctx.drawImage(sprite.surface, sprite.offsetX, sprite.offsetY, sprite.width, sprite.height);
    return true;
  }

  clear(ctx?: CanvasRenderingContext2D): void {
    if (ctx) {
      const cache = this.cacheByCtx.get(ctx);
      if (cache) {
        for (const [key, sprite] of cache.entries()) {
          unregisterVramSurface(ctx, this.vramId(key));
          releaseCelSpriteSurface(sprite);
        }
        cache.clear();
      }
      this.cacheByCtx.delete(ctx);
      return;
    }
    for (const ref of this.activeCtxRefs) {
      const trackedCtx = ref.deref();
      if (trackedCtx) this.clear(trackedCtx);
    }
    this.activeCtxRefs.clear();
    const latest = this.lastCacheRef?.deref();
    if (latest) {
      for (const sprite of latest.values()) releaseCelSpriteSurface(sprite);
      latest.clear();
    }
    this.lastCacheRef = null;
  }

  size(ctx?: CanvasRenderingContext2D): number {
    const cache = ctx ? this.cacheByCtx.get(ctx) : this.lastCacheRef?.deref();
    return cache?.size ?? 0;
  }
}
