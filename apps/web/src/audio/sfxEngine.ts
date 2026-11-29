import { PLAYABLE_ANNOUNCER_VOICE_IDS, BGM_TRACK_IDS, SFX_IDS, clamp } from '@monkeys-law/shared';
import type {
  AnnouncerVoiceId,
  BgmTrackId,
  CampaignMissionId,
  GamePhase,
  SfxId,
} from '@monkeys-law/shared';
import { supportsWebAudioBufferPlayback } from './audioBufferLoader.js';
import { resolveLoreBgmTrack } from './audioLoreCatalog.js';
import type {
  ExtendedAnnouncerVoiceId,
  ExtendedBgmTrackId,
  LoreBgmContext,
} from './audioLoreCatalog.js';
import { BgmPlayer } from './bgmPlayer.js';
import {
  MobileAudioLifecycle,
  createSiblingAudioBuses,
  isAudioContextBlockedState,
  teardownSiblingAudioBuses,
  type SiblingAudioBuses,
} from './mobileAudioUnlock.js';
import { SfxMixer } from './sfxMixer.js';
import type { PlayableSfxId } from './sfxSynthesizer.js';
import {
  defaultAudioContextFactory,
  defaultMediaAudioFactory,
  resolveBgmTrackForPhase,
  type AudioContextFactory,
  type AudioContextLike,
  type AudioLocale,
  type SfxEngineOptions,
  type SfxPlayOptions,
  type WebAudioBusContext,
} from './types.js';
import { MAX_ACTIVE_VOICES } from './voiceBudget.js';
import { VoicePlayer } from './voicePlayer.js';

export { MAX_ACTIVE_VOICES, resolveBgmTrackForPhase, resolveLoreBgmTrack };
export type { ExtendedAnnouncerVoiceId, ExtendedBgmTrackId, LoreBgmContext, PlayableSfxId };
export type * from './types.js';

export class SfxEngine {
  private readonly createAudioContext: AudioContextFactory;
  private readonly nowMs: () => number;
  private readonly effects: SfxMixer;
  private readonly bgm: BgmPlayer;
  private readonly voice: VoicePlayer;
  private readonly lifecycle: MobileAudioLifecycle;

  private buses: SiblingAudioBuses | null = null;
  private volume: number;
  private bgmVolume: number;
  private muted: boolean;
  private musicMuted: boolean;
  private unlocked = false;
  private disposed = false;
  private locale: AudioLocale = 'en';

  constructor(options: SfxEngineOptions = {}) {
    this.createAudioContext = options.createAudioContext ?? defaultAudioContextFactory;
    const { fetchAudio } = options;
    const createMediaAudio = options.createMediaAudio ?? defaultMediaAudioFactory;
    this.nowMs = options.nowMs ?? (() => performance.now());
    this.effects = new SfxMixer(options.rng ?? Math.random, fetchAudio);
    this.volume = clamp(options.initialVolume ?? 0.68, 0, 1);
    this.bgmVolume = clamp(options.initialBgmVolume ?? 0.34, 0, 1);
    this.muted = options.initialMuted ?? false;
    this.musicMuted = options.initialMusicMuted ?? false;

    this.lifecycle = new MobileAudioLifecycle({
      onUnlockGesture: () => {
        if (!this.disposed) this.unlock();
      },
      onContextRunning: () => {
        if (!this.disposed) this.syncUnlockedAudio();
      },
      onContextBlocked: () => {
        if (!this.disposed) this.bgm.pausePreservingOffset();
      },
      onBackgroundHide: () => {
        if (this.disposed) return;
        this.bgm.pausePreservingOffset();
        this.voice.stopAllAnnouncers(false);
        this.voice.stopStoryNarration();
      },
      onForegroundResume: () => {
        if (this.disposed || this.muted || !this.unlocked) return;
        this.resumeIfBlocked();
        this.syncUnlockedAudio();
      },
    });

    this.bgm = new BgmPlayer(createMediaAudio, () => ({
      volume: this.volume,
      bgmVolume: this.bgmVolume,
      muted: this.muted,
      musicMuted: this.musicMuted,
      unlocked: this.unlocked,
      backgroundPaused: this.lifecycle.isBackgroundPaused(),
      webAudioBus: this.getWebAudioBus(false),
      fetchAudio,
    }));
    this.voice = new VoicePlayer(createMediaAudio, this.nowMs, this.bgm, () => ({
      volume: this.volume,
      muted: this.muted,
      locale: this.locale,
      unlocked: this.unlocked,
      backgroundPaused: this.lifecycle.isBackgroundPaused(),
      webAudioBus: this.getWebAudioBus(true),
      waitForContextRunning: (signal?: AbortSignal) =>
        this.buses
          ? this.lifecycle.waitForContextRunning(this.buses.ctx, signal)
          : Promise.resolve(false),
      fetchAudio,
    }));
  }

  static getSupportedSfxIds(): readonly SfxId[] {
    return SFX_IDS;
  }
  static getSupportedAnnouncerIds(): readonly AnnouncerVoiceId[] {
    return PLAYABLE_ANNOUNCER_VOICE_IDS;
  }
  static getSupportedBgmTrackIds(): readonly BgmTrackId[] {
    return BGM_TRACK_IDS;
  }
  isMuted = (): boolean => this.muted;
  isMusicMuted = (): boolean => this.musicMuted;
  getVolume = (): number => this.volume;
  getBgmVolume = (): number => this.bgmVolume;
  getActiveBgmTrack = (): ExtendedBgmTrackId | null => this.bgm.getActiveTrack();
  isBgmDucked = (): boolean => this.bgm.isDucked();
  getLocale = (): AudioLocale => this.locale;
  getActiveVoiceCount = (): number => this.effects.getActiveCount(this.nowMs());

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncBusGains();
    if (muted) {
      this.voice.stopAllAnnouncers(false);
      this.voice.stopStoryNarration();
    } else if (this.unlocked && !this.lifecycle.isBackgroundPaused()) {
      this.resumeIfBlocked();
      this.prepareAudibleEffects();
    }
    this.bgm.syncPlayback();
  }
  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }
  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.bgm.syncPlayback();
  }
  toggleMusicMuted(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }
  setVolume(vol: number): void {
    const wasSilent = this.volume === 0;
    this.volume = clamp(vol, 0, 1);
    if (wasSilent) this.prepareAudibleEffects();
    this.syncBusGains();
    this.bgm.syncVolume();
    this.voice.syncActiveStoryVolume();
  }
  setBgmVolume(vol: number): void {
    this.bgmVolume = clamp(vol, 0, 1);
    this.bgm.syncVolume();
  }
  setLocale(locale: AudioLocale): void {
    if (this.locale === locale) return;
    this.locale = locale;
    this.voice.clearCooldowns();
    this.voice.onLocaleChanged(locale);
  }
  setListenerPosition(x: number, y: number): void {
    this.effects.setListenerPosition(x, y);
  }
  clearListenerPosition(): void {
    this.effects.clearListenerPosition();
  }

  unlock(): boolean {
    if (this.disposed) return false;
    this.unlocked = true;
    this.lifecycle.clearBackgroundPauseIfVisible();
    this.lifecycle.ensurePageLifecycleListeners();
    const ctx = this.ensureContext();
    this.resumeIfBlocked();
    this.bgm.preload();
    this.voice.evictOtherLocales(this.locale);
    this.syncUnlockedAudio();
    return ctx !== null;
  }

  private prepareAudibleEffects(): void {
    if (this.unlocked && !this.muted && this.volume > 0 && !this.lifecycle.isBackgroundPaused())
      this.effects.prepare(this.buses?.ctx);
  }

  private syncUnlockedAudio(): void {
    this.prepareAudibleEffects();
    this.bgm.syncPlayback();
  }

  setBgmTrack(track: ExtendedBgmTrackId | null): void {
    this.bgm.setTrack(track);
  }
  setBgmForPhase(
    phase: GamePhase | null,
    hasActiveBoss = false,
    missionId?: CampaignMissionId | null,
    loreCtx?: LoreBgmContext,
  ): void {
    this.bgm.setTrack(resolveLoreBgmTrack(phase, hasActiveBoss, missionId, loreCtx));
  }
  playStoryNarration(clipId: string, locale: AudioLocale = this.locale): void {
    this.voice.playStoryNarration(clipId, locale);
  }
  stopStoryNarration(): void {
    this.voice.stopStoryNarration();
  }
  playAnnouncer(id: ExtendedAnnouncerVoiceId, opts: { readonly vol?: number } = {}): boolean {
    return this.voice.playAnnouncer(id, opts.vol ?? 1);
  }

  dispose(): void {
    this.disposed = true;
    this.unlocked = false;
    this.lifecycle.dispose();
    this.voice.dispose();
    this.bgm.dispose();
    const buses = this.buses;
    this.buses = null;
    this.effects.dispose();
    teardownSiblingAudioBuses(buses);
  }

  play(id: PlayableSfxId, opts: SfxPlayOptions = {}): boolean {
    if (this.disposed || this.muted || this.volume <= 0 || this.lifecycle.isBackgroundPaused()) {
      return false;
    }
    try {
      const ctx = this.ensureContext();
      const sfxGain = this.buses?.sfxGain ?? null;
      if (!ctx || !sfxGain || ctx.state === 'closed') return false;
      if (isAudioContextBlockedState(ctx.state)) {
        if (this.unlocked) this.lifecycle.resumeContext(ctx);
        return false;
      }
      return this.effects.play(id, opts, ctx, sfxGain, this.nowMs(), this.bgm.isDucked());
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContextLike | null {
    if (this.disposed) return null;
    if (this.buses) return this.buses.ctx;
    const created = createSiblingAudioBuses(this.createAudioContext);
    if (!created) return null;
    this.buses = created;
    this.syncBusGains();
    this.bgm.syncVolume();
    this.lifecycle.attachContext(created.ctx);
    return created.ctx;
  }

  private getWebAudioBus(ensureIfMissing: boolean): WebAudioBusContext | null {
    if (this.disposed) return null;
    if (!this.buses && ensureIfMissing) this.ensureContext();
    const buses = this.buses;
    if (!buses || !supportsWebAudioBufferPlayback(buses.ctx)) return null;
    return { ctx: buses.ctx, bgmGain: buses.bgmGain, voiceGain: buses.voiceGain };
  }

  private resumeIfBlocked(): void {
    const ctx = this.buses?.ctx;
    if (ctx && isAudioContextBlockedState(ctx.state)) this.lifecycle.resumeContext(ctx);
  }

  private syncBusGains(): void {
    if (!this.buses) return;
    this.buses.sfxGain.gain.value = this.muted ? 0 : this.volume * 0.55;
    this.buses.voiceGain.gain.value = this.muted ? 0 : clamp(this.volume, 0, 1);
  }
}
