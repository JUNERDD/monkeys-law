import type { GamePhase } from '@monkeys-law/shared';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputController } from '../../input/inputController.js';
import { getInitialInputMode } from '../../input/touchCapabilities.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GraphicsQualityTier } from '../../render/graphicsSettings.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { buildMobileDiagnosticsSnapshot, recordDiagnosticEvent } from './mobileDiagnostics.js';
import type { MobileDiagnosticsSnapshot } from './mobileDiagnostics.js';
import { useDeviceCapabilities } from './useDeviceCapabilities.js';
import { useWakeLock } from './useWakeLock.js';

export const IOS_A2HS_DISMISSED_STORAGE_KEY = 'monkeys_law_ios_a2hs_dismissed_v1';

export const COMBAT_ORIENTATION_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
  'ROUND_END',
]);

export function isCombatOrientationPhase(phase: GamePhase): boolean {
  return COMBAT_ORIENTATION_PHASES.has(phase);
}

export interface OrientationGuardCondition {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly isTouchPrimary: boolean;
  readonly isPortrait: boolean;
  readonly dismissed: boolean;
}

/**
 * Orientation guard triggers ONLY during active combat phases (`ROUND_INTRO`, `ROUND_ACTIVE`,
 * `WAVE_CLEAR`, `ROUND_END`) on portrait touch devices — NEVER on StartScreen, Lobby,
 * WorldMap, Town, WishModal, or MatchAwards.
 */
export function shouldShowOrientationGuard(cond: OrientationGuardCondition): boolean {
  return (
    cond.isInRoom &&
    !cond.dismissed &&
    cond.isTouchPrimary &&
    cond.isPortrait &&
    isCombatOrientationPhase(cond.activePhase)
  );
}

export interface FullscreenEnv {
  readonly document?: {
    readonly fullscreenElement?: Element | null;
    readonly documentElement?: {
      readonly requestFullscreen?: () => Promise<void> | void;
    } | null;
  } | null;
  readonly screen?: {
    readonly orientation?: {
      readonly lock?: (orientation: string) => Promise<void>;
    } | null;
  } | null;
  readonly navigator?: {
    readonly userAgent?: string;
    readonly platform?: string;
    readonly maxTouchPoints?: number;
  } | null;
}

export interface IosInstallHintEnv {
  readonly window?: {
    readonly matchMedia?: (query: string) => { readonly matches: boolean };
  } | null;
  readonly navigator?: {
    readonly userAgent?: string;
    readonly platform?: string;
    readonly maxTouchPoints?: number;
    readonly standalone?: boolean;
  } | null;
  readonly storage?: Pick<Storage, 'getItem'> | null;
}

export function isIosSafariEnvironment(env?: {
  readonly navigator?: {
    readonly userAgent?: string;
    readonly platform?: string;
    readonly maxTouchPoints?: number;
  } | null;
}): boolean {
  const nav =
    env && 'navigator' in env
      ? env.navigator
      : typeof navigator !== 'undefined'
        ? (navigator as { userAgent?: string; platform?: string; maxTouchPoints?: number })
        : null;
  const ua = nav?.userAgent ?? '';
  if (!ua) return false;
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(ua) || (nav?.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
  if (!isIosDevice) return false;
  return (
    /Safari/i.test(ua) &&
    !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|EdgA|OPiOS|OPR\/|Firefox|MicroMessenger|QQ\//i.test(
      ua,
    )
  );
}

export function isStandaloneDisplayMode(env?: IosInstallHintEnv): boolean {
  const nav =
    env && 'navigator' in env
      ? env.navigator
      : typeof navigator !== 'undefined'
        ? (navigator as { standalone?: boolean })
        : null;
  if (nav?.standalone === true) return true;
  const win = env && 'window' in env ? env.window : typeof window !== 'undefined' ? window : null;
  if (win && typeof win.matchMedia === 'function') {
    try {
      return Boolean(win.matchMedia('(display-mode: standalone)').matches);
    } catch {
      return false;
    }
  }
  return false;
}

export function readIosInstallHintDismissed(storage?: Pick<Storage, 'getItem'> | null): boolean {
  const store =
    storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
  if (!store) return false;
  try {
    return store.getItem(IOS_A2HS_DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistIosInstallHintDismissed(storage?: Pick<Storage, 'setItem'> | null): void {
  const store =
    storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
  if (!store) return;
  try {
    store.setItem(IOS_A2HS_DISMISSED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function shouldShowIosInstallHint(env?: IosInstallHintEnv): boolean {
  return (
    isIosSafariEnvironment(env) &&
    !isStandaloneDisplayMode(env) &&
    !readIosInstallHintDismissed(env?.storage)
  );
}

export function canRequestFullscreen(env?: FullscreenEnv): boolean {
  if (isIosSafariEnvironment(env)) return false;
  const doc =
    env && 'document' in env ? env.document : typeof document !== 'undefined' ? document : null;
  if (!doc || doc.fullscreenElement) return false;
  return typeof doc.documentElement?.requestFullscreen === 'function';
}

export async function requestFullscreenSafe(env?: FullscreenEnv): Promise<boolean> {
  const doc =
    env && 'document' in env ? env.document : typeof document !== 'undefined' ? document : null;
  const req = doc?.documentElement?.requestFullscreen;
  if (typeof req !== 'function') return false;
  try {
    await Promise.resolve(req.call(doc?.documentElement));
    const scr =
      env && 'screen' in env
        ? env.screen
        : typeof screen !== 'undefined'
          ? (screen as unknown as NonNullable<FullscreenEnv['screen']>)
          : null;
    try {
      await scr?.orientation?.lock?.('landscape');
    } catch {
      // Orientation lock is optional and unsupported on many browsers
    }
    return true;
  } catch {
    return false;
  }
}

export const InputModeContext = createContext<InputMode | null>(null);
export const InputModeProvider = InputModeContext.Provider;

/**
 * Resolves the active input mode (`'keyboard' | 'gamepad' | 'touch'`).
 * Explicit `override` wins, followed by live `InputModeProvider` state from `App`,
 * falling back to `getInitialInputMode()` for standalone component renders.
 */
export function useInputMode(override?: InputMode): InputMode {
  const fromContext = useContext(InputModeContext);
  if (override !== undefined) return override;
  if (fromContext !== null) return fromContext;
  return getInitialInputMode();
}

export function resolveAudioDiagnosticsState(
  sfx: SfxEngine,
  muted: boolean,
  musicMuted: boolean,
): string {
  if (muted) return 'muted';
  const track = sfx.getActiveBgmTrack() ?? 'none';
  const voices = sfx.getActiveVoiceCount();
  return musicMuted ? `sfx-only(voices=${voices})` : `active(bgm=${track},voices=${voices})`;
}

export interface UseMobileShellEffectsParams {
  readonly inputRef: MutableRefObject<InputController | null>;
  readonly sfx: SfxEngine;
  readonly isInRoom: boolean;
  readonly roomId: string | null;
  readonly roomCode: string | null;
  readonly activePhase: GamePhase;
  readonly connectionState: ConnectionState;
  readonly hardwareTier: GraphicsQualityTier;
  readonly activeTier: GraphicsQualityTier;
  readonly muted: boolean;
  readonly musicMuted: boolean;
}

export interface MobileShellEffectsState {
  readonly inputMode: InputMode;
  readonly isTouchPrimary: boolean;
  readonly isPortrait: boolean;
  readonly portraitDismissed: boolean;
  readonly orientationGuardActive: boolean;
  readonly dismissPortraitGuard: () => void;
  readonly iosInstallHintVisible: boolean;
  readonly dismissIosInstallHint: () => void;
  readonly getDiagnosticsSnapshot: () => MobileDiagnosticsSnapshot;
}

/**
 * Consolidates mobile shell side-effects extracted out of `App.tsx`:
 * - Subscribes to `InputController` for live `keyboard | gamepad | touch` mode changes.
 * - Acquires a leak-safe Screen Wake Lock during active in-room sessions.
 * - Tracks per-room "Continue in Portrait" dismissal for the combat-only orientation guard.
 * - Manages the one-time dismissible iOS Safari Add-to-Home-Screen hint.
 * - Records sanitized transport/render/audio/input events into the 25-entry diagnostics buffer.
 */
export function useMobileShellEffects({
  inputRef,
  sfx,
  isInRoom,
  roomId,
  roomCode,
  activePhase,
  connectionState,
  hardwareTier,
  activeTier,
  muted,
  musicMuted,
}: UseMobileShellEffectsParams): MobileShellEffectsState {
  const { isTouchPrimary, isPortrait } = useDeviceCapabilities();
  const [inputMode, setInputMode] = useState<InputMode>(getInitialInputMode);
  const [dismissedRoomId, setDismissedRoomId] = useState<string | null>(null);
  const [iosInstallHintVisible, setIosInstallHintVisible] = useState<boolean>(() =>
    shouldShowIosInstallHint(),
  );

  useEffect(() => {
    const controller = inputRef.current;
    if (!controller) return;
    setInputMode(controller.getInputMode());
    return controller.subscribeInputMode(setInputMode);
  }, [inputRef, isInRoom, activePhase]);

  useWakeLock(isInRoom);

  const portraitDismissed = Boolean(isInRoom && roomId !== null && dismissedRoomId === roomId);
  const orientationGuardActive = shouldShowOrientationGuard({
    isInRoom,
    activePhase,
    isTouchPrimary,
    isPortrait,
    dismissed: portraitDismissed,
  });
  const dismissPortraitGuard = useCallback(() => {
    setDismissedRoomId(roomId ?? '__session__');
    recordDiagnosticEvent('shell', 'orientation_guard_continue_portrait', activePhase);
  }, [roomId, activePhase]);

  const dismissIosInstallHint = useCallback(() => {
    setIosInstallHintVisible(false);
    persistIosInstallHintDismissed();
    recordDiagnosticEvent('shell', 'ios_a2hs_hint_dismissed');
  }, []);

  useEffect(() => {
    recordDiagnosticEvent(
      'transport',
      `ws:${connectionState}`,
      `phase=${activePhase}`,
      roomCode ? [roomCode] : undefined,
    );
  }, [connectionState, activePhase, roomCode]);

  useEffect(() => {
    recordDiagnosticEvent('render', `tier:${activeTier}`, `hw=${hardwareTier}`);
  }, [activeTier, hardwareTier]);

  useEffect(() => {
    recordDiagnosticEvent('input', `mode:${inputMode}`);
  }, [inputMode]);

  useEffect(() => {
    recordDiagnosticEvent('audio', muted ? 'muted' : musicMuted ? 'music_muted' : 'unmuted');
  }, [muted, musicMuted]);

  const getDiagnosticsSnapshot = useCallback((): MobileDiagnosticsSnapshot => {
    return buildMobileDiagnosticsSnapshot({
      hardwareTier,
      activeTier,
      inputMode,
      audioState: resolveAudioDiagnosticsState(sfx, muted, musicMuted),
      wsState: connectionState,
      ...(roomCode ? { extraSecrets: [roomCode] } : {}),
    });
  }, [hardwareTier, activeTier, inputMode, sfx, muted, musicMuted, connectionState, roomCode]);

  return {
    inputMode,
    isTouchPrimary,
    isPortrait,
    portraitDismissed,
    orientationGuardActive,
    dismissPortraitGuard,
    iosInstallHintVisible,
    dismissIosInstallHint,
    getDiagnosticsSnapshot,
  };
}
