import type { GamePhase, PackedPlayer } from '@monkeys-law/shared';
import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { Locale } from '../../i18n/index.js';
import { InputController } from '../../input/inputController.js';
import {
  LocalInputFeedbackTracker,
  isNeutralLocomotionState,
} from '../../render/arena/localInputFeedbackTracker.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import { createArenaRenderer } from '../../render/createArenaRenderer.js';
import type { FpsGovernor } from '../../render/fpsMonitor.js';
import { resolveGraphicsProfile } from '../../render/graphicsSettings.js';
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
import { useArenaSafeInsets } from './arenaSafeInsets.js';
import { resolveAimOriginPlayer } from './pveSessionHelpers.js';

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
  const hasBeltPlaneRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const renderer: ArenaRenderer = createArenaRenderer(canvas, {
      initialTier: resolvedGraphicsProfileRef?.current.tier,
    });
    renderer.setLocale?.(localeRef.current);
    renderer.setCameraMode(cameraModeRef.current);
    if (resolvedGraphicsProfileRef) {
      renderer.setGraphicsProfile?.(resolvedGraphicsProfileRef.current);
    }
    rendererRef.current = renderer;

    const handleResize = () => {
      renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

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

    const input = new InputController({
      onInputFrame: (frame) => {
        const nowMs = performance.now();
        feedbackTracker.onInputFrame(frame, latestLocalPlayerRef.current, nowMs);
        predictor.recordInputFrame(frame);
        transport.sendInput(frame);
      },
      canEmitInput: () => syncJoinedState(),
      getLocalPlayerScreenPos: () => {
        const p = resolveAimOriginPlayer(
          sampledLocalPlayerRef.current,
          latestLocalPlayerRef.current,
        );
        if (!p) {
          return renderer.worldToScreen(0, 0);
        }
        const zOff = hasBeltPlaneRef.current || isBeltScrollCombatRef.current ? (p.z ?? 0) : 0;
        return renderer.worldToScreen(p.x, p.y + zOff);
      },
      onLocalJump: () => {
        const nowMs = performance.now();
        const jumpCtx = predictor.getJumpFeedbackContext(latestLocalPlayerRef.current);
        if (jumpCtx) {
          const p = jumpCtx.player;
          const zOff = hasBeltPlaneRef.current || isBeltScrollCombatRef.current ? (p.z ?? 0) : 0;
          renderer.triggerLocalJumpFeedback(p.x, p.y + zOff, p.color);
          sfx.play(jumpCtx.sfxId, { vol: 0.55 });
          predictor.recordLocalJumpSfx(jumpCtx.sfxId, p.x, p.y + zOff, nowMs);
        }
      },
      onLocalAttack: (ctx) => {
        const p = latestLocalPlayerRef.current;
        if (p && p.lifecycle === 'ALIVE' && isNeutralLocomotionState(p.actionState)) {
          const facing = feedbackTracker.resolveActionFacing(ctx?.moveX, p, performance.now());
          renderer.triggerLocalAttackFeedback(facing, p.color);
        }
      },
      onLocalSpecial: (ctx) => {
        const p = latestLocalPlayerRef.current;
        if (
          p &&
          p.lifecycle === 'ALIVE' &&
          isNeutralLocomotionState(p.actionState) &&
          p.abilityCooldownRatio <= 0.05
        ) {
          const facing = feedbackTracker.resolveActionFacing(ctx?.moveX, p, performance.now());
          renderer.triggerLocalSpecialFeedback(facing, p.color);
        }
      },
      onLocalDownSkill: (ctx) => {
        const p = latestLocalPlayerRef.current;
        if (
          p &&
          p.lifecycle === 'ALIVE' &&
          isNeutralLocomotionState(p.actionState) &&
          (p.downSpecialCooldownRatio ?? 0) <= 0.05
        ) {
          const facing = feedbackTracker.resolveActionFacing(ctx?.moveX, p, performance.now());
          renderer.triggerLocalSpecialFeedback(facing, p.color);
        }
      },
      onLocalUltimate: (ctx) => {
        const p = latestLocalPlayerRef.current;
        if (
          p &&
          p.lifecycle === 'ALIVE' &&
          isNeutralLocomotionState(p.actionState) &&
          (p.ultimateCharge ?? 0) >= 100
        ) {
          const facing = feedbackTracker.resolveActionFacing(ctx?.moveX, p, performance.now());
          renderer.triggerLocalUltimateFeedback?.(facing, p.color);
        }
      },
      onLocalThrowItem: (ctx) => {
        const p = latestLocalPlayerRef.current;
        if (
          p &&
          p.lifecycle === 'ALIVE' &&
          isNeutralLocomotionState(p.actionState) &&
          p.heldItem &&
          p.heldItemUses > 0
        ) {
          const facing = feedbackTracker.resolveActionFacing(ctx?.moveX, p, performance.now());
          renderer.triggerLocalAttackFeedback(facing, p.color);
        }
      },
      onUserGesture: () => {
        sfx.unlock();
      },
    });
    inputRef.current = input;
    input.setBeltScrollMode(isBeltScrollCombatRef.current);
    input.attach(window, canvas);

    let rafId = 0;
    let lastNow = performance.now();
    let lastAppliedShowMinimap: boolean | null =
      resolvedGraphicsProfileRef?.current.showMinimap ?? null;
    let lastAppliedBaseProfile: ResolvedGraphicsProfile | null =
      resolvedGraphicsProfileRef?.current ?? null;

    const loop = (now: number) => {
      syncJoinedState();
      const rawDtMs = now - lastNow;
      const dtSec = Math.min(0.05, Math.max(0, rawDtMs / 1000));
      lastNow = now;

      if (pauseCanvasRenderRef.current) {
        rafId = window.requestAnimationFrame(loop);
        return;
      }

      if (fpsGovernor && graphicsSettingsRef && resolvedGraphicsProfileRef) {
        const isHidden = typeof document !== 'undefined' && document.hidden;
        const govSnap = fpsGovernor.recordFrame(rawDtMs, now, isHidden);
        const curSettings = graphicsSettingsRef.current;
        if (curSettings.preset === 'auto' && govSnap.tierChanged) {
          const nextProfile = resolveGraphicsProfile(curSettings, govSnap.effectiveTier);
          resolvedGraphicsProfileRef.current = nextProfile;
          const appliedProfile =
            lastAppliedShowMinimap === false && nextProfile.showMinimap
              ? { ...nextProfile, showMinimap: false }
              : nextProfile;
          renderer.setGraphicsProfile?.(appliedProfile);
          onAutoTierChanged?.(govSnap.effectiveTier);
        }
        renderer.setCurrentFps?.(resolvedGraphicsProfileRef.current.showFps ? govSnap.fps : null);
        renderer.setPacketLossPct?.(
          resolvedGraphicsProfileRef.current.showPacketLoss ? transport.getPacketLossPct() : null,
        );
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
        const baseProfile = resolvedGraphicsProfileRef.current;
        const desiredMinimap = inBeltScrollActive ? false : baseProfile.showMinimap;
        if (desiredMinimap !== lastAppliedShowMinimap || baseProfile !== lastAppliedBaseProfile) {
          lastAppliedShowMinimap = desiredMinimap;
          lastAppliedBaseProfile = baseProfile;
          renderer.setGraphicsProfile?.(
            desiredMinimap === baseProfile.showMinimap
              ? baseProfile
              : { ...baseProfile, showMinimap: desiredMinimap },
          );
        }
      }
      const activeLocalId = localPlayerIdRef.current;
      renderer.render(sampledSnapshot, now, dtSec, activeLocalId);

      const sampledLocal =
        sampledSnapshot && activeLocalId
          ? (sampledSnapshot.players.find((p) => p.id === activeLocalId) ?? null)
          : null;
      sampledLocalPlayerRef.current = sampledLocal;
      syncSfxListenerForCameraMode(sfx, cameraModeRef.current, sampledLocal, renderer);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      interpolator.attachLocalPredictor(null);
      predictor.reset();
      feedbackTracker.reset();
      input.detach();
      renderer.dispose();
      sampledLocalPlayerRef.current = null;
      rendererRef.current = null;
      inputRef.current = null;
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
    pauseCanvasRenderRef.current = pauseCanvasRender;
  }, [pauseCanvasRender]);

  useEffect(() => {
    isBeltScrollCombatRef.current = isBeltScrollCombat;
    if (isBeltScrollCombat) {
      inputRef.current?.setBeltScrollMode(true);
    }
  }, [inputRef, isBeltScrollCombat]);

  useArenaSafeInsets(rendererRef, isInRoom, activePhase, hasBossBar, isBeltScrollCombat);
}
