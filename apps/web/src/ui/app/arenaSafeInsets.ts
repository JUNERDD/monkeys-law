import type { GamePhase } from '@monkeys-law/shared';
import { useEffect } from 'react';
import type { MutableRefObject } from 'react';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import {
  getActiveInputMode,
  shouldActivateTouchHudHeader,
  subscribeActiveInputMode,
} from '../mobile/touchHudMode.js';
import { readDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';

export interface ArenaSafeInsets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface ComputeArenaSafeInsetsParams {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly hasBossBar: boolean;
  readonly isBeltScrollCombat: boolean;
  readonly viewportWidth: number;
  readonly viewportHeight?: number;
  readonly isTouchHud?: boolean;
  readonly safeAreaInsets?: ArenaSafeInsets;
}

const ZERO_INSETS: ArenaSafeInsets = { top: 0, bottom: 0, left: 0, right: 0 };
const SAFE_AREA_PROBE_ATTR = 'data-va-safe-area-probe';

let cachedProbeElement: HTMLDivElement | null = null;
let cachedProbeDoc: Document | null = null;
let cachedSafeAreaInsets: ArenaSafeInsets | null = null;

function sanitizeInsetPx(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.round(value);
}

function getOrCreateSafeAreaProbe(doc: Document): HTMLDivElement | null {
  if (
    cachedProbeElement &&
    cachedProbeDoc === doc &&
    cachedProbeElement.isConnected !== false &&
    cachedProbeElement.parentNode !== null
  ) {
    return cachedProbeElement;
  }
  const existing =
    typeof doc.querySelector === 'function'
      ? (doc.querySelector(`[${SAFE_AREA_PROBE_ATTR}="true"]`) as HTMLDivElement | null)
      : null;
  if (existing) {
    cachedProbeElement = existing;
    cachedProbeDoc = doc;
    return existing;
  }
  if (!doc.body || typeof doc.createElement !== 'function') {
    return null;
  }
  const probe = doc.createElement('div');
  probe.setAttribute(SAFE_AREA_PROBE_ATTR, 'true');
  probe.setAttribute('aria-hidden', 'true');
  // Resolve `--sat/--sar/--sab/--sal` (`env(safe-area-inset-*)`) strictly via browser layout geometry,
  // avoiding `parseFloat(getComputedStyle(root).getPropertyValue('--sat'))` which returns NaN on WebKit.
  probe.style.cssText =
    'position:fixed;' +
    'top:var(--sat, env(safe-area-inset-top, 0px));' +
    'left:var(--sal, env(safe-area-inset-left, 0px));' +
    'width:var(--sar, env(safe-area-inset-right, 0px));' +
    'height:var(--sab, env(safe-area-inset-bottom, 0px));' +
    'margin:0;padding:0;border:0;visibility:hidden;pointer-events:none;z-index:-1;';
  doc.body.appendChild(probe);
  cachedProbeElement = probe;
  cachedProbeDoc = doc;
  return probe;
}

/**
 * Invalidates the cached DOM layout probe measurement so the next read re-measures
 * safe-area insets after `resize`, `orientationchange`, or `visualViewport.resize`.
 */
export function invalidateSafeAreaInsetsCache(): void {
  cachedSafeAreaInsets = null;
}

/**
 * Removes any cached DOM probe element and clears the measurement cache (intended for test teardown).
 */
export function resetSafeAreaProbeForTests(): void {
  cachedSafeAreaInsets = null;
  if (cachedProbeElement && typeof cachedProbeElement.remove === 'function') {
    cachedProbeElement.remove();
  }
  cachedProbeElement = null;
  cachedProbeDoc = null;
}

/**
 * Reads safe-area insets in concrete CSS pixels using a hidden fixed DOM layout probe
 * (`getBoundingClientRect()` with `offset*` fallback). Never calls `getComputedStyle` on `--sat`.
 */
export function readSafeAreaInsetsFromDom(
  doc: Document | null = typeof document !== 'undefined' ? document : null,
): ArenaSafeInsets {
  if (!doc) {
    return ZERO_INSETS;
  }
  if (cachedSafeAreaInsets && cachedProbeDoc === doc) {
    return cachedSafeAreaInsets;
  }
  const probe = getOrCreateSafeAreaProbe(doc);
  if (!probe) {
    return ZERO_INSETS;
  }
  const rect =
    typeof probe.getBoundingClientRect === 'function' ? probe.getBoundingClientRect() : null;
  const rawTop = rect && rect.top > 0 ? rect.top : probe.offsetTop;
  const rawLeft = rect && rect.left > 0 ? rect.left : probe.offsetLeft;
  const rawRight = rect && rect.width > 0 ? rect.width : probe.offsetWidth;
  const rawBottom = rect && rect.height > 0 ? rect.height : probe.offsetHeight;

  const measured: ArenaSafeInsets = {
    top: sanitizeInsetPx(rawTop),
    bottom: sanitizeInsetPx(rawBottom),
    left: sanitizeInsetPx(rawLeft),
    right: sanitizeInsetPx(rawRight),
  };
  cachedSafeAreaInsets = measured;
  return measured;
}

/**
 * Computes camera viewport safe insets without ever subtracting virtual joystick width or
 * 180px touch-button height (touch controls render as translucent corner overlays).
 */
export function computeArenaSafeInsets(params: ComputeArenaSafeInsetsParams): ArenaSafeInsets {
  if (!params.isInRoom) {
    return ZERO_INSETS;
  }

  const safeTop = sanitizeInsetPx(params.safeAreaInsets?.top);
  const safeBottom = sanitizeInsetPx(params.safeAreaInsets?.bottom);
  const safeLeft = sanitizeInsetPx(params.safeAreaInsets?.left);
  const safeRight = sanitizeInsetPx(params.safeAreaInsets?.right);

  const vw =
    Number.isFinite(params.viewportWidth) && params.viewportWidth > 0 ? params.viewportWidth : 1280;
  const vh =
    typeof params.viewportHeight === 'number' &&
    Number.isFinite(params.viewportHeight) &&
    params.viewportHeight > 0
      ? params.viewportHeight
      : undefined;

  const isPortrait = vh !== undefined && vh > vw;
  const isShortLandscape = vh !== undefined && vh < 500 && vw > vh;
  const useCompactMobileInsets =
    Boolean(params.isTouchHud) || isShortLandscape || (isPortrait && vw < 1024);

  if (useCompactMobileInsets) {
    if (params.activePhase === 'LOBBY_WARMUP') {
      return {
        top: safeTop + 100,
        bottom: Math.max(64, safeBottom + 60),
        left: Math.max(isPortrait ? 8 : 12, safeLeft),
        right: Math.max(isPortrait ? 8 : 12, safeRight),
      };
    }

    if (params.activePhase === 'PVE_TOWN') {
      return {
        top: safeTop + 46,
        bottom: Math.max(58, safeBottom + 54),
        left: Math.max(isPortrait ? 8 : 12, safeLeft),
        right: Math.max(isPortrait ? 8 : 12, safeRight),
      };
    }

    if (isPortrait) {
      // Compact portrait escape mode ("Continue in Portrait"): reserve only slim TouchHudHeader
      // (+ optional top-docked Boss bar) and narrow horizontal margins so fighters stay >= 28 CSS px.
      return {
        top: safeTop + (params.hasBossBar ? 62 : 46),
        bottom: Math.max(12, Math.round(safeBottom * 0.5)),
        left: Math.max(8, safeLeft),
        right: Math.max(8, safeRight),
      };
    }

    // Compact landscape mode (`844x390`, `667x375`, `960x540`, `840x690` touch/foldable):
    // translucent corner touch overlays never shrink the camera safe rect.
    return {
      top: safeTop + (params.hasBossBar ? 58 : 42),
      bottom: Math.max(12, Math.round(safeBottom * 0.5)),
      left: Math.max(12, safeLeft),
      right: Math.max(12, safeRight),
    };
  }

  const wide = vw >= 768;
  if (params.isBeltScrollCombat) {
    return {
      top: safeTop + (wide ? 108 : 114),
      bottom: safeBottom + (params.hasBossBar ? 76 : 24),
      left: Math.max(16, safeLeft),
      right: Math.max(16, safeRight),
    };
  }
  if (wide) {
    return {
      top: safeTop + (params.hasBossBar ? 116 : 62),
      bottom: safeBottom + (params.activePhase === 'LOBBY_WARMUP' ? 148 : 96),
      left: Math.max(16, safeLeft),
      right: Math.max(16, safeRight),
    };
  }
  return {
    top: safeTop + (params.hasBossBar ? 132 : 108),
    bottom: safeBottom + 96,
    left: Math.max(8, safeLeft),
    right: Math.max(8, safeRight),
  };
}

export function useArenaSafeInsets(
  rendererRef: MutableRefObject<ArenaRenderer | null>,
  isInRoom: boolean,
  activePhase: GamePhase,
  hasBossBar: boolean,
  isBeltScrollCombat: boolean,
): void {
  useEffect(() => {
    const syncSafeInsets = (invalidateProbe: boolean) => {
      const renderer = rendererRef.current;
      if (!renderer?.setSafeInsets) return;
      if (invalidateProbe) {
        invalidateSafeAreaInsetsCache();
      }
      const caps = readDeviceCapabilities();
      const isTouchHud = shouldActivateTouchHudHeader({
        inputMode: getActiveInputMode(),
        isTouchPrimary: caps.isTouchPrimary,
        viewportWidth: caps.viewportWidth,
      });
      renderer.setSafeInsets(
        computeArenaSafeInsets({
          isInRoom,
          activePhase,
          hasBossBar,
          isBeltScrollCombat,
          viewportWidth: caps.viewportWidth,
          viewportHeight: caps.viewportHeight,
          isTouchHud,
          safeAreaInsets: readSafeAreaInsetsFromDom(),
        }),
      );
    };

    const handleViewportChange = () => syncSafeInsets(true);
    const handleInputModeChange = () => syncSafeInsets(false);

    syncSafeInsets(true);
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('resize', handleViewportChange);
      window.addEventListener('orientationchange', handleViewportChange);
    }
    const vv = window.visualViewport;
    if (typeof vv?.addEventListener === 'function') {
      vv.addEventListener('resize', handleViewportChange);
    }
    const unsubscribeMode = subscribeActiveInputMode(handleInputModeChange);

    return () => {
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', handleViewportChange);
        window.removeEventListener('orientationchange', handleViewportChange);
      }
      if (typeof vv?.removeEventListener === 'function') {
        vv.removeEventListener('resize', handleViewportChange);
      }
      unsubscribeMode();
    };
  }, [isInRoom, activePhase, hasBossBar, isBeltScrollCombat, rendererRef]);
}
