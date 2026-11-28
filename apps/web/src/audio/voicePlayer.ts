import {
  STORY_INTRO_CLIP_IDS,
  clamp,
  getAnnouncerAudioPath,
  getStoryNarrationAudioPath,
} from '@monkeys-law/shared';
import type { AnnouncerVoiceId, StoryIntroClipId } from '@monkeys-law/shared';
import {
  LruAudioBufferCache,
  fetchAndDecodeAudioBuffer,
  getOrCreateMediaVoiceElement,
  releaseBufferVoiceHandle,
  startMediaVoiceElement,
  startOneShotBufferVoice,
  type ActiveBufferVoiceHandle,
} from './audioBufferLoader.js';
import type { BgmPlayer } from './bgmPlayer.js';
import { releaseMediaAudioElement, silenceMediaAudio } from './types.js';
import type {
  AudioBufferLike,
  AudioLocale,
  FetchAudioFn,
  MediaAudioElementLike,
  MediaAudioFactory,
  WebAudioBusContext,
} from './types.js';

const BGM_DUCK_FALLBACK_MS = 1600;
const STORY_BGM_DUCK_FALLBACK_MS = 15_000;
const ANNOUNCER_COOLDOWN_MS = 180;
const MAX_STORY_NARRATION_CACHE = 2;
export const MAX_CALLOUT_BUFFER_CACHE = 6;
const STORY_CLIP_ID_SET: ReadonlySet<string> = new Set<string>(STORY_INTRO_CLIP_IDS);

export interface VoiceAudioState {
  readonly volume: number;
  readonly muted: boolean;
  readonly locale: AudioLocale;
  readonly backgroundPaused: boolean;
  readonly webAudioBus: WebAudioBusContext | null;
  readonly fetchAudio?: FetchAudioFn;
}

/**
 * Manages lazy-loaded bilingual announcer callouts (LRU-6 decoded `AudioBuffer` cache) and
 * single-active-buffer story narration with generation-guarded decoding and dynamic ducking.
 */
export class VoicePlayer {
  private readonly lastVoiceAt = new Map<AnnouncerVoiceId, number>();
  private readonly calloutBufferCache = new LruAudioBufferCache(MAX_CALLOUT_BUFFER_CACHE);
  private readonly activeCalloutVoices = new Map<string, ActiveBufferVoiceHandle>();
  private readonly calloutGenByKey = new Map<string, number>();
  private readonly calloutAbortsByKey = new Map<string, AbortController>();
  private activeStoryVoice: ActiveBufferVoiceHandle | null = null;
  private storyAbortController: AbortController | null = null;

  private readonly announcerPool = new Map<string, MediaAudioElementLike>();
  private readonly activeAnnouncerCleanups = new Map<string, () => void>();
  private readonly storyNarrationPool = new Map<string, MediaAudioElementLike>();
  private activeStoryAudio: MediaAudioElementLike | null = null;
  private activeStoryCleanup: (() => void) | null = null;

  private localeGen = 0;
  private storyGen = 0;
  private calloutSeq = 0;
  private disposed = false;

  constructor(
    private readonly createMediaAudio: MediaAudioFactory,
    private readonly nowMs: () => number,
    private readonly bgm: BgmPlayer,
    private readonly getState: () => VoiceAudioState,
  ) {}

  getCachedCalloutKeys(): readonly string[] {
    return this.calloutBufferCache.keys();
  }
  hasActiveStoryBuffer(): boolean {
    return this.activeStoryVoice !== null;
  }
  clearCooldowns(): void {
    this.lastVoiceAt.clear();
  }

  onLocaleChanged(activeLocale: AudioLocale): void {
    this.localeGen += 1;
    this.storyAbortController?.abort();
    this.storyAbortController = null;
    this.evictOtherLocales(activeLocale);
  }

  evictOtherLocales(activeLocale: AudioLocale): void {
    const keepPrefix = `${activeLocale}:`;
    this.calloutBufferCache.deleteByPredicate((key) => !key.startsWith(keepPrefix));
    this.stopWebAudioCallouts((key) => !key.startsWith(keepPrefix));
    for (const [poolKey, el] of this.announcerPool) {
      if (poolKey.startsWith(keepPrefix)) continue;
      this.activeAnnouncerCleanups.get(poolKey)?.();
      this.activeAnnouncerCleanups.delete(poolKey);
      releaseMediaAudioElement(el);
      this.announcerPool.delete(poolKey);
    }
  }

  syncActiveStoryVolume(): void {
    if (!this.activeStoryAudio) return;
    const { muted, volume } = this.getState();
    this.activeStoryAudio.volume = muted ? 0 : clamp(volume, 0, 1);
  }

  playStoryNarration(clipId: string, locale: AudioLocale): void {
    this.stopStoryNarration();
    const state = this.getState();
    if (!this.canPlay(state) || !STORY_CLIP_ID_SET.has(clipId)) return;
    const validClipId = clipId as StoryIntroClipId;
    if (state.webAudioBus) {
      this.playWebAudioStory(validClipId, locale, state.webAudioBus, state.fetchAudio);
    } else {
      this.playMediaStory(validClipId, locale, state.volume);
    }
  }

  stopStoryNarration(): void {
    this.storyGen += 1;
    this.storyAbortController?.abort();
    this.storyAbortController = null;
    const webVoice = this.activeStoryVoice;
    this.activeStoryVoice = null;
    releaseBufferVoiceHandle(webVoice);
    const [audio, cleanup] = [this.activeStoryAudio, this.activeStoryCleanup];
    this.activeStoryAudio = null;
    this.activeStoryCleanup = null;
    if (audio) silenceMediaAudio(audio, true);
    cleanup?.();
  }

  playAnnouncer(id: AnnouncerVoiceId, volMultiplier = 1): boolean {
    const state = this.getState();
    if (!this.canPlay(state)) return false;
    const now = this.nowMs();
    const prev = this.lastVoiceAt.get(id);
    if (prev !== undefined && now - prev < ANNOUNCER_COOLDOWN_MS) return false;
    return state.webAudioBus
      ? this.playWebAudioCallout(id, volMultiplier, now, state)
      : this.playMediaAnnouncer(id, volMultiplier, now, state);
  }

  stopAllAnnouncers(detachHandlers: boolean): void {
    this.stopWebAudioCallouts(() => true);
    for (const cleanup of Array.from(this.activeAnnouncerCleanups.values())) cleanup();
    this.activeAnnouncerCleanups.clear();
    for (const el of this.announcerPool.values()) silenceMediaAudio(el, detachHandlers);
  }

  dispose(): void {
    this.disposed = true;
    this.localeGen += 1;
    this.stopAllAnnouncers(true);
    this.stopStoryNarration();
    this.calloutBufferCache.clear();
    for (const el of [...this.announcerPool.values(), ...this.storyNarrationPool.values()]) {
      releaseMediaAudioElement(el);
    }
    this.announcerPool.clear();
    this.storyNarrationPool.clear();
    this.lastVoiceAt.clear();
  }

  private canPlay(state: VoiceAudioState): boolean {
    return !this.disposed && !state.muted && state.volume > 0 && !state.backgroundPaused;
  }

  private stopWebAudioCallouts(predicate: (key: string) => boolean): void {
    for (const key of this.calloutGenByKey.keys()) {
      if (!predicate(key)) continue;
      this.calloutAbortsByKey.get(key)?.abort();
      this.calloutAbortsByKey.delete(key);
      this.calloutGenByKey.delete(key);
    }
    for (const [key, voice] of this.activeCalloutVoices) {
      if (!predicate(key)) continue;
      this.activeCalloutVoices.delete(key);
      releaseBufferVoiceHandle(voice);
    }
  }

  private playWebAudioStory(
    clipId: StoryIntroClipId,
    locale: AudioLocale,
    bus: WebAudioBusContext,
    fetchAudio?: FetchAudioFn,
  ): void {
    if (bus.ctx.state !== 'running') return;
    const gen = ++this.storyGen;
    const expectedLocaleGen = this.localeGen;
    const controller = new AbortController();
    this.storyAbortController = controller;
    const isStale = (): boolean =>
      gen !== this.storyGen ||
      this.localeGen !== expectedLocaleGen ||
      !this.canPlay(this.getState());

    void fetchAndDecodeAudioBuffer(bus.ctx, getStoryNarrationAudioPath(clipId, locale), {
      signal: controller.signal,
      fetchAudio,
      isStale,
    }).then((buffer) => {
      if (this.storyAbortController === controller) this.storyAbortController = null;
      const latestBus = this.freshRunningBus(buffer, bus, isStale);
      if (!buffer || !latestBus) return;
      const prev = this.activeStoryVoice;
      this.activeStoryVoice = null;
      releaseBufferVoiceHandle(prev);
      this.activeStoryVoice = startOneShotBufferVoice({
        buffer,
        volMultiplier: 1,
        baseFallbackMs: STORY_BGM_DUCK_FALLBACK_MS,
        bus: latestBus,
        acquireDuckLease: (ms, onRelease) => this.bgm.acquireDuckLease(ms, onRelease),
        onEndedCleanup: (h) => {
          if (this.activeStoryVoice === h) this.activeStoryVoice = null;
        },
      });
    });
  }

  private playWebAudioCallout(
    id: AnnouncerVoiceId,
    volMultiplier: number,
    now: number,
    state: VoiceAudioState,
  ): boolean {
    const bus = state.webAudioBus;
    if (!bus || bus.ctx.state !== 'running') return false;
    const poolKey = `${state.locale}:${id}`;
    this.lastVoiceAt.set(id, now);
    const calloutGen = ++this.calloutSeq;
    const expectedLocaleGen = this.localeGen;
    this.calloutGenByKey.set(poolKey, calloutGen);
    this.calloutAbortsByKey.get(poolKey)?.abort();
    this.calloutAbortsByKey.delete(poolKey);
    const cached = this.calloutBufferCache.get(poolKey);
    if (cached) return this.startWebAudioCallout(poolKey, cached, volMultiplier, bus);

    const controller = new AbortController();
    this.calloutAbortsByKey.set(poolKey, controller);
    const isStale = (): boolean => {
      const latest = this.getState();
      return (
        this.localeGen !== expectedLocaleGen ||
        this.calloutGenByKey.get(poolKey) !== calloutGen ||
        !this.canPlay(latest) ||
        latest.locale !== state.locale
      );
    };
    void fetchAndDecodeAudioBuffer(bus.ctx, getAnnouncerAudioPath(id, state.locale), {
      signal: controller.signal,
      fetchAudio: state.fetchAudio,
      isStale,
    }).then((buffer) => {
      if (this.calloutAbortsByKey.get(poolKey) === controller) {
        this.calloutAbortsByKey.delete(poolKey);
      }
      const latestBus = this.freshRunningBus(buffer, bus, isStale);
      if (!buffer || !latestBus) return;
      this.calloutBufferCache.set(poolKey, buffer);
      this.startWebAudioCallout(poolKey, buffer, volMultiplier, latestBus);
    });
    return true;
  }

  private freshRunningBus(
    buffer: AudioBufferLike | null,
    originBus: WebAudioBusContext,
    isStale: () => boolean,
  ): WebAudioBusContext | null {
    if (!buffer || isStale()) return null;
    const latest = this.getState().webAudioBus;
    return latest && latest.ctx === originBus.ctx && latest.ctx.state === 'running' ? latest : null;
  }

  private startWebAudioCallout(
    poolKey: string,
    buffer: AudioBufferLike,
    volMultiplier: number,
    bus: WebAudioBusContext,
  ): boolean {
    const prev = this.activeCalloutVoices.get(poolKey) ?? null;
    this.activeCalloutVoices.delete(poolKey);
    releaseBufferVoiceHandle(prev);
    const started = startOneShotBufferVoice({
      buffer,
      volMultiplier,
      baseFallbackMs: BGM_DUCK_FALLBACK_MS,
      bus,
      acquireDuckLease: (ms, onRelease) => this.bgm.acquireDuckLease(ms, onRelease),
      onEndedCleanup: (h) => {
        if (this.activeCalloutVoices.get(poolKey) === h) this.activeCalloutVoices.delete(poolKey);
      },
    });
    if (!started) return false;
    this.activeCalloutVoices.set(poolKey, started);
    return true;
  }

  private playMediaStory(validClipId: StoryIntroClipId, locale: AudioLocale, volume: number): void {
    const audio = getOrCreateMediaVoiceElement(
      this.storyNarrationPool,
      `${locale}:${validClipId}`,
      getStoryNarrationAudioPath(validClipId, locale),
      this.createMediaAudio,
      MAX_STORY_NARRATION_CACHE,
      this.activeStoryAudio,
    );
    if (!audio) return;
    const releaseDuck = this.bgm.acquireDuckLease(STORY_BGM_DUCK_FALLBACK_MS, () => {
      if (this.activeStoryCleanup === releaseDuck) this.activeStoryCleanup = null;
      if (this.activeStoryAudio === audio) this.activeStoryAudio = null;
    });
    this.activeStoryAudio = audio;
    this.activeStoryCleanup = releaseDuck;
    startMediaVoiceElement(audio, volume, releaseDuck);
  }

  private playMediaAnnouncer(
    id: AnnouncerVoiceId,
    volMultiplier: number,
    now: number,
    state: VoiceAudioState,
  ): boolean {
    const poolKey = `${state.locale}:${id}`;
    const audio = getOrCreateMediaVoiceElement(
      this.announcerPool,
      poolKey,
      getAnnouncerAudioPath(id, state.locale),
      this.createMediaAudio,
    );
    if (!audio) return false;
    this.activeAnnouncerCleanups.get(poolKey)?.();
    this.lastVoiceAt.set(id, now);
    const releaseDuck = this.bgm.acquireDuckLease(BGM_DUCK_FALLBACK_MS, () => {
      if (this.activeAnnouncerCleanups.get(poolKey) === releaseDuck) {
        this.activeAnnouncerCleanups.delete(poolKey);
      }
    });
    this.activeAnnouncerCleanups.set(poolKey, releaseDuck);
    return startMediaVoiceElement(audio, volMultiplier * state.volume, releaseDuck);
  }
}
