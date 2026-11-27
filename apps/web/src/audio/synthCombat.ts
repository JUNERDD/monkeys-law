import type { SfxId } from '@monkeys-law/shared';
import {
  playImpactNoise,
  playNoiseBurst,
  playSynthImpactTone,
  playSynthTone,
} from './synthPrimitives.js';
import type { SynthContext } from './synthPrimitives.js';

export type CombatSfxId =
  | 'hit_light'
  | 'hit_heavy'
  | 'hit_smash'
  | 'meteor_spike'
  | 'parry_clang'
  | 'shield_break'
  | 'jump_whoosh'
  | 'double_jump'
  | 'item_pickup'
  | 'bomb_explode'
  | 'star_ko_ding';

export function synthesizeCombatSfx(
  synth: SynthContext,
  id: CombatSfxId,
  t: number,
  p: number,
  v: number,
): void {
  switch (id) {
    case 'hit_light': {
      playImpactNoise(synth, t, 0.055, 0.5 * v, 'highpass', 2100 * p, 850 * p, 1.3);
      playSynthImpactTone(synth, 'triangle', 460 * p, 165 * p, t, 0.08, 0.55 * v);
      break;
    }
    case 'hit_heavy': {
      playSynthImpactTone(synth, 'sine', 106 * p, 34 * p, t, 0.16, 0.56 * v);
      playSynthImpactTone(synth, 'sine', 215 * p, 52 * p, t, 0.18, 0.72 * v);
      playSynthImpactTone(synth, 'sawtooth', 330 * p, 88 * p, t, 0.13, 0.42 * v);
      playImpactNoise(synth, t, 0.13, 0.68 * v, 'bandpass', 1650 * p, 320 * p, 1.05);
      break;
    }
    case 'hit_smash': {
      playSynthImpactTone(synth, 'sine', 94 * p, 28 * p, t, 0.26, 0.66 * v);
      playSynthImpactTone(synth, 'sine', 175 * p, 36 * p, t, 0.3, 0.78 * v);
      playSynthImpactTone(synth, 'square', 540 * p, 125 * p, t, 0.15, 0.44 * v);
      playSynthImpactTone(synth, 'triangle', 1280 * p, 880 * p, t + 0.015, 0.22, 0.32 * v);
      playImpactNoise(synth, t, 0.2, 0.76 * v, 'lowpass', 2600 * p, 200 * p, 0.85);
      break;
    }
    case 'meteor_spike': {
      playSynthImpactTone(synth, 'sine', 90 * p, 26 * p, t, 0.3, 0.68 * v);
      playSynthImpactTone(synth, 'sawtooth', 640 * p, 48 * p, t, 0.28, 0.66 * v);
      playSynthImpactTone(synth, 'sine', 160 * p, 32 * p, t + 0.02, 0.32, 0.74 * v);
      playImpactNoise(synth, t, 0.22, 0.7 * v, 'bandpass', 2400 * p, 160 * p, 1.3);
      break;
    }
    case 'parry_clang': {
      playSynthImpactTone(synth, 'triangle', 1320 * p, 1310 * p, t, 0.26, 0.55 * v);
      playSynthImpactTone(synth, 'sine', 1980 * p, 1960 * p, t + 0.01, 0.28, 0.4 * v);
      playSynthImpactTone(synth, 'square', 2640 * p, 1760 * p, t, 0.09, 0.24 * v);
      playImpactNoise(synth, t, 0.05, 0.35 * v, 'highpass', 3200 * p, 1800 * p, 2.0);
      break;
    }
    case 'shield_break': {
      playImpactNoise(synth, t, 0.22, 0.65 * v, 'highpass', 3600 * p, 900 * p, 1.8);
      playSynthImpactTone(synth, 'sawtooth', 980 * p, 180 * p, t, 0.32, 0.45 * v);
      playSynthImpactTone(synth, 'triangle', 1480 * p, 420 * p, t + 0.04, 0.24, 0.32 * v);
      break;
    }
    case 'jump_whoosh': {
      playSynthTone(synth, 'sine', 210 * p, 520 * p, t, 0.11, 0.36 * v);
      playNoiseBurst(synth, t, 0.09, 0.24 * v, 'bandpass', 550 * p, 1700 * p, 1.5);
      break;
    }
    case 'double_jump': {
      playSynthTone(synth, 'triangle', 320 * p, 780 * p, t, 0.12, 0.4 * v);
      playSynthTone(synth, 'sine', 480 * p, 960 * p, t + 0.03, 0.1, 0.26 * v);
      playNoiseBurst(synth, t, 0.08, 0.2 * v, 'bandpass', 900 * p, 2400 * p, 1.6);
      break;
    }
    case 'item_pickup': {
      playSynthTone(synth, 'triangle', 587.33 * p, 587.33 * p, t, 0.08, 0.44 * v);
      playSynthTone(synth, 'triangle', 880 * p, 1174.66 * p, t + 0.06, 0.18, 0.48 * v);
      playSynthTone(synth, 'sine', 1760 * p, 1780 * p, t + 0.09, 0.2, 0.24 * v);
      break;
    }
    case 'bomb_explode': {
      playSynthImpactTone(synth, 'sine', 120 * p, 26 * p, t, 0.48, 0.95 * v);
      playSynthImpactTone(synth, 'sawtooth', 195 * p, 38 * p, t, 0.34, 0.52 * v);
      playImpactNoise(synth, t, 0.42, 0.84 * v, 'lowpass', 1600 * p, 100 * p, 0.8);
      break;
    }
    case 'star_ko_ding': {
      playSynthTone(synth, 'sine', 1567.98 * p, 1567.98 * p, t, 0.46, 0.52 * v);
      playSynthTone(synth, 'triangle', 2349.32 * p, 2349.32 * p, t + 0.02, 0.4, 0.34 * v);
      playSynthTone(synth, 'sine', 3135.96 * p, 3135.96 * p, t + 0.04, 0.36, 0.22 * v);
      break;
    }
  }
}

export function isCombatSfxId(id: SfxId): id is CombatSfxId {
  switch (id) {
    case 'hit_light':
    case 'hit_heavy':
    case 'hit_smash':
    case 'meteor_spike':
    case 'parry_clang':
    case 'shield_break':
    case 'jump_whoosh':
    case 'double_jump':
    case 'item_pickup':
    case 'bomb_explode':
    case 'star_ko_ding':
      return true;
    default:
      return false;
  }
}
