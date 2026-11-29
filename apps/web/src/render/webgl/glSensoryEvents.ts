import type { SensoryEvent } from '@monkeys-law/shared';

import { isKoBurstCompanion } from '../arena/koTrajectory.js';

export interface SparkEventTarget {
  spawnSparks(
    wx: number,
    wy: number,
    count: number,
    color: string | undefined,
    speedMin: number,
    speedMax: number,
    lifeSec: number,
    size: number,
    starRatio?: number,
  ): void;
}

export interface PostProcessEventTarget {
  spawnShockwave(
    wx: number,
    wy: number,
    durationSec?: number,
    endRad?: number,
    strength?: number,
    thickness?: number,
    rimGlow?: number,
    dirX?: number,
    dirY?: number,
  ): void;
  triggerChromaticPunch(strength: number, durationSec?: number): void;
}

function hashStr(hash: number, str: string): number {
  let h = hash;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Deterministic zero-GC FNV-1a signature for deduplicating externally ingested sensory batches. */
export function hashSensoryEvents(events: readonly SensoryEvent[]): number {
  let h = 2166136261 ^ events.length;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    h = hashStr(h, ev.k);
    if (ev.k === 'fx') {
      h = Math.imul(hashStr(h, ev.preset) ^ Math.round(ev.x), 16777619);
      h = Math.imul(h ^ Math.round(ev.y), 16777619);
    } else if (ev.k === 'ko_burst') {
      h = Math.imul(hashStr(h, ev.deathStyle) ^ Math.round(ev.x), 16777619);
      h = Math.imul(h ^ Math.round(ev.y), 16777619);
      h = Math.imul(h ^ Math.round(ev.vx), 16777619);
      h = Math.imul(h ^ Math.round(ev.vy), 16777619);
    } else if (ev.k === 'sfx') {
      h = hashStr(h, ev.id);
      if (ev.x !== undefined) h = Math.imul(h ^ Math.round(ev.x), 16777619);
      if (ev.y !== undefined) h = Math.imul(h ^ Math.round(ev.y), 16777619);
    }
  }
  return h >>> 0 || 1;
}

/** Routes hit, explosion, KO, parry, shockwave, and ultimate sensory events into GPU sparks. */
export function dispatchSparkSensoryEvents(
  events: readonly SensoryEvent[],
  target: SparkEventTarget,
): void {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (isKoBurstCompanion(ev, events)) continue;
    if (ev.k === 'ko_burst') {
      target.spawnSparks(ev.x, ev.y, 28, ev.color, 260, 720, 0.52, 14, 0.45);
    } else if (ev.k === 'fx') {
      const p = ev.preset;
      if (
        p === 'shockwave' ||
        p === 'ko_beam' ||
        p === 'ko_blast_cannon' ||
        p === 'boss_explosion_chain' ||
        p === 'enemy_death_burst'
      ) {
        target.spawnSparks(ev.x, ev.y, 14, ev.color ?? '#FF9B3D', 220, 580, 0.36, 10.5, 0.4);
      } else if (p === 'ultimate_aura' || p === 'magic_cast_burst' || p === 'level_up_pillar') {
        target.spawnSparks(ev.x, ev.y, 12, ev.color ?? '#F4C430', 170, 480, 0.38, 9.5, 0.5);
      } else if (
        p === 'sparks' ||
        p === 'slash' ||
        p === 'star_burst' ||
        p === 'lightning' ||
        p === 'flame' ||
        p === 'ring' ||
        p === 'armor_shatter'
      ) {
        target.spawnSparks(
          ev.x,
          ev.y,
          Math.min(10, (ev.count ?? 6) + 2),
          ev.color,
          150,
          420,
          0.26,
          8.0,
          0.3,
        );
      }
    } else if (ev.k === 'sfx' && ev.x !== undefined && ev.y !== undefined) {
      const id = ev.id;
      if (id === 'parry_clang' || id === 'shield_break') {
        target.spawnSparks(ev.x, ev.y, 12, '#7DF9FF', 200, 520, 0.28, 9.5, 0.55);
      } else if (
        id === 'bomb_explode' ||
        id === 'boss_explode_chain' ||
        id === 'ko_cannon_blast' ||
        id === 'boom'
      ) {
        target.spawnSparks(ev.x, ev.y, 16, '#FF7A29', 230, 580, 0.36, 10.5, 0.35);
      } else if (id === 'ultimate_burst') {
        target.spawnSparks(ev.x, ev.y, 16, '#F4C430', 210, 540, 0.38, 10.5, 0.5);
      } else if (
        id === 'hit_heavy' ||
        id === 'hit_smash' ||
        id === 'meteor_spike' ||
        id === 'hit_light' ||
        id === 'combo_hit'
      ) {
        const heavy = id !== 'hit_light';
        target.spawnSparks(
          ev.x,
          ev.y,
          heavy ? 8 : 4,
          heavy ? '#FFE066' : '#FFF3B0',
          140,
          heavy ? 440 : 280,
          heavy ? 0.26 : 0.18,
          heavy ? 8.5 : 6.5,
          0.25,
        );
      }
    }
  }
}

/** Routes KO, explosion, shockwave, parry, and heavy-hit events into directional refraction and chromatic punch. */
export function dispatchPostProcessSensoryEvents(
  events: readonly SensoryEvent[],
  target: PostProcessEventTarget,
): void {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (isKoBurstCompanion(ev, events)) continue;
    if (ev.k === 'ko_burst') {
      target.spawnShockwave(ev.x, ev.y, 0.44, 0.42, 0.034, 0.052, 0.75, ev.vx, ev.vy);
      target.triggerChromaticPunch(0.012);
    } else if (ev.k === 'fx') {
      const p = ev.preset;
      if (
        p === 'shockwave' ||
        p === 'ko_beam' ||
        p === 'ko_blast_cannon' ||
        p === 'boss_explosion_chain' ||
        p === 'enemy_death_burst'
      ) {
        const isKo = p !== 'shockwave';
        target.spawnShockwave(
          ev.x,
          ev.y,
          isKo ? 0.42 : 0.34,
          isKo ? 0.38 : 0.3,
          isKo ? 0.032 : 0.026,
          0.046,
          0.6,
        );
        target.triggerChromaticPunch(isKo ? 0.01 : 0.0065);
      } else if (p === 'star_burst' || p === 'ultimate_aura') {
        target.triggerChromaticPunch(0.0065);
      }
    } else if (ev.k === 'sfx') {
      const id = ev.id;
      if (id === 'parry_clang' || id === 'shield_break') {
        if (ev.x !== undefined && ev.y !== undefined) {
          target.spawnShockwave(ev.x, ev.y, 0.24, 0.22, 0.022, 0.036, 0.65);
        }
        target.triggerChromaticPunch(0.0055);
      } else if (
        id === 'bomb_explode' ||
        id === 'boss_explode_chain' ||
        id === 'ko_cannon_blast' ||
        id === 'boom'
      ) {
        if (ev.x !== undefined && ev.y !== undefined) {
          target.spawnShockwave(ev.x, ev.y, 0.36, 0.34, 0.028, 0.048, 0.65);
        }
        target.triggerChromaticPunch(0.0085);
      } else if (
        id === 'hit_heavy' ||
        id === 'hit_smash' ||
        id === 'meteor_spike' ||
        id === 'ko_horn'
      ) {
        target.triggerChromaticPunch(id === 'ko_horn' ? 0.011 : 0.006);
      }
    }
  }
}
