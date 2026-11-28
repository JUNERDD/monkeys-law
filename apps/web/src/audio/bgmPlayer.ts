import { clamp } from '@monkeys-law/shared';
import { getBgmAudioPath } from './audioLoreCatalog.js';
import type { ExtendedBgmTrackId } from './audioLoreCatalog.js';
import {
  computeLoopResumeOffset,
  ensureMediaBgmElement,
  fetchAndDecodeAudioBuffer,
  getAudioBufferDurationSec,
  stopAndDisconnectBufferSource,
  stopMediaBgmTracks,
  syncMediaBgmTrack,
} from './audioBufferLoader.js';
import { releaseMediaAudioElement } from './types.js';
import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  FetchAudioFn,
  MediaAudioElementLike,
  MediaAudioFactory,
  WebAudioBusContext,
} from './types.js';

const BGM_DUCK_FACTOR = 0.28;

export interface BgmAudioState {
  readonly volume: number;
  readonly bgmVolume: number;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly unlocked: boolean;
  readonly backgroundPaused: boolean;
  readonly webAudioBus: WebAudioBusContext | null;
  readonly fetchAudio?: FetchAudioFn;
}

/**
 * Manages looping BGM tracks with a single-track decoded `AudioBuffer` memory budget,
 * loop-offset resume, generation-guarded async decoding, and reference-counted BGM ducking.
 */
export class BgmPlayer {
  private readonly createMediaAudio: MediaAudioFactory;
  private readonly getState: () => BgmAudioState;
  private readonly tracks = new Map<ExtendedBgmTrackId, MediaAudioElementLike>();
  private readonly duckTimers = new Set<ReturnType<typeof setTimeout>>();

  private desiredTrack: ExtendedBgmTrackId | null = null;
  private activeTrack: ExtendedBgmTrackId | null = null;
  private duckCount = 0;
  private disposed = false;

  private bgmGen = 0;
  private currentBufferTrack: ExtendedBgmTrackId | null = null;
  private currentBuffer: AudioBufferLike | null = null;
  private activeSource: AudioBufferSourceNodeLike | null = null;
  private activeSourceTrack: ExtendedBgmTrackId | null = null;
  private sourceStartedAtCtxTime = 0;
  private resumeOffsetSec = 0;
  private resumeOffsetTrack: ExtendedBgmTrackId | null = null;
  private pendingFetchTrack: ExtendedBgmTrackId | null = null;
  private pendingAbortController: AbortController | null = null;

  constructor(createMediaAudio: MediaAudioFactory, getState: () => BgmAudioState) {
    this.createMediaAudio = createMediaAudio;
    this.getState = getState;
  }

  getActiveTrack(): ExtendedBgmTrackId | null {
    return this.activeTrack;
  }
  getCachedBufferTrack(): ExtendedBgmTrackId | null {
    return this.currentBuffer ? this.currentBufferTrack : null;
  }
  isDucked(): boolean {
    return this.duckCount > 0;
  }

  preload(): void {
    if (this.disposed) return;
    // Preload ONLY 1 primary track to stay within the <= 23 MB resident PCM budget.
    const primary: ExtendedBgmTrackId = this.desiredTrack ?? 'lobby';
    const state = this.getState();
    if (!state.webAudioBus) {
      ensureMediaBgmElement(this.tracks, primary, this.createMediaAudio);
      return;
    }
    if (state.muted || state.musicMuted || state.backgroundPaused) return;
    if (this.currentBufferTrack === primary && this.currentBuffer) return;
    if (this.pendingFetchTrack === primary && this.pendingAbortController) return;
    this.loadTrackBuffer(primary, state.webAudioBus, state.fetchAudio, false);
  }

  setTrack(track: ExtendedBgmTrackId | null): void {
    this.desiredTrack = track;
    if (track === null) {
      this.resetWebAudioState();
      stopMediaBgmTracks(this.tracks.values(), true);
      this.activeTrack = null;
      return;
    }
    if (this.resumeOffsetTrack !== track) {
      this.resumeOffsetSec = 0;
      this.resumeOffsetTrack = null;
    }
    this.syncPlayback();
  }

  pausePreservingOffset(): void {
    this.bgmGen += 1;
    this.abortPendingFetch();
    const bus = this.getState().webAudioBus;
    if (bus && this.activeSource && this.activeSourceTrack && this.currentBuffer) {
      this.resumeOffsetSec = computeLoopResumeOffset(
        bus.ctx.currentTime,
        this.sourceStartedAtCtxTime,
        this.resumeOffsetSec,
        this.currentBuffer,
      );
      this.resumeOffsetTrack = this.activeSourceTrack;
    }
    this.stopWebAudioSource();
    stopMediaBgmTracks(this.tracks.values(), false);
  }

  syncVolume(): void {
    const vol = this.computeEffectiveVolume();
    const bus = this.getState().webAudioBus;
    if (bus) bus.bgmGain.gain.value = vol;
    for (const el of this.tracks.values()) el.volume = vol;
  }

  syncPlayback(): void {
    if (this.disposed) return;
    const state = this.getState();
    const target = this.desiredTrack;
    if (state.muted || state.musicMuted || state.backgroundPaused) {
      this.pausePreservingOffset();
      this.syncVolume();
      return;
    }
    if (!target) {
      this.stopWebAudioSource();
      stopMediaBgmTracks(this.tracks.values(), true);
      this.syncVolume();
      return;
    }
    if (!state.unlocked && this.activeTrack === null) {
      this.syncVolume();
      return;
    }
    if (state.webAudioBus) {
      this.syncWebAudioPlayback(target, state.webAudioBus, state.fetchAudio);
      return;
    }
    if (
      syncMediaBgmTrack(this.tracks, target, this.computeEffectiveVolume(), this.createMediaAudio)
    ) {
      this.activeTrack = target;
    }
  }

  acquireDuckLease(fallbackMs: number, onRelease?: () => void): () => void {
    let released = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const release = () => {
      if (released) return;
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
    this.disposed = true;
    this.resetWebAudioState();
    stopMediaBgmTracks(this.tracks.values(), true);
    for (const el of this.tracks.values()) releaseMediaAudioElement(el);
    for (const timer of this.duckTimers) clearTimeout(timer);
    this.duckTimers.clear();
    this.duckCount = 0;
    this.tracks.clear();
    this.desiredTrack = null;
    this.activeTrack = null;
  }

  private resetWebAudioState(): void {
    this.bgmGen += 1;
    this.abortPendingFetch();
    this.stopWebAudioSource();
    this.currentBuffer = null;
    this.currentBufferTrack = null;
    this.resumeOffsetSec = 0;
    this.resumeOffsetTrack = null;
  }

  private syncWebAudioPlayback(
    target: ExtendedBgmTrackId,
    bus: WebAudioBusContext,
    fetchAudio?: FetchAudioFn,
  ): void {
    this.activeTrack = target;
    this.syncVolume();
    if (this.activeSource && this.activeSourceTrack === target && bus.ctx.state === 'running') {
      return;
    }
    if (this.activeSource && this.activeSourceTrack !== target) this.stopWebAudioSource();
    if (this.currentBufferTrack !== null && this.currentBufferTrack !== target) {
      this.currentBuffer = null;
      this.currentBufferTrack = null;
    }
    if (this.currentBuffer && this.currentBufferTrack === target) {
      if (bus.ctx.state === 'running') this.startWebAudioSource(target, this.currentBuffer, bus);
      return;
    }
    if (this.pendingFetchTrack === target && this.pendingAbortController) return;
    this.loadTrackBuffer(target, bus, fetchAudio, true);
  }

  private loadTrackBuffer(
    track: ExtendedBgmTrackId,
    bus: WebAudioBusContext,
    fetchAudio: FetchAudioFn | undefined,
    playWhenReady: boolean,
  ): void {
    this.abortPendingFetch();
    if (this.activeSource && this.activeSourceTrack !== track) this.stopWebAudioSource();
    if (this.currentBufferTrack !== track) {
      this.currentBuffer = null;
      this.currentBufferTrack = null;
    }
    const gen = ++this.bgmGen;
    const controller = new AbortController();
    this.pendingAbortController = controller;
    this.pendingFetchTrack = track;

    const isStale = (): boolean => {
      if (this.disposed || gen !== this.bgmGen) return true;
      const latest = this.getState();
      if (latest.muted || latest.musicMuted || latest.backgroundPaused) return true;
      return playWhenReady
        ? this.desiredTrack !== track
        : this.desiredTrack !== null && this.desiredTrack !== track;
    };

    void fetchAndDecodeAudioBuffer(bus.ctx, getBgmAudioPath(track), {
      signal: controller.signal,
      fetchAudio,
      isStale,
    }).then((buffer) => {
      if (this.pendingAbortController === controller) {
        this.pendingAbortController = null;
        this.pendingFetchTrack = null;
      }
      if (!buffer || isStale()) return;
      const latestBus = this.getState().webAudioBus;
      if (!latestBus || latestBus.ctx !== bus.ctx || latestBus.ctx.state === 'closed') return;
      this.currentBuffer = buffer;
      this.currentBufferTrack = track;
      if (this.desiredTrack === track && latestBus.ctx.state === 'running') {
        this.startWebAudioSource(track, buffer, latestBus);
      }
    });
  }

  private startWebAudioSource(
    track: ExtendedBgmTrackId,
    buffer: AudioBufferLike,
    bus: WebAudioBusContext,
  ): void {
    this.stopWebAudioSource();
    const duration = getAudioBufferDurationSec(buffer);
    const savedOffset = this.resumeOffsetTrack === track ? this.resumeOffsetSec : 0;
    const startOffset =
      duration > 0 && Number.isFinite(savedOffset) && savedOffset >= 0 ? savedOffset % duration : 0;
    let source: AudioBufferSourceNodeLike | null = null;
    try {
      source = bus.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(bus.bgmGain);
      this.syncVolume();
      source.start(0, startOffset);
      this.activeSource = source;
      this.activeSourceTrack = track;
      this.sourceStartedAtCtxTime = bus.ctx.currentTime;
      this.resumeOffsetSec = startOffset;
      this.resumeOffsetTrack = track;
    } catch {
      stopAndDisconnectBufferSource(source);
    }
  }

  private stopWebAudioSource(): void {
    if (!this.activeSource) return;
    stopAndDisconnectBufferSource(this.activeSource);
    this.activeSource = null;
    this.activeSourceTrack = null;
  }

  private abortPendingFetch(): void {
    this.pendingAbortController?.abort();
    this.pendingAbortController = null;
    this.pendingFetchTrack = null;
  }

  private computeEffectiveVolume(): number {
    const { muted, musicMuted, bgmVolume, volume } = this.getState();
    if (muted || musicMuted) return 0;
    return clamp(bgmVolume * volume * (this.duckCount > 0 ? BGM_DUCK_FACTOR : 1), 0, 1);
  }
}
