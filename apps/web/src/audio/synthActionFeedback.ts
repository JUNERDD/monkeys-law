import {
  playImpactNoise,
  playNoiseBurst,
  playSynthImpactTone,
  playSynthTone,
} from './synthPrimitives.js';
import type { SynthContext } from './synthPrimitives.js';

export type ActionFeedbackId =
  | 'land'
  | 'smash_charge'
  | 'smash_release'
  | 'danger_warning'
  | 'thunder_strike'
  | 'ui_select'
  | 'ui_confirm'
  | 'ui_back';

const THUNDER_SWELLS = [
  [0.13, 0.46],
  [0.25, 0.79],
  [0.43, 0.27],
  [0.58, 0.45],
  [0.78, 0.14],
] as const;

/** First gesture and asset-load fallback. Each cue starts on its original game tick. */
export function synthesizeActionFeedback(
  s: SynthContext,
  id: ActionFeedbackId,
  t: number,
  p: number,
  v: number,
): void {
  switch (id) {
    case 'land':
      playSynthImpactTone(s, 'sine', 148 * p, 64 * p, t, 0.085, 0.42 * v);
      playImpactNoise(s, t, 0.06, 0.39 * v, 'lowpass', 1080 * p, 290 * p);
      break;
    case 'smash_charge':
      playNoiseBurst(s, t, 0.12, 0.31 * v, 'bandpass', 930 * p, 1740 * p);
      playSynthTone(s, 'triangle', 190 * p, 295 * p, t + 0.02, 0.22, 0.39 * v, false, 0.07);
      break;
    case 'smash_release':
      playNoiseBurst(s, t, 0.18, 0.92 * v, 'bandpass', 430 * p, 1650 * p, 0.8);
      playImpactNoise(s, t + 0.035, 0.12, 0.47 * v, 'lowpass', 760 * p, 240 * p);
      break;
    case 'danger_warning':
      playSynthImpactTone(s, 'triangle', 1100 * p, 1085 * p, t, 0.12, 0.59 * v);
      playSynthImpactTone(s, 'triangle', 920 * p, 904 * p, t + 0.128, 0.18, 0.64 * v);
      break;
    case 'thunder_strike':
      playNoiseBurst(s, t, 1.7, 1.35 * v, 'lowpass', 820 * p, 125 * p, 0.82, 0.045, THUNDER_SWELLS);
      playNoiseBurst(s, t, 0.23, 0.69 * v, 'bandpass', 1700 * p, 460 * p, 0.8, 0.022);
      break;
    case 'ui_select':
      playImpactNoise(s, t, 0.031, 0.28 * v, 'bandpass', 1550 * p, 880 * p);
      playSynthImpactTone(s, 'sine', 490 * p, 345 * p, t, 0.045, 0.24 * v);
      break;
    case 'ui_confirm':
      playImpactNoise(s, t, 0.048, 0.35 * v, 'bandpass', 1640 * p, 760 * p, 1.6);
      playSynthImpactTone(s, 'sine', 310 * p, 235 * p, t + 0.004, 0.045, 0.32 * v);
      break;
    case 'ui_back':
      playImpactNoise(s, t, 0.056, 0.34 * v, 'bandpass', 980 * p, 530 * p, 1.4);
      break;
  }
}
