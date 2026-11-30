import type { PackedPlatform } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { drawOrCacheDynamicPlatformSprite } from './platformSpriteCache.js';

function paintSurface(ctx: CanvasRenderingContext2D, width: number, depth: number): void {
  const left = -width * 0.5;
  ctx.fillStyle = '#987B58';
  ctx.fillRect(left, -depth, width, depth * 2);
  ctx.fillStyle = '#AB8C66';
  ctx.fillRect(left + 2, -depth + 2, width - 4, 5);
  ctx.strokeStyle = '#6A533C';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let x = left + 19; x < -left - 10; x += 20) {
    ctx.moveTo(x, -depth + 3);
    ctx.lineTo(x, depth - 3);
  }
  ctx.stroke();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(left, -depth, width, depth * 2);
}

/** The near and far edges project the same depth interval used by player and prop contacts. */
export function drawBeltCatwalkSurface(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  halfDepth: number,
  pixelScale?: number,
  maxSpriteScale?: number,
): void {
  ctx.save();
  ctx.translate(0, -plat.h * 0.5 - halfDepth);
  if (
    !drawOrCacheDynamicPlatformSprite(
      ctx,
      `belt-catwalk:${plat.w}:${halfDepth}`,
      plat.w + 6,
      halfDepth * 2 + 6,
      plat.w * 0.5 + 3,
      halfDepth + 3,
      (target) => paintSurface(target, plat.w, halfDepth),
      pixelScale,
      maxSpriteScale,
    )
  ) {
    paintSurface(ctx, plat.w, halfDepth);
  }
  ctx.restore();
}
