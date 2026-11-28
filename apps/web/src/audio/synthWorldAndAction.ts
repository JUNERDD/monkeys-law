import {
  playImpactNoise,
  playNoiseBurst,
  playSynthImpactTone,
  playSynthTone,
} from './synthPrimitives.js';
import type { SynthContext } from './synthPrimitives.js';

export type WorldAndActionSfxId =
  | 'wood_crack'
  | 'wood_shatter'
  | 'stone_crack'
  | 'stone_shatter'
  | 'glass_shatter'
  | 'barrel_ignite'
  | 'crystal_shatter'
  | 'combo_hit'
  | 'skill_cast'
  | 'ultimate_burst'
  | 'ultimate_ready'
  | 'katana_slash'
  | 'railgun_fire'
  | 'frost_cast'
  | 'event_alert'
  | 'chalk_draw'
  | 'chalk_peel'
  | 'chalk_erase';

export function synthesizeWorldAndActionSfx(
  synth: SynthContext,
  id: WorldAndActionSfxId,
  t: number,
  p: number,
  v: number,
): void {
  switch (id) {
    case 'wood_crack': {
      playSynthTone(synth, 'triangle', 310 * p, 125 * p, t, 0.1, 0.55 * v);
      playNoiseBurst(synth, t, 0.075, 0.52 * v, 'bandpass', 1100 * p, 2400 * p, 2.2);
      break;
    }
    case 'wood_shatter': {
      playSynthTone(synth, 'triangle', 250 * p, 72 * p, t, 0.18, 0.7 * v);
      playSynthTone(synth, 'sawtooth', 360 * p, 115 * p, t + 0.015, 0.14, 0.34 * v);
      playNoiseBurst(synth, t, 0.12, 0.62 * v, 'bandpass', 1500 * p, 480 * p, 1.4);
      playNoiseBurst(synth, t + 0.045, 0.1, 0.45 * v, 'bandpass', 2200 * p, 820 * p, 1.8);
      playNoiseBurst(synth, t + 0.095, 0.09, 0.32 * v, 'highpass', 1800 * p, 900 * p, 1.5);
      break;
    }
    case 'stone_crack': {
      playSynthTone(synth, 'sine', 155 * p, 52 * p, t, 0.15, 0.68 * v);
      playSynthTone(synth, 'triangle', 220 * p, 84 * p, t, 0.11, 0.36 * v);
      playNoiseBurst(synth, t, 0.1, 0.52 * v, 'bandpass', 720 * p, 260 * p, 1.5);
      break;
    }
    case 'stone_shatter': {
      playSynthTone(synth, 'sine', 128 * p, 32 * p, t, 0.32, 0.85 * v);
      playSynthTone(synth, 'sawtooth', 175 * p, 46 * p, t, 0.24, 0.42 * v);
      playNoiseBurst(synth, t, 0.26, 0.72 * v, 'lowpass', 1100 * p, 140 * p, 0.9);
      playNoiseBurst(synth, t + 0.06, 0.2, 0.48 * v, 'bandpass', 880 * p, 240 * p, 1.3);
      playNoiseBurst(synth, t + 0.13, 0.16, 0.32 * v, 'bandpass', 620 * p, 190 * p, 1.4);
      break;
    }
    case 'glass_shatter': {
      playNoiseBurst(synth, t, 0.14, 0.6 * v, 'highpass', 3800 * p, 1600 * p, 1.8);
      const shards = [2489, 3136, 2093, 3951, 2793];
      shards.forEach((freq, idx) => {
        const offset = idx * 0.026;
        playSynthTone(synth, 'sine', freq * p, freq * 0.92 * p, t + offset, 0.14, 0.26 * v);
        playSynthTone(
          synth,
          'triangle',
          freq * 1.18 * p,
          freq * 1.05 * p,
          t + offset + 0.01,
          0.09,
          0.14 * v,
        );
      });
      break;
    }
    case 'barrel_ignite': {
      playSynthTone(synth, 'triangle', 740 * p, 390 * p, t, 0.12, 0.46 * v);
      playSynthTone(synth, 'sine', 310 * p, 180 * p, t, 0.14, 0.42 * v);
      playNoiseBurst(synth, t + 0.02, 0.28, 0.54 * v, 'bandpass', 2000 * p, 4800 * p, 2.4);
      break;
    }
    case 'crystal_shatter': {
      playSynthTone(synth, 'sine', 340 * p, 88 * p, t, 0.24, 0.62 * v);
      playNoiseBurst(synth, t, 0.16, 0.48 * v, 'highpass', 3400 * p, 1400 * p, 1.6);
      const chimes = [1174.66, 1760.0, 2349.32, 3135.96];
      chimes.forEach((freq, idx) => {
        const offset = idx * 0.03;
        playSynthTone(synth, 'triangle', freq * p, freq * 1.03 * p, t + offset, 0.34, 0.3 * v);
        playSynthTone(synth, 'sine', freq * 1.5 * p, freq * 1.48 * p, t + offset, 0.24, 0.15 * v);
      });
      break;
    }
    case 'combo_hit': {
      playSynthImpactTone(synth, 'triangle', 640 * p, 1280 * p, t, 0.09, 0.56 * v);
      playSynthImpactTone(synth, 'sine', 960 * p, 1620 * p, t + 0.025, 0.08, 0.32 * v);
      playImpactNoise(synth, t, 0.045, 0.34 * v, 'highpass', 2400 * p, 1100 * p, 1.4);
      break;
    }
    case 'skill_cast': {
      playSynthTone(synth, 'triangle', 320 * p, 980 * p, t, 0.16, 0.5 * v);
      playSynthTone(synth, 'sawtooth', 480 * p, 1440 * p, t + 0.03, 0.14, 0.22 * v);
      playNoiseBurst(synth, t, 0.13, 0.32 * v, 'bandpass', 900 * p, 2800 * p, 1.8);
      break;
    }
    case 'ultimate_burst': {
      playSynthImpactTone(synth, 'sine', 165 * p, 34 * p, t, 0.48, 0.94 * v);
      playSynthImpactTone(synth, 'sawtooth', 220 * p, 660 * p, t, 0.32, 0.42 * v);
      const chord = [440, 554.37, 659.25, 880];
      chord.forEach((freq, idx) => {
        playSynthTone(
          synth,
          'triangle',
          freq * p,
          freq * 1.04 * p,
          t + 0.03 + idx * 0.025,
          0.42,
          0.28 * v,
        );
      });
      playImpactNoise(synth, t, 0.38, 0.72 * v, 'bandpass', 600 * p, 3200 * p, 1.1);
      break;
    }
    case 'ultimate_ready': {
      const arpeggio = [587.33, 880, 1174.66, 1760];
      arpeggio.forEach((freq, idx) => {
        const offset = idx * 0.055;
        const dur = idx === arpeggio.length - 1 ? 0.38 : 0.14;
        playSynthTone(synth, 'triangle', freq * p, freq * 1.015 * p, t + offset, dur, 0.42 * v);
        playSynthTone(synth, 'sine', freq * 2 * p, freq * 2 * p, t + offset, dur * 0.8, 0.16 * v);
      });
      break;
    }
    case 'katana_slash': {
      playImpactNoise(synth, t, 0.1, 0.52 * v, 'highpass', 3200 * p, 1200 * p, 2.0);
      playSynthImpactTone(synth, 'sawtooth', 1650 * p, 520 * p, t, 0.09, 0.34 * v);
      playSynthImpactTone(synth, 'triangle', 2480 * p, 1860 * p, t + 0.015, 0.14, 0.28 * v);
      break;
    }
    case 'railgun_fire': {
      playSynthTone(synth, 'sawtooth', 520 * p, 2400 * p, t, 0.075, 0.38 * v);
      playSynthTone(synth, 'sine', 190 * p, 38 * p, t + 0.05, 0.34, 0.88 * v);
      playSynthTone(synth, 'square', 1480 * p, 220 * p, t + 0.05, 0.2, 0.42 * v);
      playNoiseBurst(synth, t + 0.04, 0.24, 0.68 * v, 'bandpass', 2800 * p, 360 * p, 1.3);
      break;
    }
    case 'frost_cast': {
      playNoiseBurst(synth, t, 0.18, 0.4 * v, 'highpass', 3600 * p, 1800 * p, 2.2);
      const iceNotes = [1567.98, 2093.0, 2637.02];
      iceNotes.forEach((freq, idx) => {
        playSynthTone(synth, 'sine', freq * p, freq * 0.96 * p, t + idx * 0.032, 0.22, 0.3 * v);
      });
      break;
    }
    case 'event_alert': {
      for (let i = 0; i < 2; i++) {
        const offset = i * 0.16;
        playSynthTone(synth, 'sawtooth', 520 * p, 780 * p, t + offset, 0.12, 0.4 * v, false);
        playSynthTone(synth, 'triangle', 780 * p, 1040 * p, t + offset, 0.12, 0.34 * v, false);
      }
      playNoiseBurst(synth, t, 0.1, 0.26 * v, 'bandpass', 1600 * p, 2600 * p, 1.6);
      break;
    }
    case 'chalk_draw': {
      playNoiseBurst(synth, t, 0.085, 0.34 * v, 'bandpass', 2400 * p, 4200 * p, 3.2);
      playSynthTone(synth, 'triangle', 920 * p, 1280 * p, t, 0.055, 0.12 * v);
      break;
    }
    case 'chalk_peel': {
      playNoiseBurst(synth, t, 0.075, 0.42 * v, 'bandpass', 1600 * p, 3600 * p, 2.0);
      playSynthTone(synth, 'triangle', 380 * p, 940 * p, t, 0.11, 0.46 * v);
      playSynthTone(synth, 'sine', 640 * p, 1320 * p, t + 0.04, 0.095, 0.3 * v);
      break;
    }
    case 'chalk_erase': {
      playNoiseBurst(synth, t, 0.15, 0.38 * v, 'bandpass', 1800 * p, 620 * p, 1.6);
      playSynthTone(synth, 'sine', 520 * p, 190 * p, t, 0.12, 0.22 * v);
      break;
    }
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export function isWorldAndActionSfxId(id: string): id is WorldAndActionSfxId {
  switch (id) {
    case 'wood_crack':
    case 'wood_shatter':
    case 'stone_crack':
    case 'stone_shatter':
    case 'glass_shatter':
    case 'barrel_ignite':
    case 'crystal_shatter':
    case 'combo_hit':
    case 'skill_cast':
    case 'ultimate_burst':
    case 'ultimate_ready':
    case 'katana_slash':
    case 'railgun_fire':
    case 'frost_cast':
    case 'event_alert':
    case 'chalk_draw':
    case 'chalk_peel':
    case 'chalk_erase':
      return true;
    default:
      return false;
  }
}
