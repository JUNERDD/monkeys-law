import { MAX_VISIBLE_PARTICLES, clamp } from '@monkeys-law/shared';
import type { BlastZone } from '@monkeys-law/shared';
import { createBlankParticle, initPresetParticle } from './particlePresets.js';
import type { ExtendedParticlePreset, Particle } from './types.js';

export const ACTIVE_PARTICLE_CAP = Math.min(MAX_VISIBLE_PARTICLES, 240);
export const PER_CALL_PARTICLE_CAP = 10;
export const MAX_FLOATING_TEXTS = 5;
export const FLOAT_TEXT_LIFE_SEC = 0.72;

export const KO_RESERVE_HIGH = 36;
export const KO_RESERVE_MEDIUM = 18;
export const KO_RESERVE_LOW = 10;

export interface SpawnParticlesOptions {
  readonly maxCap?: number;
  readonly density?: number;
  readonly ringCursor?: { value: number };
  readonly blastZone?: BlastZone | null;
  readonly dirAngle?: number;
  readonly maxPerCall?: number;
}

function isCriticalHitPreset(preset: ExtendedParticlePreset): boolean {
  return (
    preset === 'sparks' ||
    preset === 'star_burst' ||
    preset === 'slash' ||
    preset === 'lightning' ||
    preset === 'ko_beam' ||
    preset === 'ko_blast_cannon' ||
    preset === 'ring' ||
    preset === 'shockwave' ||
    preset === 'enemy_death_burst' ||
    preset === 'boss_explosion_chain' ||
    preset === 'soul_ascend' ||
    preset === 'armor_shatter'
  );
}

/**
 * Spawns particles into a pre-allocated mutable object pool (`active` + `freeList`)
 * with zero per-spawn allocations, O(1) ring overwrite, and fixed `ko_beam` fan & aiming.
 */
export function spawnParticlesIntoPool(
  active: Particle[],
  freeList: Particle[],
  preset: ExtendedParticlePreset,
  x: number,
  y: number,
  requestedCount: number,
  color?: string,
  emoji?: string,
  options?: SpawnParticlesOptions,
): void {
  const cap =
    options?.maxCap !== undefined ? Math.max(0, Math.floor(options.maxCap)) : ACTIVE_PARTICLE_CAP;
  const density = options?.density !== undefined ? clamp(options.density, 0, 1) : 1;
  if (cap <= 0 || density <= 0) {
    return;
  }

  const perCallLimit = options?.maxPerCall ?? PER_CALL_PARTICLE_CAP;
  let count = clamp(Math.floor(requestedCount), 1, Math.min(perCallLimit, cap));
  if (preset === 'ring') {
    count = 1;
  } else if (preset === 'ko_beam' || preset === 'ko_blast_cannon') {
    count = requestedCount > 1 ? clamp(Math.floor(requestedCount), 1, 3) : 1;
  } else if (preset === 'shockwave') {
    count = requestedCount >= 8 && density >= 0.5 ? 2 : 1;
  } else if (preset === 'soul_ascend') {
    count = clamp(Math.floor(requestedCount), 1, 2);
  } else if (density < 1) {
    const scaled = Math.round(count * density);
    count = isCriticalHitPreset(preset) ? Math.max(1, scaled) : scaled;
    if (count <= 0) {
      return;
    }
  }

  const cursor = options?.ringCursor;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.65;
    let slot: Particle;
    if (active.length < cap) {
      slot = freeList.pop() ?? createBlankParticle();
      active.push(slot);
    } else {
      const idx = cursor ? cursor.value % cap : 0;
      slot = active[idx]!;
      if (cursor) {
        cursor.value = (idx + 1) % cap;
      }
    }
    initPresetParticle(
      slot,
      preset,
      x,
      y,
      i,
      count,
      angle,
      color,
      emoji,
      options?.blastZone,
      options?.dirAngle,
    );
  }
}
