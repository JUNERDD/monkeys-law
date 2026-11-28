import type { MapPickupKind, PveArmoryWeaponId } from '@monkeys-law/shared';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';
import type { WeaponDrawMode } from './types.js';

export const MAX_WEAPON_SPRITE_CACHE = 64;

const weaponSpriteCache = new CelSpriteLruCache(MAX_WEAPON_SPRITE_CACHE, 'weapon');

export function clearWeaponSpriteCache(ctx?: CanvasRenderingContext2D): void {
  weaponSpriteCache.clear(ctx);
}

export function getWeaponSpriteCacheSize(ctx?: CanvasRenderingContext2D): number {
  return weaponSpriteCache.size(ctx);
}

function quantizeWeaponScale(scale: number): number {
  const safe = Number.isFinite(scale) && scale > 0 ? scale : 16;
  return Math.max(4, Math.round(safe * 2) / 2);
}

function resolveWeaponSpriteMetrics(
  mode: WeaponDrawMode,
  scale: number,
): { width: number; height: number; originX: number; originY: number } {
  if (mode === 'icon') {
    const half = Math.ceil(scale * 1.55 + 12);
    return { width: half * 2, height: half * 2, originX: half, originY: half };
  }
  const left = Math.ceil(scale * 1.05 + 16);
  const right = Math.ceil(scale * 2.55 + 24);
  const halfY = Math.ceil(scale * 1.25 + 26);
  return {
    width: left + right,
    height: halfY * 2,
    originX: left,
    originY: halfY,
  };
}

/**
 * Draws a pre-baked HiDPI OffscreenCanvas sprite for the static base geometry of a weapon
 * (`mode: 'icon'` or `'held'`). Returns `false` in environments without Canvas 2D offscreen support
 * so callers seamlessly fall back to direct vector drawing.
 */
export function drawOrCacheWeaponSprite(
  ctx: CanvasRenderingContext2D,
  kind: MapPickupKind,
  mode: WeaponDrawMode,
  scale: number,
  bakeBase: (targetCtx: CanvasRenderingContext2D, quantizedScale: number) => void,
  pixelScale?: number,
  maxScale = 2,
): boolean {
  if (pixelScale === undefined && typeof ctx.getTransform !== 'function') {
    return false;
  }
  const qScale = quantizeWeaponScale(scale);
  const metrics = resolveWeaponSpriteMetrics(mode, qScale);
  const rasterScale = quantizeEntityRasterScale(
    resolveCelContextScale(ctx, pixelScale),
    metrics.width,
    metrics.height,
    maxScale,
  );
  const key = `wpn:${kind}:${mode}:${qScale}@${rasterScale}`;
  return weaponSpriteCache.drawOrBake(
    ctx,
    key,
    {
      width: metrics.width,
      height: metrics.height,
      originX: metrics.originX,
      originY: metrics.originY,
      rasterScale,
      requireFullCanvas2d: true,
    },
    (targetCtx) => {
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      bakeBase(targetCtx, qScale);
    },
  );
}

/** Campaign equipment uses a fixed authored size, including while its owner squashes or lunges. */
export function prepareHeldArmorySprite(
  id: PveArmoryWeaponId,
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): (ctx: CanvasRenderingContext2D, maxScale?: number) => void {
  const metrics = resolveWeaponSpriteMetrics('held', size);
  const variants = [1, 1.5, 2].map((rasterScale) => ({
    key: `armory:${id}@${rasterScale}`,
    spec: { ...metrics, rasterScale, requireFullCanvas2d: true },
  }));
  return (ctx, maxScale = 2) => {
    const variant = variants[maxScale >= 2 ? 2 : maxScale >= 1.5 ? 1 : 0]!;
    if (!weaponSpriteCache.drawOrBake(ctx, variant.key, variant.spec, paint)) paint(ctx);
  };
}
