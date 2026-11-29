import type { GamePhase, PackedPlayer } from '@monkeys-law/shared';
import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { Locale } from '../../i18n/index.js';
import type { InputController } from '../../input/inputController.js';
import { LocalInputFeedbackTracker } from '../../render/arena/localInputFeedbackTracker.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import { createArenaRenderer } from '../../render/createArenaRenderer.js';
import type { FpsGovernor } from '../../render/fpsMonitor.js';
import { MobileRafPacer } from '../../render/framePacing.js';
import { isMobileGraphicsDevice } from '../../render/graphicsSettings.js';
import type {
  GraphicsQualityTier,
  GraphicsSettings,
  ResolvedGraphicsProfile,
} from '../../render/graphicsSettings.js';
import type { SnapshotInterpolator } from '../../render/interpolator.js';
import { LocalPlayerPredictor } from '../../render/interpolator/localPredictor.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { syncSfxListenerForCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { publishActiveInputMode } from '../mobile/touchHudMode.js';
import { publishArenaInputController } from '../touch/ArenaTouchOverlayBridge.js';
import {
  createArenaInputController,
  createCanvasResizeGuard,
  shouldAllowGovernorUpgrade,
  stepGovernorAndTelemetry,
  syncCanvasBackingSizeIfChanged,
  syncMinimapProfileOverride,
} from './arenaLoopHelpers.js';
import { useArenaSafeInsets } from './arenaSafeInsets.js';

export interface UseArenaCanvasLoopParams {
  readonly canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  readonly rendererRef: MutableRefObject<ArenaRenderer | null>;
  readonly inputRef: MutableRefObject<InputController | null>;
  readonly localeRef: MutableRefObject<Locale>;
  readonly cameraModeRef: MutableRefObject<CameraMode>;
  readonly graphicsSettingsRef?: MutableRefObject<GraphicsSettings>;
  readonly resolvedGraphicsProfileRef?: MutableRefObject<ResolvedGraphicsProfile>;
  readonly fpsGovernor?: FpsGovernor;
  readonly onAutoTierChanged?: (nextTier: GraphicsQualityTier) => void;
  readonly localPlayerIdRef: MutableRefObject<string | null>;
  readonly latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly sampledLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly interpolator: SnapshotInterpolator;
  readonly sfx: SfxEngine;
  readonly transport: GameTransport;
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly hasBossBar: boolean;
  readonly isBeltScrollCombat?: boolean;
  readonly modalBlocking: boolean;
  readonly pauseCanvasRender?: boolean;
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden === true;
}

export function useArenaCanvasLoop({
  canvasRef,
  rendererRef,
  inputRef,
  localeRef,
  cameraModeRef,
  graphicsSettingsRef,
  resolvedGraphicsProfileRef,
  fpsGovernor,
  onAutoTierChanged,
  localPlayerIdRef,
  latestLocalPlayerRef,
  sampledLocalPlayerRef,
  interpolator,
  sfx,
  transport,
  isInRoom,
  activePhase,
  hasBossBar,
  isBeltScrollCombat = false,
  modalBlocking,
  pauseCanvasRender = false,
}: UseArenaCanvasLoopParams): void {
  const isBeltScrollCombatRef = useRef(isBeltScrollCombat);
  const pauseCanvasRenderRef = useRef(pauseCanvasRender);
  const syncFrameScheduling = useRef<(() => void) | null>(null);
  const activePhaseRef = useRef(activePhase);
  const isInRoomRef = useRef(isInRoom);
  const hasBeltPlaneRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const isMobileDevice = isMobileGraphicsDevice();
    const renderer: ArenaRenderer = createArenaRenderer(canvas, {
      initialTier: resolvedGraphicsProfileRef?.current.tier,
    });
    renderer.setLocale?.(localeRef.current);
    renderer.setCameraMode(cameraModeRef.current);
    if (resolvedGraphicsProfileRef) {
      renderer.setGraphicsProfile?.(resolvedGraphicsProfileRef.current);
    }
    rendererRef.current = renderer;

    const resizeGuard = createCanvasResizeGuard();
    const syncSize = () => syncCanvasBackingSizeIfChanged(canvas, renderer, resizeGuard);
    syncSize();
    // Read layout after the browser measures it, outside combat frames that also update the HUD.
    const sizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncSize);
    sizeObserver?.observe(canvas);

    const feedbackTracker = new LocalInputFeedbackTracker();
    const predictor = new LocalPlayerPredictor();
    interpolator.attachLocalPredictor(predictor);
    let wasJoined = transport.isJoined();
    const syncJoinedState = (): boolean => {
      const joined = transport.isJoined();
      if (wasJoined && !joined) {
        predictor.reset();
        feedbackTracker.reset();
      }
      wasJoined = joined;
      return joined;
    };

    const input = createArenaInputController({
      renderer,
      sfx,
      transport,
      feedbackTracker,
      predictor,
      latestLocalPlayerRef,
      sampledLocalPlayerRef,
      hasBeltPlaneRef,
      isBeltScrollCombatRef,
      syncJoinedState,
    });
    inputRef.current = input;
    publishArenaInputController(input);
    input.setBeltScrollMode(isBeltScrollCombatRef.current);
    let pollingInput = isInRoomRef.current && !isDocumentHidden();
    input.attach(window, canvas, pollingInput);
    publishActiveInputMode(input.getInputMode());
    const unsubscribeInputMode = input.subscribeInputMode(publishActiveInputMode);

    const pacer = new MobileRafPacer();
    let rafId = 0;
    let disposed = false;
    let lastNow = performance.now();
    const minimapSync = {
      lastAppliedShowMinimap: resolvedGraphicsProfileRef?.current.showMinimap ?? null,
      lastAppliedBaseProfile: resolvedGraphicsProfileRef?.current ?? null,
    };

    const scheduleNextFrame = () => {
      if (disposed || rafId !== 0 || isDocumentHidden() || pauseCanvasRenderRef.current) {
        return;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const cancelPendingFrame = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = (now: number) => {
      rafId = 0;
      if (disposed || isDocumentHidden() || pauseCanvasRenderRef.current) {
        return;
      }
      syncJoinedState();

      const pacingEnabled = isMobileDevice && !graphicsSettingsRef?.current.highRefreshMode;
      const pacing = pacer.evaluateFrame(now, pacingEnabled);
      if (pacing.shouldSkip) {
        // Keep lastNow intact so the next rendered frame receives the full ~16.67ms delta.
        scheduleNextFrame();
        return;
      }

      const rawDtMs = now - lastNow;
      const dtSec = Math.min(0.05, Math.max(0, rawDtMs / 1000));
      lastNow = now;

      if (!sizeObserver || resizeGuard.dpr !== window.devicePixelRatio) syncSize();

      if (fpsGovernor && graphicsSettingsRef && resolvedGraphicsProfileRef) {
        stepGovernorAndTelemetry({
          fpsGovernor,
          graphicsSettingsRef,
          resolvedGraphicsProfileRef,
          renderer,
          transport,
          rawDtMs,
          nowMs: now,
          isHidden: false,
          allowUpgrade: shouldAllowGovernorUpgrade(isInRoomRef.current, activePhaseRef.current),
          pacedTargetFrameMs: pacing.pacedTargetFrameMs,
          isMobile: isMobileDevice,
          lastAppliedShowMinimap: minimapSync.lastAppliedShowMinimap,
          onAutoTierChanged,
        });
      }

      const aim = input.getLocalAim();
      const localFb = feedbackTracker.sampleFeedback(now, latestLocalPlayerRef.current);
      const sampled = interpolator.sample(now, {
        playerId: localPlayerIdRef.current,
        aimX: aim.aimX,
        aimY: aim.aimY,
        hasAim: aim.hasAim,
        predictionDtSec: dtSec,
        ...localFb,
      });

      const sampledSnapshot = sampled?.snapshot ?? null;
      const hasBeltPlane = Boolean(sampledSnapshot?.arena.beltPlane);
      hasBeltPlaneRef.current = hasBeltPlane;
      const inBeltScrollActive = Boolean(
        (hasBeltPlane || sampledSnapshot?.pveState?.stageStyle === 'belt_scroll') &&
        (sampledSnapshot?.phase === 'ROUND_ACTIVE' ||
          sampledSnapshot?.phase === 'ROUND_INTRO' ||
          sampledSnapshot?.phase === 'ROUND_END' ||
          sampledSnapshot?.phase === 'WAVE_CLEAR'),
      );
      input.setBeltScrollMode(isBeltScrollCombatRef.current || hasBeltPlane);
      if (resolvedGraphicsProfileRef) {
        syncMinimapProfileOverride({
          baseProfile: resolvedGraphicsProfileRef.current,
          phase: sampledSnapshot?.phase,
          inBeltScrollActive,
          isMobileDevice,
          canvas: resizeGuard,
          renderer,
          state: minimapSync,
        });
      }
      const activeLocalId = localPlayerIdRef.current;
      renderer.render(sampledSnapshot, now, dtSec, activeLocalId);

      const sampledLocal =
        sampledSnapshot && activeLocalId
          ? (sampledSnapshot.players.find((p) => p.id === activeLocalId) ?? null)
          : null;
      sampledLocalPlayerRef.current = sampledLocal;
      syncSfxListenerForCameraMode(sfx, cameraModeRef.current, sampledLocal, renderer);
      scheduleNextFrame();
    };

    const syncScheduling = () => {
      if (disposed) return;
      syncJoinedState();
      const hidden = isDocumentHidden();
      const shouldPoll = isInRoomRef.current && !hidden;
      if (pollingInput !== shouldPoll) {
        pollingInput = shouldPoll;
        input.setFramePolling(shouldPoll);
      }
      pacer.reset();
      fpsGovernor?.resetFrameTimers();
      lastNow = performance.now();
      if (hidden || pauseCanvasRenderRef.current) cancelPendingFrame();
      else scheduleNextFrame();
    };

    syncFrameScheduling.current = syncScheduling;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', syncScheduling);
    }
    scheduleNextFrame();

    return () => {
      disposed = true;
      syncFrameScheduling.current = null;
      cancelPendingFrame();
      sizeObserver?.disconnect();
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', syncScheduling);
      }
      interpolator.attachLocalPredictor(null);
      predictor.reset();
      feedbackTracker.reset();
      unsubscribeInputMode();
      publishActiveInputMode(undefined);
      input.detach();
      renderer.dispose();
      sampledLocalPlayerRef.current = null;
      rendererRef.current = null;
      inputRef.current = null;
      publishArenaInputController(null);
    };
  }, [
    cameraModeRef,
    canvasRef,
    fpsGovernor,
    graphicsSettingsRef,
    inputRef,
    interpolator,
    latestLocalPlayerRef,
    localPlayerIdRef,
    localeRef,
    onAutoTierChanged,
    rendererRef,
    resolvedGraphicsProfileRef,
    sampledLocalPlayerRef,
    sfx,
    transport,
  ]);

  useEffect(() => {
    inputRef.current?.setPaused(modalBlocking);
  }, [inputRef, modalBlocking]);

  useEffect(() => {
    if (pauseCanvasRenderRef.current !== pauseCanvasRender || isInRoomRef.current !== isInRoom) {
      pauseCanvasRenderRef.current = pauseCanvasRender;
      isInRoomRef.current = isInRoom;
      syncFrameScheduling.current?.();
    }
    activePhaseRef.current = activePhase;
    isBeltScrollCombatRef.current = isBeltScrollCombat;
    if (isBeltScrollCombat) {
      inputRef.current?.setBeltScrollMode(true);
    }
  }, [activePhase, inputRef, isBeltScrollCombat, isInRoom, pauseCanvasRender]);

  useArenaSafeInsets(rendererRef, isInRoom, activePhase, hasBossBar, isBeltScrollCombat);
}
