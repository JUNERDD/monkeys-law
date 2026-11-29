import {
  acquireSynthOscillator,
  playNoiseBurst,
  playSynthTone,
  safeDisconnect,
} from './synthPrimitives.js';
import type { SynthContext, VoiceReleaseFn } from './synthPrimitives.js';
import type { BiquadFilterNodeLike, GainNodeLike, OscillatorNodeLike } from './types.js';

export const CHARACTER_VOCAL_SFX_IDS = [
  'char_effort',
  'char_hop',
  'char_hurt',
  'char_focus',
  'char_ko',
] as const;

export type CharacterVocalSfxId = (typeof CHARACTER_VOCAL_SFX_IDS)[number];

const CHARACTER_VOCAL_SET: ReadonlySet<string> = new Set<string>(CHARACTER_VOCAL_SFX_IDS);

/**
 * Cross-ID minimum spacing between distinct non-KO character vocal micro-SFX
 * so multi-bot brawls stay restrained and never overlap into vocal clutter.
 */
export const CHAR_VOCAL_GLOBAL_COOLDOWN_MS = 180;

/**
 * Tighter organic pitch jitter (±4%) preserves per-fighter vocal register
 * while keeping repeated cues natural.
 */
export const CHAR_VOCAL_PITCH_JITTER_RANGE = 0.04;

export function isCharacterVocalSfxId(id: string): id is CharacterVocalSfxId {
  return CHARACTER_VOCAL_SET.has(id);
}

/**
 * Synthesizes a single formant-filtered vocal harmonic through a bandpass BiquadFilterNode,
 * strictly bounded by `synth.tryAcquireVoice` with guaranteed node teardown on `onended` / error.
 */
function playFormantVoice(
  synth: SynthContext,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  formantStartFreq: number,
  formantEndFreq: number,
  q: number,
  startTime: number,
  duration: number,
  peakGain: number,
  attackSec = 0.008,
): boolean {
  const stopTime = startTime + duration + 0.01;
  let release: VoiceReleaseFn | null = null;
  if (synth.tryAcquireVoice) {
    release = synth.tryAcquireVoice(stopTime);
    if (!release) {
      return false;
    }
  }

  const { ctx, dest } = synth;
  let osc: OscillatorNodeLike | null = null;
  let filter: BiquadFilterNodeLike | null = null;
  let gain: GainNodeLike | null = null;
  let started = false;
  try {
    osc = acquireSynthOscillator(ctx);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(80, formantStartFreq), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, formantEndFreq),
      startTime + duration,
    );

    gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, peakGain),
      startTime + Math.min(attackSec, duration * 0.25),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const activeOsc = osc;
    const activeFilter = filter;
    const activeGain = gain;
    activeOsc.onended = () => {
      activeOsc.onended = null;
      safeDisconnect(activeOsc);
      safeDisconnect(activeFilter);
      safeDisconnect(activeGain);
      release?.();
    };

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    started = true;
    osc.stop(stopTime);
    return true;
  } catch {
    if (osc) {
      osc.onended = null;
      if (started) {
        try {
          osc.stop();
        } catch {
          // Ignore stop failures on closing or invalidated contexts
        }
      }
    }
    safeDisconnect(osc);
    safeDisconnect(filter);
    safeDisconnect(gain);
    release?.();
    return false;
  }
}

/**
 * Restrained, non-verbal formant-filtered procedural character micro-SFX.
 * Scales vocal tract formants smoothly (`p^0.78`) so heavy brawlers stay warm and resonant
 * while agile fighters sound crisp and light — zero MP3 assets, zero hot-path leaks.
 */
export function synthesizeCharacterVocalSfx(
  synth: SynthContext,
  id: CharacterVocalSfxId,
  t: number,
  p: number,
  v: number,
): void {
  const formantScale = Math.pow(Math.max(0.5, p), 0.78);
  const brightBoost = p > 1.05 ? 1.08 : p < 0.9 ? 0.92 : 1.0;

  switch (id) {
    case 'char_effort': {
      // Short warm glottal exertion puff/grunt for heavy smash, special, and ultimate casts
      playFormantVoice(
        synth,
        'sawtooth',
        185 * p,
        132 * p,
        660 * formantScale,
        500 * formantScale,
        3.2,
        t,
        0.095,
        0.24 * v,
        0.006,
      );
      playFormantVoice(
        synth,
        'triangle',
        365 * p,
        260 * p,
        1220 * formantScale,
        920 * formantScale,
        3.6,
        t + 0.005,
        0.075,
        0.13 * brightBoost * v,
        0.006,
      );
      playNoiseBurst(
        synth,
        t,
        0.065,
        0.12 * v,
        'bandpass',
        1380 * formantScale,
        880 * formantScale,
        2.4,
        0.008,
      );
      break;
    }

    case 'char_hop': {
      // Nimble airy upward jump/recovery lift chirp + soft cloth rustle
      playFormantVoice(
        synth,
        'triangle',
        275 * p,
        425 * p,
        860 * formantScale,
        1300 * formantScale,
        2.8,
        t,
        0.075,
        0.19 * v,
        0.007,
      );
      playNoiseBurst(
        synth,
        t,
        0.062,
        0.11 * v,
        'bandpass',
        1650 * formantScale,
        2650 * formantScale,
        1.9,
        0.01,
      );
      break;
    }

    case 'char_hurt': {
      // Brief stylized rounded "oof" impact reaction for heavy hits / launches only
      playFormantVoice(
        synth,
        'sawtooth',
        235 * p,
        122 * p,
        550 * formantScale,
        375 * formantScale,
        3.4,
        t,
        0.13,
        0.25 * v,
        0.005,
      );
      playFormantVoice(
        synth,
        'triangle',
        335 * p,
        192 * p,
        940 * formantScale,
        620 * formantScale,
        3.2,
        t + 0.006,
        0.1,
        0.14 * brightBoost * v,
        0.006,
      );
      playNoiseBurst(
        synth,
        t,
        0.08,
        0.13 * v,
        'bandpass',
        1120 * formantScale,
        510 * formantScale,
        2.1,
        0.006,
      );
      break;
    }

    case 'char_focus': {
      // Crisp taut breath + bright subtle harmonic chime for perfect parry, counter, or air dodge
      playNoiseBurst(
        synth,
        t,
        0.055,
        0.13 * v,
        'bandpass',
        2150 * formantScale,
        3350 * formantScale,
        2.6,
        0.005,
      );
      playFormantVoice(
        synth,
        'triangle',
        310 * p,
        388 * p,
        1080 * formantScale,
        1460 * formantScale,
        3.0,
        t + 0.004,
        0.065,
        0.14 * v,
        0.005,
      );
      playSynthTone(
        synth,
        'sine',
        1046.5 * formantScale,
        1567.98 * formantScale,
        t + 0.008,
        0.115,
        0.2 * v,
        true,
        0.005,
      );
      break;
    }

    case 'char_ko': {
      // Brief restrained descending comedic launch whistle / exclaim on ring-out KO
      playFormantVoice(
        synth,
        'triangle',
        510 * p,
        185 * p,
        1160 * formantScale,
        520 * formantScale,
        3.0,
        t,
        0.23,
        0.24 * v,
        0.01,
      );
      playSynthTone(
        synth,
        'sine',
        960 * formantScale,
        335 * formantScale,
        t + 0.012,
        0.22,
        0.15 * v,
        true,
        0.012,
      );
      playNoiseBurst(
        synth,
        t,
        0.17,
        0.09 * v,
        'bandpass',
        1450 * formantScale,
        500 * formantScale,
        1.8,
        0.014,
      );
      break;
    }
  }
}
