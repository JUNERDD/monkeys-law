import { SFX_IDS } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOLEY_BANK_PATH, FOLEY_SLICES } from '../audio/foleyCatalog.js';
import { BgmPlayer } from '../audio/bgmPlayer.js';
import { MobileAudioLifecycle, configureAmbientAudioSession } from '../audio/mobileAudioUnlock.js';
import { SfxEngine } from '../audio/sfxEngine.js';
import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioContextLike,
  AudioContextStateLike,
  AudioNodeLike,
  AudioParamLike,
  FetchAudioFn,
  GainNodeLike,
} from '../audio/sfxEngine.js';
import { MAX_CALLOUT_BUFFER_CACHE, VoicePlayer } from '../audio/voicePlayer.js';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
}

interface TrackedGainNode extends GainNodeLike {
  readonly connectedTo: AudioNodeLike[];
  readonly disconnect: ReturnType<typeof vi.fn<() => void>>;
}

interface TrackedBufferSource extends AudioBufferSourceNodeLike {
  readonly connectedTo: AudioNodeLike[];
  readonly startCalls: Array<{ when?: number; offset?: number; duration?: number }>;
  readonly stopCalls: number[];
  readonly onendedAtStop: Array<(() => void) | null | undefined>;
  readonly disconnect: ReturnType<typeof vi.fn<() => void>>;
}

interface MockWebAudioEnv {
  readonly ctx: AudioContextLike;
  readonly destination: AudioNodeLike;
  readonly gains: TrackedGainNode[];
  readonly sources: TrackedBufferSource[];
  readonly oscillators: Array<{ connectedTo: AudioNodeLike[] }>;
  readonly resume: ReturnType<typeof vi.fn>;
  readonly suspend: ReturnType<typeof vi.fn>;
  readonly close: ReturnType<typeof vi.fn>;
  readonly decodeAudioData: ReturnType<typeof vi.fn>;
  setState(next: AudioContextStateLike, emitEvent?: boolean): void;
  setCurrentTime(sec: number): void;
}

function createMockAudioBuffer(durationSec: number, sampleRate = 48_000): AudioBufferLike {
  const length = Math.max(1, Math.round(durationSec * sampleRate));
  const data = new Float32Array(Math.min(length, 16));
  return {
    length,
    sampleRate,
    duration: durationSec,
    numberOfChannels: 1,
    getChannelData: () => data,
  };
}

function createWebAudioMockContext(opts?: {
  initialState?: AudioContextStateLike;
  resumeTransitionsToRunning?: boolean;
  decodeImpl?: (data: ArrayBuffer) => Promise<AudioBufferLike>;
  fireOnEndedIfSetOnStop?: boolean;
}): MockWebAudioEnv {
  let state: AudioContextStateLike = opts?.initialState ?? 'running';
  let currentTime = 10;
  const destination: AudioNodeLike = { connect: vi.fn() };
  const gains: TrackedGainNode[] = [];
  const sources: TrackedBufferSource[] = [];
  const oscillators: Array<{ connectedTo: AudioNodeLike[] }> = [];

  const makeParam = (): AudioParamLike => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  const resume = vi.fn(async () => {
    if (opts?.resumeTransitionsToRunning !== false) {
      state = 'running';
    }
  });
  const suspend = vi.fn(async () => {
    state = 'suspended';
  });
  const close = vi.fn(async () => {
    state = 'closed';
  });
  const decodeAudioData = vi.fn(
    opts?.decodeImpl ?? (async (_ab: ArrayBuffer) => createMockAudioBuffer(30)),
  );

  const ctx: AudioContextLike = {
    get currentTime() {
      return currentTime;
    },
    sampleRate: 48_000,
    get state() {
      return state;
    },
    destination,
    onstatechange: null,
    resume,
    suspend,
    close,
    decodeAudioData,
    createOscillator: () => {
      const rec = { connectedTo: [] as AudioNodeLike[] };
      oscillators.push(rec);
      return {
        type: 'sine',
        frequency: makeParam(),
        connect: vi.fn((dest: AudioNodeLike) => {
          rec.connectedTo.push(dest);
        }),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
    },
    createGain: () => {
      const connectedTo: AudioNodeLike[] = [];
      const disconnect = vi.fn<() => void>();
      const node: TrackedGainNode = {
        gain: makeParam(),
        connectedTo,
        connect: vi.fn((dest: AudioNodeLike) => {
          connectedTo.push(dest);
        }),
        disconnect,
      };
      gains.push(node);
      return node;
    },
    createBiquadFilter: () => ({
      type: 'bandpass',
      frequency: makeParam(),
      Q: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createBuffer: (_c, length, sampleRate) => ({
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const connectedTo: AudioNodeLike[] = [];
      const startCalls: Array<{ when?: number; offset?: number; duration?: number }> = [];
      const stopCalls: number[] = [];
      const onendedAtStop: Array<(() => void) | null | undefined> = [];
      const disconnect = vi.fn<() => void>();
      const node: TrackedBufferSource = {
        buffer: null,
        playbackRate: makeParam(),
        loop: false,
        onended: null,
        connectedTo,
        startCalls,
        stopCalls,
        onendedAtStop,
        connect: vi.fn((dest: AudioNodeLike) => {
          connectedTo.push(dest);
        }),
        disconnect,
        start: vi.fn((when?: number, offset?: number, duration?: number) => {
          startCalls.push({ when, offset, duration });
        }),
        stop: vi.fn((when?: number) => {
          stopCalls.push(when ?? 0);
          onendedAtStop.push(node.onended);
          // Simulate WebKit firing onended synchronously on stop() if handler wasn't cleared first
          if (opts?.fireOnEndedIfSetOnStop) {
            node.onended?.();
          }
        }),
      };
      sources.push(node);
      return node;
    },
  };

  return {
    ctx,
    destination,
    gains,
    sources,
    oscillators,
    resume,
    suspend,
    close,
    decodeAudioData,
    setState(next: AudioContextStateLike, emitEvent = true) {
      state = next;
      if (emitEvent) {
        ctx.onstatechange?.();
      }
    },
    setCurrentTime(sec: number) {
      currentTime = sec;
    },
  };
}

class MockEventBusTarget {
  readonly listeners = new Map<
    string,
    Array<{ fn: () => void; options?: AddEventListenerOptions | EventListenerOptions | boolean }>
  >();
  hidden = false;

  addEventListener = vi.fn(
    (type: string, fn: () => void, options?: AddEventListenerOptions | boolean) => {
      const list = this.listeners.get(type) ?? [];
      list.push({ fn, options });
      this.listeners.set(type, list);
    },
  );

  removeEventListener = vi.fn(
    (type: string, fn: () => void, _options?: EventListenerOptions | boolean) => {
      const list = this.listeners.get(type);
      if (!list) return;
      const next = list.filter((entry) => entry.fn !== fn);
      if (next.length === 0) this.listeners.delete(type);
      else this.listeners.set(type, next);
    },
  );

  dispatch(type: string): void {
    const list = [...(this.listeners.get(type) ?? [])];
    for (const entry of list) {
      entry.fn();
    }
  }

  listenerCount(type?: string): number {
    if (type !== undefined) return this.listeners.get(type)?.length ?? 0;
    let total = 0;
    for (const list of this.listeners.values()) total += list.length;
    return total;
  }
}

function makeOkResponse(tagByte = 1): Response {
  const bytes = new Uint8Array([tagByte]);
  return {
    ok: true,
    arrayBuffer: async () => bytes.buffer.slice(0),
  } as unknown as Response;
}

describe('Pure Web Audio Sibling-Bus Pipeline, PCM Budget, Race Safety & Mobile Unlock', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('plays a cold gesture immediately, warms one bank and never replays that gesture after decode', async () => {
    const audio = createWebAudioMockContext();
    const decoded = createDeferred<AudioBufferLike>();
    audio.decodeAudioData.mockImplementation(() => decoded.promise);
    let now = 1000;
    const fetchAudio: FetchAudioFn = vi.fn(async () => makeOkResponse());
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      initialMusicMuted: true,
      nowMs: () => now,
      rng: () => 0.5,
    });
    engine.unlock();
    engine.unlock();
    const options = { focus: 'self', vol: 0.8 } as const;
    expect(engine.play('hit_light', options)).toBe(true);
    expect(audio.oscillators[0]?.connectedTo).toHaveLength(1);
    const coldSources = audio.sources.length;
    const buffer = createMockAudioBuffer(3.5);
    decoded.resolve(buffer);
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(coldSources);
    expect(
      vi.mocked(fetchAudio).mock.calls.filter(([url]) => url === FOLEY_BANK_PATH),
    ).toHaveLength(1);

    now += 200;
    expect(engine.play('hit_light', options)).toBe(true);
    const sampled = audio.sources.at(-1)!;
    expect(sampled.buffer).toBe(buffer);
    expect(sampled.startCalls).toEqual([{ when: audio.ctx.currentTime, ...FOLEY_SLICES.light1 }]);
    expect(sampled.playbackRate?.setValueAtTime).toHaveBeenCalledWith(1, audio.ctx.currentTime);
    const clipGain = audio.gains.at(-1)!;
    expect(sampled.connectedTo).toEqual([clipGain]);
    expect(clipGain.connectedTo).toEqual([audio.gains[0]]);
    expect(engine.getActiveVoiceCount()).toBe(1);
    sampled.onended?.();
    expect(sampled.disconnect).toHaveBeenCalledOnce();
    expect(clipGain.disconnect).toHaveBeenCalledOnce();
    expect(engine.getActiveVoiceCount()).toBe(0);
    now += 200;
    engine.play('hit_light', options);
    expect(audio.sources.at(-1)!.startCalls[0]?.offset).toBe(FOLEY_SLICES.light2.offset);
    engine.setMuted(true);
    expect(engine.play('danger_warning')).toBe(false);
    expect(audio.gains[0]!.gain.value).toBe(0);
    engine.dispose();
  });

  it('fades a short local charge at release and keeps opponent swings independent', async () => {
    const audio = createWebAudioMockContext();
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio: async () => makeOkResponse(),
      initialMusicMuted: true,
    });
    engine.unlock();
    await flushMicrotasks();
    engine.play('smash_charge', { focus: 'self' });
    const windup = audio.sources.at(-1)!;
    audio.setCurrentTime(10.05);
    engine.play('smash_release', { focus: 'other' });
    expect(windup.stopCalls).toHaveLength(0);
    engine.play('smash_release', { focus: 'self' });
    expect(windup.stopCalls).toEqual([10.05 + 0.012]);
    expect(windup.startCalls[0]?.offset).toBe(FOLEY_SLICES.windup.offset);
    engine.dispose();
  });

  it('groups a volley into one thunder roll while electric skills and warnings remain audible', async () => {
    const audio = createWebAudioMockContext();
    let now = 0;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      initialMusicMuted: true,
      fetchAudio: async () => makeOkResponse(),
      nowMs: () => now,
      rng: () => 0.5,
    });
    engine.unlock();
    await flushMicrotasks();
    const point = { x: 80, y: 220 };
    expect(engine.play('zap', point)).toBe(true);
    expect(engine.play('thunder_strike', point)).toBe(true);
    for (const nextColumnMs of [33, 100, 233, 333]) {
      now = nextColumnMs;
      expect(engine.play('thunder_strike', point)).toBe(false);
    }
    expect(engine.play('zap', { ...point, focus: 'self' })).toBe(true);
    expect(engine.play('danger_warning')).toBe(true);
    now = 1150;
    expect(engine.play('thunder_strike', point)).toBe(true);
    expect(audio.sources.map((s) => s.startCalls[0]?.offset)).toEqual([
      FOLEY_SLICES.arc.offset,
      FOLEY_SLICES.thunder.offset,
      FOLEY_SLICES.arc.offset,
      FOLEY_SLICES.warning.offset,
      FOLEY_SLICES.thunderAlt.offset,
    ]);
    engine.dispose();
  });

  it('gives a cold thunder strike a sustained, budgeted noise tail', () => {
    const audio = createWebAudioMockContext();
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      initialMusicMuted: true,
    });
    expect(engine.play('thunder_strike', { x: 80, y: 220 })).toBe(true);
    const roll = audio.sources.find((s) => s.loop);
    expect(roll?.startCalls[0]?.when).toBe(audio.ctx.currentTime);
    expect(roll?.stopCalls[0]).toBeGreaterThan(audio.ctx.currentTime + 1);
    expect(engine.getActiveVoiceCount()).toBe(2);
    for (const source of audio.sources) source.onended?.();
    expect(engine.getActiveVoiceCount()).toBe(0);
    engine.dispose();
  });

  it('postpones loading the Foley bank until a silent session becomes audible', async () => {
    const audio = createWebAudioMockContext();
    const fetchAudio = vi.fn<FetchAudioFn>(async () => makeOkResponse());
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      initialVolume: 0,
      initialMuted: true,
      initialMusicMuted: true,
    });
    engine.unlock();
    engine.setMuted(false);
    expect(fetchAudio).not.toHaveBeenCalled();
    engine.setVolume(0.5);
    await flushMicrotasks();
    expect(fetchAudio.mock.calls.map(([url]) => url)).toEqual([FOLEY_BANK_PATH]);
    engine.play('zap');
    expect(audio.sources.at(-1)?.startCalls[0]?.offset).toBe(FOLEY_SLICES.arc.offset);
    engine.dispose();
  });

  it('keeps an unavailable bank on synthesis and aborts an outstanding retry on dispose', async () => {
    const audio = createWebAudioMockContext();
    const retry = createDeferred<Response>();
    const fetchAudio = vi
      .fn<FetchAudioFn>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(() => retry.promise);
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      initialMusicMuted: true,
    });
    engine.unlock();
    await flushMicrotasks();
    expect(engine.play('danger_warning')).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
    engine.unlock();
    const signal = fetchAudio.mock.calls[1]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    engine.dispose();
    expect(signal?.aborted).toBe(true);
    retry.resolve(makeOkResponse());
    await flushMicrotasks();
    expect(audio.decodeAudioData).not.toHaveBeenCalled();
    expect(audio.sources).toHaveLength(0);
  });

  it('keeps local contact and danger audible after a same-tick crowd fills its voice budget', async () => {
    const audio = createWebAudioMockContext();
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio: async () => makeOkResponse(),
      nowMs: () => 500,
      rng: () => 0.5,
    });
    engine.unlock();
    await flushMicrotasks();
    const other = { focus: 'other' } as const;
    expect(engine.play('hit_light', other)).toBe(true);
    const crowdClip = audio.gains.at(-1)!;
    const worldBus = crowdClip.connectedTo[0] as TrackedGainNode;
    expect(worldBus.connectedTo).toEqual([audio.gains[0]]);
    const crowdGain = crowdClip.gain.value;
    expect(engine.play('hit_light', other)).toBe(false);
    for (const id of SFX_IDS) {
      if (id !== 'whoosh') engine.play(id, other);
    }
    expect(engine.play('whoosh', other)).toBe(false);
    expect(engine.play('hit_light', { focus: 'self' })).toBe(true);
    expect(audio.gains.at(-1)!.gain.value).toBeGreaterThan(crowdGain);
    expect(audio.gains.at(-1)!.connectedTo).toEqual([audio.gains[0]]);
    expect(engine.play('ultimate_burst', { focus: 'self' })).toBe(true);
    expect(engine.play('danger_warning')).toBe(true);
    expect(audio.sources.at(-1)!.startCalls[0]?.offset).toBe(FOLEY_SLICES.warning.offset);
    expect(worldBus.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0.38,
      audio.ctx.currentTime + 0.008,
    );
    expect(worldBus.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      1,
      audio.ctx.currentTime + 0.3,
    );
    expect(engine.getActiveVoiceCount()).toBeLessThanOrEqual(24);
    engine.dispose();
  });

  it('routes sfxGain, bgmGain, and voiceGain as sibling buses directly to ctx.destination with zero 0.55 double-attenuation', async () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://cdn.monkeys-law.test/');
    const audio = createWebAudioMockContext({
      decodeImpl: async (ab) => {
        const tag = new Uint8Array(ab)[0] ?? 1;
        return createMockAudioBuffer(tag === 1 ? 30 : 2.2);
      },
    });
    const fetchCalls: Array<{ url: string; signal?: AbortSignal }> = [];
    const fetchAudio: FetchAudioFn = vi.fn(async (url, init) => {
      fetchCalls.push({ url, signal: init?.signal });
      return makeOkResponse(url.includes('/bgm/') ? 1 : 2);
    });
    const createMediaAudio = vi.fn(() => null);

    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio,
      fetchAudio,
      initialVolume: 0.8,
      initialBgmVolume: 0.5,
      nowMs: () => 5000,
      rng: () => 0.5,
    });

    engine.setBgmTrack('lobby');
    expect(engine.unlock()).toBe(true);
    await flushMicrotasks();

    // Three sibling GainNodes created upfront: [sfxGain, bgmGain, voiceGain]
    const [sfxGain, bgmGain, voiceGain] = audio.gains;
    expect(sfxGain?.connectedTo).toEqual([audio.destination]);
    expect(bgmGain?.connectedTo).toEqual([audio.destination]);
    expect(voiceGain?.connectedTo).toEqual([audio.destination]);

    // Exact gain scaling without 0.55 double-attenuation on bgmGain / voiceGain
    expect(sfxGain?.gain.value).toBeCloseTo(0.8 * 0.55, 6);
    expect(bgmGain?.gain.value).toBeCloseTo(0.8 * 0.5, 6);
    expect(voiceGain?.gain.value).toBeCloseTo(0.8, 6);

    // BGM source connects to bgmGain (NOT sfxGain) and uses resolveAssetUrl + AbortSignal
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]?.connectedTo).toEqual([bgmGain]);
    expect(audio.sources[0]?.loop).toBe(true);
    expect(fetchCalls[0]?.url).toBe('https://cdn.monkeys-law.test/audio/bgm/bgm-lobby.mp3');
    expect(fetchCalls[0]?.signal).toBeInstanceOf(AbortSignal);
    expect(createMediaAudio).not.toHaveBeenCalled();

    // Callout with vol=0.7 routes through clipGain -> voiceGain; narration routes directly to voiceGain
    expect(engine.playAnnouncer('announce_ko', { vol: 0.7 })).toBe(true);
    await flushMicrotasks();
    const koSource = audio.sources[1]!;
    const koClipGain = audio.gains[3]!;
    expect(koClipGain.gain.value).toBeCloseTo(0.7, 6);
    expect(koSource.connectedTo).toEqual([koClipGain]);
    expect(koClipGain.connectedTo).toEqual([voiceGain]);
    expect(bgmGain?.gain.value).toBeCloseTo(0.8 * 0.5 * 0.28, 6);
    koSource.onended?.();
    expect(bgmGain?.gain.value).toBeCloseTo(0.8 * 0.5, 6);

    engine.playStoryNarration('ch1-intro', 'en');
    await flushMicrotasks();
    const storySource = audio.sources[2]!;
    expect(storySource.connectedTo).toEqual([voiceGain]);
    expect(fetchCalls.map((c) => c.url)).toEqual([
      'https://cdn.monkeys-law.test/audio/bgm/bgm-lobby.mp3',
      `https://cdn.monkeys-law.test${FOLEY_BANK_PATH}`,
      'https://cdn.monkeys-law.test/audio/announcer/ko.mp3',
      'https://cdn.monkeys-law.test/audio/story/ch1-intro.mp3',
    ]);

    // Live setVolume() scales all three sibling buses cleanly
    engine.setVolume(0.5);
    expect(sfxGain?.gain.value).toBeCloseTo(0.5 * 0.55, 6);
    expect(voiceGain?.gain.value).toBeCloseTo(0.5, 6);
    expect(bgmGain?.gain.value).toBeCloseTo(0.5 * 0.5 * 0.28, 6);

    engine.dispose();
  });

  it('enforces single-BGM preload/switch eviction, LRU-6 callout cache, and single-active narration release', async () => {
    const audio = createWebAudioMockContext();
    const fetchUrls: string[] = [];
    const fetchSignals: AbortSignal[] = [];
    const fetchAudio: FetchAudioFn = vi.fn(async (url, init) => {
      fetchUrls.push(url);
      if (init?.signal) fetchSignals.push(init.signal);
      return makeOkResponse();
    });

    // 1. Direct BgmPlayer + VoicePlayer cache & eviction verification
    const bus = {
      ctx: audio.ctx,
      bgmGain: audio.ctx.createGain(),
      voiceGain: audio.ctx.createGain(),
    };
    let now = 1000;
    const bgm = new BgmPlayer(
      () => null,
      () => ({
        volume: 0.8,
        bgmVolume: 0.5,
        muted: false,
        musicMuted: false,
        unlocked: true,
        backgroundPaused: false,
        webAudioBus: bus,
        fetchAudio,
      }),
    );
    const voice = new VoicePlayer(
      () => null,
      () => now,
      bgm,
      () => ({
        volume: 0.8,
        muted: false,
        locale: 'en',
        unlocked: true,
        backgroundPaused: false,
        webAudioBus: bus,
        fetchAudio,
      }),
    );

    // preload() fetches ONLY 1 primary track (lobby), NEVER battle or others
    bgm.preload();
    await flushMicrotasks();
    expect(fetchUrls).toEqual(['/audio/bgm/bgm-lobby.mp3']);
    expect(bgm.getCachedBufferTrack()).toBe('lobby');

    // Switching to battle releases previous buffer reference BEFORE decodeAudioData for battle runs
    let cachedTrackDuringBattleDecode: string | null = 'unset';
    audio.decodeAudioData.mockImplementationOnce(async () => {
      cachedTrackDuringBattleDecode = bgm.getCachedBufferTrack();
      return createMockAudioBuffer(36);
    });
    bgm.setTrack('battle');
    await flushMicrotasks();
    expect(cachedTrackDuringBattleDecode).toBeNull();
    expect(bgm.getCachedBufferTrack()).toBe('battle');

    // LRU-6 callout cache: load 6 callouts -> refresh #1 -> load #7 -> evicts #2
    const sixIds = [
      'announce_ready',
      'announce_fight',
      'announce_ko',
      'announce_wave_start',
      'announce_chapter_clear',
      'announce_boss_warning',
    ] as const;
    for (const id of sixIds) {
      expect(voice.playAnnouncer(id)).toBe(true);
      await flushMicrotasks();
      now += 250;
    }
    expect(voice.getCachedCalloutKeys()).toHaveLength(MAX_CALLOUT_BUFFER_CACHE);
    const fetchesBeforeReplay = fetchUrls.length;

    // Replaying announce_ready hits LRU cache (0 network fetches) and marks it MRU
    expect(voice.playAnnouncer('announce_ready')).toBe(true);
    expect(fetchUrls.length).toBe(fetchesBeforeReplay);
    now += 250;

    // Loading 7th callout evicts LRU (announce_fight) while keeping announce_ready
    expect(voice.playAnnouncer('announce_victory')).toBe(true);
    await flushMicrotasks();
    expect(voice.getCachedCalloutKeys()).toHaveLength(6);
    expect(voice.getCachedCalloutKeys()).toContain('en:announce_ready');
    expect(voice.getCachedCalloutKeys()).not.toContain('en:announce_fight');
    expect(voice.getCachedCalloutKeys()).toContain('en:announce_victory');

    // Replaying evicted announce_fight triggers a fresh fetch (proving buffer was released)
    const fetchesBeforeEvictedReplay = fetchUrls.length;
    now += 250;
    expect(voice.playAnnouncer('announce_fight')).toBe(true);
    await flushMicrotasks();
    expect(fetchUrls.length).toBe(fetchesBeforeEvictedReplay + 1);

    // Story narration holds at most 1 active AudioBuffer and releases immediately on end / stop
    expect(voice.hasActiveStoryBuffer()).toBe(false);
    voice.playStoryNarration('ch1-intro', 'en');
    await flushMicrotasks();
    expect(voice.hasActiveStoryBuffer()).toBe(true);
    const ch1Source = audio.sources[audio.sources.length - 1]!;
    ch1Source.onended?.();
    expect(voice.hasActiveStoryBuffer()).toBe(false);

    // Starting ch2-intro then calling stopStoryNarration() releases buffer immediately
    voice.playStoryNarration('ch2-intro', 'en');
    await flushMicrotasks();
    expect(voice.hasActiveStoryBuffer()).toBe(true);
    voice.stopStoryNarration();
    expect(voice.hasActiveStoryBuffer()).toBe(false);

    voice.dispose();
    bgm.dispose();
  });

  it('cancels stale bgmGen, storyGen, localeGen, and callout decode resolves after both fetch and decodeAudioData', async () => {
    const fetchDeferreds = new Map<string, Deferred<Response>>();
    const decodeDeferreds: Array<Deferred<AudioBufferLike>> = [];
    const signalsByUrl = new Map<string, AbortSignal>();

    const audio = createWebAudioMockContext({
      decodeImpl: () => {
        const d = createDeferred<AudioBufferLike>();
        decodeDeferreds.push(d);
        return d.promise;
      },
    });
    const fetchAudio: FetchAudioFn = vi.fn((url, init) => {
      if (init?.signal) signalsByUrl.set(url, init.signal);
      const d = createDeferred<Response>();
      fetchDeferreds.set(url, d);
      return d.promise;
    });

    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      nowMs: () => now,
    });

    // 1. bgmGen post-decode cancellation: switch lobby -> battle while lobby decodeAudioData is in-flight
    engine.setBgmTrack('lobby');
    engine.unlock();
    fetchDeferreds.get('/audio/bgm/bgm-lobby.mp3')!.resolve(makeOkResponse(1));
    await flushMicrotasks();
    expect(decodeDeferreds).toHaveLength(1);
    const lobbyDecode = decodeDeferreds[0]!;

    // Switch to battle BEFORE lobby decode finishes -> lobby AbortSignal aborted & bgmGen bumped
    engine.setBgmTrack('battle');
    expect(signalsByUrl.get('/audio/bgm/bgm-lobby.mp3')?.aborted).toBe(true);
    fetchDeferreds.get('/audio/bgm/bgm-battle.mp3')!.resolve(makeOkResponse(2));
    await flushMicrotasks();
    expect(decodeDeferreds).toHaveLength(2);
    const battleDecode = decodeDeferreds[1]!;

    // Resolve stale lobby decode FIRST -> must NOT spawn any AudioBufferSourceNode
    lobbyDecode.resolve(createMockAudioBuffer(30));
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(0);

    // Resolve current battle decode -> spawns exactly 1 battle AudioBufferSourceNode
    const battleBuffer = createMockAudioBuffer(35);
    battleDecode.resolve(battleBuffer);
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]?.buffer).toBe(battleBuffer);

    // 2. storyGen post-decode cancellation: switch ch1 -> ch2 while ch1 decodeAudioData is pending
    engine.playStoryNarration('ch1-intro', 'en');
    fetchDeferreds.get('/audio/story/ch1-intro.mp3')!.resolve(makeOkResponse(3));
    await flushMicrotasks();
    const ch1Decode = decodeDeferreds[2]!;

    engine.playStoryNarration('ch2-intro', 'en');
    expect(signalsByUrl.get('/audio/story/ch1-intro.mp3')?.aborted).toBe(true);
    ch1Decode.resolve(createMockAudioBuffer(12));
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(1); // Still only battle BGM!
    expect(engine.isBgmDucked()).toBe(false);

    // Mute while ch2 fetch is still pending -> resolving ch2 fetch after mute starts ZERO audio
    engine.setMuted(true);
    fetchDeferreds.get('/audio/story/ch2-intro.mp3')!.resolve(makeOkResponse(4));
    await flushMicrotasks();
    expect(decodeDeferreds).toHaveLength(3); // Did not even call decodeAudioData on stale fetch!
    expect(audio.sources).toHaveLength(1);

    // 3. localeGen post-decode cancellation: switch EN -> zh-CN while EN callout decode is pending
    engine.setMuted(false);
    await flushMicrotasks();
    const sourcesAfterUnmute = audio.sources.length;
    expect(engine.playAnnouncer('announce_ko')).toBe(true);
    fetchDeferreds.get('/audio/announcer/ko.mp3')!.resolve(makeOkResponse(5));
    await flushMicrotasks();
    const enKoDecode = decodeDeferreds[3]!;

    engine.setLocale('zh-CN');
    expect(signalsByUrl.get('/audio/announcer/ko.mp3')?.aborted).toBe(true);
    enKoDecode.resolve(createMockAudioBuffer(1.2));
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(sourcesAfterUnmute);
    expect(engine.isBgmDucked()).toBe(false);

    // 4. Mute -> unmute race during pending callout decode: stale pre-mute callout MUST NOT play
    now += 300;
    expect(engine.playAnnouncer('announce_victory')).toBe(true);
    fetchDeferreds.get('/audio/announcer/zh/victory.mp3')!.resolve(makeOkResponse(6));
    await flushMicrotasks();
    const zhVictoryDecode = decodeDeferreds[4]!;
    engine.setMuted(true);
    engine.setMuted(false);
    await flushMicrotasks();
    const sourcesBeforeStaleResolve = audio.sources.length;
    zhVictoryDecode.resolve(createMockAudioBuffer(1.4));
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(sourcesBeforeStaleResolve);
    expect(engine.isBgmDucked()).toBe(false);

    engine.dispose();
  });

  it('acquires dynamic ducking lease at source.start() and clears source.onended = null BEFORE source.stop()', async () => {
    vi.useFakeTimers();
    const fetchDeferreds = new Map<string, Deferred<Response>>();
    const audio = createWebAudioMockContext({
      fireOnEndedIfSetOnStop: true,
      decodeImpl: async (ab) => {
        const tag = new Uint8Array(ab)[0] ?? 1;
        if (tag === 1) return createMockAudioBuffer(30); // BGM
        if (tag === 2) return createMockAudioBuffer(3.2); // Callout (3.2s > 1.6s default)
        return createMockAudioBuffer(15.14); // Narration (15.14s > 15s default)
      },
    });
    const fetchAudio: FetchAudioFn = vi.fn((url) => {
      const d = createDeferred<Response>();
      fetchDeferreds.set(url, d);
      return d.promise;
    });

    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      nowMs: () => now,
    });
    engine.setBgmTrack('battle');
    engine.unlock();
    fetchDeferreds.get('/audio/bgm/bgm-battle.mp3')!.resolve(makeOkResponse(1));
    await flushMicrotasks();

    // 1. Ducking MUST NOT start before fetch/decode resolves
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    expect(engine.isBgmDucked()).toBe(false);

    // Resolve fetch/decode -> source.start() acquires dynamic lease: Math.max(1600, ceil(3200)+250) = 3450ms
    fetchDeferreds.get('/audio/announcer/ready.mp3')!.resolve(makeOkResponse(2));
    await flushMicrotasks();
    expect(engine.isBgmDucked()).toBe(true);
    const firstReadySource = audio.sources[1]!;

    // Overlapping replay of same callout (cache hit!) stops old source with onended === null BEFORE stop()
    // so the new voice's ducking lease is preserved cleanly
    now += 300;
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    const secondReadySource = audio.sources[2]!;
    expect(firstReadySource.stopCalls).toHaveLength(1);
    expect(firstReadySource.onendedAtStop).toEqual([null]);
    expect(engine.isBgmDucked()).toBe(true);

    // Dynamic fallback timeout holds past 1600ms and releases at 3450ms
    vi.advanceTimersByTime(3400);
    expect(engine.isBgmDucked()).toBe(true);
    vi.advanceTimersByTime(60);
    expect(engine.isBgmDucked()).toBe(false);
    expect(secondReadySource.disconnect).toHaveBeenCalled();

    // 2. Story narration dynamic fallback timeout: Math.max(15000, ceil(15140)+250) = 15390ms
    engine.playStoryNarration('ch1-intro', 'en');
    expect(engine.isBgmDucked()).toBe(false);
    fetchDeferreds.get('/audio/story/ch1-intro.mp3')!.resolve(makeOkResponse(3));
    await flushMicrotasks();
    expect(engine.isBgmDucked()).toBe(true);

    vi.advanceTimersByTime(15_300);
    expect(engine.isBgmDucked()).toBe(true);
    vi.advanceTimersByTime(100);
    expect(engine.isBgmDucked()).toBe(false);

    engine.dispose();
  });

  it('records BGM loop offset on mute and visibility suspend and resumes seamlessly from exact offset', async () => {
    const winTarget = new MockEventBusTarget();
    const docTarget = new MockEventBusTarget();
    vi.stubGlobal('window', winTarget);
    vi.stubGlobal('document', docTarget);

    const audio = createWebAudioMockContext({
      decodeImpl: async () => createMockAudioBuffer(30),
    });
    const fetchAudio: FetchAudioFn = vi.fn(async () => makeOkResponse(1));

    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
    });

    // Starts at ctx.currentTime = 10 -> start(0, 0)
    engine.setBgmTrack('battle');
    engine.unlock();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]?.startCalls).toEqual([{ when: 0, offset: 0, duration: undefined }]);

    // Advance 12.5s (currentTime = 22.5) and toggle music mute -> pauses and stores offset 12.5
    audio.setCurrentTime(22.5);
    engine.setMusicMuted(true);
    expect(audio.sources[0]?.stopCalls).toHaveLength(1);

    // Unmute at currentTime = 40 -> resumes from offset 12.5 with ZERO extra fetch
    audio.setCurrentTime(40);
    engine.setMusicMuted(false);
    expect(vi.mocked(fetchAudio).mock.calls.map(([url]) => url)).toEqual([
      '/audio/bgm/bgm-battle.mp3',
      FOLEY_BANK_PATH,
    ]);
    expect(audio.sources).toHaveLength(2);
    expect(audio.sources[1]?.startCalls[0]?.offset).toBeCloseTo(12.5, 5);

    // Advance 25s (currentTime = 65 -> (25 + 12.5) % 30 = 7.5) and hide tab via visibilitychange
    audio.setCurrentTime(65);
    docTarget.hidden = true;
    docTarget.dispatch('visibilitychange');
    expect(audio.suspend).toHaveBeenCalledTimes(1);
    expect(audio.sources[1]?.stopCalls).toHaveLength(1);

    // Return to foreground -> resumes context and restarts BGM at wrapped loop offset 7.5
    audio.setCurrentTime(80);
    docTarget.hidden = false;
    docTarget.dispatch('visibilitychange');
    await flushMicrotasks();
    expect(audio.resume).toHaveBeenCalled();
    expect(audio.sources).toHaveLength(3);
    expect(audio.sources[2]?.startCalls[0]?.offset).toBeCloseTo(7.5, 5);

    engine.dispose();
  });

  it('re-arms iOS/WeChat unlock listeners on suspended/interrupted statechange without { once: true }, handles pagehide/pageshow, and guards navigator.audioSession', async () => {
    const winTarget = new MockEventBusTarget();
    const docTarget = new MockEventBusTarget();
    const mockAudioSession = { type: 'auto' };
    vi.stubGlobal('window', winTarget);
    vi.stubGlobal('document', docTarget);
    vi.stubGlobal('navigator', { audioSession: mockAudioSession });

    let allowResume = false;
    const audio = createWebAudioMockContext({
      initialState: 'suspended',
      resumeTransitionsToRunning: false,
      decodeImpl: async () => createMockAudioBuffer(28),
    });
    audio.resume.mockImplementation(async () => {
      if (allowResume) {
        audio.setState('running', false);
      }
    });
    const fetchAudio: FetchAudioFn = vi.fn(async () => makeOkResponse(1));

    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      nowMs: () => 2000,
    });

    engine.setBgmTrack('lobby');
    engine.unlock();
    await flushMicrotasks();

    // Safari ambient audioSession configured safely
    expect(mockAudioSession.type).toBe('ambient');

    // Global unlock listeners armed WITHOUT { once: true }
    expect(winTarget.listenerCount('pointerdown')).toBe(1);
    expect(winTarget.listenerCount('touchend')).toBe(1);
    expect(winTarget.listenerCount('keydown')).toBe(1);
    expect(docTarget.listenerCount('WeixinJSBridgeReady')).toBe(1);
    for (const call of winTarget.addEventListener.mock.calls) {
      const opts = call[2];
      if (typeof opts === 'object' && opts !== null) {
        expect(opts.once).not.toBe(true);
      }
    }

    // Gesture while resume cannot unlock yet -> listeners MUST remain armed!
    winTarget.dispatch('pointerdown');
    await flushMicrotasks();
    expect(winTarget.listenerCount('pointerdown')).toBe(1);
    expect(docTarget.listenerCount('WeixinJSBridgeReady')).toBe(1);

    // WeixinJSBridgeReady unlocks -> ctx becomes running -> unlock listeners detach & BGM starts
    allowResume = true;
    docTarget.dispatch('WeixinJSBridgeReady');
    await flushMicrotasks();
    expect(winTarget.listenerCount('pointerdown')).toBe(0);
    expect(winTarget.listenerCount('touchend')).toBe(0);
    expect(winTarget.listenerCount('keydown')).toBe(0);
    expect(docTarget.listenerCount('WeixinJSBridgeReady')).toBe(0);
    expect(audio.sources).toHaveLength(1);

    // iOS interruption ('interrupted' via ctx.onstatechange) -> re-arms ALL unlock listeners & saves offset
    audio.setCurrentTime(16);
    audio.setState('interrupted', true);
    expect(winTarget.listenerCount('pointerdown')).toBe(1);
    expect(winTarget.listenerCount('touchend')).toBe(1);
    expect(winTarget.listenerCount('keydown')).toBe(1);
    expect(docTarget.listenerCount('WeixinJSBridgeReady')).toBe(1);
    expect(audio.sources[0]?.stopCalls).toHaveLength(1);

    // User tap after iOS interruption recovers AudioContext & resumes BGM at saved offset (6s)
    audio.setCurrentTime(25);
    winTarget.dispatch('touchend');
    await flushMicrotasks();
    expect(winTarget.listenerCount('touchend')).toBe(0);
    expect(audio.sources).toHaveLength(2);
    expect(audio.sources[1]?.startCalls[0]?.offset).toBeCloseTo(6, 5);

    // pagehide suspends; pageshow skips resume if muted, and unmuting resumes cleanly
    winTarget.dispatch('pagehide');
    expect(audio.suspend).toHaveBeenCalledTimes(1);
    const resumesBeforeMutedPageshow = audio.resume.mock.calls.length;
    engine.setMuted(true);
    winTarget.dispatch('pageshow');
    await flushMicrotasks();
    expect(audio.resume).toHaveBeenCalledTimes(resumesBeforeMutedPageshow);
    engine.setMuted(false);
    await flushMicrotasks();
    expect(audio.resume).toHaveBeenCalledTimes(resumesBeforeMutedPageshow + 1);
    expect(audio.ctx.state).toBe('running');

    // Re-arm once more before dispose -> dispose() tears down every single listener & onstatechange
    audio.setState('suspended', true);
    expect(winTarget.listenerCount('pointerdown')).toBe(1);
    engine.dispose();
    expect(winTarget.listenerCount()).toBe(0);
    expect(docTarget.listenerCount()).toBe(0);
    expect(audio.ctx.onstatechange).toBeNull();

    // Direct navigator.audioSession edge cases: missing & throwing setter never throw
    expect(configureAmbientAudioSession({})).toBe(false);
    const throwingNav = {
      audioSession: Object.defineProperty({} as { type: string }, 'type', {
        set() {
          throw new Error('NotAllowedError: readonly audioSession');
        },
      }),
    };
    expect(() => configureAmbientAudioSession(throwingNav)).not.toThrow();
    expect(configureAmbientAudioSession(throwingNav)).toBe(false);
  });

  it('awaits asynchronous AudioContext.resume() for story narration and uncached/cached callouts, with stale cancellation and locked drop', async () => {
    const pendingResumes: Array<Deferred<void>> = [];
    const resolveAllResumes = () => {
      audio.setState('running', false);
      while (pendingResumes.length > 0) pendingResumes.shift()!.resolve();
    };
    const audio = createWebAudioMockContext({
      initialState: 'suspended',
      resumeTransitionsToRunning: false,
      decodeImpl: async (ab) => {
        const tag = new Uint8Array(ab)[0] ?? 1;
        return createMockAudioBuffer(tag === 1 ? 12 : 1.5);
      },
    });
    audio.resume.mockImplementation(() => {
      const d = createDeferred<void>();
      pendingResumes.push(d);
      return d.promise;
    });
    const fetchUrls: string[] = [];
    const fetchAudio: FetchAudioFn = vi.fn(async (url) => {
      fetchUrls.push(url);
      return makeOkResponse(url.includes('/story/') ? 1 : 2);
    });

    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
      fetchAudio,
      nowMs: () => now,
    });

    // 0. Locked (no unlock() gesture yet): drops immediately without hanging, fetching, or calling resume()
    engine.playStoryNarration('ch1-intro', 'en');
    expect(engine.playAnnouncer('announce_ready')).toBe(false);
    await flushMicrotasks();
    expect(fetchUrls).toHaveLength(0);
    expect(audio.resume).not.toHaveBeenCalled();
    expect(audio.sources).toHaveLength(0);

    // 1. Counterexample A: sfx.unlock(); sfx.playStoryNarration(...) while ctx.resume() settles asynchronously
    engine.unlock();
    expect(audio.ctx.state).toBe('suspended'); // Still suspended synchronously!
    const resumeAfterUnlock = audio.resume.mock.calls.length;
    engine.playStoryNarration('ch1-intro', 'en');
    await flushMicrotasks();
    // Reuses the pending resume without duplicate ctx.resume() calls; waits before starting or ducking
    expect(audio.resume).toHaveBeenCalledTimes(resumeAfterUnlock);
    expect(audio.sources).toHaveLength(0);
    expect(engine.isBgmDucked()).toBe(false);

    // Now async ctx.resume() finishes -> state transitions to 'running' -> narration starts & ducks BGM
    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(1);
    expect(engine.isBgmDucked()).toBe(true);
    audio.sources[0]?.onended?.();
    expect(engine.isBgmDucked()).toBe(false);

    // Post-interruption tap: ctx becomes 'interrupted', unlock() + playStoryNarration() recovers asynchronously
    audio.setState('interrupted', true);
    engine.unlock();
    expect(audio.ctx.state).toBe('interrupted');
    engine.playStoryNarration('ch2-intro', 'en');
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(1);
    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(2);
    expect(engine.isBgmDucked()).toBe(true);
    audio.sources[1]?.onended?.();

    // Stale cancellation if stopStoryNarration() runs while async ctx.resume() is pending
    audio.setState('interrupted', true);
    engine.unlock();
    engine.playStoryNarration('ch3-intro', 'en');
    await flushMicrotasks();
    engine.stopStoryNarration();
    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(2);
    expect(engine.isBgmDucked()).toBe(false);

    // 2. Counterexample B (uncached callout): unlock() + playAnnouncer() while async ctx.resume() is pending
    audio.setState('suspended', true);
    engine.unlock();
    expect(audio.ctx.state).toBe('suspended');
    const resumeCallsBeforeCallout = audio.resume.mock.calls.length;
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    await flushMicrotasks();
    expect(audio.resume).toHaveBeenCalledTimes(resumeCallsBeforeCallout);
    expect(audio.sources).toHaveLength(2);
    expect(engine.isBgmDucked()).toBe(false);

    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(3);
    expect(engine.isBgmDucked()).toBe(true);
    audio.sources[2]?.onended?.();
    expect(engine.isBgmDucked()).toBe(false);

    // Counterexample B (cached LRU callout): replay after interruption awaits async resume with 0 extra fetch
    now += 300;
    const fetchesBeforeCachedReplay = fetchUrls.length;
    audio.setState('interrupted', true);
    engine.unlock();
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    await flushMicrotasks();
    expect(fetchUrls.length).toBe(fetchesBeforeCachedReplay);
    expect(audio.sources).toHaveLength(3);
    expect(engine.isBgmDucked()).toBe(false);

    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(4);
    expect(engine.isBgmDucked()).toBe(true);
    audio.sources[3]?.onended?.();
    expect(engine.isBgmDucked()).toBe(false);

    // Stale cancellation of cached callout if muted/unmuted while async ctx.resume() is pending
    now += 300;
    audio.setState('interrupted', true);
    engine.unlock();
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    engine.setMuted(true);
    engine.setMuted(false);
    resolveAllResumes();
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(4);
    expect(engine.isBgmDucked()).toBe(false);

    // Rejected ctx.resume() drops cleanly without throwing or leaking duck leases
    now += 300;
    audio.setState('suspended', true);
    engine.unlock();
    expect(engine.playAnnouncer('announce_ready')).toBe(true);
    while (pendingResumes.length > 0) pendingResumes.shift()!.reject(new Error('NotAllowedError'));
    await flushMicrotasks();
    expect(audio.sources).toHaveLength(4);
    expect(engine.isBgmDucked()).toBe(false);

    engine.dispose();
  });

  it('settles never-resolving ctx.resume() on background/dispose, cleans up AbortSignal listeners, and prevents duplicate onContextRunning across raw1/raw2 races', async () => {
    const winTarget = new MockEventBusTarget();
    const docTarget = new MockEventBusTarget();
    vi.stubGlobal('window', winTarget);
    vi.stubGlobal('document', docTarget);

    const onContextRunning = vi.fn();
    const onBackgroundHide = vi.fn();
    const onForegroundResume = vi.fn();

    // Counterexample A & B: never-settling ctx.resume() across enterBackground() and dispose()
    const neverSettlingAudio = createWebAudioMockContext({
      initialState: 'suspended',
      resumeTransitionsToRunning: false,
    });
    neverSettlingAudio.resume.mockImplementation(() => new Promise<void>(() => {}));

    const lifecycle = new MobileAudioLifecycle({
      onUnlockGesture: vi.fn(),
      onContextRunning,
      onContextBlocked: vi.fn(),
      onBackgroundHide,
      onForegroundResume,
    });
    lifecycle.attachContext(neverSettlingAudio.ctx);

    // A: waitForContextRunning without signal & resumeContext settle immediately to false on pagehide
    const noSignalWait = lifecycle.waitForContextRunning(neverSettlingAudio.ctx);
    const ctrlB = new AbortController();
    const removeAbortSpy = vi.spyOn(ctrlB.signal, 'removeEventListener');
    const unAbortedSignalWait = lifecycle.waitForContextRunning(
      neverSettlingAudio.ctx,
      ctrlB.signal,
    );
    // C1: aborted signal immediately detaches its waiter from pendingResume while raw is unsettled
    const ctrlC1 = new AbortController();
    const abortedWait = lifecycle.waitForContextRunning(neverSettlingAudio.ctx, ctrlC1.signal);
    expect(lifecycle.getPendingResumeWaiterCount()).toBe(3);
    ctrlC1.abort();
    await expect(abortedWait).resolves.toBe(false);
    expect(lifecycle.getPendingResumeWaiterCount()).toBe(2);

    // Firing pagehide enters background -> immediately settles both remaining promises & removes abort listener
    winTarget.dispatch('pagehide');
    await expect(noSignalWait).resolves.toBe(false);
    await expect(unAbortedSignalWait).resolves.toBe(false);
    expect(removeAbortSpy).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(lifecycle.getPendingResumeWaiterCount()).toBe(0);

    // Return to foreground, start another never-settling wait, and dispose() -> settles immediately & cleans listener
    winTarget.dispatch('pageshow');
    const ctrlDispose = new AbortController();
    const disposeRemoveSpy = vi.spyOn(ctrlDispose.signal, 'removeEventListener');
    const resumeBeforeDispose = lifecycle.resumeContext(neverSettlingAudio.ctx);
    const waitBeforeDispose = lifecycle.waitForContextRunning(
      neverSettlingAudio.ctx,
      ctrlDispose.signal,
    );
    lifecycle.dispose();
    await expect(resumeBeforeDispose).resolves.toBe(false);
    await expect(waitBeforeDispose).resolves.toBe(false);
    expect(disposeRemoveSpy).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(lifecycle.getPendingResumeWaiterCount()).toBe(0);

    // Counterexample C2: pre-background raw1 resolving after foreground raw2 MUST NOT fire duplicate onContextRunning
    const raw1 = createDeferred<void>();
    const raw2 = createDeferred<void>();
    const raceAudio = createWebAudioMockContext({
      initialState: 'suspended',
      resumeTransitionsToRunning: false,
    });
    raceAudio.resume
      .mockImplementationOnce(() => raw1.promise)
      .mockImplementationOnce(() => raw2.promise);

    const onRaceRunning = vi.fn();
    const raceLifecycle = new MobileAudioLifecycle({
      onUnlockGesture: vi.fn(),
      onContextRunning: onRaceRunning,
      onContextBlocked: vi.fn(),
      onBackgroundHide: vi.fn(),
      onForegroundResume: () => {
        void raceLifecycle.resumeContext(raceAudio.ctx);
      },
    });
    raceLifecycle.attachContext(raceAudio.ctx);

    const firstResumePromise = raceLifecycle.resumeContext(raceAudio.ctx);
    // Enter background -> settles firstResumePromise(false) and bumps resumeGen, invalidating raw1
    docTarget.hidden = true;
    docTarget.dispatch('visibilitychange');
    await expect(firstResumePromise).resolves.toBe(false);

    // Return to foreground -> onForegroundResume launches raw2
    docTarget.hidden = false;
    docTarget.dispatch('visibilitychange');
    const secondWait = raceLifecycle.waitForContextRunning(raceAudio.ctx);

    // Both raw1 (stale pre-background) and raw2 (current foreground) resolve with ctx running
    raceAudio.setState('running', false);
    raw1.resolve();
    await flushMicrotasks();
    expect(onRaceRunning).toHaveBeenCalledTimes(0);

    raw2.resolve();
    await expect(secondWait).resolves.toBe(true);
    await flushMicrotasks();
    expect(onRaceRunning).toHaveBeenCalledTimes(1);

    raceLifecycle.dispose();
  });
});
