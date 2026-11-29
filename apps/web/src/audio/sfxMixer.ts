import { clamp } from '@monkeys-law/shared';
import { FoleyPlayer } from './foleyPlayer.js';
import {
  computeSpatialAttenuation,
  createNoiseBuffer,
  prepareSynthAudio,
  synthesizeSfx,
  type PlayableSfxId,
} from './sfxSynthesizer.js';
import {
  CHAR_VOCAL_GLOBAL_COOLDOWN_MS,
  CHAR_VOCAL_PITCH_JITTER_RANGE,
  isCharacterVocalSfxId,
} from './synthCharacterVocals.js';
import { safeDisconnect, type SynthContext } from './synthPrimitives.js';
import {
  PER_SFX_COOLDOWN_MS,
  type AudioBufferLike,
  type AudioContextLike,
  type AudioNodeLike,
  type FetchAudioFn,
  type GainNodeLike,
  type SfxPlayOptions,
} from './types.js';
import { VoiceBudget } from './voiceBudget.js';

const PLAYER_VOICES = 6;
const WARNING_VOICES = 2;

export class SfxMixer {
  private readonly foley: FoleyPlayer;
  private readonly voices = new VoiceBudget();
  private worldGain: GainNodeLike | null = null;
  private noiseBuffer: AudioBufferLike | null = null;
  private listenerX: number | null = null;
  private listenerY: number | null = null;
  private readonly lastSelf = new Map<PlayableSfxId, number>();
  private readonly lastWorld = new Map<PlayableSfxId, number>();
  private lastVocal: number | null = null;

  constructor(
    private readonly rng: () => number,
    fetchAudio?: FetchAudioFn,
  ) {
    this.foley = new FoleyPlayer(fetchAudio);
  }

  prepare(ctx?: AudioContextLike): void {
    if (ctx?.state !== 'running') return;
    this.noiseBuffer ??= prepareSynthAudio(ctx, this.rng);
    this.foley.preload(ctx);
  }

  setListenerPosition(x: number, y: number): void {
    if (Number.isFinite(x) && Number.isFinite(y)) {
      this.listenerX = x;
      this.listenerY = y;
    }
  }

  clearListenerPosition(): void {
    this.listenerX = null;
    this.listenerY = null;
  }

  getActiveCount(now: number): number {
    return this.voices.getActiveCount(now);
  }

  play(
    id: PlayableSfxId,
    opts: SfxPlayOptions,
    ctx: AudioContextLike,
    dest: AudioNodeLike,
    now: number,
    speaking: boolean,
  ): boolean {
    const vocal = isCharacterVocalSfxId(id);
    if (
      vocal &&
      id !== 'char_ko' &&
      this.lastVocal !== null &&
      now - this.lastVocal < CHAR_VOCAL_GLOBAL_COOLDOWN_MS
    )
      return false;

    const warning = id === 'danger_warning';
    const self = opts.focus === 'self' || id.startsWith('ui_');
    if (self && id === 'smash_release') this.foley.releaseWindup(ctx.currentTime);
    const other = opts.focus === 'other' && !warning;
    const played = self && !warning ? this.lastSelf : this.lastWorld;
    const prev = played.get(id);
    const cooldown = Math.max(PER_SFX_COOLDOWN_MS[id] ?? 60, other ? 95 : 0);
    if (prev !== undefined && now - prev < cooldown) return false;

    // A crowded snapshot is delivered in event order. Keep slots for a later local action
    // and both taps of the immediate warning, including when only synthesis is available.
    const reserved = warning ? 0 : self ? WARNING_VOICES : PLAYER_VOICES + WARNING_VOICES;
    if (!this.voices.hasCapacity(now, reserved)) return false;
    const jitter = vocal ? CHAR_VOCAL_PITCH_JITTER_RANGE : 0.08;
    const pitch = warning
      ? 1
      : clamp(opts.pitch ?? 1, 0.5, 2) * (1 + (this.rng() * 2 - 1) * jitter);
    const distance = self
      ? 1
      : computeSpatialAttenuation(id, this.listenerX, this.listenerY, opts.x, opts.y);
    const perspective = other ? (speaking ? 0.4 : 0.56) : 1;
    const gain = clamp(opts.vol ?? 1, 0, 1) * distance * perspective;
    if (gain <= 0) return false;
    const t = ctx.currentTime;
    const positional = opts.x !== undefined || other;
    let output = dest;
    // A short dip around the two warning strikes clears both sounding and newly started
    // world effects. The player's own moves, UI, narration and music have separate paths.
    if (warning || (!self && positional)) {
      if (!this.worldGain) {
        this.worldGain = ctx.createGain();
        this.worldGain.connect(dest);
      }
      if (warning) {
        const level = this.worldGain.gain;
        level.setValueAtTime(1, t);
        level.linearRampToValueAtTime(0.38, t + 0.008);
        level.setValueAtTime(0.38, t + 0.2);
        level.linearRampToValueAtTime(1, t + 0.3);
      } else {
        output = this.worldGain;
      }
    }
    const synth: SynthContext = {
      ctx,
      dest: output,
      getNoiseBuffer: () => (this.noiseBuffer ??= createNoiseBuffer(ctx, this.rng)),
      tryAcquireVoice: (end) => this.voices.tryAcquire(now, t, end, reserved),
    };
    if (!this.foley.play(synth, id, pitch, gain)) synthesizeSfx(synth, id, t, pitch, gain);
    played.set(id, now);
    if (vocal) this.lastVocal = now;
    return true;
  }

  dispose(): void {
    safeDisconnect(this.worldGain);
    this.worldGain = null;
    this.foley.dispose();
    this.voices.clear();
    this.noiseBuffer = null;
    this.lastSelf.clear();
    this.lastWorld.clear();
  }
}
