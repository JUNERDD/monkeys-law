import { useEffect, useState } from 'react';

export const COMPACT_VIEWPORT_BREAKPOINT_PX = 960;
export const SHORT_LANDSCAPE_MAX_HEIGHT_PX = 500;
const DEFAULT_SSR_WIDTH = 1280;
const DEFAULT_SSR_HEIGHT = 720;

export interface DeviceCapabilities {
  readonly isTouchPrimary: boolean;
  readonly hasTouch: boolean;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly isPortrait: boolean;
  readonly isCompactViewport: boolean;
  readonly isShortLandscape: boolean;
}

interface LegacyMediaQueryList {
  readonly addListener?: (listener: () => void) => void;
  readonly removeListener?: (listener: () => void) => void;
}

function readViewportDimension(primary: unknown, secondary: unknown, fallback: number): number {
  if (typeof primary === 'number' && Number.isFinite(primary) && primary > 0) {
    return Math.round(primary);
  }
  if (typeof secondary === 'number' && Number.isFinite(secondary) && secondary > 0) {
    return Math.round(secondary);
  }
  return fallback;
}

export function readDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined') {
    return {
      isTouchPrimary: false,
      hasTouch: false,
      viewportWidth: DEFAULT_SSR_WIDTH,
      viewportHeight: DEFAULT_SSR_HEIGHT,
      isPortrait: false,
      isCompactViewport: false,
      isShortLandscape: false,
    };
  }

  const coarseMql =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
  const isTouchPrimary = Boolean(coarseMql?.matches);
  const maxTouchPoints =
    typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0;
  const hasTouch = isTouchPrimary || maxTouchPoints > 0 || 'ontouchstart' in window;

  const viewportWidth = readViewportDimension(
    window.innerWidth,
    window.visualViewport?.width,
    DEFAULT_SSR_WIDTH,
  );
  const viewportHeight = readViewportDimension(
    window.innerHeight,
    window.visualViewport?.height,
    DEFAULT_SSR_HEIGHT,
  );
  const isPortrait = viewportHeight > viewportWidth;
  const isCompactViewport = isTouchPrimary || viewportWidth < COMPACT_VIEWPORT_BREAKPOINT_PX;
  const isShortLandscape =
    viewportHeight < SHORT_LANDSCAPE_MAX_HEIGHT_PX && viewportWidth > viewportHeight;

  return {
    isTouchPrimary,
    hasTouch,
    viewportWidth,
    viewportHeight,
    isPortrait,
    isCompactViewport,
    isShortLandscape,
  };
}

function areCapabilitiesEqual(a: DeviceCapabilities, b: DeviceCapabilities): boolean {
  return (
    a.isTouchPrimary === b.isTouchPrimary &&
    a.hasTouch === b.hasTouch &&
    a.viewportWidth === b.viewportWidth &&
    a.viewportHeight === b.viewportHeight &&
    a.isPortrait === b.isPortrait &&
    a.isCompactViewport === b.isCompactViewport &&
    a.isShortLandscape === b.isShortLandscape
  );
}

/**
 * Subscribes to viewport size, orientation, visualViewport, and `(pointer: coarse)` changes
 * so Lobby, rails, WorldMap, and short-screen modals share one unified compact breakpoint.
 */
export function useDeviceCapabilities(): DeviceCapabilities {
  const [capabilities, setCapabilities] = useState<DeviceCapabilities>(readDeviceCapabilities);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const refresh = () => {
      const next = readDeviceCapabilities();
      setCapabilities((prev) => (areCapabilitiesEqual(prev, next) ? prev : next));
    };

    refresh();

    window.addEventListener('resize', refresh);
    window.addEventListener('orientationchange', refresh);

    const vv = window.visualViewport;
    vv?.addEventListener('resize', refresh);

    const coarseMql =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    if (coarseMql) {
      if (typeof coarseMql.addEventListener === 'function') {
        coarseMql.addEventListener('change', refresh);
      } else {
        (coarseMql as unknown as LegacyMediaQueryList).addListener?.(refresh);
      }
    }

    return () => {
      window.removeEventListener('resize', refresh);
      window.removeEventListener('orientationchange', refresh);
      vv?.removeEventListener('resize', refresh);
      if (coarseMql) {
        if (typeof coarseMql.removeEventListener === 'function') {
          coarseMql.removeEventListener('change', refresh);
        } else {
          (coarseMql as unknown as LegacyMediaQueryList).removeListener?.(refresh);
        }
      }
    };
  }, []);

  return capabilities;
}
