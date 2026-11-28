import type { PveLootKind } from '@monkeys-law/shared';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';

export const MAX_PVE_LOOT_SPRITE_CACHE = 64;

const pveLootSpriteCache = new CelSpriteLruCache(MAX_PVE_LOOT_SPRITE_CACHE, 'pve-loot');

export function clearPveLootSpriteCache(ctx?: CanvasRenderingContext2D): void {
  pveLootSpriteCache.clear(ctx);
}

export function getPveLootSpriteCacheSize(ctx?: CanvasRenderingContext2D): number {
  return pveLootSpriteCache.size(ctx);
}

/**
 * Draws a pre-baked HiDPI OffscreenCanvas sprite for static PvE loot geometry
 * (single `ctx.drawImage()` blit per loot item per frame). Falls back cleanly in Node/Vitest.
 */
export function drawOrCachePveLootSprite(
  ctx: CanvasRenderingContext2D,
  kind: PveLootKind,
  scale: number,
  bakeLoot: (targetCtx: CanvasRenderingContext2D, quantizedScale: number) => void,
  pixelScale?: number,
  maxScale = 2,
): boolean {
  if (pixelScale === undefined && typeof ctx.getTransform !== 'function') {
    return false;
  }
  const qScale = Math.max(8, Math.round(scale));
  const half = Math.ceil(qScale * 1.55 + 8);
  const size = half * 2;
  const rasterScale = quantizeEntityRasterScale(
    resolveCelContextScale(ctx, pixelScale),
    size,
    size,
    maxScale,
  );
  const key = `loot:${kind}:${qScale}@${rasterScale}`;
  return pveLootSpriteCache.drawOrBake(
    ctx,
    key,
    {
      width: size,
      height: size,
      originX: half,
      originY: half,
      rasterScale,
      requireFullCanvas2d: true,
    },
    (targetCtx) => {
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      bakeLoot(targetCtx, qScale);
    },
  );
}
