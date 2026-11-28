import { isMobileGraphicsDevice, type HardwareCapabilitySample } from './graphicsHardware.js';

export const MOBILE_VRAM_BUDGET_BYTES = 40 * 1024 * 1024;
export const DESKTOP_VRAM_BUDGET_BYTES = 128 * 1024 * 1024;
export const MOBILE_MAX_OFFSCREEN_PIXEL_W = 1024;
export const MOBILE_MAX_OFFSCREEN_PIXEL_H = 512;
export const DESKTOP_MAX_OFFSCREEN_PIXEL_W = 2048;
export const DESKTOP_MAX_OFFSCREEN_PIXEL_H = 1024;
export const BACKGROUND_PURGE_DELAY_MS = 15_000;

export type VramSurfaceRef = CanvasImageSource | readonly CanvasImageSource[];

export interface OffscreenPixelLimits {
  readonly maxWidth: number;
  readonly maxHeight: number;
}

export interface ClampedDimensions {
  readonly width: number;
  readonly height: number;
  readonly clamped: boolean;
}

/**
 * Delegates directly to `graphicsHardware.ts` (`isMobileGraphicsDevice`) so graphics tiering,
 * VRAM byte caps, single-surface pixel clamps, and stage asset LRU limits share a single
 * unified mobile vs desktop classification across touch laptops, iPads, and phones.
 */
export function isMobileVramEnvironment(sample?: HardwareCapabilitySample): boolean {
  return isMobileGraphicsDevice(sample);
}

export function resolveVramBudgetBytes(sample?: HardwareCapabilitySample): number {
  return isMobileVramEnvironment(sample) ? MOBILE_VRAM_BUDGET_BYTES : DESKTOP_VRAM_BUDGET_BYTES;
}

export function resolveMaxOffscreenPixels(sample?: HardwareCapabilitySample): OffscreenPixelLimits {
  if (isMobileVramEnvironment(sample)) {
    return {
      maxWidth: MOBILE_MAX_OFFSCREEN_PIXEL_W,
      maxHeight: MOBILE_MAX_OFFSCREEN_PIXEL_H,
    };
  }
  return {
    maxWidth: DESKTOP_MAX_OFFSCREEN_PIXEL_W,
    maxHeight: DESKTOP_MAX_OFFSCREEN_PIXEL_H,
  };
}

export function clampOffscreenDimensions(
  width: number,
  height: number,
  maxWidth?: number,
  maxHeight?: number,
): ClampedDimensions {
  const limits =
    maxWidth !== undefined && maxHeight !== undefined
      ? { maxWidth, maxHeight }
      : resolveMaxOffscreenPixels();
  const capW = Math.max(1, Math.floor(maxWidth ?? limits.maxWidth));
  const capH = Math.max(1, Math.floor(maxHeight ?? limits.maxHeight));
  const rawW = Math.max(1, Math.ceil(Number.isFinite(width) && width > 0 ? width : 1));
  const rawH = Math.max(1, Math.ceil(Number.isFinite(height) && height > 0 ? height : 1));
  if (rawW <= capW && rawH <= capH) {
    return { width: rawW, height: rawH, clamped: false };
  }
  const ratio = Math.min(capW / rawW, capH / rawH);
  return {
    width: Math.max(1, Math.min(capW, Math.floor(rawW * ratio))),
    height: Math.max(1, Math.min(capH, Math.floor(rawH * ratio))),
    clamped: true,
  };
}

export function computeSurfaceBytes(width: number, height: number): number {
  const safeW = Number.isFinite(width) && width > 0 ? Math.ceil(width) : 0;
  const safeH = Number.isFinite(height) && height > 0 ? Math.ceil(height) : 0;
  return safeW * safeH * 4;
}

export function zeroOffscreenSurface(surface: CanvasImageSource | null | undefined): void {
  if (!surface) return;
  const target = surface as { width?: number; height?: number } | null;
  try {
    if (target && typeof target.width === 'number') target.width = 0;
    if (target && typeof target.height === 'number') target.height = 0;
  } catch {
    // Ignore read-only surface stubs in tests
  }
}

export function zeroVramSurfaceRef(surface: VramSurfaceRef): void {
  if (Array.isArray(surface)) {
    for (let i = 0; i < surface.length; i++) {
      zeroOffscreenSurface(surface[i]);
    }
    return;
  }
  zeroOffscreenSurface(surface as CanvasImageSource);
}
