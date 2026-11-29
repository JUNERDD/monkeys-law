import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioNodeLike,
  BiquadFilterNodeLike,
  GainNodeLike,
  OscillatorNodeLike,
} from './types.js';

export const IMPACT_TONE_ATTACK_SEC = 0.0025;
export const IMPACT_NOISE_ATTACK_SEC = 0.003;

// The first oscillator initializes the browser's waveform tables. Reserve it before combat
// and let the first real voice connect, start and release it through the usual lifecycle.
const firstOscillators = new WeakMap<AudioContextLike, OscillatorNodeLike>();

export function reserveFirstOscillator(ctx: AudioContextLike): void {
  if (!firstOscillators.has(ctx)) firstOscillators.set(ctx, ctx.createOscillator());
}

export function acquireSynthOscillator(ctx: AudioContextLike): OscillatorNodeLike {
  const reserved = firstOscillators.get(ctx);
  if (!reserved) return ctx.createOscillator();
  firstOscillators.delete(ctx);
  return reserved;
}

export function releaseReservedOscillator(ctx: AudioContextLike): void {
  safeDisconnect(firstOscillators.get(ctx));
  firstOscillators.delete(ctx);
}

export type VoiceReleaseFn = () => void;
export type VoiceAcquireFn = (stopAtSec: number) => VoiceReleaseFn | null;

export interface SynthContext {
  readonly ctx: AudioContextLike;
  readonly dest: AudioNodeLike;
  readonly getNoiseBuffer: () => AudioBufferLike;
  readonly tryAcquireVoice?: VoiceAcquireFn;
}

export interface ToneLifecycleOptions {
  readonly tryAcquireVoice?: VoiceAcquireFn;
  readonly onEnded?: () => void;
}

export function safeDisconnect(node: AudioNodeLike | null | undefined): void {
  try {
    node?.disconnect?.();
  } catch {
    // Ignore already-disconnected Web Audio nodes
  }
}

export function playTone(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  exponential = true,
  attackSec = 0.012,
  lifecycle?: ToneLifecycleOptions,
): boolean {
  const stopTime = startTime + duration + 0.01;
  let release: VoiceReleaseFn | null = null;
  if (lifecycle?.tryAcquireVoice) {
    release = lifecycle.tryAcquireVoice(stopTime);
    if (!release) {
      return false;
    }
  }

  let osc: OscillatorNodeLike | null = null;
  let gain: GainNodeLike | null = null;
  let started = false;
  try {
    osc = acquireSynthOscillator(ctx);
    gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (exponential) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    } else {
      osc.frequency.linearRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, peakGain),
      startTime + Math.min(attackSec, duration * 0.2),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const activeOsc = osc;
    const activeGain = gain;
    activeOsc.onended = () => {
      activeOsc.onended = null;
      safeDisconnect(activeOsc);
      safeDisconnect(activeGain);
      lifecycle?.onEnded?.();
      release?.();
    };

    osc.connect(gain);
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
    safeDisconnect(gain);
    release?.();
    return false;
  }
}

export function playSynthTone(
  synth: SynthContext,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  exponential = true,
  attackSec = 0.012,
  destOverride?: AudioNodeLike,
  onEnded?: () => void,
): boolean {
  const lifecycle: ToneLifecycleOptions = {
    ...(synth.tryAcquireVoice ? { tryAcquireVoice: synth.tryAcquireVoice } : {}),
    ...(onEnded ? { onEnded } : {}),
  };
  return playTone(
    synth.ctx,
    destOverride ?? synth.dest,
    type,
    startFreq,
    endFreq,
    startTime,
    duration,
    peakGain,
    exponential,
    attackSec,
    lifecycle,
  );
}

export function playNoiseBurst(
  synth: SynthContext,
  startTime: number,
  duration: number,
  peakGain: number,
  filterType: BiquadFilterType,
  startFreq: number,
  endFreq: number,
  q = 1.2,
  attackSec = 0.015,
  swells?: readonly (readonly [timeFraction: number, levelFraction: number])[],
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
  let src: AudioBufferSourceNodeLike | null = null;
  let filter: BiquadFilterNodeLike | null = null;
  let gain: GainNodeLike | null = null;
  let started = false;
  try {
    src = ctx.createBufferSource();
    src.buffer = synth.getNoiseBuffer();

    filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, peakGain),
      startTime + Math.min(attackSec, duration * 0.25),
    );
    if (swells) {
      src.loop = true;
      for (const [timeFraction, levelFraction] of swells) {
        gain.gain.linearRampToValueAtTime(
          peakGain * levelFraction,
          startTime + duration * timeFraction,
        );
      }
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const activeSrc = src;
    const activeFilter = filter;
    const activeGain = gain;
    activeSrc.onended = () => {
      activeSrc.onended = null;
      safeDisconnect(activeSrc);
      safeDisconnect(activeFilter);
      safeDisconnect(activeGain);
      release?.();
    };

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime);
    started = true;
    src.stop(stopTime);
    return true;
  } catch {
    if (src) {
      src.onended = null;
      if (started) {
        try {
          src.stop();
        } catch {
          // Ignore stop failures on closing or invalidated contexts
        }
      }
    }
    safeDisconnect(src);
    safeDisconnect(filter);
    safeDisconnect(gain);
    release?.();
    return false;
  }
}

export function playImpactTone(
  ctx: AudioContextLike,
  dest: AudioNodeLike,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  exponential = true,
  lifecycle?: ToneLifecycleOptions,
): boolean {
  return playTone(
    ctx,
    dest,
    type,
    startFreq,
    endFreq,
    startTime,
    duration,
    peakGain,
    exponential,
    IMPACT_TONE_ATTACK_SEC,
    lifecycle,
  );
}

export function playSynthImpactTone(
  synth: SynthContext,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  exponential = true,
): boolean {
  return playSynthTone(
    synth,
    type,
    startFreq,
    endFreq,
    startTime,
    duration,
    peakGain,
    exponential,
    IMPACT_TONE_ATTACK_SEC,
  );
}

export function playImpactNoise(
  synth: SynthContext,
  startTime: number,
  duration: number,
  peakGain: number,
  filterType: BiquadFilterType,
  startFreq: number,
  endFreq: number,
  q = 1.2,
): boolean {
  return playNoiseBurst(
    synth,
    startTime,
    duration,
    peakGain,
    filterType,
    startFreq,
    endFreq,
    q,
    IMPACT_NOISE_ATTACK_SEC,
  );
}
