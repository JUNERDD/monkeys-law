import {
  STORY_INTRO_CLIP_IDS,
  clamp,
  getAnnouncerAudioPath,
  getStoryNarrationAudioPath,
} from '@monkeys-law/shared';
import type { AnnouncerVoiceId, StoryIntroClipId } from '@monkeys-law/shared';
import type { BgmPlayer } from './bgmPlayer.js';
import { releaseMediaAudioElement } from './types.js';
import type { AudioLocale, MediaAudioElementLike, MediaAudioFactory } from './types.js';

const BGM_DUCK_FALLBACK_MS = 1600;
const STORY_BGM_DUCK_FALLBACK_MS = 15_000;
const ANNOUNCER_COOLDOWN_MS = 180;
const MAX_STORY_NARRATION_CACHE = 2;
const STORY_CLIP_ID_SET: ReadonlySet<string> = new Set<string>(STORY_INTRO_CLIP_IDS);

export interface VoiceAudioState {
  readonly volume: number;
  readonly muted: boolean;
  readonly locale: AudioLocale;
}

/**
 * Manages lazy-loaded bilingual referee announcer clips and bounded-LRU story narration clips,
 * evicting prior-locale audio buffers on locale switch and releasing media elements on dispose.
 */
export class VoicePlayer {
  private readonly createMediaAudio: MediaAudioFactory;
  private readonly nowMs: () => number;
  private readonly bgm: BgmPlayer;
  private readonly getState: () => VoiceAudioState;

  private readonly lastVoiceAt = new Map<AnnouncerVoiceId, number>();
  private readonly announcerPool = new Map<string, MediaAudioElementLike>();
  private readonly activeAnnouncerCleanups = new Map<string, () => void>();
  private readonly storyNarrationPool = new Map<string, MediaAudioElementLike>();
  private activeStoryAudio: MediaAudioElementLike | null = null;
  private activeStoryCleanup: (() => void) | null = null;

  constructor(
    createMediaAudio: MediaAudioFactory,
    nowMs: () => number,
    bgm: BgmPlayer,
    getState: () => VoiceAudioState,
  ) {
    this.createMediaAudio = createMediaAudio;
    this.nowMs = nowMs;
    this.bgm = bgm;
    this.getState = getState;
  }

  clearCooldowns(): void {
    this.lastVoiceAt.clear();
  }

  evictOtherLocales(activeLocale: AudioLocale): void {
    const activePrefix = `${activeLocale}:`;
    for (const [poolKey, el] of Array.from(this.announcerPool.entries())) {
      if (poolKey.startsWith(activePrefix)) {
        continue;
      }
      this.activeAnnouncerCleanups.get(poolKey)?.();
      this.activeAnnouncerCleanups.delete(poolKey);
      releaseMediaAudioElement(el);
      this.announcerPool.delete(poolKey);
    }
  }

  syncActiveStoryVolume(): void {
    if (!this.activeStoryAudio) {
      return;
    }
    const { muted, volume } = this.getState();
    this.activeStoryAudio.volume = muted ? 0 : clamp(volume, 0, 1);
  }

  playStoryNarration(clipId: string, locale: AudioLocale): void {
    this.stopStoryNarration();
    const { muted, volume } = this.getState();
    if (muted || volume <= 0 || !STORY_CLIP_ID_SET.has(clipId)) {
      return;
    }

    const validClipId = clipId as StoryIntroClipId;
    const poolKey = `${locale}:${validClipId}`;
    let audio = this.storyNarrationPool.get(poolKey);
    if (audio) {
      // Refresh LRU recency
      this.storyNarrationPool.delete(poolKey);
      this.storyNarrationPool.set(poolKey, audio);
    } else {
      const created = this.createMediaAudio(getStoryNarrationAudioPath(validClipId, locale));
      if (!created) {
        return;
      }
      created.loop = false;
      this.storyNarrationPool.set(poolKey, created);
      audio = created;
      this.trimStoryNarrationPool(poolKey);
    }

    audio.volume = clamp(volume, 0, 1);
    resetAudioCursor(audio);

    const releaseDuck = this.bgm.acquireDuckLease(STORY_BGM_DUCK_FALLBACK_MS, () => {
      if (this.activeStoryCleanup === releaseDuck) {
        this.activeStoryCleanup = null;
      }
      if (this.activeStoryAudio === audio) {
        this.activeStoryAudio = null;
      }
    });

    this.activeStoryAudio = audio;
    this.activeStoryCleanup = releaseDuck;
    audio.onended = releaseDuck;
    audio.onerror = releaseDuck;
    playWithFallbackRelease(audio, releaseDuck);
  }

  stopStoryNarration(): void {
    const audio = this.activeStoryAudio;
    const cleanup = this.activeStoryCleanup;
    this.activeStoryAudio = null;
    this.activeStoryCleanup = null;

    if (audio) {
      silenceAudio(audio, true);
    }
    cleanup?.();
  }

  playAnnouncer(id: AnnouncerVoiceId, volMultiplier = 1): boolean {
    const { muted, volume, locale } = this.getState();
    if (muted || volume <= 0) {
      return false;
    }
    const now = this.nowMs();
    const prev = this.lastVoiceAt.get(id);
    if (prev !== undefined && now - prev < ANNOUNCER_COOLDOWN_MS) {
      return false;
    }

    const poolKey = `${locale}:${id}`;
    let audio = this.announcerPool.get(poolKey);
    if (!audio) {
      const created = this.createMediaAudio(getAnnouncerAudioPath(id, locale));
      if (!created) {
        return false;
      }
      created.loop = false;
      this.announcerPool.set(poolKey, created);
      audio = created;
    }

    this.activeAnnouncerCleanups.get(poolKey)?.();
    this.lastVoiceAt.set(id, now);
    audio.volume = clamp(volMultiplier * volume, 0, 1);
    resetAudioCursor(audio);

    const releaseDuck = this.bgm.acquireDuckLease(BGM_DUCK_FALLBACK_MS, () => {
      if (this.activeAnnouncerCleanups.get(poolKey) === releaseDuck) {
        this.activeAnnouncerCleanups.delete(poolKey);
      }
    });

    this.activeAnnouncerCleanups.set(poolKey, releaseDuck);
    audio.onended = releaseDuck;
    audio.onerror = releaseDuck;
    return playWithFallbackRelease(audio, releaseDuck);
  }

  stopAllAnnouncers(detachHandlers: boolean): void {
    for (const cleanup of Array.from(this.activeAnnouncerCleanups.values())) {
      cleanup();
    }
    this.activeAnnouncerCleanups.clear();
    for (const el of this.announcerPool.values()) {
      silenceAudio(el, detachHandlers);
    }
  }

  dispose(): void {
    this.stopAllAnnouncers(true);
    this.stopStoryNarration();
    for (const el of this.announcerPool.values()) {
      releaseMediaAudioElement(el);
    }
    for (const el of this.storyNarrationPool.values()) {
      releaseMediaAudioElement(el);
    }
    this.announcerPool.clear();
    this.storyNarrationPool.clear();
    this.lastVoiceAt.clear();
  }

  private trimStoryNarrationPool(protectedKey: string): void {
    for (const [key, el] of Array.from(this.storyNarrationPool.entries())) {
      if (this.storyNarrationPool.size <= MAX_STORY_NARRATION_CACHE) {
        break;
      }
      if (key === protectedKey || el === this.activeStoryAudio) {
        continue;
      }
      this.storyNarrationPool.delete(key);
      releaseMediaAudioElement(el);
    }
  }
}

function resetAudioCursor(audio: MediaAudioElementLike): void {
  try {
    audio.currentTime = 0;
  } catch {
    // Ignore if media hasn't loaded metadata yet
  }
}

function silenceAudio(audio: MediaAudioElementLike, detachHandlers: boolean): void {
  if (detachHandlers) {
    audio.onended = null;
    audio.onerror = null;
  }
  audio.volume = 0;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore headless media pause/seek errors
  }
}

function playWithFallbackRelease(audio: MediaAudioElementLike, onFail: () => void): boolean {
  try {
    if ('preload' in audio) {
      audio.preload = 'auto';
    }
    const playRes = audio.play();
    if (playRes && typeof (playRes as Promise<void>).catch === 'function') {
      void (playRes as Promise<void>).catch(() => {
        onFail();
      });
    }
    return true;
  } catch {
    onFail();
    return false;
  }
}
