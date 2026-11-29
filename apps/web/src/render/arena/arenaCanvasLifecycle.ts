import { clamp } from '@monkeys-law/shared';
import type { SensoryEvent, ServerSnapshot } from '@monkeys-law/shared';
import {
  buildAttractSnapshot,
  collectAttractBurstEvents,
  prefersReducedMotion,
} from '../attractMode.js';
import { clearZoneFillTiles } from '../events/zoneFill.js';
import { clearBossRigCache, clearMinionRigCache } from '../mascot/bossRigCache.js';
import { clearHitFlashScratch } from '../mascot/hitFlashScratch.js';
import { clearStaticPlatformCache } from '../props/platformSpriteCache.js';
import { clearTownBackdropCache } from '../town/townBackdropCache.js';
import { clearBackdropGradients } from './backdropGradientCache.js';
import { clearBeltScrollRoadCache } from './beltScrollBackdrop.js';
import type { CanvasRectCache } from './canvasRectCache.js';
import { clearVfxSpriteCaches } from './decalSpriteCache.js';
import { clearGradientFloatTextCache } from './gradientFloatText.js';
import { clearMagnifierPortraitCache } from './magnifierPortraitCache.js';
import type { ResolvedGraphicsProfile } from './types.js';

export interface ResolvedRenderFrame {
  readonly isAttractMode: boolean;
  readonly reducedMotion: boolean;
  readonly effectiveFrame: ServerSnapshot;
  readonly nextAttractTimeSec: number | null;
  readonly attractBursts: readonly SensoryEvent[];
}

export function resolveArenaRenderFrame(
  frame: ServerSnapshot | null,
  nowMs: number,
  locale: 'en' | 'zh-CN',
  prevAttractTimeSec: number | null,
): ResolvedRenderFrame {
  if (frame !== null) {
    return {
      isAttractMode: false,
      reducedMotion: prefersReducedMotion(),
      effectiveFrame: frame,
      nextAttractTimeSec: null,
      attractBursts: [],
    };
  }
  const reducedMotion = prefersReducedMotion();
  const nowSec = nowMs * 0.001;
  const attractBursts =
    prevAttractTimeSec !== null
      ? collectAttractBurstEvents(prevAttractTimeSec, nowSec, reducedMotion)
      : [];
  return {
    isAttractMode: true,
    reducedMotion,
    effectiveFrame: buildAttractSnapshot(nowMs, reducedMotion, locale),
    nextAttractTimeSec: nowSec,
    attractBursts,
  };
}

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
  clearZoneFillTiles(ctx);
  clearBackdropGradients(ctx);
  clearGradientFloatTextCache(ctx);
  clearMagnifierPortraitCache(ctx);
  clearStaticPlatformCache(ctx);
  clearBeltScrollRoadCache(ctx);
  clearBossRigCache(ctx);
  clearMinionRigCache(ctx);
  clearTownBackdropCache(ctx);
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
