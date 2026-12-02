import {
  HITSTOP_MAX_MS,
  HITSTOP_MIN_MS,
  SCREEN_SHAKE_INTENSITY_MAX,
  SCREEN_SHAKE_MAX_MS,
  SCREEN_SHAKE_MIN_MS,
  clamp,
} from '@monkeys-law/shared';
import type { PackedArena, SensoryEvent } from '@monkeys-law/shared';
import { localizeFloatText } from '../../i18n/serverText.js';
import type { ArenaCamera } from './arenaCamera.js';
import { drawImpactFlare } from './impactFlareDraw.js';
import { FloatingTextManager } from './floatingTextManager.js';
import type { GroundDecalPool } from './groundDecalPool.js';
import type { IncomingKoBurstEvent, KoEffectsDirector } from './koEffectsDirector.js';
import { isKoBurstCompanion } from './koTrajectory.js';
import type { ParticleSystem } from './particleSystem.js';
import type { IncomingSpeechBubbleEvent, SpeechBubblePool } from './speechBubblePool.js';
import type {
  ExtendedParticlePreset,
  ScreenFlashEdge,
  ScreenFlashState,
  ShakeState,
} from './types.js';

export interface SensoryIngestExtras {
  readonly arena?: PackedArena | null;
  readonly koDirector?: KoEffectsDirector;
  readonly decals?: GroundDecalPool;
  readonly speechBubbles?: SpeechBubblePool;
  readonly camera?: ArenaCamera;
}

interface GenericExtendedEvent {
  readonly k?: string;
  readonly kind?: string;
  readonly preset?: ExtendedParticlePreset;
  readonly x?: number;
  readonly y?: number;
  readonly count?: number;
  readonly color?: string;
  readonly emoji?: string;
}

/**
 * Owns directional trauma screen-shake, hitstop slow-mo timer, 2-frame directional/full-screen
 * KO impact flashes, anti-soup floating text management (cap 5, gold merging, 900ms dedup,
 * combo routing, 24px vertical separation), and sensory event ingestion.
 */
export class ArenaSensoryState {
  private shake: ShakeState = { intensity: 0, remainingMs: 0, totalMs: 0, dirX: 0, dirY: 0 };
  private flash: ScreenFlashState = {
    remainingMs: 0,
    totalMs: 0,
    color: '#FFFFFF',
    edge: 'all',
    worldX: 0,
    worldY: 0,
    maxAlpha: 0,
  };
  private hitstopRemainingMs = 0;
  private readonly floatManager = new FloatingTextManager();
  private readonly stepTimersOut = { hitstopActive: false, particleDt: 0 };
  private readonly shakeOffsetOut = { shakeX: 0, shakeY: 0 };

  triggerLocalHitstop(ms: number): void {
    const safeMs = clamp(ms, HITSTOP_MIN_MS, HITSTOP_MAX_MS);
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, safeMs);
  }

  triggerTraumaShake(intensity: number, ms: number, dirX = 0, dirY = 0): void {
    const safeIntensity = clamp(intensity, 0, SCREEN_SHAKE_INTENSITY_MAX);
    const maxMs = safeIntensity >= 0.72 ? Math.max(340, SCREEN_SHAKE_MAX_MS) : 220;
    const safeMs = clamp(ms, SCREEN_SHAKE_MIN_MS, maxMs);
    if (safeIntensity >= this.shake.intensity || this.shake.remainingMs <= 0) {
      const len = Math.hypot(dirX, dirY);
      this.shake.intensity = safeIntensity;
      this.shake.remainingMs = safeMs;
      this.shake.totalMs = safeMs;
      this.shake.dirX = len > 0.001 ? dirX / len : 0;
      this.shake.dirY = len > 0.001 ? dirY / len : 0;
    }
  }

  triggerScreenFlash(
    color: string,
    ms: number,
    edge: ScreenFlashEdge,
    maxAlpha: number,
    worldX: number,
    worldY: number,
  ): void {
    const safeMs = clamp(ms, 18, 120);
    if (this.flash.remainingMs <= 0 || maxAlpha >= this.flash.maxAlpha) {
      this.flash.remainingMs = safeMs;
      this.flash.totalMs = safeMs;
      this.flash.color = color;
      this.flash.edge = edge;
      this.flash.worldX = worldX;
      this.flash.worldY = worldY;
      this.flash.maxAlpha = clamp(maxAlpha, 0.08, 0.65);
    }
  }

  ingest(
    events: readonly SensoryEvent[],
    particleSystem: ParticleSystem,
    camWorldX: number,
    camWorldY: number,
    locale: 'en' | 'zh-CN',
    extras?: SensoryIngestExtras,
    nowMs?: number,
  ): void {
    this.floatManager.syncClock(nowMs);
    let lastImpactX: number | null = null;
    let lastImpactY: number | null = null;

    for (const ev of events) {
      const ext = ev as unknown as GenericExtendedEvent;
      const tag = ext.k ?? ext.kind;

      if (tag === 'ko_burst') {
        if (extras?.koDirector && extras.decals && extras.camera) {
          extras.koDirector.handleKoBurstEvent(
            ev as unknown as IncomingKoBurstEvent,
            extras.arena ?? null,
            particleSystem,
            extras.decals,
            this,
            extras.camera,
          );
        }
        continue;
      }

      if (tag === 'speech_bubble') {
        extras?.speechBubbles?.push(
          ev as unknown as IncomingSpeechBubbleEvent,
          locale,
          camWorldX,
          camWorldY - 60,
        );
        continue;
      }

      switch (ev.k) {
        case 'fx':
          lastImpactX = ev.x;
          lastImpactY = ev.y;
          if (
            extras?.koDirector &&
            extras.camera &&
            extras.decals &&
            isKoBurstCompanion(ev, events)
          )
            break;
          particleSystem.spawn(
            ev.preset as ExtendedParticlePreset,
            ev.x,
            ev.y,
            ev.count ?? 6,
            ev.color,
            ev.emoji,
          );
          if ((ev.preset as string) === 'armor_shatter') {
            particleSystem.spawn('sparks', ev.x, ev.y, 10, '#FEF08A');
          }
          break;
        case 'shake': {
          let dirX = 0;
          let dirY = 0;
          if (lastImpactX !== null && lastImpactY !== null) {
            const dx = lastImpactX - camWorldX;
            const dy = lastImpactY - camWorldY;
            const dist = Math.hypot(dx, dy);
            if (dist > 12) {
              dirX = dx / dist;
              dirY = dy / dist;
            }
          }
          this.triggerTraumaShake(ev.intensity, ev.ms, dirX, dirY);
          break;
        }
        case 'hitstop':
          this.triggerLocalHitstop(ev.ms);
          break;
        case 'float':
          this.floatManager.push(
            particleSystem,
            localizeFloatText(ev.text, locale, ev.textZh),
            ev.x,
            ev.y,
            ev.color,
          );
          break;
        case 'sfx':
        case 'voice':
        case 'announce':
          break;
      }
    }
  }

  stepTimers(safeDt: number): { readonly hitstopActive: boolean; readonly particleDt: number } {
    const dtMs = safeDt * 1000;
    this.floatManager.advanceClock(dtMs);
    const hitstopActive = this.hitstopRemainingMs > 0;
    let particleDt = safeDt;
    if (hitstopActive) {
      this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - dtMs);
      particleDt = safeDt * 0.35;
    }
    if (this.shake.remainingMs > 0) {
      this.shake.remainingMs = Math.max(0, this.shake.remainingMs - dtMs);
    }
    if (this.flash.remainingMs > 0) {
      this.flash.remainingMs = Math.max(0, this.flash.remainingMs - dtMs);
    }
    this.stepTimersOut.hitstopActive = hitstopActive;
    this.stepTimersOut.particleDt = particleDt;
    return this.stepTimersOut;
  }

  computeShakeOffset(nowMs: number): { readonly shakeX: number; readonly shakeY: number } {
    if (this.shake.remainingMs <= 0 || this.shake.totalMs <= 0) {
      this.shakeOffsetOut.shakeX = 0;
      this.shakeOffsetOut.shakeY = 0;
      return this.shakeOffsetOut;
    }
    const decay = this.shake.remainingMs / this.shake.totalMs;
    const amp = clamp(this.shake.intensity * 11, 0, 12) * decay * decay;
    const oscX = Math.sin(nowMs * 0.095) * 0.65 + Math.cos(nowMs * 0.181) * 0.35;
    const oscY = Math.cos(nowMs * 0.117) * 0.65 + Math.sin(nowMs * 0.203) * 0.35;
    const punchSign = Math.cos((1 - decay) * Math.PI * 2.5);
    this.shakeOffsetOut.shakeX = (oscX * 0.6 + this.shake.dirX * punchSign * 0.55) * amp;
    this.shakeOffsetOut.shakeY = (oscY * 0.6 + this.shake.dirY * punchSign * 0.55) * amp;
    return this.shakeOffsetOut;
  }

  drawScreenImpactFlash(ctx: CanvasRenderingContext2D, camera: ArenaCamera, enabled = true): void {
    const f = this.flash;
    if (!enabled || f.remainingMs <= 0 || f.totalMs <= 0) return;
    const { width, height, activeCenterX, activeCenterY, activeScale, camWorldX, camWorldY } =
      camera;
    let x = activeCenterX + (f.worldX - camWorldX) * activeScale;
    let y = activeCenterY + (f.worldY - camWorldY) * activeScale;
    const size = clamp(Math.min(width, height) * 0.11, 28, 95);
    // A launch outside the camera still reveals which edge the fighter crossed.
    if (f.edge !== 'all') {
      x = clamp(x, 0, width);
      y = clamp(y, 0, height);
    }
    if (x < -size || x > width + size || y < -size || y > height + size) return;
    const ratio = clamp(f.remainingMs / f.totalMs, 0, 1);
    const angle =
      f.edge === 'top'
        ? Math.PI / 2
        : f.edge === 'bottom'
          ? -Math.PI / 2
          : f.edge === 'right'
            ? Math.PI
            : f.edge === 'left'
              ? 0
              : -0.68;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha *= f.maxAlpha * ratio;
    drawImpactFlare(ctx, size * (0.46 + 0.54 * ratio), f.color, 0.61);
    ctx.restore();
  }

  reset(): void {
    this.shake.intensity = 0;
    this.shake.remainingMs = 0;
    this.shake.totalMs = 0;
    this.shake.dirX = 0;
    this.shake.dirY = 0;
    this.flash.remainingMs = 0;
    this.flash.totalMs = 0;
    this.flash.color = '#FFFFFF';
    this.flash.edge = 'all';
    this.flash.maxAlpha = 0;
    this.hitstopRemainingMs = 0;
    this.floatManager.reset();
  }
}
