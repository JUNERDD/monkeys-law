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
  readonly unlocked: boolean;
  readonly backgroundPaused: boolean;
  readonly webAudioBus: WebAudioBusContext | null;
  readonly waitForContextRunning?: (signal?: AbortSignal) => Promise<boolean>;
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

  getCachedCalloutKeys = (): readonly string[] => this.calloutBufferCache.keys();
  hasActiveStoryBuffer = (): boolean => this.activeStoryVoice !== null;
  clearCooldowns = (): void => this.lastVoiceAt.clear();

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
    if (state.webAudioBus) this.playWebAudioStory(validClipId, locale, state);
    else this.playMediaStory(validClipId, locale, state.volume);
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

  private canPlay = (s: VoiceAudioState): boolean =>
    !this.disposed && !s.muted && s.volume > 0 && !s.backgroundPaused;
  private canUseBus = (bus: WebAudioBusContext, s: VoiceAudioState): boolean =>
    bus.ctx.state !== 'closed' && (bus.ctx.state === 'running' || s.unlocked);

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

  private playWebAudioStory(clipId: StoryIntroClipId, locale: AudioLocale, s: VoiceAudioState) {
    const bus = s.webAudioBus;
    if (!bus || !this.canUseBus(bus, s)) return;
    const [gen, locGen, ctrl] = [++this.storyGen, this.localeGen, new AbortController()];
    this.storyAbortController = ctrl;
    this.runPendingVoice({
      path: getStoryNarrationAudioPath(clipId, locale),
      cached: null,
      ctrl,
      bus,
      state: s,
      isStale: () =>
        gen !== this.storyGen || this.localeGen !== locGen || !this.canPlay(this.getState()),
      onSettled: () => {
        if (this.storyAbortController === ctrl) this.storyAbortController = null;
      },
      onReady: (buffer, latestBus) => {
        const prev = this.activeStoryVoice;
        this.activeStoryVoice = null;
        releaseBufferVoiceHandle(prev);
        this.activeStoryVoice = this.launchOneShot(
          buffer,
          1,
          STORY_BGM_DUCK_FALLBACK_MS,
          latestBus,
          (h) => {
            if (this.activeStoryVoice === h) this.activeStoryVoice = null;
          },
        );
      },
    });
  }

  private playWebAudioCallout(id: AnnouncerVoiceId, vol: number, now: number, s: VoiceAudioState) {
    const bus = s.webAudioBus;
    if (!bus || !this.canUseBus(bus, s)) return false;
    const key = `${s.locale}:${id}`;
    this.lastVoiceAt.set(id, now);
    const [gen, locGen] = [++this.calloutSeq, this.localeGen];
    this.calloutGenByKey.set(key, gen);
    this.calloutAbortsByKey.get(key)?.abort();
    this.calloutAbortsByKey.delete(key);
    const cached = this.calloutBufferCache.get(key) ?? null;
    if (cached && bus.ctx.state === 'running') return this.startCalloutVoice(key, cached, vol, bus);

    const ctrl = new AbortController();
    this.calloutAbortsByKey.set(key, ctrl);
    this.runPendingVoice({
      path: getAnnouncerAudioPath(id, s.locale),
      cached,
      ctrl,
      bus,
      state: s,
      isStale: () => {
        const latest = this.getState();
        return (
          this.localeGen !== locGen ||
          this.calloutGenByKey.get(key) !== gen ||
          !this.canPlay(latest) ||
          latest.locale !== s.locale
        );
      },
      onSettled: () => {
        if (this.calloutAbortsByKey.get(key) === ctrl) this.calloutAbortsByKey.delete(key);
      },
      onReady: (buffer, latestBus) => {
        if (!cached) this.calloutBufferCache.set(key, buffer);
        this.startCalloutVoice(key, buffer, vol, latestBus);
      },
    });
    return true;
  }

  private runPendingVoice(req: {
    path: string;
    cached: AudioBufferLike | null;
    ctrl: AbortController;
    bus: WebAudioBusContext;
    state: VoiceAudioState;
    isStale: () => boolean;
    onSettled: () => void;
    onReady: (buffer: AudioBufferLike, latestBus: WebAudioBusContext) => void;
  }): void {
    const { path, cached, ctrl, bus, state, isStale, onSettled, onReady } = req;
    const resumeWait =
      bus.ctx.state === 'running'
        ? Promise.resolve(true)
        : (state.waitForContextRunning?.(ctrl.signal) ?? Promise.resolve(false));
    const bufferWait = cached
      ? Promise.resolve<AudioBufferLike | null>(cached)
      : fetchAndDecodeAudioBuffer(bus.ctx, path, {
          signal: ctrl.signal,
          fetchAudio: state.fetchAudio,
          isStale,
        });
    void Promise.all([bufferWait, resumeWait]).then(([buffer, resumed]) => {
      onSettled();
      if (!resumed || !buffer || ctrl.signal.aborted || isStale()) return;
      const latest = this.getState().webAudioBus;
      if (latest && latest.ctx === bus.ctx && latest.ctx.state === 'running') {
        onReady(buffer, latest);
      }
    });
  }
  private startCalloutVoice(
    key: string,
    buffer: AudioBufferLike,
    vol: number,
    bus: WebAudioBusContext,
  ): boolean {
    const prev = this.activeCalloutVoices.get(key) ?? null;
    this.activeCalloutVoices.delete(key);
    releaseBufferVoiceHandle(prev);
    const started = this.launchOneShot(buffer, vol, BGM_DUCK_FALLBACK_MS, bus, (h) => {
      if (this.activeCalloutVoices.get(key) === h) this.activeCalloutVoices.delete(key);
    });
    if (!started) return false;
    this.activeCalloutVoices.set(key, started);
    return true;
  }
  private launchOneShot(
    buffer: AudioBufferLike,
    volMultiplier: number,
    baseFallbackMs: number,
    bus: WebAudioBusContext,
    onEndedCleanup: (handle: ActiveBufferVoiceHandle) => void,
  ): ActiveBufferVoiceHandle | null {
    return startOneShotBufferVoice({
      buffer,
      volMultiplier,
      baseFallbackMs,
      bus,
      acquireDuckLease: (ms, onRelease) => this.bgm.acquireDuckLease(ms, onRelease),
      onEndedCleanup,
    });
  }
  private playMediaStory(clipId: StoryIntroClipId, locale: AudioLocale, volume: number): void {
    const audio = getOrCreateMediaVoiceElement(
      this.storyNarrationPool,
      `${locale}:${clipId}`,
      getStoryNarrationAudioPath(clipId, locale),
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
  private playMediaAnnouncer(id: AnnouncerVoiceId, vol: number, now: number, s: VoiceAudioState) {
    const key = `${s.locale}:${id}`;
    const audio = getOrCreateMediaVoiceElement(
      this.announcerPool,
      key,
      getAnnouncerAudioPath(id, s.locale),
      this.createMediaAudio,
    );
    if (!audio) return false;
    this.activeAnnouncerCleanups.get(key)?.();
    this.lastVoiceAt.set(id, now);
    const releaseDuck = this.bgm.acquireDuckLease(BGM_DUCK_FALLBACK_MS, () => {
      if (this.activeAnnouncerCleanups.get(key) === releaseDuck) {
        this.activeAnnouncerCleanups.delete(key);
      }
    });
    this.activeAnnouncerCleanups.set(key, releaseDuck);
    return startMediaVoiceElement(audio, vol * s.volume, releaseDuck);
  }
}
