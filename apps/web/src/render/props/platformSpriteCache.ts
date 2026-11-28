import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  CelSpriteLruCache,
  clearAllEntitySpriteCaches,
  quantizeEntityRasterScale,
  resolveCelContextScale,
  resolveMaxOffscreenPixels,
} from '../celSpriteCacheUtils.js';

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
export const MAX_DYNAMIC_PLATFORM_CACHE = 48;

const staticPlatformCache = new CelSpriteLruCache(MAX_STATIC_PLATFORM_CACHE, 'static-platform');
const dynamicPlatformCache = new CelSpriteLruCache(MAX_DYNAMIC_PLATFORM_CACHE, 'dynamic-platform');

/**
 * Clears static platforms AND all registered cel-vector entity sprite caches
 * (dynamic platforms, weapons, PvE loot, destructible props) so renderer dispose
 * and graphics-tier switches release all OffscreenCanvas VRAM in one call.
 */
export function clearStaticPlatformCache(ctx?: CanvasRenderingContext2D): void {
  clearAllEntitySpriteCaches(ctx);
}

export function getStaticPlatformCacheSize(ctx?: CanvasRenderingContext2D): number {
  return staticPlatformCache.size(ctx);
}

export function clearDynamicPlatformCache(ctx?: CanvasRenderingContext2D): void {
  dynamicPlatformCache.clear(ctx);
}

export function getDynamicPlatformCacheSize(ctx?: CanvasRenderingContext2D): number {
  return dynamicPlatformCache.size(ctx);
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
  maxPixelW?: number,
  maxPixelH?: number,
): number {
  const limits = resolveMaxOffscreenPixels();
  const capW = maxPixelW ?? limits.maxWidth;
  const capH = maxPixelH ?? limits.maxHeight;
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
  const maxByW = capW / Math.max(1, worldW);
  const maxByH = capH / Math.max(1, worldH);
  const maxSafeScale = Math.max(1, Math.min(capScale, maxByW, maxByH));
  if (bucket > maxSafeScale) {
    if (maxSafeScale >= 2) return 2;
    if (maxSafeScale >= 1.5) return 1.5;
    if (maxSafeScale >= 1.35) return 1.35;
    return 1;
  }
  return bucket;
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
    resolveCelContextScale(ctx, pixelScale),
    cw,
    ch,
    options?.maxScale,
  );

  const variant = options?.cacheVariant ?? '';
  const key = `${theme.id}:${plat.kind}:${material}:${plat.styleTag ?? ''}:${variant}:${Math.round(plat.w)}x${Math.round(plat.h)}@${rasterScale}`;
  const ox = plat.w * 0.5 + padX;
  const oy = plat.h * 0.5 + padTop;

  return staticPlatformCache.drawOrBake(
    ctx,
    key,
    {
      width: cw,
      height: ch,
      originX: ox,
      originY: oy,
      rasterScale,
      requireFullCanvas2d: false,
    },
    renderBody,
  );
}

/**
 * Draws a pre-baked HiDPI OffscreenCanvas sprite for dynamic platform static chassis
 * (`moving`, `conveyor`, `crumbling` by damage bucket, `spring` base, `bumper`) and
 * `beltScrollScaffoldSupports`, keeping live frames to 1 `drawImage` blit + tiny animations.
 */
export function drawOrCacheDynamicPlatformSprite(
  ctx: CanvasRenderingContext2D,
  cacheKeyPrefix: string,
  width: number,
  height: number,
  originX: number,
  originY: number,
  bakeBody: (targetCtx: CanvasRenderingContext2D) => void,
  pixelScale?: number,
  maxScale = 2,
): boolean {
  if (width > 1600 || height > 480 || typeof ctx.drawImage !== 'function') {
    return false;
  }
  const cw = Math.ceil(width);
  const ch = Math.ceil(height);
  const rasterScale = quantizeEntityRasterScale(
    resolveCelContextScale(ctx, pixelScale),
    cw,
    ch,
    maxScale,
  );
  const key = `${cacheKeyPrefix}@${rasterScale}`;
  return dynamicPlatformCache.drawOrBake(
    ctx,
    key,
    {
      width: cw,
      height: ch,
      originX,
      originY,
      rasterScale,
      requireFullCanvas2d: true,
    },
    (targetCtx) => {
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      bakeBody(targetCtx);
    },
  );
}
