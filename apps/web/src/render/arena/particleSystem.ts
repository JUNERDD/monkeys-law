import { clamp } from '@monkeys-law/shared';
import type { BlastZone } from '@monkeys-law/shared';
import type { GraphicsQualityTier } from '../graphicsSettings.js';
import { classifyFloatTextStyle, drawParticlesAndFloats } from './particleDraw.js';
import type { PooledFloatingText } from './particleDraw.js';
import { createBlankParticle } from './particlePresets.js';
import {
  ACTIVE_PARTICLE_CAP,
  FLOAT_TEXT_LIFE_SEC,
  KO_RESERVE_HIGH,
  KO_RESERVE_LOW,
  KO_RESERVE_MEDIUM,
  MAX_FLOATING_TEXTS,
  spawnParticlesIntoPool,
} from './particleSpawner.js';
import type { ExtendedParticlePreset, FloatingText, Particle, WorldBounds } from './types.js';

interface MutableSpawnOpts {
  maxCap: number;
  density: number;
  ringCursor: { value: number };
  blastZone: BlastZone | null;
  dirAngle: number | undefined;
  maxPerCall: number | undefined;
}

function createBlankFloat(): PooledFloatingText {
  return {
    text: '',
    x: 0,
    y: 0,
    color: '#FEF08A',
    age: 0,
    life: FLOAT_TEXT_LIFE_SEC,
    floatStyle: 'callout',
    classifiedText: '',
  };
}

function stepParticleArray(list: Particle[], freeList: Particle[], dtSec: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (!p) continue;
    p.age += dtSec;
    if (p.age >= p.life) {
      const lastIdx = list.length - 1;
      if (i !== lastIdx) {
        list[i] = list[lastIdx]!;
      }
      list.pop();
      freeList.push(p);
      continue;
    }

    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.rotation += p.spin * dtSec;

    if (p.preset === 'confetti' || p.preset === 'splash') {
      p.vy += 320 * dtSec;
    } else if (p.preset === 'debris_stone') {
      p.vy += 760 * dtSec;
    } else if (p.preset === 'debris_metal' || p.preset === 'armor_shatter') {
      p.vy += 820 * dtSec;
    } else if (p.preset === 'debris_wood' || p.preset === 'loot_fountain') {
      p.vy += 640 * dtSec;
    } else if (p.preset === 'debris_glass') {
      p.vy += 560 * dtSec;
    } else if (p.preset === 'petals') {
      p.vy += 90 * dtSec;
      p.vx += Math.sin(p.age * 10 + p.variant) * 120 * dtSec;
    } else if (p.preset === 'soul_ascend') {
      p.vx = Math.sin(p.age * 6.4 + p.variant * 1.7) * 34;
    } else if (p.preset === 'ultimate_aura' || p.preset === 'level_up_pillar') {
      p.vy -= 140 * dtSec;
    }

    const isDebris =
      p.preset === 'debris_stone' ||
      p.preset === 'debris_wood' ||
      p.preset === 'debris_metal' ||
      p.preset === 'debris_glass' ||
      p.preset === 'armor_shatter' ||
      p.preset === 'loot_fountain';
    const isSoul = p.preset === 'soul_ascend';
    if (!isSoul) {
      const dragX = isDebris ? 0.65 : 2.4;
      const dragY = isDebris ? 0.25 : 2.0;
      p.vx *= 1 - Math.min(0.95, dragX * dtSec);
      p.vy *= 1 - Math.min(0.95, dragY * dtSec);
    }
  }
}

/**
 * Zero-GC pre-allocated mutable particle pool (`ACTIVE_PARTICLE_CAP = 240`) paired with a
 * dedicated KO-priority reserve pool (`36` high / `18` medium / `10` low) so lethal explosions
 * and blast cannons never starve under heavy ambient combat, plus pooled floating callouts.
 */
export class ParticleSystem {
  readonly particles: Particle[] = [];
  readonly koParticles: Particle[] = [];
  readonly floatingTexts: FloatingText[] = [];

  private readonly normalFreeList: Particle[] = [];
  private readonly koFreeList: Particle[] = [];
  private readonly floatFreeList: PooledFloatingText[] = [];

  private particleCap = ACTIVE_PARTICLE_CAP;
  private koReserveCap = KO_RESERVE_HIGH;
  private particleDensity = 1;
  private readonly ringCursor = { value: 0 };
  private readonly koRingCursor = { value: 0 };
  private blastZone: BlastZone | null = null;
  private readonly scratchNormalOpts: MutableSpawnOpts = {
    maxCap: ACTIVE_PARTICLE_CAP,
    density: 1,
    ringCursor: this.ringCursor,
    blastZone: null,
    dirAngle: undefined,
    maxPerCall: undefined,
  };
  private readonly scratchKoOpts: MutableSpawnOpts = {
    maxCap: KO_RESERVE_HIGH,
    density: 1,
    ringCursor: this.koRingCursor,
    blastZone: null,
    dirAngle: undefined,
    maxPerCall: 18,
  };

  constructor() {
    for (let i = 0; i < ACTIVE_PARTICLE_CAP; i++) {
      this.normalFreeList.push(createBlankParticle());
    }
    for (let i = 0; i < KO_RESERVE_HIGH; i++) {
      this.koFreeList.push(createBlankParticle());
    }
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      this.floatFreeList.push(createBlankFloat());
    }
  }

  setBlastZone(bz: BlastZone | null): void {
    this.blastZone = bz;
  }

  setQualityProfile(
    particleCap: number,
    particleDensity: number,
    tier?: GraphicsQualityTier,
  ): void {
    const nextCap = Number.isFinite(particleCap)
      ? clamp(Math.floor(particleCap), 0, ACTIVE_PARTICLE_CAP)
      : ACTIVE_PARTICLE_CAP;
    const nextDensity = Number.isFinite(particleDensity) ? clamp(particleDensity, 0, 1) : 1;
    this.particleCap = nextCap;
    this.particleDensity = nextDensity;

    if (nextCap <= 0 || nextDensity <= 0) {
      this.koReserveCap = 0;
    } else if (tier === 'low' || (tier === undefined && nextCap <= 24)) {
      this.koReserveCap = KO_RESERVE_LOW;
    } else if (tier === 'medium' || (tier === undefined && nextCap <= 64)) {
      this.koReserveCap = KO_RESERVE_MEDIUM;
    } else {
      this.koReserveCap = KO_RESERVE_HIGH;
    }

    while (this.particles.length > nextCap) {
      const removed = this.particles.pop();
      if (removed) this.normalFreeList.push(removed);
    }
    while (this.koParticles.length > this.koReserveCap) {
      const removed = this.koParticles.pop();
      if (removed) this.koFreeList.push(removed);
    }
    this.ringCursor.value = 0;
    this.koRingCursor.value = 0;
  }

  getParticleCap(): number {
    return this.particleCap;
  }

  getKoReserveCap(): number {
    return this.koReserveCap;
  }

  getParticleDensity(): number {
    return this.particleDensity;
  }

  spawn(
    preset: ExtendedParticlePreset,
    x: number,
    y: number,
    requestedCount: number,
    color?: string,
    emoji?: string,
    dirAngle?: number,
  ): void {
    if (this.particleCap <= 0 || this.particleDensity <= 0) {
      return;
    }
    const opts = this.scratchNormalOpts;
    opts.maxCap = this.particleCap;
    opts.density = this.particleDensity;
    opts.blastZone = this.blastZone;
    opts.dirAngle = dirAngle;
    opts.maxPerCall = undefined;
    spawnParticlesIntoPool(
      this.particles,
      this.normalFreeList,
      preset,
      x,
      y,
      requestedCount,
      color,
      emoji,
      opts,
    );
  }

  /**
   * Spawns high-priority KO / boss-defeat / blast-cannon particles into the dedicated
   * reserved KO pool so lethal payoffs never get dropped when regular particles are saturated.
   */
  spawnKo(
    preset: ExtendedParticlePreset,
    x: number,
    y: number,
    requestedCount: number,
    color?: string,
    dirAngle?: number,
    maxPerCall = 18,
  ): Particle | undefined {
    if (this.koReserveCap <= 0) {
      return undefined;
    }
    const koDensity =
      this.koReserveCap >= KO_RESERVE_HIGH
        ? 1
        : this.koReserveCap >= KO_RESERVE_MEDIUM
          ? 0.65
          : 0.4;
    const opts = this.scratchKoOpts;
    opts.maxCap = this.koReserveCap;
    opts.density = koDensity;
    opts.blastZone = this.blastZone;
    opts.dirAngle = dirAngle;
    opts.maxPerCall = maxPerCall;
    return spawnParticlesIntoPool(
      this.koParticles,
      this.koFreeList,
      preset,
      x,
      y,
      requestedCount,
      color,
      undefined,
      opts,
    );
  }

  pushFloat(text: string, x: number, y: number, color?: string): void {
    let slot: PooledFloatingText;
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      slot = this.floatingTexts.shift()! as PooledFloatingText;
    } else {
      slot = this.floatFreeList.pop() ?? createBlankFloat();
    }
    slot.text = text;
    slot.x = x;
    slot.y = y;
    slot.color = color ?? '#FEF08A';
    slot.age = 0;
    slot.life = FLOAT_TEXT_LIFE_SEC;
    slot.floatStyle = classifyFloatTextStyle(text);
    slot.classifiedText = text;
    this.floatingTexts.push(slot);
  }

  stepParticles(dtSec: number): void {
    if (dtSec <= 0) return;
    stepParticleArray(this.particles, this.normalFreeList, dtSec);
    stepParticleArray(this.koParticles, this.koFreeList, dtSec);
  }

  stepFloatingTexts(dtSec: number): void {
    if (dtSec <= 0) return;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      if (!f) continue;
      f.age += dtSec;
      f.y -= 48 * dtSec;
      if (f.age >= f.life) {
        const lastIdx = this.floatingTexts.length - 1;
        if (i !== lastIdx) {
          this.floatingTexts[i] = this.floatingTexts[lastIdx]!;
        }
        this.floatingTexts.pop();
        this.floatFreeList.push(f as PooledFloatingText);
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    viewport?: WorldBounds,
    visible?: WorldBounds,
    lavaY?: number | null,
  ): void {
    drawParticlesAndFloats(
      ctx,
      this.particles,
      this.floatingTexts,
      viewport,
      this.koParticles,
      visible,
      lavaY,
    );
  }

  clear(): void {
    while (this.particles.length > 0) {
      this.normalFreeList.push(this.particles.pop()!);
    }
    while (this.koParticles.length > 0) {
      this.koFreeList.push(this.koParticles.pop()!);
    }
    while (this.floatingTexts.length > 0) {
      this.floatFreeList.push(this.floatingTexts.pop()! as PooledFloatingText);
    }
    this.ringCursor.value = 0;
    this.koRingCursor.value = 0;
  }
}
