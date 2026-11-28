import { clamp } from '@monkeys-law/shared';
import { clearHitFlashScratch } from '../mascot/hitFlashScratch.js';
import { clearStaticPlatformCache } from '../props/platformSpriteCache.js';
import { clearBeltScrollRoadCache } from './beltScrollBackdrop.js';
import type { CanvasRectCache } from './canvasRectCache.js';
import { clearVfxSpriteCaches } from './decalSpriteCache.js';
import type { ResolvedGraphicsProfile } from './types.js';

export function acquireOpaque2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d');
  } catch {
    return canvas.getContext('2d');
  }
}

/**
 * Computes effective DPR from raw DPR and graphics profile, updating backing canvas dimensions
 * strictly when they change so browsers do not needlessly wipe and reallocate the surface.
 */
export function applyArenaCanvasResolution(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  rawDpr: number,
  profile: ResolvedGraphicsProfile,
  rectCache: CanvasRectCache,
): number {
  const maxDpr = Math.max(1, profile.maxDpr);
  const resScale = Number.isFinite(profile.resolutionScale)
    ? Math.max(0.5, profile.resolutionScale)
    : 1;
  const dpr = Math.max(0.5, clamp(rawDpr, 1, maxDpr) * resScale);
  const targetW = Math.max(1, Math.round(cssWidth * dpr));
  const targetH = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  rectCache.invalidate();
  return dpr;
}

export function clearArenaQualityCaches(ctx: CanvasRenderingContext2D): void {
  clearStaticPlatformCache(ctx);
  clearBeltScrollRoadCache(ctx);
  clearVfxSpriteCaches();
}

export function disposeArenaRendererResources(
  ctx: CanvasRenderingContext2D,
  rectCache: CanvasRectCache,
): void {
  clearArenaQualityCaches(ctx);
  clearHitFlashScratch();
  rectCache.dispose();
}
