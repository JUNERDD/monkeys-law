import type { SfxId } from '@monkeys-law/shared';
import {
  playImpactNoise,
  playNoiseBurst,
  playSynthImpactTone,
  playSynthTone,
  safeDisconnect,
} from './synthPrimitives.js';
import type { SynthContext } from './synthPrimitives.js';

export type CoreSfxId =
  | 'boing'
  | 'bonk'
  | 'honk'
  | 'slip'
  | 'boom'
  | 'zap'
  | 'whoosh'
  | 'fanfare'
  | 'trombone'
  | 'pop'
  | 'gong'
  | 'laugh'
  | 'dash_whoosh'
  | 'slap_bonk'
  | 'knockback_heavy'
  | 'fall_scream_whistle'
  | 'lava_splash'
  | 'ko_horn'
  | 'card_flip'
  | 'card_legendary'
  | 'rule_evict_shred'
  | 'countdown_tick'
  | 'countdown_go';

export function synthesizeCoreSfx(
  synth: SynthContext,
  id: CoreSfxId,
  t: number,
  p: number,
  v: number,
): void {
  const { ctx, dest } = synth;
  switch (id) {
    case 'boing': {
      playSynthTone(synth, 'sine', 190 * p, 620 * p, t, 0.22, 0.55 * v);
      playSynthTone(synth, 'triangle', 260 * p, 480 * p, t + 0.04, 0.2, 0.25 * v);
      break;
    }
    case 'bonk': {
      playSynthTone(synth, 'triangle', 420 * p, 145 * p, t, 0.13, 0.65 * v);
      playNoiseBurst(synth, t, 0.055, 0.3 * v, 'bandpass', 1200 * p, 400 * p, 2);
      break;
    }
    case 'honk': {
      let filter: ReturnType<typeof ctx.createBiquadFilter> | null = null;
      let activeHonkOscs = 0;
      try {
        filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(920 * p, t);
        filter.Q.setValueAtTime(2.4, t);
        filter.connect(dest);
        const sharedFilter = filter;
        const onHonkOscEnded = (): void => {
          activeHonkOscs -= 1;
          if (activeHonkOscs <= 0) {
            safeDisconnect(sharedFilter);
          }
        };
        if (
          playSynthTone(
            synth,
            'sawtooth',
            330 * p,
            315 * p,
            t,
            0.22,
            0.42 * v,
            false,
            undefined,
            sharedFilter,
            onHonkOscEnded,
          )
        ) {
          activeHonkOscs += 1;
        }
        if (
          playSynthTone(
            synth,
            'sawtooth',
            415 * p,
            398 * p,
            t,
            0.22,
            0.36 * v,
            false,
            undefined,
            sharedFilter,
            onHonkOscEnded,
          )
        ) {
          activeHonkOscs += 1;
        }
        if (activeHonkOscs === 0) {
          safeDisconnect(sharedFilter);
        }
      } catch {
        if (activeHonkOscs === 0) {
          safeDisconnect(filter);
        }
      }
      break;
    }
    case 'slip': {
      playSynthTone(synth, 'sine', 340 * p, 1480 * p, t, 0.18, 0.48 * v);
      playSynthTone(synth, 'sine', 1480 * p, 520 * p, t + 0.14, 0.1, 0.25 * v);
      break;
    }
    case 'boom': {
      playSynthImpactTone(synth, 'sine', 112 * p, 28 * p, t, 0.42, 0.9 * v);
      playSynthImpactTone(synth, 'sawtooth', 165 * p, 42 * p, t, 0.24, 0.38 * v);
      playImpactNoise(synth, t, 0.36, 0.72 * v, 'lowpass', 1150 * p, 110 * p, 0.9);
      break;
    }
    case 'zap': {
      playSynthTone(synth, 'sawtooth', 1400 * p, 260 * p, t, 0.09, 0.4 * v);
      playSynthTone(synth, 'square', 920 * p, 1850 * p, t + 0.04, 0.1, 0.28 * v);
      playNoiseBurst(synth, t, 0.12, 0.3 * v, 'highpass', 2200, 900, 1.5);
      break;
    }
    case 'whoosh': {
      playNoiseBurst(synth, t, 0.22, 0.48 * v, 'bandpass', 360 * p, 1900 * p, 1.6);
      break;
    }
    case 'fanfare': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const offset = idx * 0.075;
        const dur = idx === notes.length - 1 ? 0.34 : 0.12;
        playSynthTone(synth, 'triangle', freq * p, freq * p * 1.01, t + offset, dur, 0.42 * v);
        playSynthTone(synth, 'sawtooth', freq * p * 0.5, freq * p * 0.5, t + offset, dur, 0.15 * v);
      });
      break;
    }
    case 'trombone': {
      const notes = [233.08, 220.0, 207.65, 196.0];
      notes.forEach((freq, idx) => {
        const offset = idx * 0.16;
        const dur = idx === notes.length - 1 ? 0.42 : 0.14;
        const endFreq = idx === notes.length - 1 ? freq * 0.88 : freq * 0.97;
        playSynthTone(synth, 'sawtooth', freq * p, endFreq * p, t + offset, dur, 0.3 * v, false);
      });
      break;
    }
    case 'pop': {
      playSynthTone(synth, 'sine', 280 * p, 820 * p, t, 0.075, 0.54 * v);
      playImpactNoise(synth, t, 0.045, 0.34 * v, 'bandpass', 1750 * p, 520 * p, 1.5);
      break;
    }
    case 'gong': {
      const partials = [1, 1.41, 1.73, 2.23];
      partials.forEach((mult, idx) => {
        const freq = 148 * mult * p;
        playSynthTone(
          synth,
          idx === 0 ? 'sine' : 'triangle',
          freq,
          freq * 0.985,
          t,
          0.72,
          (0.34 / (idx + 1)) * v,
        );
      });
      playNoiseBurst(synth, t, 0.14, 0.25 * v, 'bandpass', 1800, 600, 1.2);
      break;
    }
    case 'laugh': {
      for (let i = 0; i < 4; i++) {
        const offset = i * 0.09;
        const base = (540 - i * 35) * p;
        playSynthTone(synth, 'triangle', base, base * 0.78, t + offset, 0.075, 0.38 * v);
        playSynthTone(synth, 'sine', base * 1.45, base * 1.15, t + offset, 0.06, 0.2 * v);
      }
      break;
    }
    case 'dash_whoosh': {
      playNoiseBurst(synth, t, 0.16, 0.48 * v, 'bandpass', 600 * p, 2400 * p, 1.4);
      playSynthTone(synth, 'sine', 260 * p, 580 * p, t, 0.11, 0.25 * v);
      break;
    }
    case 'slap_bonk': {
      playImpactNoise(synth, t, 0.07, 0.62 * v, 'highpass', 1600 * p, 600 * p, 1.0);
      playSynthImpactTone(synth, 'triangle', 360 * p, 110 * p, t, 0.11, 0.58 * v);
      break;
    }
    case 'knockback_heavy': {
      playSynthImpactTone(synth, 'sine', 180 * p, 48 * p, t, 0.22, 0.8 * v);
      playSynthImpactTone(synth, 'sawtooth', 240 * p, 70 * p, t, 0.15, 0.35 * v);
      playImpactNoise(synth, t, 0.16, 0.55 * v, 'lowpass', 1400 * p, 240 * p, 1.0);
      break;
    }
    case 'fall_scream_whistle': {
      playSynthTone(synth, 'sine', 1320 * p, 240 * p, t, 0.5, 0.45 * v);
      playSynthTone(synth, 'triangle', 1290 * p, 225 * p, t + 0.02, 0.46, 0.18 * v);
      break;
    }
    case 'lava_splash': {
      playNoiseBurst(synth, t, 0.28, 0.48 * v, 'bandpass', 1900 * p, 500 * p, 1.3);
      playSynthTone(synth, 'sine', 190 * p, 95 * p, t + 0.03, 0.16, 0.45 * v);
      playSynthTone(synth, 'sine', 260 * p, 440 * p, t + 0.11, 0.09, 0.22 * v);
      break;
    }
    case 'ko_horn': {
      // Sub-bass cannon drop + crisp blast transient + triumphant layered brass tail
      playSynthImpactTone(synth, 'sine', 110 * p, 28 * p, t, 0.38, 0.84 * v);
      playImpactNoise(synth, t, 0.24, 0.68 * v, 'bandpass', 2100 * p, 240 * p, 0.95);
      playSynthImpactTone(synth, 'sawtooth', 392 * p, 392 * p, t, 0.36, 0.38 * v, false);
      playSynthImpactTone(
        synth,
        'sawtooth',
        493.88 * p,
        493.88 * p,
        t + 0.02,
        0.36,
        0.3 * v,
        false,
      );
      playSynthImpactTone(synth, 'triangle', 783.99 * p, 780 * p, t + 0.04, 0.4, 0.3 * v, false);
      break;
    }
    case 'card_flip': {
      playNoiseBurst(synth, t, 0.09, 0.42 * v, 'bandpass', 2400 * p, 1100 * p, 1.8);
      playSynthTone(synth, 'triangle', 520 * p, 780 * p, t + 0.03, 0.12, 0.32 * v);
      break;
    }
    case 'card_legendary': {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      chord.forEach((freq, idx) => {
        const at = t + idx * 0.055;
        playSynthTone(synth, 'triangle', freq * p, freq * p * 1.02, at, 0.42, 0.3 * v);
        playSynthTone(synth, 'sine', freq * 2 * p, freq * 2 * p, at, 0.3, 0.12 * v);
      });
      break;
    }
    case 'rule_evict_shred': {
      for (let i = 0; i < 4; i++) {
        playNoiseBurst(
          synth,
          t + i * 0.055,
          0.05,
          0.42 * v,
          'bandpass',
          (1800 + i * 260) * p,
          700 * p,
          2.2,
        );
      }
      playSynthTone(synth, 'sawtooth', 260 * p, 120 * p, t, 0.22, 0.24 * v);
      break;
    }
    case 'countdown_tick': {
      playSynthTone(synth, 'triangle', 660 * p, 520 * p, t, 0.09, 0.5 * v);
      break;
    }
    case 'countdown_go': {
      playSynthTone(synth, 'triangle', 880 * p, 1318.5 * p, t, 0.22, 0.55 * v);
      playSynthTone(synth, 'sine', 1046.5 * p, 1567.98 * p, t + 0.04, 0.24, 0.32 * v);
      break;
    }
  }
}

export function isCoreSfxId(id: SfxId): id is CoreSfxId {
  switch (id) {
    case 'boing':
    case 'bonk':
    case 'honk':
    case 'slip':
    case 'boom':
    case 'zap':
    case 'whoosh':
    case 'fanfare':
    case 'trombone':
    case 'pop':
    case 'gong':
    case 'laugh':
    case 'dash_whoosh':
    case 'slap_bonk':
    case 'knockback_heavy':
    case 'fall_scream_whistle':
    case 'lava_splash':
    case 'ko_horn':
    case 'card_flip':
    case 'card_legendary':
    case 'rule_evict_shred':
    case 'countdown_tick':
    case 'countdown_go':
      return true;
    default:
      return false;
  }
}
