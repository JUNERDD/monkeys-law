import { MAX_VISIBLE_PARTICLES, clamp } from '@monkeys-law/shared';
import type { BlastZone } from '@monkeys-law/shared';
import { createBlankParticle, initPresetParticle } from './particlePresets.js';
import type { ExtendedParticlePreset, Particle } from './types.js';

export type FloatTextStyleKind = 'gold' | 'heal' | 'damage' | 'callout';

/**
 * Zero-RegExp classifier invoked once at `pushFloat()` spawn time to categorize arcade numerals.
 */
export function classifyFloatTextStyle(text: string): FloatTextStyleKind {
  const len = text.length;
  if (len === 0) return 'callout';
  let pos = 0;
  const first = text.charCodeAt(0);
  const isPlus = first === 43;
  const isMinus = first === 45;
  if (isPlus || isMinus) pos = 1;
  const numStart = pos;
  while (pos < len) {
    const ch = text.charCodeAt(pos);
    if (ch >= 48 && ch <= 57) pos += 1;
    else break;
  }
  if (pos === numStart) return 'callout';
  let unitStart = pos;
  while (unitStart < len && text.charCodeAt(unitStart) === 32) unitStart += 1;
  let unitEnd = len;
  if (unitEnd > unitStart && text.charCodeAt(unitEnd - 1) === 33) unitEnd -= 1;
  if (unitStart >= unitEnd) return 'damage';
  const unit = text.slice(unitStart, unitEnd);
  if (isPlus && (unit === 'G' || unit === 'g' || unit === '金币')) return 'gold';
  if (isPlus && (unit === 'HP' || unit === 'hp' || unit === 'Hp')) return 'heal';
  if (
    isMinus &&
    unit.charCodeAt(0) === 37 &&
    (unit.includes('HEAL') ||
      unit.includes('heal') ||
      unit.includes('CRYSTAL') ||
      unit.includes('crystal') ||
      unit.includes('回复') ||
      unit.includes('水晶'))
  ) {
    return 'heal';
  }
  if (
    unit === '%' ||
    unit === 'G' ||
    unit === 'g' ||
    unit === '金币' ||
    unit === 'HP' ||
    unit === 'hp' ||
    unit === 'DMG' ||
    unit === 'dmg'
  ) {
    return 'damage';
  }
  return 'callout';
}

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
 * with zero per-spawn allocations and O(1) overwrite when the pool is full.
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
): Particle | undefined {
  const cap =
    options?.maxCap !== undefined ? Math.max(0, Math.floor(options.maxCap)) : ACTIVE_PARTICLE_CAP;
  const density = options?.density !== undefined ? clamp(options.density, 0, 1) : 1;
  if (cap <= 0 || density <= 0) {
    return undefined;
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
      return undefined;
    }
  }

  const cursor = options?.ringCursor;
  let last: Particle | undefined;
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
    last = slot;
  }
  return last;
}
