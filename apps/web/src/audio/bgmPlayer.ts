import { BGM_AUDIO_PATHS, clamp } from '@monkeys-law/shared';
import type { BgmTrackId } from '@monkeys-law/shared';
import { releaseMediaAudioElement } from './types.js';
import type { MediaAudioElementLike, MediaAudioFactory } from './types.js';

const BGM_DUCK_FACTOR = 0.28;

export interface BgmAudioState {
  readonly volume: number;
  readonly bgmVolume: number;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly unlocked: boolean;
}

/**
 * Manages looping BGM tracks (`lobby`, `battle`, `story`, `boss`) and a shared
 * reference-counted BGM-ducking lease system for announcer and story voiceovers.
 */
export class BgmPlayer {
  private readonly createMediaAudio: MediaAudioFactory;
  private readonly getState: () => BgmAudioState;
  private readonly tracks = new Map<BgmTrackId, MediaAudioElementLike>();
  private readonly duckTimers = new Set<ReturnType<typeof setTimeout>>();

  private desiredTrack: BgmTrackId | null = null;
  private activeTrack: BgmTrackId | null = null;
  private duckCount = 0;

  constructor(createMediaAudio: MediaAudioFactory, getState: () => BgmAudioState) {
    this.createMediaAudio = createMediaAudio;
    this.getState = getState;
  }

  getActiveTrack(): BgmTrackId | null {
    return this.activeTrack;
  }

  isDucked(): boolean {
    return this.duckCount > 0;
  }

  preload(): void {
    // Only register lightweight preload='none' shells for core lobby/battle (or desired) tracks;
    // story and boss tracks load lazily on demand when entered.
    const primary: BgmTrackId = this.desiredTrack ?? 'lobby';
    this.ensureElement(primary);
    if (primary !== 'battle') {
      this.ensureElement('battle');
    }
  }

  setTrack(track: BgmTrackId | null): void {
    this.desiredTrack = track;
    if (track === null) {
      this.stopAll();
      this.activeTrack = null;
      return;
    }
    this.syncPlayback();
  }

  syncVolume(): void {
    const vol = this.computeEffectiveVolume();
    for (const el of this.tracks.values()) {
      el.volume = vol;
    }
  }

  syncPlayback(): void {
    const { muted, musicMuted, unlocked } = this.getState();
    const target = this.desiredTrack;
    if (!target || muted || musicMuted) {
      this.stopAll();
      this.syncVolume();
      return;
    }

    const targetEl = this.ensureElement(target);
    if (!targetEl) {
      return;
    }

    for (const [id, el] of this.tracks.entries()) {
      if (id !== target && !el.paused) {
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // Ignore headless media pause/seek errors
        }
      }
    }

    targetEl.loop = true;
    targetEl.volume = this.computeEffectiveVolume();

    if (!unlocked && this.activeTrack === null) {
      return;
    }

    this.activeTrack = target;
    if (targetEl.paused) {
      try {
        if ('preload' in targetEl) {
          targetEl.preload = 'auto';
        }
        const p = targetEl.play();
        if (p && typeof (p as Promise<void>).catch === 'function') {
          void (p as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore headless audio errors
      }
    }
  }

  acquireDuckLease(fallbackMs: number, onRelease?: () => void): () => void {
    let released = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const release = () => {
      if (released) {
        return;
      }
      released = true;
      onRelease?.();
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        this.duckTimers.delete(fallbackTimer);
        fallbackTimer = null;
      }
      this.duckCount = Math.max(0, this.duckCount - 1);
      this.syncVolume();
    };

    this.duckCount += 1;
    this.syncVolume();
    fallbackTimer = setTimeout(release, fallbackMs);
    this.duckTimers.add(fallbackTimer);
    return release;
  }

  dispose(): void {
    this.stopAll();
    for (const el of this.tracks.values()) {
      releaseMediaAudioElement(el);
    }
    for (const timer of this.duckTimers) {
      clearTimeout(timer);
    }
    this.duckTimers.clear();
    this.duckCount = 0;
    this.tracks.clear();
    this.desiredTrack = null;
    this.activeTrack = null;
  }

  private ensureElement(track: BgmTrackId): MediaAudioElementLike | null {
    const existing = this.tracks.get(track);
    if (existing) {
      return existing;
    }
    const created = this.createMediaAudio(BGM_AUDIO_PATHS[track]);
    if (!created) {
      return null;
    }
    created.loop = true;
    this.tracks.set(track, created);
    return created;
  }

  private stopAll(): void {
    for (const el of this.tracks.values()) {
      try {
        el.pause();
      } catch {
        // Ignore media pause failures in headless mocks
      }
    }
  }

  private computeEffectiveVolume(): number {
    const { muted, musicMuted, bgmVolume, volume } = this.getState();
    if (muted || musicMuted) {
      return 0;
    }
    const duckMult = this.duckCount > 0 ? BGM_DUCK_FACTOR : 1;
    return clamp(bgmVolume * volume * duckMult, 0, 1);
  }
}
