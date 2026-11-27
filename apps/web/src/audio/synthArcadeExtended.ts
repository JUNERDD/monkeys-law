import {
  playImpactNoise,
  playNoiseBurst,
  playSynthImpactTone,
  playSynthTone,
} from './synthPrimitives.js';
import type { SynthContext } from './synthPrimitives.js';

export const ARCADE_EXTENDED_SFX_IDS = [
  'enemy_ko_crunch',
  'boss_explode_chain',
  'ko_cannon_blast',
  'loot_gold_chime',
  'chest_smash_open',
  'food_chomp',
  'potion_gulp',
  'magic_cast',
  'go_arrow_horn',
  'level_up_fanfare',
  'bargain_seal',
  'titan_transform',
] as const;

export type ArcadeExtendedSfxId = (typeof ARCADE_EXTENDED_SFX_IDS)[number];

const ARCADE_EXTENDED_SET: ReadonlySet<string> = new Set<string>(ARCADE_EXTENDED_SFX_IDS);

export function isArcadeExtendedSfxId(id: string): id is ArcadeExtendedSfxId {
  return ARCADE_EXTENDED_SET.has(id);
}

/**
 * Layered Web Audio synthesizer for arcade brawler KO crunches, boss explosion chains,
 * blast cannons, chest smashes, loot chimes, food/potion pickups, magic casts, and fanfare cues.
 * Every voice strictly respects `synth.tryAcquireVoice` and disconnects cleanly on `onended`.
 */
export function synthesizeArcadeExtendedSfx(
  synth: SynthContext,
  id: ArcadeExtendedSfxId,
  t: number,
  p: number,
  v: number,
): void {
  switch (id) {
    case 'enemy_ko_crunch': {
      // Sub-bass punch + crisp bone/armor transient crunch + comic ascending pop tail
      playSynthImpactTone(synth, 'sine', 108 * p, 32 * p, t, 0.2, 0.72 * v);
      playSynthImpactTone(synth, 'sawtooth', 260 * p, 68 * p, t, 0.13, 0.36 * v);
      playImpactNoise(synth, t, 0.12, 0.68 * v, 'bandpass', 1800 * p, 360 * p, 1.1);
      playSynthImpactTone(synth, 'triangle', 420 * p, 920 * p, t + 0.04, 0.12, 0.28 * v);
      break;
    }
    case 'boss_explode_chain': {
      // Colossal sub-drop + cascading triple explosion roar + harmonic steel tail
      playSynthImpactTone(synth, 'sine', 92 * p, 24 * p, t, 0.52, 0.92 * v);
      playImpactNoise(synth, t, 0.28, 0.78 * v, 'lowpass', 1600 * p, 120 * p, 0.9);
      playImpactNoise(synth, t + 0.14, 0.24, 0.66 * v, 'bandpass', 1350 * p, 220 * p, 1.0);
      playSynthImpactTone(synth, 'sawtooth', 165 * p, 38 * p, t + 0.14, 0.3, 0.44 * v);
      playSynthImpactTone(synth, 'triangle', 523.25 * p, 392 * p, t + 0.26, 0.34, 0.32 * v);
      break;
    }
    case 'ko_cannon_blast': {
      // Massive arcade blast cannon: sub-drop + high-energy roar + bright brass-laser harmonic
      playSynthImpactTone(synth, 'sine', 114 * p, 26 * p, t, 0.44, 0.92 * v);
      playImpactNoise(synth, t, 0.34, 0.82 * v, 'bandpass', 2400 * p, 180 * p, 0.85);
      playSynthImpactTone(synth, 'sawtooth', 440 * p, 220 * p, t, 0.3, 0.42 * v);
      playSynthImpactTone(synth, 'triangle', 880 * p, 659.25 * p, t + 0.02, 0.32, 0.34 * v);
      break;
    }
    case 'loot_gold_chime': {
      // Bright coin sparkle arpeggio with metallic harmonic tail
      playSynthTone(synth, 'triangle', 1318.5 * p, 1318.5 * p, t, 0.09, 0.42 * v);
      playSynthTone(synth, 'triangle', 1567.98 * p, 1567.98 * p, t + 0.05, 0.11, 0.44 * v);
      playSynthTone(synth, 'sine', 2093.0 * p, 2110.0 * p, t + 0.1, 0.24, 0.4 * v);
      break;
    }
    case 'chest_smash_open': {
      // Wood/iron latch break -> sparkling treasure chord
      playSynthImpactTone(synth, 'triangle', 220 * p, 68 * p, t, 0.14, 0.62 * v);
      playImpactNoise(synth, t, 0.11, 0.58 * v, 'bandpass', 1500 * p, 480 * p, 1.4);
      playSynthTone(synth, 'triangle', 523.25 * p, 528 * p, t + 0.07, 0.24, 0.38 * v);
      playSynthTone(synth, 'triangle', 783.99 * p, 792 * p, t + 0.12, 0.26, 0.38 * v);
      playSynthTone(synth, 'sine', 1046.5 * p, 1060 * p, t + 0.17, 0.32, 0.36 * v);
      break;
    }
    case 'food_chomp': {
      // Double comic crunch + cheerful heal pop
      playImpactNoise(synth, t, 0.07, 0.56 * v, 'bandpass', 1900 * p, 620 * p, 1.6);
      playImpactNoise(synth, t + 0.09, 0.07, 0.52 * v, 'bandpass', 2100 * p, 700 * p, 1.6);
      playSynthTone(synth, 'triangle', 320 * p, 520 * p, t + 0.04, 0.14, 0.36 * v);
      playSynthTone(synth, 'sine', 659.25 * p, 880 * p, t + 0.14, 0.16, 0.34 * v);
      break;
    }
    case 'potion_gulp': {
      // Bubbly rising glug + glossy heal shimmer
      playSynthTone(synth, 'sine', 300 * p, 660 * p, t, 0.1, 0.46 * v);
      playSynthTone(synth, 'sine', 420 * p, 880 * p, t + 0.09, 0.11, 0.46 * v);
      playSynthTone(synth, 'triangle', 1046.5 * p, 1567.98 * p, t + 0.16, 0.22, 0.34 * v);
      break;
    }
    case 'magic_cast': {
      // Arcane whoosh + resonant fifth sparkle
      playNoiseBurst(synth, t, 0.2, 0.42 * v, 'bandpass', 900 * p, 3400 * p, 2.0);
      playSynthTone(synth, 'triangle', 440 * p, 880 * p, t, 0.22, 0.42 * v);
      playSynthTone(synth, 'sine', 659.25 * p, 1318.5 * p, t + 0.03, 0.24, 0.34 * v);
      break;
    }
    case 'go_arrow_horn': {
      // Punchy arcade advance horn call
      playSynthImpactTone(synth, 'sawtooth', 392 * p, 392 * p, t, 0.12, 0.36 * v, false);
      playSynthImpactTone(
        synth,
        'sawtooth',
        523.25 * p,
        523.25 * p,
        t + 0.1,
        0.14,
        0.38 * v,
        false,
      );
      playSynthImpactTone(synth, 'triangle', 659.25 * p, 668 * p, t + 0.2, 0.28, 0.44 * v, false);
      break;
    }
    case 'level_up_fanfare': {
      // Sub-punch + ascending heroic major-7th chime fanfare
      playSynthImpactTone(synth, 'sine', 110 * p, 44 * p, t, 0.18, 0.56 * v);
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (let i = 0; i < notes.length; i++) {
        const freq = notes[i]!;
        const at = t + i * 0.065;
        const dur = i === notes.length - 1 ? 0.38 : 0.14;
        playSynthTone(synth, 'triangle', freq * p, freq * 1.01 * p, at, dur, 0.4 * v);
      }
      break;
    }
    case 'bargain_seal': {
      // Heavy paw wax stamp + mystical minor tritone bell
      playSynthImpactTone(synth, 'sine', 104 * p, 32 * p, t, 0.28, 0.78 * v);
      playImpactNoise(synth, t, 0.12, 0.52 * v, 'lowpass', 1200 * p, 260 * p, 1.0);
      playSynthTone(synth, 'triangle', 622.25 * p, 616 * p, t + 0.05, 0.44, 0.34 * v);
      playSynthTone(synth, 'sine', 932.33 * p, 924 * p, t + 0.07, 0.42, 0.24 * v);
      break;
    }
    case 'titan_transform': {
      // Power-up sub swell + roaring brass surge
      playSynthImpactTone(synth, 'sine', 86 * p, 180 * p, t, 0.36, 0.72 * v);
      playSynthImpactTone(synth, 'sawtooth', 140 * p, 420 * p, t + 0.03, 0.34, 0.44 * v);
      playImpactNoise(synth, t + 0.04, 0.28, 0.58 * v, 'bandpass', 520 * p, 2200 * p, 1.2);
      playSynthImpactTone(synth, 'triangle', 587.33 * p, 880 * p, t + 0.14, 0.3, 0.36 * v);
      break;
    }
  }
}
