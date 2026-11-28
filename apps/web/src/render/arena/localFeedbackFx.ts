import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer, PlayerActionState } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { CEL_INK } from '../mascot/celArtStyle.js';
import type { MascotSpringStore } from '../mascot/mascotSprings.js';
import { isAttackAction } from '../mascot/mascotTypes.js';
import { isNeutralLocomotionState } from './localInputFeedbackTracker.js';
import { drawDirectionalWindChevronBurst, drawTaperedCelSlash } from './slashFxDraw.js';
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

function createScratchPlayerOverride(): PackedPlayer {
  return {
    id: '',
    name: '',
    color: '#FFFFFF',
    isBot: false,
    isHost: false,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
    stocks: 0,
    facing: 1,
    grounded: true,
    jumpsLeft: 0,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 0,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
  };
}

/**
 * Manages immediate 0ms local action visual feedback (anticipation hand/weapon swing,
 * tapered cel slash smear / wind-chevron burst / radiant ultimate spikes, and micro-lunge
 * spring impulse) with zero per-frame object allocations.
 */
export class LocalFeedbackController {
  private pulse: LocalActionPulse | null = null;
  private readonly scratchPulse: {
    kind: LocalFeedbackKind;
    facing: 1 | -1;
    color: string;
    ageMs: number;
    durationMs: number;
    springApplied: boolean;
  } = {
    kind: 'attack',
    facing: 1,
    color: '#FFFFFF',
    ageMs: 0,
    durationMs: 115,
    springApplied: false,
  };
  private readonly scratchOverride: PackedPlayer = createScratchPlayerOverride();

  trigger(kind: LocalFeedbackKind, facing: 1 | -1, color: string): void {
    const p = this.scratchPulse;
    p.kind = kind;
    p.facing = facing;
    p.color = color;
    p.ageMs = 0;
    p.durationMs = LOCAL_PULSE_DURATION_MS[kind];
    p.springApplied = false;
    this.pulse = p;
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

    const previewTick = Math.max(1, Math.min(4, Math.floor(pulse.ageMs / 28) + 1));
    const previewAction: PlayerActionState =
      pulse.kind === 'attack'
        ? localPlayer.heldItem
          ? 'item_use'
          : 'jab_1'
        : pulse.kind === 'special'
          ? 'special'
          : 'ultimate';

    const dst = this.scratchOverride;
    dst.activeWeaponKind = undefined;
    dst.heldSketchId = undefined;
    dst.chalk = undefined;
    dst.enemyKind = undefined;
    dst.role = undefined;
    dst.team = undefined;
    dst.hp = undefined;
    dst.maxHp = undefined;
    dst.z = undefined;
    dst.companionId = undefined;
    dst.mountKind = undefined;
    dst.titanTicks = undefined;
    dst.ultimateCharge = undefined;
    dst.ultimateActiveTicks = undefined;
    dst.bossPhase = undefined;
    dst.bossEnraged = undefined;
    dst.downedReviveProgress = undefined;
    Object.assign(dst, localPlayer);
    dst.facing = pulse.facing;
    dst.actionState = previewAction;
    dst.actionTick = previewTick;
    if (previewAction === 'item_use' && localPlayer.heldItem) {
      dst.activeWeaponKind = localPlayer.heldItem;
    }
    return dst;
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
      const arcR = radius * (1.24 + progress * 0.36);
      drawTaperedCelSlash(ctx, {
        cx: facing * radius * 0.24,
        cy: -2,
        radius: arcR,
        thickness: Math.max(10, radius * 0.56) * (0.72 + fade * 0.28),
        baseAngle: facing > 0 ? -0.14 : Math.PI + 0.14,
        spread: 0.88,
        direction: facing,
        wakeColor: pulse.color && pulse.color !== '#FFFFFF' ? pulse.color : '#BAE6FD',
        alpha: fade * 0.92,
        speedLineCount: 2,
        tipSparkSize: Math.max(6, radius * 0.32 * fade),
      });
    } else if (pulse.kind === 'special') {
      // Directional cel-inked wind-chevron ribbons + sharp 4-pt flash crest (NO circles!)
      drawDirectionalWindChevronBurst(
        ctx,
        radius * 1.12,
        facing,
        progress,
        pulse.color || '#38BDF8',
        fade * 0.9,
      );
    } else {
      // Radiant 8-point cel-inked crown flare spikes + rising golden speed-chevrons (NO circles!)
      const flareR = radius * (1.28 + progress * 1.15);
      ctx.globalAlpha = 0.88 * fade;
      ctx.fillStyle = CANVAS_GOLD;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8 + progress * 0.35;
        const rad = k % 2 === 0 ? flareR * (k % 4 === 0 ? 1.18 : 0.84) : flareR * 0.36;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Rising upward golden speed-chevrons flanking the fighter
      ctx.fillStyle = '#FFFDF5';
      for (let side = -1; side <= 1; side += 2) {
        const sx = side * radius * (0.95 + progress * 0.45);
        const sy = -progress * radius * 0.85;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 14);
        ctx.lineTo(sx + 8, sy + 2);
        ctx.lineTo(sx, sy - 3);
        ctx.lineTo(sx - 8, sy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
