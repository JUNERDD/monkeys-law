import { clamp } from '@monkeys-law/shared';
import { resolveAssetUrl } from '../render/assetUrl.js';
import { getBgmAudioPath } from './audioLoreCatalog.js';
import type { ExtendedBgmTrackId } from './audioLoreCatalog.js';
import {
  playMediaAudioWithFallback,
  releaseMediaAudioElement,
  resetMediaAudioCursor,
} from './types.js';
import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  FetchAudioFn,
  GainNodeLike,
  MediaAudioElementLike,
  MediaAudioFactory,
  WebAudioBusContext,
} from './types.js';

export interface DecodeAudioBufferOptions {
  readonly signal?: AbortSignal;
  readonly fetchAudio?: FetchAudioFn;
  readonly isStale?: () => boolean;
}

export interface ActiveBufferVoiceHandle {
  readonly source: AudioBufferSourceNodeLike;
  readonly clipGain: GainNodeLike | null;
  readonly releaseDuck: () => void;
}

export interface OneShotBufferVoiceOptions {
  readonly buffer: AudioBufferLike;
  readonly volMultiplier: number;
  readonly baseFallbackMs: number;
  readonly bus: WebAudioBusContext;
  readonly acquireDuckLease: (fallbackMs: number, onRelease: () => void) => () => void;
  readonly onEndedCleanup: (handle: ActiveBufferVoiceHandle) => void;
}

/** Capability gate for pure Web Audio `AudioBuffer` BGM/Voice playback. */
export function supportsWebAudioBufferPlayback(
  ctx: AudioContextLike | null,
): ctx is AudioContextLike & { decodeAudioData(audioData: ArrayBuffer): Promise<AudioBufferLike> } {
  return ctx !== null && typeof ctx.decodeAudioData === 'function';
}

export function getAudioBufferDurationSec(buffer: AudioBufferLike): number {
  if (
    typeof buffer.duration === 'number' &&
    Number.isFinite(buffer.duration) &&
    buffer.duration >= 0
  ) {
    return buffer.duration;
  }
  return buffer.sampleRate > 0 ? buffer.length / buffer.sampleRate : 0;
}

export function computeDynamicDuckFallbackMs(buffer: AudioBufferLike, fallbackMs: number): number {
  const durationSec = getAudioBufferDurationSec(buffer);
  return Math.max(fallbackMs, Math.ceil(durationSec * 1000) + 250);
}

export function computeLoopResumeOffset(
  currentTimeSec: number,
  startedAtSec: number,
  startOffsetSec: number,
  buffer: AudioBufferLike,
): number {
  const duration = getAudioBufferDurationSec(buffer);
  if (duration <= 0) return 0;
  return (Math.max(0, currentTimeSec - startedAtSec) + startOffsetSec) % duration;
}

export function disconnectAudioNode(node: { disconnect?(): void } | null | undefined): void {
  if (!node) return;
  try {
    node.disconnect?.();
  } catch {
    // Ignore already-disconnected node errors
  }
}

/**
 * Safely halts and disconnects an `AudioBufferSourceNode` (and optional per-clip gain node).
 * Always clears `source.onended = null` BEFORE invoking `source.stop()` so stopping an older
 * source never fires a stale `onended` callback that could release a newer voice's ducking lease.
 */
export function stopAndDisconnectBufferSource(
  source: AudioBufferSourceNodeLike | null,
  clipGain?: GainNodeLike | null,
): void {
  if (source) {
    source.onended = null;
    try {
      source.stop();
    } catch {
      // Ignore InvalidStateError if source has already ended or was never started
    }
    disconnectAudioNode(source);
  }
  disconnectAudioNode(clipGain);
}

export function releaseBufferVoiceHandle(handle: ActiveBufferVoiceHandle | null): void {
  if (!handle) return;
  stopAndDisconnectBufferSource(handle.source, handle.clipGain);
  handle.releaseDuck();
}

/**
 * Starts a one-shot `AudioBufferSourceNode` routed through the sibling `voiceGain` bus and
 * acquires its dynamic-duration BGM ducking lease at `source.start()` time.
 */
export function startOneShotBufferVoice(
  options: OneShotBufferVoiceOptions,
): ActiveBufferVoiceHandle | null {
  const { buffer, volMultiplier, baseFallbackMs, bus, acquireDuckLease, onEndedCleanup } = options;
  let source: AudioBufferSourceNodeLike | null = null;
  let clipGain: GainNodeLike | null = null;
  let releaseDuck: (() => void) | null = null;
  let handle: ActiveBufferVoiceHandle | null = null;
  try {
    source = bus.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    const scaledVol = clamp(volMultiplier, 0, 1);
    if (scaledVol < 1) {
      clipGain = bus.ctx.createGain();
      clipGain.gain.value = scaledVol;
      source.connect(clipGain);
      clipGain.connect(bus.voiceGain);
    } else {
      source.connect(bus.voiceGain);
    }
    const fallbackMs = computeDynamicDuckFallbackMs(buffer, baseFallbackMs);
    releaseDuck = acquireDuckLease(fallbackMs, () => {
      if (handle) onEndedCleanup(handle);
      if (source) {
        source.onended = null;
        disconnectAudioNode(source);
      }
      disconnectAudioNode(clipGain);
    });
    handle = { source, clipGain, releaseDuck };
    source.onended = releaseDuck;
    source.start(0);
    return handle;
  } catch {
    stopAndDisconnectBufferSource(source, clipGain);
    releaseDuck?.();
    return null;
  }
}

/**
 * Fetches an audio asset via `resolveAssetUrl()` and decodes it via `ctx.decodeAudioData()`,
 * re-checking abort/stale guards after BOTH `fetch()`/`arrayBuffer()` and `decodeAudioData()`.
 */
export async function fetchAndDecodeAudioBuffer(
  ctx: AudioContextLike,
  path: string,
  options: DecodeAudioBufferOptions = {},
): Promise<AudioBufferLike | null> {
  const { signal, fetchAudio, isStale } = options;
  if (signal?.aborted || isStale?.() || !supportsWebAudioBufferPlayback(ctx)) return null;
  const isClosed = (): boolean => ctx.state === 'closed';
  if (isClosed()) return null;

  const fetchFn: FetchAudioFn | null =
    fetchAudio ??
    (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  if (!fetchFn) return null;

  try {
    const url = resolveAssetUrl(path);
    const response = await fetchFn(url, signal ? { signal } : undefined);
    if (signal?.aborted || isStale?.() || !response.ok) return null;

    const arrayBuffer = await response.arrayBuffer();
    if (signal?.aborted || isStale?.() || isClosed()) return null;

    const decoded = await ctx.decodeAudioData(arrayBuffer);
    if (signal?.aborted || isStale?.() || isClosed()) return null;
    return decoded;
  } catch {
    return null;
  }
}

/** Bounded LRU cache for decoded `AudioBuffer` callouts so resident PCM stays within budget. */
export class LruAudioBufferCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, AudioBufferLike>();

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  get size(): number {
    return this.entries.size;
  }
  has(key: string): boolean {
    return this.entries.has(key);
  }
  keys(): string[] {
    return Array.from(this.entries.keys());
  }

  get(key: string): AudioBufferLike | undefined {
    const existing = this.entries.get(key);
    if (existing === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing;
  }

  set(key: string, buffer: AudioBufferLike): void {
    if (this.entries.has(key)) this.entries.delete(key);
    this.entries.set(key, buffer);
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  deleteByPredicate(predicate: (key: string) => boolean): void {
    for (const key of this.entries.keys()) {
      if (predicate(key)) this.entries.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

export function ensureMediaBgmElement(
  tracks: Map<ExtendedBgmTrackId, MediaAudioElementLike>,
  track: ExtendedBgmTrackId,
  createMediaAudio: MediaAudioFactory,
): MediaAudioElementLike | null {
  const existing = tracks.get(track);
  if (existing) return existing;
  const created = createMediaAudio(getBgmAudioPath(track));
  if (!created) return null;
  created.loop = true;
  tracks.set(track, created);
  return created;
}

export function syncMediaBgmTrack(
  tracks: Map<ExtendedBgmTrackId, MediaAudioElementLike>,
  target: ExtendedBgmTrackId,
  volume: number,
  createMediaAudio: MediaAudioFactory,
): boolean {
  const targetEl = ensureMediaBgmElement(tracks, target, createMediaAudio);
  if (!targetEl) return false;
  for (const [id, el] of tracks.entries()) {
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
  targetEl.volume = volume;
  if (targetEl.paused) {
    try {
      if ('preload' in targetEl) targetEl.preload = 'auto';
      const p = targetEl.play();
      if (p && typeof (p as Promise<void>).catch === 'function')
        void (p as Promise<void>).catch(() => {});
    } catch {
      // Ignore headless audio errors
    }
  }
  return true;
}

export function stopMediaBgmTracks(
  tracks: Iterable<MediaAudioElementLike>,
  resetCursor: boolean,
): void {
  for (const el of tracks) {
    try {
      el.pause();
      if (resetCursor) el.currentTime = 0;
    } catch {
      // Ignore media pause failures in headless mocks
    }
  }
}

export function startMediaVoiceElement(
  audio: MediaAudioElementLike,
  volume: number,
  releaseDuck: () => void,
): boolean {
  audio.volume = clamp(volume, 0, 1);
  resetMediaAudioCursor(audio);
  audio.onended = releaseDuck;
  audio.onerror = releaseDuck;
  return playMediaAudioWithFallback(audio, releaseDuck);
}

export function getOrCreateMediaVoiceElement(
  pool: Map<string, MediaAudioElementLike>,
  key: string,
  src: string,
  createMediaAudio: MediaAudioFactory,
  maxEntries?: number,
  protectedEl?: MediaAudioElementLike | null,
): MediaAudioElementLike | null {
  const existing = pool.get(key);
  if (existing) {
    if (maxEntries !== undefined) {
      pool.delete(key);
      pool.set(key, existing);
    }
    return existing;
  }
  const created = createMediaAudio(src);
  if (!created) return null;
  created.loop = false;
  pool.set(key, created);
  if (maxEntries !== undefined) {
    for (const [k, el] of pool) {
      if (pool.size <= maxEntries) break;
      if (k === key || el === protectedEl) continue;
      pool.delete(k);
      releaseMediaAudioElement(el);
    }
  }
  return created;
}
