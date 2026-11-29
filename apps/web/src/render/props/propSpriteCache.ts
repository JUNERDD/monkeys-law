import type { PackedProp } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  CelSpriteLruCache,
  quantizeEntityRasterScale,
  resolveCelContextScale,
} from '../celSpriteCacheUtils.js';

export const MAX_PROP_SPRITE_CACHE = 64;

const propSpriteCache = new CelSpriteLruCache(MAX_PROP_SPRITE_CACHE, 'prop');

export function clearPropSpriteCache(ctx?: CanvasRenderingContext2D): void {
  propSpriteCache.clear(ctx);
}

export function getPropSpriteCacheSize(ctx?: CanvasRenderingContext2D): number {
  return propSpriteCache.size(ctx);
}

export function quantizePropDamageBucket(prop: PackedProp, damageRatio: number): 0 | 1 | 2 {
  if (damageRatio >= 0.65) return 2;
  if (prop.state === 'cracked' || damageRatio > 0.15) return 1;
  return 0;
}

export interface PropSpriteCacheSpec {
  readonly themeId: string;
  readonly variant?: string;
  readonly damageBucket: 0 | 1 | 2;
  readonly padX?: number;
  readonly padTop?: number;
  readonly padBottom?: number;
  readonly pixelScale?: number;
  readonly maxScale?: number;
}

/**
 * Draws a pre-baked HiDPI OffscreenCanvas sprite for the static geometry of a destructible prop
 * (keyed by theme, kind, variant, damageBucket, rounded dimensions, and quantized scale).
 * Eliminates per-frame `ctx.clip()` on barrels and heavy multi-path rebuilds across all 7 props.
 */
export function drawOrCachePropSprite(
  ctx: CanvasRenderingContext2D,
  prop: Pick<PackedProp, 'kind' | 'w' | 'h'>,
  spec: PropSpriteCacheSpec,
  bakeProp: (targetCtx: CanvasRenderingContext2D) => void,
): boolean {
  // Require real matrix inspection or explicit pixelScale so minimal test spies fall back cleanly
  if (spec.pixelScale === undefined && typeof ctx.getTransform !== 'function') {
    return false;
  }
  const padX = spec.padX ?? 18;
  const padTop = spec.padTop ?? 24;
  const padBottom = spec.padBottom ?? 18;
  const w = Math.max(12, Math.round(prop.w));
  const h = Math.max(12, Math.round(prop.h));
  const cw = w + padX * 2;
  const ch = h + padTop + padBottom;
  const rasterScale = quantizeEntityRasterScale(
    resolveCelContextScale(ctx, spec.pixelScale),
    cw,
    ch,
    spec.maxScale ?? 2,
  );
  const variant = spec.variant ?? '';
  const key = `prop:${spec.themeId}:${prop.kind}:${variant}:d${spec.damageBucket}:${w}x${h}@${rasterScale}`;
  return propSpriteCache.drawOrBake(
    ctx,
    key,
    {
      width: cw,
      height: ch,
      originX: w * 0.5 + padX,
      originY: h * 0.5 + padTop,
      rasterScale,
      requireFullCanvas2d: true,
    },
    (targetCtx) => {
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      bakeProp(targetCtx);
    },
  );
}

export function resolvePropThemeKey(theme?: MapVisualTheme): string {
  return theme ? theme.themeStyle : 'default';
}
