import { describe, expect, it, vi } from 'vitest';
import { SfxEngine } from '../audio/sfxEngine.js';
import type { AudioContextLike, AudioParamLike } from '../audio/sfxEngine.js';
import {
  CHARACTER_VOCAL_SFX_IDS,
  CHAR_VOCAL_GLOBAL_COOLDOWN_MS,
  isCharacterVocalSfxId,
} from '../audio/synthCharacterVocals.js';
import { PER_SFX_COOLDOWN_MS } from '../audio/types.js';

function createTrackingVocalAudioContext() {
  const oscillators: Array<{
    type: OscillatorType;
    startFreqs: number[];
    endFreqs: number[];
    started: boolean;
    stopped: boolean;
    onended?: (() => void) | null;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const filters: Array<{
    type: BiquadFilterType;
    startFreqs: number[];
    endFreqs: number[];
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const gains: Array<{
    peakGains: number[];
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const bufferSources: Array<{
    started: boolean;
    stopped: boolean;
    onended?: (() => void) | null;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const makeParam = (
    onSet?: (val: number) => void,
    onLinear?: (val: number) => void,
    onExp?: (val: number) => void,
  ): AudioParamLike => ({
    value: 0,
    setValueAtTime: vi.fn((val: number) => {
      onSet?.(val);
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      onLinear?.(val);
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      onExp?.(val);
    }),
  });

  const ctx: AudioContextLike = {
    currentTime: 2.0,
    sampleRate: 44100,
    state: 'running',
    destination: { connect: vi.fn() },
    resume: vi.fn(async () => {}),
    createOscillator: () => {
      const rec = {
        type: 'sine' as OscillatorType,
        startFreqs: [] as number[],
        endFreqs: [] as number[],
        started: false,
        stopped: false,
        onended: null as (() => void) | null,
        disconnect: vi.fn(),
      };
      oscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(val: OscillatorType) {
          rec.type = val;
        },
        frequency: makeParam(
          (val) => rec.startFreqs.push(val),
          (val) => rec.endFreqs.push(val),
          (val) => rec.endFreqs.push(val),
        ),
        connect: vi.fn(),
        disconnect: rec.disconnect,
        start: vi.fn(() => {
          rec.started = true;
        }),
        stop: vi.fn(() => {
          rec.stopped = true;
        }),
        get onended() {
          return rec.onended;
        },
        set onended(fn: (() => void) | null | undefined) {
          rec.onended = fn ?? null;
        },
      };
    },
    createBiquadFilter: () => {
      const rec = {
        type: 'bandpass' as BiquadFilterType,
        startFreqs: [] as number[],
        endFreqs: [] as number[],
        disconnect: vi.fn(),
      };
      filters.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(val: BiquadFilterType) {
          rec.type = val;
        },
        frequency: makeParam(
          (val) => rec.startFreqs.push(val),
          (val) => rec.endFreqs.push(val),
          (val) => rec.endFreqs.push(val),
        ),
        Q: makeParam(),
        connect: vi.fn(),
        disconnect: rec.disconnect,
      };
    },
    createGain: () => {
      const rec = {
        peakGains: [] as number[],
        disconnect: vi.fn(),
      };
      gains.push(rec);
      return {
        gain: makeParam(undefined, (val) => rec.peakGains.push(val)),
        connect: vi.fn(),
        disconnect: rec.disconnect,
      };
    },
    createBuffer: (_ch, len, sr) => {
      const buf = new Float32Array(len);
      return { length: len, sampleRate: sr, getChannelData: () => buf };
    },
    createBufferSource: () => {
      const rec = {
        started: false,
        stopped: false,
        onended: null as (() => void) | null,
        disconnect: vi.fn(),
      };
      bufferSources.push(rec);
      return {
        buffer: null,
        connect: vi.fn(),
        disconnect: rec.disconnect,
        start: vi.fn(() => {
          rec.started = true;
        }),
        stop: vi.fn(() => {
          rec.stopped = true;
        }),
        get onended() {
          return rec.onended;
        },
        set onended(fn: (() => void) | null | undefined) {
          rec.onended = fn ?? null;
        },
      };
    },
  };

  return { ctx, oscillators, filters, gains, bufferSources };
}

describe('Restrained Character Vocal Micro-SFX (synthCharacterVocals + SfxEngine)', () => {
  it('synthesizes all 5 formant-filtered character cues with restrained peak gains and clean node teardown', () => {
    expect(CHARACTER_VOCAL_SFX_IDS).toEqual([
      'char_effort',
      'char_hop',
      'char_hurt',
      'char_focus',
      'char_ko',
    ]);
    for (const id of CHARACTER_VOCAL_SFX_IDS) {
      expect(isCharacterVocalSfxId(id)).toBe(true);
    }
    expect(isCharacterVocalSfxId('whoosh')).toBe(false);

    const maxPeakByCue: Readonly<Record<(typeof CHARACTER_VOCAL_SFX_IDS)[number], number>> = {
      char_effort: 0.28,
      char_hop: 0.22,
      char_hurt: 0.28,
      char_focus: 0.21,
      char_ko: 0.25,
    };

    const audio = createTrackingVocalAudioContext();
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });

    for (const id of CHARACTER_VOCAL_SFX_IDS) {
      const oscBefore = audio.oscillators.length;
      const filterBefore = audio.filters.length;
      const gainBefore = audio.gains.length;
      const noiseBefore = audio.bufferSources.length;

      expect(engine.play(id, { vol: 1.0, pitch: 1.0 }), `play ${id}`).toBe(true);
      expect(audio.oscillators.length - oscBefore).toBeGreaterThan(0);
      expect(audio.filters.length - filterBefore).toBeGreaterThan(0);

      // Verify all linear peak gains stay restrained within specification
      const addedGains = audio.gains.slice(gainBefore);
      const maxPeak = Math.max(0, ...addedGains.flatMap((g) => g.peakGains));
      expect(maxPeak, `${id} peak gain should be > 0`).toBeGreaterThan(0.05);
      expect(maxPeak, `${id} peak gain should stay restrained`).toBeLessThanOrEqual(
        maxPeakByCue[id],
      );

      // Trigger onended on every spawned voice -> disconnects osc, filter, gain and frees VoiceBudget
      for (let i = oscBefore; i < audio.oscillators.length; i++) {
        audio.oscillators[i]!.onended?.();
        expect(audio.oscillators[i]!.disconnect).toHaveBeenCalledTimes(1);
      }
      for (let i = noiseBefore; i < audio.bufferSources.length; i++) {
        audio.bufferSources[i]!.onended?.();
        expect(audio.bufferSources[i]!.disconnect).toHaveBeenCalledTimes(1);
      }
      for (let i = filterBefore; i < audio.filters.length; i++) {
        expect(audio.filters[i]!.disconnect).toHaveBeenCalledTimes(1);
      }
      expect(engine.getActiveVoiceCount()).toBe(0);

      now += 1200;
    }

    engine.dispose();
  });

  it('enforces restrained per-id cooldowns and cross-vocal anti-clutter spacing while allowing char_ko priority', () => {
    expect(PER_SFX_COOLDOWN_MS.char_effort).toBeGreaterThanOrEqual(480);
    expect(PER_SFX_COOLDOWN_MS.char_hop).toBeGreaterThanOrEqual(420);
    expect(PER_SFX_COOLDOWN_MS.char_hurt).toBeGreaterThanOrEqual(650);
    expect(PER_SFX_COOLDOWN_MS.char_focus).toBeGreaterThanOrEqual(400);
    expect(PER_SFX_COOLDOWN_MS.char_ko).toBeGreaterThanOrEqual(1000);

    const audio = createTrackingVocalAudioContext();
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });

    // 1. Cross-vocal spacing blocks rapid different non-KO cues (< CHAR_VOCAL_GLOBAL_COOLDOWN_MS)
    expect(engine.play('char_effort')).toBe(true);
    now += CHAR_VOCAL_GLOBAL_COOLDOWN_MS - 30;
    expect(engine.play('char_hop')).toBe(false);

    // 2. char_ko cuts through cross-vocal spacing cleanly, then obeys its own >= 1000ms cooldown
    expect(engine.play('char_ko')).toBe(true);
    now += 500;
    expect(engine.play('char_ko')).toBe(false);
    now += 600;
    expect(engine.play('char_ko')).toBe(true);

    // 3. Per-id cooldowns block spam of the same cue even after global spacing clears
    now += 300;
    expect(engine.play('char_hurt')).toBe(true);
    now += 400;
    expect(engine.play('char_hurt')).toBe(false);
    now += 300;
    expect(engine.play('char_hurt')).toBe(true);

    engine.dispose();
  });

  it('scales vocal formant register smoothly across heavy vs agile fighter pitches and recovers cleanly on start() throw', () => {
    const audio = createTrackingVocalAudioContext();
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });

    // Heavy brawler pitch (0.78) vs agile fighter pitch (1.22)
    const fStartHeavyIdx = audio.filters.length;
    expect(engine.play('char_effort', { pitch: 0.78 })).toBe(true);
    const heavyFormant = audio.filters[fStartHeavyIdx]!.startFreqs[0]!;

    now += 1000;
    const fStartAgileIdx = audio.filters.length;
    expect(engine.play('char_effort', { pitch: 1.22 })).toBe(true);
    const agileFormant = audio.filters[fStartAgileIdx]!.startFreqs[0]!;
    expect(heavyFormant).toBeLessThan(agileFormant);

    // Throwing oscillator.start() releases VoiceBudget and disconnects formant filter cleanly
    const throwAudio = createTrackingVocalAudioContext();
    const throwingCtx: AudioContextLike = {
      ...throwAudio.ctx,
      createOscillator: () => {
        const osc = throwAudio.ctx.createOscillator();
        osc.start = vi.fn(() => {
          throw new Error('InvalidStateError');
        });
        return osc;
      },
    };
    const safeEngine = new SfxEngine({
      createAudioContext: () => throwingCtx,
      createMediaAudio: () => null,
      nowMs: () => 5000,
      rng: () => 0.5,
    });
    expect(() => safeEngine.play('char_effort')).not.toThrow();
    expect(throwAudio.filters[0]?.disconnect).toHaveBeenCalledTimes(1);
    safeEngine.dispose();
    engine.dispose();
  });
});
