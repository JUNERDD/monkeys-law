import type { GamePhase, PackedPlayer } from '@monkeys-law/shared';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import { InputController } from '../../input/inputController.js';
import {
  isNeutralLocomotionState,
  type LocalInputFeedbackTracker,
} from '../../render/arena/localInputFeedbackTracker.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import type { FpsGovernor } from '../../render/fpsMonitor.js';
import { resolveGraphicsProfile } from '../../render/graphicsSettings.js';
import type {
  GraphicsQualityTier,
  GraphicsSettings,
  ResolvedGraphicsProfile,
} from '../../render/graphicsSettings.js';
import type { LocalPlayerPredictor } from '../../render/interpolator/localPredictor.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import {
  COMPACT_VIEWPORT_BREAKPOINT_PX,
  SHORT_LANDSCAPE_MAX_HEIGHT_PX,
} from '../mobile/useDeviceCapabilities.js';
import { isMatchActivePhase } from './phaseFlags.js';
import { resolveAimOriginPlayer } from './pveSessionHelpers.js';

/** Hides the canvas minimap during belt-scroll combat or compact mobile lobby where top bars sit. */
export function shouldHideMinimapForViewport(
  phase: GamePhase | undefined,
  inBeltScrollActive: boolean,
  isMobileDevice: boolean,
  canvas: Pick<HTMLCanvasElement, 'clientWidth' | 'clientHeight'>,
): boolean {
  if (inBeltScrollActive) return true;
  if (phase !== 'LOBBY_WARMUP') return false;
  if (isMobileDevice) return true;
  const layout = readCanvasLayoutSize(canvas);
  return (
    layout !== null &&
    (layout.width < COMPACT_VIEWPORT_BREAKPOINT_PX || layout.height < SHORT_LANDSCAPE_MAX_HEIGHT_PX)
  );
}

export interface MinimapProfileSyncState {
  lastAppliedShowMinimap: boolean | null;
  lastAppliedBaseProfile: ResolvedGraphicsProfile | null;
}

export function syncMinimapProfileOverride(params: {
  readonly baseProfile: ResolvedGraphicsProfile;
  readonly phase: GamePhase | undefined;
  readonly inBeltScrollActive: boolean;
  readonly isMobileDevice: boolean;
  readonly canvas: Pick<HTMLCanvasElement, 'clientWidth' | 'clientHeight'>;
  readonly renderer: ArenaRenderer;
  readonly state: MinimapProfileSyncState;
}): void {
  const { baseProfile, phase, inBeltScrollActive, isMobileDevice, canvas, renderer, state } =
    params;
  const hideMinimap = shouldHideMinimapForViewport(
    phase,
    inBeltScrollActive,
    isMobileDevice,
    canvas,
  );
  const desiredMinimap = hideMinimap ? false : baseProfile.showMinimap;
  if (
    desiredMinimap === state.lastAppliedShowMinimap &&
    baseProfile === state.lastAppliedBaseProfile
  ) {
    return;
  }
  state.lastAppliedShowMinimap = desiredMinimap;
  state.lastAppliedBaseProfile = baseProfile;
  renderer.setGraphicsProfile?.(
    desiredMinimap === baseProfile.showMinimap
      ? baseProfile
      : { ...baseProfile, showMinimap: desiredMinimap },
  );
}

export interface CanvasResizeGuardState {
  clientWidth: number;
  clientHeight: number;
  dpr: number;
}

export function createCanvasResizeGuard(): CanvasResizeGuardState {
  return { clientWidth: 0, clientHeight: 0, dpr: 0 };
}

/**
 * Reads layout dimensions strictly from `canvas.clientWidth` / `canvas.clientHeight`
 * (never `visualViewport.height`, which shrinks when a mobile IME opens).
 * Falls back to `window.innerWidth`/`innerHeight` only when the canvas has 0x0 unlaid-out metrics.
 */
export function readCanvasLayoutSize(
  canvas: Pick<HTMLCanvasElement, 'clientWidth' | 'clientHeight'>,
): { readonly width: number; readonly height: number } | null {
  const cw = Math.floor(canvas.clientWidth);
  const ch = Math.floor(canvas.clientHeight);
  if (cw > 0 && ch > 0) {
    return { width: cw, height: ch };
  }
  if (typeof window !== 'undefined') {
    const ww = Math.floor(window.innerWidth);
    const wh = Math.floor(window.innerHeight);
    if (ww > 0 && wh > 0) {
      return { width: ww, height: wh };
    }
  }
  return null;
}

/** Resizes the renderer backing buffer only when layout width, height, or DPR actually changed. */
export function syncCanvasBackingSizeIfChanged(
  canvas: Pick<HTMLCanvasElement, 'clientWidth' | 'clientHeight'>,
  renderer: Pick<ArenaRenderer, 'resize'>,
  guard: CanvasResizeGuardState,
): boolean {
  const layout = readCanvasLayoutSize(canvas);
  if (!layout) return false;
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
  const dpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  if (
    guard.clientWidth === layout.width &&
    guard.clientHeight === layout.height &&
    guard.dpr === dpr
  ) {
    return false;
  }
  guard.clientWidth = layout.width;
  guard.clientHeight = layout.height;
  guard.dpr = dpr;
  renderer.resize(layout.width, layout.height, dpr);
  return true;
}

/** Gates `FpsGovernor` tier upgrades strictly to active in-room combat phases. */
export function shouldAllowGovernorUpgrade(isInRoom: boolean, activePhase: GamePhase): boolean {
  return isInRoom && isMatchActivePhase(activePhase);
}

export interface StepGovernorTelemetryParams {
  readonly fpsGovernor: FpsGovernor;
  readonly graphicsSettingsRef: MutableRefObject<GraphicsSettings>;
  readonly resolvedGraphicsProfileRef: MutableRefObject<ResolvedGraphicsProfile>;
  readonly renderer: ArenaRenderer;
  readonly transport: GameTransport;
  readonly rawDtMs: number;
  readonly nowMs: number;
  readonly isHidden: boolean;
  readonly allowUpgrade: boolean;
  readonly pacedTargetFrameMs?: number;
  readonly isMobile: boolean;
  readonly lastAppliedShowMinimap: boolean | null;
  readonly onAutoTierChanged?: (nextTier: GraphicsQualityTier) => void;
}

export function stepGovernorAndTelemetry({
  fpsGovernor,
  graphicsSettingsRef,
  resolvedGraphicsProfileRef,
  renderer,
  transport,
  rawDtMs,
  nowMs,
  isHidden,
  allowUpgrade,
  pacedTargetFrameMs,
  isMobile,
  lastAppliedShowMinimap,
  onAutoTierChanged,
}: StepGovernorTelemetryParams): void {
  const govSnap = fpsGovernor.recordFrame(rawDtMs, nowMs, isHidden, {
    allowUpgrade,
    pacedTargetFrameMs,
  });
  const curSettings = graphicsSettingsRef.current;
  if (curSettings.preset === 'auto' && govSnap.tierChanged) {
    const nextProfile = resolveGraphicsProfile(curSettings, govSnap.effectiveTier, { isMobile });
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
    resolvedGraphicsProfileRef.current.showPacketLoss && !transport.isLocalSolo?.()
      ? transport.getPacketLossPct()
      : null,
  );
}

export interface CreateArenaInputControllerParams {
  readonly renderer: ArenaRenderer;
  readonly sfx: SfxEngine;
  readonly transport: GameTransport;
  readonly feedbackTracker: LocalInputFeedbackTracker;
  readonly predictor: LocalPlayerPredictor;
  readonly latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly sampledLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly hasBeltPlaneRef: MutableRefObject<boolean>;
  readonly isBeltScrollCombatRef: MutableRefObject<boolean>;
  readonly syncJoinedState: () => boolean;
}

export function createArenaInputController({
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
}: CreateArenaInputControllerParams): InputController {
  return new InputController({
    onInputFrame: (frame) => {
      const nowMs = performance.now();
      feedbackTracker.onInputFrame(frame, latestLocalPlayerRef.current, nowMs);
      predictor.recordInputFrame(frame);
      transport.sendInput(frame);
    },
    canEmitInput: () => syncJoinedState(),
    getLocalPlayerScreenPos: () => {
      const p = resolveAimOriginPlayer(sampledLocalPlayerRef.current, latestLocalPlayerRef.current);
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
        sfx.play(jumpCtx.sfxId, { vol: 0.55, focus: 'self' });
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
}
