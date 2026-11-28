import { clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import { distanceToBlastZone } from '../arenaTheme.js';
import { DEFAULT_SPRING_STATE, isAttackAction } from './mascotTypes.js';
import type { MascotSpringState } from './mascotTypes.js';

/**
 * Per-player damped squash-and-stretch spring + hit-feel store reactive to platform-fighter jumps,
 * landings, smash swings, specials, attacker recoil, victim white hit-flash, local visual
 * hit-freeze, micro hit-jitter, and directional knockback deformation.
 */
export class MascotSpringStore {
  private readonly states = new Map<string, MascotSpringState>();
  private readonly activeIds = new Set<string>();

  triggerLocalImpulse(
    playerId: string,
    kind: 'attack' | 'special' | 'ultimate',
    facing: 1 | -1,
  ): void {
    const state = this.states.get(playerId);
    if (!state) {
      return;
    }
    if (kind === 'attack') {
      state.velX += 3.8;
      state.velY -= 2.6;
      state.recoilX = clamp(state.recoilX + facing * 3.8, -14, 14);
    } else if (kind === 'special') {
      state.velX += 4.4;
      state.velY -= 3.2;
      state.recoilX = clamp(state.recoilX + facing * 4.6, -14, 14);
    } else {
      state.velX += 5.4;
      state.velY -= 4.0;
      state.recoilY = clamp(state.recoilY - 3.0, -14, 14);
    }
  }

  step(
    players: readonly PackedPlayer[],
    dtSec: number,
    localPlayerId?: string | null,
    heavyHitstopActive = false,
  ): void {
    const safeDt = clamp(dtSec, 0, 0.05);
    const dtMs = safeDt * 1000;
    const activeIds = this.activeIds;
    activeIds.clear();

    for (const p of players) {
      activeIds.add(p.id);
      let state = this.states.get(p.id);
      if (!state) {
        state = {
          ...DEFAULT_SPRING_STATE,
          prevLifecycle: p.lifecycle,
          prevGrounded: p.grounded,
          prevAction: p.actionState,
          prevActionTick: p.actionTick,
          prevDamagePct: p.damagePct,
          prevHp: p.hp,
          prevHitstunTicks: p.hitstunTicks,
          prevX: p.x,
          prevY: p.y,
          prevZ: p.z ?? 0,
        };
        this.states.set(p.id, state);
      }

      if (dtMs > 0) {
        state.contactMs = Math.max(0, state.contactMs - dtMs);
        state.hitFlashMs = Math.max(0, state.hitFlashMs - dtMs);
        state.hitJitterMs = Math.max(0, state.hitJitterMs - dtMs);
        state.hitFreezeMs = Math.max(0, state.hitFreezeMs - dtMs);
        state.impactSquashMs = Math.max(0, state.impactSquashMs - dtMs);
      }

      const justEnteredAlive = p.lifecycle === 'ALIVE' && state.prevLifecycle !== 'ALIVE';
      const posJump = Math.hypot(p.x - state.prevX, p.y - state.prevY);
      const dmgDelta = p.damagePct - state.prevDamagePct;
      const hpDelta = state.prevHp !== undefined && p.hp !== undefined ? state.prevHp - p.hp : 0;
      const hpDrop = hpDelta > 0.5;
      const teleported = posJump > 120;
      const suddenDeathJump = dmgDelta >= 50 && p.hitstunTicks === 0 && !hpDrop;

      if (p.lifecycle !== 'ALIVE') {
        state.contactMs = 0;
        state.hitFlashMs = 0;
        state.hitJitterMs = 0;
        state.hitJitterAmp = 0;
        state.hitFreezeMs = 0;
        state.freezeOffsetX = 0;
        state.freezeOffsetY = 0;
        state.impactSquashMs = 0;
        state.recoilX = 0;
        state.recoilY = 0;
      } else if (justEnteredAlive || teleported || suddenDeathJump) {
        state.contactMs = 0;
        state.hitFlashMs = 0;
        state.hitJitterMs = 0;
        state.hitJitterAmp = 0;
        state.hitFreezeMs = 0;
        state.freezeOffsetX = 0;
        state.freezeOffsetY = 0;
        state.impactSquashMs = 0;
        if (justEnteredAlive) {
          state.recoilX = 0;
          state.recoilY = 0;
          state.prevGrounded = p.grounded;
        }
      } else {
        const enteredHitstun = p.actionState === 'hitstun' && state.prevAction !== 'hitstun';
        const refreshedHitstun =
          p.actionState === 'hitstun' && p.hitstunTicks > state.prevHitstunTicks + 1;

        if (dmgDelta > 0.5 || hpDrop || enteredHitstun || refreshedHitstun) {
          const launchSpeed = Math.hypot(p.vx, p.vy);
          const weight = clamp(Math.max(dmgDelta / 22, hpDelta / 28, launchSpeed / 920), 0.25, 1);
          state.hitFlashMs = 60;
          state.hitJitterMs = 45 + weight * 35;
          state.hitJitterAmp = 2.5 + weight * 2.5;
          state.hitFreezeMs = 35 + weight * 50;
          state.freezeOffsetX = 0;
          state.freezeOffsetY = 0;
          state.contactMs = 100 + weight * 55;
          state.contactStrength = weight;
          state.contactX = state.prevX;
          state.contactY = state.prevY + state.prevZ;
          state.contactDirectional = launchSpeed > 60;
          if (launchSpeed > 60) {
            state.impactAngle = Math.atan2(p.vy, p.vx);
            state.impactSquashMs = 90;
          }
          state.velX -= 3.6 * (0.65 + weight);
          state.velY += 4.0 * (0.65 + weight);
        }
      }

      if (state.hitFreezeMs > 0 && p.lifecycle === 'ALIVE') {
        state.freezeOffsetX = clamp(state.freezeOffsetX + (state.prevX - p.x), -28, 28);
        const projectedDy = state.prevY - p.y + state.prevZ - (p.z ?? 0);
        state.freezeOffsetY = clamp(state.freezeOffsetY + projectedDy, -28, 28);
      } else if (safeDt > 0) {
        const snapDecay = Math.exp(-28 * safeDt);
        state.freezeOffsetX *= snapDecay;
        state.freezeOffsetY *= snapDecay;
        if (Math.abs(state.freezeOffsetX) < 0.15) state.freezeOffsetX = 0;
        if (Math.abs(state.freezeOffsetY) < 0.15) state.freezeOffsetY = 0;
      }

      if (!state.prevGrounded && p.grounded) {
        state.velX += 4.6;
        state.velY -= 4.4;
      }
      if (state.prevGrounded && !p.grounded && p.vy < -120) {
        state.velX -= 3.8;
        state.velY += 4.4;
      }
      if (p.actionState !== state.prevAction) {
        if (
          p.actionState === 'side_smash' ||
          p.actionState === 'up_smash' ||
          p.actionState === 'down_air' ||
          p.actionState === 'jab_3'
        ) {
          state.velX += 4.6;
          state.velY -= 3.4;
          state.recoilX += p.facing * 4.5;
        } else if (
          p.actionState === 'forward_tilt' ||
          p.actionState === 'up_tilt' ||
          p.actionState === 'neutral_air' ||
          p.actionState === 'forward_air' ||
          p.actionState === 'up_air' ||
          p.actionState === 'special' ||
          p.actionState === 'down_special'
        ) {
          state.velX += 4.0;
          state.velY -= 2.8;
          state.recoilX += p.facing * 2.5;
        } else if (p.actionState === 'ultimate') {
          state.velX += 5.4;
          state.velY -= 4.2;
        } else if (p.actionState === 'hitstun') {
          state.velX -= 4.5;
          state.velY += 4.5;
        }
      }

      if (
        p.lifecycle === 'ALIVE' &&
        p.actionState === 'item_use' &&
        (state.prevAction !== 'item_use' || p.actionTick < state.prevActionTick)
      ) {
        const w = p.activeWeaponKind ?? p.heldItem;
        if (w === 'railgun' || w === 'slime_blaster' || w === 'frost_staff') {
          const kick = w === 'railgun' ? 9.5 : w === 'slime_blaster' ? 4.8 : 3.4;
          state.recoilX = clamp(state.recoilX - p.facing * kick, -14, 14);
          state.recoilY = 0;
          state.velX -= w === 'railgun' ? 3.8 : 2.2;
          state.velY += w === 'railgun' ? 2.8 : 1.6;
        } else if (w === 'hammer' || w === 'greatsword') {
          state.velX += 4.8;
          state.velY -= 3.2;
          state.recoilX += p.facing * 4.0;
        }
      }

      if (
        heavyHitstopActive &&
        localPlayerId !== undefined &&
        localPlayerId !== null &&
        p.id === localPlayerId &&
        p.lifecycle === 'ALIVE' &&
        (isAttackAction(p.actionState) ||
          p.actionState === 'item_use' ||
          p.actionState === 'special' ||
          p.actionState === 'ultimate')
      ) {
        state.hitJitterMs = Math.max(state.hitJitterMs, 40);
        state.hitJitterAmp = Math.max(state.hitJitterAmp, 2.2);
      }

      if (safeDt > 0) {
        const recoilDecay = Math.exp(-22 * safeDt);
        state.recoilX *= recoilDecay;
        state.recoilY *= recoilDecay;
        if (Math.abs(state.recoilX) < 0.1) state.recoilX = 0;
        if (Math.abs(state.recoilY) < 0.1) state.recoilY = 0;
      }

      state.prevLifecycle = p.lifecycle;
      state.prevGrounded = p.grounded;
      state.prevAction = p.actionState;
      state.prevActionTick = p.actionTick;
      state.prevDamagePct = p.damagePct;
      state.prevHp = p.hp;
      state.prevHitstunTicks = p.hitstunTicks;
      state.prevX = p.x;
      state.prevY = p.y;
      state.prevZ = p.z ?? 0;

      let targetX = 1;
      let targetY = 1;
      if (p.lifecycle === 'ALIVE') {
        if (p.actionState === 'smash_charge') {
          const squash = 0.08 + p.chargeRatio * 0.16;
          targetX = 1 + squash;
          targetY = 1 - squash * 0.9;
        } else if (p.actionState === 'air_dodge' || p.dashing) {
          targetX = 1.24;
          targetY = 0.8;
        } else if (p.actionState === 'hitstun') {
          const speed = Math.hypot(p.vx, p.vy);
          const stretch = clamp(speed / 1600, 0, 0.22);
          targetX = 1 + stretch;
          targetY = 1 - stretch * 0.7;
        } else if (!p.grounded) {
          const vStretch = clamp(Math.abs(p.vy) / 2600, 0, 0.14);
          targetX = 1 - vStretch * 0.6;
          targetY = 1 + vStretch;
        }
      }

      if (safeDt > 0) {
        const stiffness = 220;
        const damping = 18;
        const ax = (targetX - state.scaleX) * stiffness - state.velX * damping;
        const ay = (targetY - state.scaleY) * stiffness - state.velY * damping;
        state.velX += ax * safeDt;
        state.velY += ay * safeDt;
        state.scaleX = clamp(state.scaleX + state.velX * safeDt, 0.72, 1.4);
        state.scaleY = clamp(state.scaleY + state.velY * safeDt, 0.68, 1.36);
      }
    }

    for (const id of this.states.keys()) {
      if (!activeIds.has(id)) {
        this.states.delete(id);
      }
    }
  }

  get(playerId: string): MascotSpringState {
    return this.states.get(playerId) ?? DEFAULT_SPRING_STATE;
  }

  clear(): void {
    this.states.clear();
  }
}

export function getActorVisualOffset(
  p: PackedPlayer,
  spring: MascotSpringState,
  nowMs: number,
  reducedMotion = false,
  out = { offsetX: 0, offsetY: 0 },
): { offsetX: number; offsetY: number } {
  let jitterX = 0;
  let jitterY = 0;
  if (!reducedMotion && p.lifecycle === 'ALIVE' && spring.hitJitterMs > 0) {
    const jitterRatio = clamp(spring.hitJitterMs / 65, 0.35, 1);
    const amp = spring.hitJitterAmp * jitterRatio;
    const seed = p.id.charCodeAt(0) + p.id.charCodeAt(p.id.length - 1);
    jitterX = Math.sin(nowMs * 0.43 + seed) * amp;
    jitterY = Math.cos(nowMs * 0.51 + seed * 1.3) * amp * 0.7;
  }
  out.offsetX = reducedMotion ? 0 : spring.freezeOffsetX + spring.recoilX + jitterX;
  out.offsetY = reducedMotion ? 0 : spring.freezeOffsetY + spring.recoilY + jitterY;
  return out;
}

export function isPlayerInEdgePanic(p: PackedPlayer, arena: PackedArena): boolean {
  return distanceToBlastZone(p.x, p.y, arena.blastZone) < 165;
}
