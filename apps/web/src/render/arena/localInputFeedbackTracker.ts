import { normalize2D } from '@monkeys-law/shared';
import type { PackedPlayer, PlayerActionState } from '@monkeys-law/shared';
import type { InputFramePayload } from '../../input/types.js';
import { hasPlayerDiscontinuity } from '../interpolator/types.js';

const LOCAL_FACING_WINDOW_MS = 90;
const LOCAL_DASH_WINDOW_MS = 140;

export interface LocalFeedbackState {
  readonly playerId: string | null;
  readonly aimX: number;
  readonly aimY: number;
  readonly hasAim: boolean;
  readonly localDashing?: boolean;
  readonly localFacing?: 1 | -1;
  readonly localMovingZ?: boolean;
  readonly localDelayMs?: number;
}

export interface LocalInputFeedbackSample {
  readonly localDashing: boolean;
  readonly localFacing?: 1 | -1;
  readonly localMovingZ?: boolean;
}

export function isNeutralLocomotionState(state: PlayerActionState): boolean {
  return state === 'idle' || state === 'run' || state === 'jump' || state === 'fall';
}

function isLockedFeedbackActionState(state: PlayerActionState): boolean {
  return state === 'ledge_hang' || state === 'respawn' || state === 'hitstun' || state === 'dizzy';
}

export function applyLocalFeedbackToPlayer(
  player: PackedPlayer,
  localFeedback?: LocalFeedbackState,
): PackedPlayer {
  if (!localFeedback || !localFeedback.playerId || player.id !== localFeedback.playerId) {
    return player;
  }
  const norm = localFeedback.hasAim
    ? normalize2D(localFeedback.aimX, localFeedback.aimY)
    : { x: player.aimX, y: player.aimY, length: 1 };

  const aimX = norm.length > 0 ? norm.x : player.aimX;
  const aimY = norm.length > 0 ? norm.y : player.aimY;
  const canApplyFacing =
    localFeedback.localFacing !== undefined &&
    player.lifecycle === 'ALIVE' &&
    isNeutralLocomotionState(player.actionState);
  const facing = canApplyFacing ? localFeedback.localFacing! : player.facing;
  const dashing = player.dashing || Boolean(localFeedback.localDashing);
  const actionState =
    localFeedback.localMovingZ &&
    player.z !== undefined &&
    player.lifecycle === 'ALIVE' &&
    player.grounded &&
    player.actionState === 'idle'
      ? 'run'
      : player.actionState;

  if (
    aimX === player.aimX &&
    aimY === player.aimY &&
    facing === player.facing &&
    dashing === player.dashing &&
    actionState === player.actionState
  ) {
    return player;
  }

  return {
    ...player,
    aimX,
    aimY,
    facing,
    dashing,
    actionState,
  };
}

/**
 * Tracks short-lived local input visual feedback (`localFacing`, `localDashing`) while
 * mirroring `invertControls` parity, preventing sticky facing overrides after stick
 * release/respawn/ledge-hang, and gating airborne dash visuals to rising-edge shield presses.
 */
export class LocalInputFeedbackTracker {
  private localFacing: 1 | -1 | undefined;
  private localFacingUntilMs = 0;
  private localMoveZUntilMs = 0;
  private prevShield = false;
  private localDashUntilMs = 0;
  private lastPlayerId: string | null = null;
  private lastLifecycle: PackedPlayer['lifecycle'] | null = null;
  private lastStocks = -1;
  private lastX = 0;
  private lastY = 0;
  private lastInvertControls = false;

  reset(): void {
    this.clearVisualOverrides();
    this.prevShield = false;
    this.lastPlayerId = null;
    this.lastLifecycle = null;
    this.lastStocks = -1;
    this.lastX = 0;
    this.lastY = 0;
    this.lastInvertControls = false;
  }

  private clearVisualOverrides(): void {
    this.localFacing = undefined;
    this.localFacingUntilMs = 0;
    this.localMoveZUntilMs = 0;
    this.localDashUntilMs = 0;
  }

  syncServerPlayer(latestLocal: PackedPlayer | null, nowMs: number): void {
    if (!latestLocal || latestLocal.lifecycle !== 'ALIVE') {
      this.clearVisualOverrides();
      this.lastPlayerId = latestLocal?.id ?? null;
      this.lastLifecycle = latestLocal?.lifecycle ?? null;
      this.lastStocks = latestLocal?.stocks ?? -1;
      this.lastInvertControls = latestLocal?.invertControls ?? false;
      return;
    }

    const discontinuity = hasPlayerDiscontinuity(
      {
        id: this.lastPlayerId,
        lifecycle: this.lastLifecycle,
        stocks: this.lastStocks,
        x: this.lastX,
        y: this.lastY,
      },
      latestLocal,
    );
    const resetOrLocked =
      discontinuity ||
      latestLocal.invertControls !== this.lastInvertControls ||
      isLockedFeedbackActionState(latestLocal.actionState);

    if (resetOrLocked) {
      this.clearVisualOverrides();
    } else if (latestLocal.grounded) {
      this.localDashUntilMs = 0;
    }

    if (nowMs >= this.localFacingUntilMs) {
      this.localFacing = undefined;
    }
    this.lastPlayerId = latestLocal.id;
    this.lastLifecycle = latestLocal.lifecycle;
    this.lastStocks = latestLocal.stocks;
    this.lastX = latestLocal.x;
    this.lastY = latestLocal.y;
    this.lastInvertControls = latestLocal.invertControls;
  }

  onInputFrame(
    frame: Pick<InputFramePayload, 'moveX' | 'shield'> & { readonly moveY?: number },
    latestLocal: PackedPlayer | null,
    nowMs: number,
  ): void {
    this.syncServerPlayer(latestLocal, nowMs);
    const canOverride =
      latestLocal !== null &&
      latestLocal.lifecycle === 'ALIVE' &&
      isNeutralLocomotionState(latestLocal.actionState);
    const effectiveMoveX = latestLocal?.invertControls ? -frame.moveX : frame.moveX;
    const rawMoveY = frame.moveY ?? 0;
    const effectiveMoveY = latestLocal?.invertControls ? -rawMoveY : rawMoveY;

    if (Math.abs(effectiveMoveX) > 0.25 && canOverride) {
      this.localFacing = effectiveMoveX > 0 ? 1 : -1;
      this.localFacingUntilMs = nowMs + LOCAL_FACING_WINDOW_MS;
    } else if (Math.abs(effectiveMoveX) <= 0.25) {
      if (!latestLocal || this.localFacing === latestLocal.facing) {
        this.localFacing = undefined;
        this.localFacingUntilMs = 0;
      }
    }

    if (latestLocal?.z !== undefined && canOverride && Math.abs(effectiveMoveY) > 0.25) {
      this.localMoveZUntilMs = nowMs + LOCAL_FACING_WINDOW_MS;
    } else if (Math.abs(effectiveMoveY) <= 0.25 || latestLocal?.z === undefined) {
      this.localMoveZUntilMs = 0;
    }

    const shieldRisingEdge = frame.shield && !this.prevShield;
    this.prevShield = frame.shield;
    if (
      shieldRisingEdge &&
      canOverride &&
      !latestLocal.grounded &&
      latestLocal.dashCooldownRatio <= 0.05
    ) {
      this.localDashUntilMs = nowMs + LOCAL_DASH_WINDOW_MS;
    }
  }

  resolveActionFacing(
    moveX: number | undefined,
    latestLocal: PackedPlayer | null,
    nowMs: number,
  ): 1 | -1 {
    this.syncServerPlayer(latestLocal, nowMs);
    if (!latestLocal) return 1;
    const canOverride =
      latestLocal.lifecycle === 'ALIVE' && isNeutralLocomotionState(latestLocal.actionState);
    if (canOverride && moveX !== undefined) {
      const effectiveMoveX = latestLocal.invertControls ? -moveX : moveX;
      if (Math.abs(effectiveMoveX) > 0.25) {
        this.localFacing = effectiveMoveX > 0 ? 1 : -1;
        this.localFacingUntilMs = nowMs + LOCAL_FACING_WINDOW_MS;
        return this.localFacing;
      }
    }
    return this.localFacing ?? latestLocal.facing;
  }

  sampleFeedback(nowMs: number, latestLocal: PackedPlayer | null): LocalInputFeedbackSample {
    this.syncServerPlayer(latestLocal, nowMs);
    const localDashing = nowMs < this.localDashUntilMs;
    const localMovingZ = nowMs < this.localMoveZUntilMs;
    return {
      localDashing,
      ...(this.localFacing !== undefined ? { localFacing: this.localFacing } : {}),
      ...(localMovingZ ? { localMovingZ: true } : {}),
    };
  }
}
