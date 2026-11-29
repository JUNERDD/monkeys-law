import { disconnectAudioNode } from './audioBufferLoader.js';
import { releaseReservedOscillator } from './synthPrimitives.js';
import type { AudioContextFactory, AudioContextLike, GainNodeLike } from './types.js';

export interface SiblingAudioBuses {
  readonly ctx: AudioContextLike;
  readonly sfxGain: GainNodeLike;
  readonly bgmGain: GainNodeLike;
  readonly voiceGain: GainNodeLike;
}

interface AudioSessionNavigatorLike {
  readonly audioSession?: { type: string };
}

/**
 * Creates an `AudioContext` wired with three sibling `GainNode` buses (`sfxGain`, `bgmGain`,
 * `voiceGain`) connected directly to `ctx.destination` so BGM and voice never suffer double
 * attenuation underneath `sfxGain` (`volume * 0.55`).
 */
export function createSiblingAudioBuses(
  createAudioContext: AudioContextFactory,
): SiblingAudioBuses | null {
  let created: AudioContextLike | null = null;
  let sfxGain: GainNodeLike | null = null;
  let bgmGain: GainNodeLike | null = null;
  let voiceGain: GainNodeLike | null = null;
  try {
    created = createAudioContext();
    if (!created) return null;
    sfxGain = created.createGain();
    bgmGain = created.createGain();
    voiceGain = created.createGain();
    sfxGain.connect(created.destination);
    bgmGain.connect(created.destination);
    voiceGain.connect(created.destination);
    return { ctx: created, sfxGain, bgmGain, voiceGain };
  } catch {
    disconnectAudioNode(sfxGain);
    disconnectAudioNode(bgmGain);
    disconnectAudioNode(voiceGain);
    try {
      void created?.close?.()?.catch(() => {});
    } catch {
      // Ignore close errors on partially initialized AudioContext
    }
    return null;
  }
}

export function teardownSiblingAudioBuses(buses: SiblingAudioBuses | null): void {
  if (!buses) return;
  releaseReservedOscillator(buses.ctx);
  disconnectAudioNode(buses.sfxGain);
  disconnectAudioNode(buses.bgmGain);
  disconnectAudioNode(buses.voiceGain);
  try {
    void buses.ctx.close?.()?.catch(() => {});
  } catch {
    // Ignore AudioContext close errors during teardown
  }
}

/**
 * Safely configures Safari's `navigator.audioSession.type = 'ambient'` so playback respects the
 * iOS hardware mute switch without throwing on non-Safari browsers or read-only environments.
 */
export function configureAmbientAudioSession(
  nav: AudioSessionNavigatorLike | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as AudioSessionNavigatorLike)
    : undefined,
): boolean {
  try {
    const session = nav?.audioSession;
    if (session && typeof session === 'object') {
      session.type = 'ambient';
      return true;
    }
  } catch {
    // Ignore unsupported or read-only navigator.audioSession implementations
  }
  return false;
}
