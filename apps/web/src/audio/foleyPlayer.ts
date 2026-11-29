import {
  fetchAndDecodeAudioBuffer,
  getAudioBufferDurationSec,
  supportsWebAudioBufferPlayback,
} from './audioBufferLoader.js';
import { FOLEY_BANK_PATH, FOLEY_SLICES, type FoleySliceId } from './foleyCatalog.js';
import type { PlayableSfxId } from './sfxSynthesizer.js';
import { safeDisconnect, type SynthContext } from './synthPrimitives.js';
import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  FetchAudioFn,
  GainNodeLike,
} from './types.js';

interface FoleyCue {
  readonly slice: FoleySliceId;
  readonly alternate?: FoleySliceId;
  readonly gain: number;
  readonly rate?: number;
}

const cues: Partial<Record<PlayableSfxId, FoleyCue>> = {
  combo_hit: { slice: 'light2', alternate: 'light1', gain: 0.25, rate: 1.18 },
  hit_light: { slice: 'light1', alternate: 'light2', gain: 0.91 },
  slap_bonk: { slice: 'light2', alternate: 'light1', gain: 0.89 },
  bonk: { slice: 'heavy1', gain: 0.86, rate: 1.16 },
  hit_heavy: { slice: 'heavy1', alternate: 'heavy2', gain: 1.06 },
  knockback_heavy: { slice: 'heavy2', alternate: 'heavy1', gain: 1.0, rate: 0.88 },
  hit_smash: { slice: 'smash', gain: 1.12 },
  meteor_spike: { slice: 'smash', gain: 1.18, rate: 0.81 },
  whoosh: { slice: 'swing', gain: 0.76 },
  dash_whoosh: { slice: 'swing', gain: 0.64, rate: 0.83 },
  jump_whoosh: { slice: 'takeoff', gain: 0.78 },
  double_jump: { slice: 'swing', gain: 0.67, rate: 1.28 },
  land: { slice: 'land', gain: 0.98 },
  smash_charge: { slice: 'windup', gain: 0.92 },
  smash_release: { slice: 'release', gain: 1.04 },
  danger_warning: { slice: 'warning', gain: 1.2 },
  event_alert: { slice: 'guard', gain: 0.7, rate: 0.74 },
  ui_select: { slice: 'back', gain: 0.57, rate: 1.24 },
  ui_confirm: { slice: 'confirm', gain: 0.76 },
  ui_back: { slice: 'back', gain: 0.65, rate: 0.86 },
  card_flip: { slice: 'page', gain: 0.82 },
  skill_cast: { slice: 'resonantCast', gain: 0.83 },
  magic_cast: { slice: 'resonantCast', gain: 0.69, rate: 0.78 },
  zap: { slice: 'arc', gain: 0.75 },
  thunder_strike: { slice: 'thunder', alternate: 'thunderAlt', gain: 1.03 },
  katana_slash: { slice: 'blade', gain: 0.9 },
  frost_cast: { slice: 'frost', gain: 0.82 },
  railgun_fire: { slice: 'burst', gain: 1.05 },
  ultimate_burst: { slice: 'ultimate', gain: 1.07 },
  ultimate_ready: { slice: 'ready', gain: 0.75 },
  parry_clang: { slice: 'guard', gain: 0.99 },
  shield_break: { slice: 'burst', gain: 0.91, rate: 1.19 },
  bomb_explode: { slice: 'burst', gain: 1.02, rate: 0.76 },
  boom: { slice: 'ultimate', gain: 0.95, rate: 0.87 },
  boss_explode_chain: { slice: 'ultimate', gain: 1.08, rate: 0.73 },
  ko_cannon_blast: { slice: 'burst', gain: 0.97, rate: 0.83 },
  enemy_ko_crunch: { slice: 'heavy2', gain: 0.76, rate: 0.83 },
  item_pickup: { slice: 'pickup', gain: 0.63, rate: 0.91 },
  loot_gold_chime: { slice: 'pickup', gain: 0.74, rate: 1.12 },
  chest_smash_open: { slice: 'smash', gain: 0.85, rate: 1.17 },
  char_effort: { slice: 'breath', gain: 0.47 },
  char_hop: { slice: 'breath', gain: 0.29, rate: 1.28 },
  char_hurt: { slice: 'breath', gain: 0.55, rate: 0.92 },
  char_focus: { slice: 'breath', gain: 0.31, rate: 1.09 },
  char_ko: { slice: 'breath', gain: 0.51, rate: 0.8 },
};

export class FoleyPlayer {
  private buffer: AudioBufferLike | null = null;
  private pending: AbortController | null = null;
  private windup: { source: AudioBufferSourceNodeLike; gain: GainNodeLike } | null = null;
  private readonly useAlternate = new Set<PlayableSfxId>();

  constructor(private readonly fetchAudio?: FetchAudioFn) {}

  preload(ctx: AudioContextLike): void {
    if (this.buffer || this.pending || !supportsWebAudioBufferPlayback(ctx)) return;
    const request = new AbortController();
    this.pending = request;
    void fetchAndDecodeAudioBuffer(ctx, FOLEY_BANK_PATH, {
      signal: request.signal,
      fetchAudio: this.fetchAudio,
    }).then((buffer) => {
      if (this.pending !== request) return;
      this.pending = null;
      this.buffer = buffer;
    });
  }

  releaseWindup(t: number): void {
    const voice = this.windup;
    if (!voice) return;
    this.windup = null;
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
    voice.gain.gain.linearRampToValueAtTime(0, t + 0.012);
    voice.source.stop(t + 0.012);
  }

  /** Only the decoded bank is eligible. A cold or failed load must never replay a late hit. */
  play(synth: SynthContext, id: PlayableSfxId, pitch: number, level: number): boolean {
    const cue = cues[id];
    if (!cue || !this.buffer) return false;
    const alternate = this.useAlternate.has(id) ? cue.alternate : undefined;
    const { offset, duration } = FOLEY_SLICES[alternate ?? cue.slice];
    if (offset + duration > getAudioBufferDurationSec(this.buffer) + 1 / this.buffer.sampleRate)
      return false;

    const t = synth.ctx.currentTime;
    const rate = (cue.rate ?? 1) * pitch;
    let source: AudioBufferSourceNodeLike | null = null;
    let gain: GainNodeLike | null = null;
    let release: (() => void) | null = null;
    try {
      source = synth.ctx.createBufferSource();
      if (synth.tryAcquireVoice) {
        release = synth.tryAcquireVoice(t + duration / (source.playbackRate ? rate : 1));
        if (!release) {
          safeDisconnect(source);
          return false;
        }
      }
      source.buffer = this.buffer;
      source.playbackRate?.setValueAtTime(rate, t);
      gain = synth.ctx.createGain();
      gain.gain.value = cue.gain * level;
      source.connect(gain);
      gain.connect(synth.dest);
      const voice = source;
      source.onended = () => {
        voice.onended = null;
        if (this.windup?.source === voice) this.windup = null;
        safeDisconnect(voice);
        safeDisconnect(gain);
        release?.();
      };
      source.start(t, offset, duration);
      if (id === 'smash_charge') this.windup = { source, gain };
      if (cue.alternate) {
        if (alternate) this.useAlternate.delete(id);
        else this.useAlternate.add(id);
      }
      return true;
    } catch {
      if (source) source.onended = null;
      safeDisconnect(source);
      safeDisconnect(gain);
      release?.();
      return false;
    }
  }

  dispose(): void {
    this.pending?.abort();
    this.pending = null;
    this.buffer = null;
    this.windup = null;
    this.useAlternate.clear();
  }
}
