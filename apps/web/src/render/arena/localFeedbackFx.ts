import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer, PlayerActionState } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_INK } from '../arenaTheme.js';
import type { MascotSpringStore } from '../mascot/mascotSprings.js';
import { isAttackAction } from '../mascot/mascotTypes.js';
import { isNeutralLocomotionState } from './localInputFeedbackTracker.js';
import type { LocalActionPulse, LocalFeedbackKind } from './types.js';

const LOCAL_PULSE_DURATION_MS: Readonly<Record<LocalFeedbackKind, number>> = {
  attack: 115,
  special: 135,
  ultimate: 170,
};

function isAuthoritativeActionState(kind: LocalFeedbackKind, state: PlayerActionState): boolean {
  if (kind === 'attack') {
    return isAttackAction(state) || state === 'item_use' || state === 'smash_charge';
  }
  if (kind === 'special') {
    return state === 'special' || state === 'up_special' || state === 'down_special';
  }
  return state === 'ultimate';
}

/**
 * Manages immediate 0ms local action visual feedback (anticipation hand/weapon swing,
 * crisp local slash/burst VFX, and micro-lunge spring impulse) without polluting the
 * authoritative particle system pool.
 */
export class LocalFeedbackController {
  private pulse: LocalActionPulse | null = null;

  trigger(kind: LocalFeedbackKind, facing: 1 | -1, color: string): void {
    this.pulse = {
      kind,
      facing,
      color,
      ageMs: 0,
      durationMs: LOCAL_PULSE_DURATION_MS[kind],
      springApplied: false,
    };
  }

  clear(): void {
    this.pulse = null;
  }

  step(
    dtSec: number,
    localPlayer: PackedPlayer | null,
    springs: MascotSpringStore,
  ): PackedPlayer | null {
    const pulse = this.pulse;
    if (!pulse) {
      return null;
    }

    pulse.ageMs += dtSec * 1000;
    if (pulse.ageMs >= pulse.durationMs) {
      this.pulse = null;
      return null;
    }

    if (
      !localPlayer ||
      localPlayer.lifecycle !== 'ALIVE' ||
      isAuthoritativeActionState(pulse.kind, localPlayer.actionState) ||
      !isNeutralLocomotionState(localPlayer.actionState)
    ) {
      this.pulse = null;
      return null;
    }

    if (!pulse.springApplied) {
      springs.triggerLocalImpulse(localPlayer.id, pulse.kind, pulse.facing);
      pulse.springApplied = true;
    }

    // Immediate frame-0 hand/weapon anticipation pose while waiting for server confirmation
    const previewTick = Math.max(1, Math.min(4, Math.floor(pulse.ageMs / 28) + 1));
    const previewAction: PlayerActionState =
      pulse.kind === 'attack'
        ? localPlayer.heldItem
          ? 'item_use'
          : 'jab_1'
        : pulse.kind === 'special'
          ? 'special'
          : 'ultimate';

    return {
      ...localPlayer,
      facing: pulse.facing,
      actionState: previewAction,
      actionTick: previewTick,
      ...(previewAction === 'item_use' && localPlayer.heldItem
        ? { activeWeaponKind: localPlayer.heldItem }
        : {}),
    };
  }

  drawOverlay(
    ctx: CanvasRenderingContext2D,
    localPlayer: PackedPlayer | null,
    hasBeltPlane = false,
  ): void {
    const pulse = this.pulse;
    if (
      !pulse ||
      !localPlayer ||
      localPlayer.lifecycle !== 'ALIVE' ||
      !isNeutralLocomotionState(localPlayer.actionState)
    ) {
      return;
    }

    const progress = clamp(pulse.ageMs / pulse.durationMs, 0, 1);
    const fade = 1 - progress;
    const zOff =
      hasBeltPlane && typeof localPlayer.z === 'number' && Number.isFinite(localPlayer.z)
        ? localPlayer.z
        : 0;
    const cx = localPlayer.x;
    const cy = localPlayer.y + zOff;
    const facing = pulse.facing;
    const radius = Math.max(16, localPlayer.radius);

    ctx.save();
    ctx.translate(cx, cy);

    if (pulse.kind === 'attack') {
      const arcR = radius * (1.18 + progress * 0.42);
      const startA = facing > 0 ? -0.95 : Math.PI - 0.95;
      const endA = facing > 0 ? 0.65 : Math.PI + 0.65;
      ctx.globalAlpha = 0.72 * fade;
      ctx.strokeStyle = pulse.color || '#FFFFFF';
      ctx.lineWidth = Math.max(2, 6 * fade);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(facing * radius * 0.28, -2, arcR, startA, endA);
      ctx.stroke();

      ctx.globalAlpha = 0.85 * fade;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.2, 2.8 * fade);
      ctx.beginPath();
      ctx.arc(facing * radius * 0.34, -2, arcR * 0.9, startA + 0.12, endA - 0.12);
      ctx.stroke();
    } else if (pulse.kind === 'special') {
      const ringR = radius * (0.95 + progress * 1.15);
      const outerW = Math.max(2, 5.5 * fade);
      ctx.globalAlpha = 0.78 * fade;
      ctx.strokeStyle = CANVAS_INK;
      ctx.lineWidth = outerW + 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.78 * fade;
      ctx.strokeStyle = pulse.color || '#38BDF8';
      ctx.lineWidth = outerW;
      ctx.stroke();

      ctx.globalAlpha = 0.65 * fade;
      ctx.strokeStyle = CANVAS_INK;
      ctx.lineWidth = Math.max(1.5, 2.5 * fade) + 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, 2.5 * fade);
      ctx.stroke();
    } else {
      const ringR = radius * (1.1 + progress * 1.7);
      ctx.globalAlpha = 0.8 * fade;
      ctx.strokeStyle = CANVAS_GOLD;
      ctx.lineWidth = Math.max(2.5, 7 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.45 * fade;
      ctx.strokeStyle = CANVAS_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
