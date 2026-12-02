import {
  ANNOUNCER_VOICE_IDS,
  PLAYABLE_ANNOUNCER_VOICE_IDS,
  BGM_TRACK_IDS,
  ENGINE_SFX_IDS,
  MOD_SFX_IDS,
  SFX_IDS,
} from '@monkeys-law/shared';
import type { SensoryEvent } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SfxEngine, resolveBgmTrackForPhase } from '../audio/sfxEngine.js';
import type {
  AudioContextLike,
  AudioParamLike,
  MediaAudioElementLike,
} from '../audio/sfxEngine.js';
import { ARCADE_EXTENDED_SFX_IDS } from '../audio/synthArcadeExtended.js';
import { collectDedupedSnapshotVoices } from '../ui/App.js';

function createMockAudioContext(initialState: AudioContextState = 'running') {
  const createdOscillators: Array<{
    type: OscillatorType;
    startFreqs: number[];
    endFreqs: number[];
    started: boolean;
    stopped: boolean;
  }> = [];
  const createdNoiseSources: Array<{ started: boolean; stopped: boolean }> = [];
  const createdGains: Array<{
    linearRamps: Array<{ value: number; endTime: number }>;
    setValues: Array<{ value: number; startTime: number }>;
  }> = [];
  let state: AudioContextState = initialState;
  const resume = vi.fn(async () => {
    state = 'running';
  });

  const makeParam = (
    onSet?: (val: number, time: number) => void,
    onLinearRamp?: (val: number, endTime: number) => void,
    onExpRamp?: (val: number, endTime: number) => void,
  ): AudioParamLike => ({
    value: 0,
    setValueAtTime: vi.fn((val: number, startTime: number) => {
      onSet?.(val, startTime);
    }),
    linearRampToValueAtTime: vi.fn((val: number, endTime: number) => {
      onLinearRamp?.(val, endTime);
    }),
    exponentialRampToValueAtTime: vi.fn((val: number, endTime: number) => {
      onExpRamp?.(val, endTime);
    }),
  });

  const ctx: AudioContextLike = {
    currentTime: 1.0,
    sampleRate: 44100,
    get state() {
      return state;
    },
    destination: { connect: vi.fn() },
    resume,
    createOscillator: () => {
      const record = {
        type: 'sine' as OscillatorType,
        startFreqs: [] as number[],
        endFreqs: [] as number[],
        started: false,
        stopped: false,
      };
      createdOscillators.push(record);
      return {
        get type() {
          return record.type;
        },
        set type(val: OscillatorType) {
          record.type = val;
        },
        frequency: makeParam(
          (val) => record.startFreqs.push(val),
          (val) => record.endFreqs.push(val),
          (val) => record.endFreqs.push(val),
        ),
        connect: vi.fn(),
        start: vi.fn(() => {
          record.started = true;
        }),
        stop: vi.fn(() => {
          record.stopped = true;
        }),
      };
    },
    createGain: () => {
      const record = {
        linearRamps: [] as Array<{ value: number; endTime: number }>,
        setValues: [] as Array<{ value: number; startTime: number }>,
      };
      createdGains.push(record);
      return {
        gain: makeParam(
          (val, time) => record.setValues.push({ value: val, startTime: time }),
          (val, endTime) => record.linearRamps.push({ value: val, endTime }),
        ),
        connect: vi.fn(),
      };
    },
    createBiquadFilter: () => ({
      type: 'bandpass',
      frequency: makeParam(),
      Q: makeParam(),
      connect: vi.fn(),
    }),
    createBuffer: (_channels, length, sampleRate) => {
      const buf = new Float32Array(length);
      return {
        length,
        sampleRate,
        getChannelData: () => buf,
      };
    },
    createBufferSource: () => {
      const record = { started: false, stopped: false };
      createdNoiseSources.push(record);
      return {
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(() => {
          record.started = true;
        }),
        stop: vi.fn(() => {
          record.stopped = true;
        }),
      };
    },
  };

  return { ctx, createdOscillators, createdNoiseSources, createdGains, resume };
}

class FakeMediaAudio implements MediaAudioElementLike {
  src: string;
  loop = false;
  volume = 1;
  currentTime = 0;
  paused = true;
  playCount = 0;
  pauseCount = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(src: string) {
    this.src = src;
  }

  play(): Promise<void> {
    this.paused = false;
    this.playCount += 1;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
    this.pauseCount += 1;
  }
}

describe('SfxEngine (Arena SFX + Gemini BGM + Bilingual Referee Announcer)', () => {
  it('warms the noise buffer and lends the unstarted oscillator to the first audible effect', () => {
    const audio = createMockAudioContext('running');
    const createBuffer = vi.spyOn(audio.ctx, 'createBuffer');
    const engine = new SfxEngine({
      createAudioContext: () => audio.ctx,
      createMediaAudio: () => null,
    });
    engine.unlock();
    engine.unlock();
    expect(createBuffer).toHaveBeenCalledOnce();
    expect(audio.createdOscillators).toHaveLength(1);
    expect(audio.createdOscillators[0]?.started).toBe(false);
    expect(engine.getActiveVoiceCount()).toBe(0);
    expect(engine.play('pop')).toBe(true);
    expect(audio.createdOscillators).toHaveLength(1);
    expect(audio.createdOscillators[0]?.started).toBe(true);
    expect(createBuffer).toHaveBeenCalledOnce();
    engine.dispose();
  });

  it('synthesizes all 69 SfxId values (12 Mod + 57 Engine/Arena/Destruction/Action/Arcade/Character/Sketch) cleanly', () => {
    expect(MOD_SFX_IDS).toHaveLength(12);
    expect(ENGINE_SFX_IDS).toHaveLength(57);
    expect(SFX_IDS).toHaveLength(69);
    expect(SfxEngine.getSupportedSfxIds()).toEqual(SFX_IDS);
    for (const sfxId of [
      'chalk_draw',
      'chalk_peel',
      'chalk_erase',
      'wood_crack',
      'wood_shatter',
      'stone_crack',
      'stone_shatter',
      'glass_shatter',
      'barrel_ignite',
      'crystal_shatter',
      'combo_hit',
      'skill_cast',
      'ultimate_burst',
      'ultimate_ready',
      'katana_slash',
      'railgun_fire',
      'frost_cast',
      'event_alert',
      'char_effort',
      'char_hop',
      'char_hurt',
      'char_focus',
      'char_ko',
    ] as const) {
      expect(ENGINE_SFX_IDS).toContain(sfxId);
    }

    const mock = createMockAudioContext('suspended');
    let now = 1000;
    const engine = new SfxEngine({
      createAudioContext: () => mock.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => 0.5,
    });
    expect(engine.unlock()).toBe(true);

    for (const id of SFX_IDS) {
      const beforeOsc = mock.createdOscillators.length;
      const beforeNoise = mock.createdNoiseSources.length;

      const played = engine.play(id);
      expect(played, `Expected SFX "${id}" to synthesize`).toBe(true);

      const producedNodes =
        mock.createdOscillators.length -
        beforeOsc +
        (mock.createdNoiseSources.length - beforeNoise);
      expect(producedNodes, `Expected SFX "${id}" to create audio nodes`).toBeGreaterThan(0);

      now += 250;
    }

    expect(mock.createdOscillators.every((o) => o.started && o.stopped)).toBe(true);
    expect(mock.createdNoiseSources.every((s) => s.started && s.stopped)).toBe(true);
    expect(mock.resume).toHaveBeenCalled();
  });

  it('plays Gemini BGM loops by phase, supports independent music mute, and ducks BGM during announcer voices', () => {
    expect(SfxEngine.getSupportedAnnouncerIds()).toEqual(PLAYABLE_ANNOUNCER_VOICE_IDS);
    expect(SfxEngine.getSupportedBgmTrackIds()).toEqual(BGM_TRACK_IDS);
    expect(resolveBgmTrackForPhase('LOBBY_WARMUP')).toBe('lobby');
    expect(resolveBgmTrackForPhase('WISH_PHASE')).toBe('lobby');
    expect(resolveBgmTrackForPhase('ROUND_ACTIVE')).toBe('battle');
    expect(resolveBgmTrackForPhase('ROUND_INTRO')).toBe('battle');

    const mediaBySrc = new Map<string, FakeMediaAudio>();
    const engine = new SfxEngine({
      createAudioContext: () => createMockAudioContext().ctx,
      createMediaAudio: (src) => {
        const el = new FakeMediaAudio(src);
        mediaBySrc.set(src, el);
        return el;
      },
      nowMs: () => 5000,
    });

    // Queue lobby track before unlock, then unlock -> preloads ONLY the 1 primary lobby track and starts loop
    engine.setBgmForPhase('LOBBY_WARMUP');
    engine.unlock();
    const lobbyAudio = mediaBySrc.get('/audio/bgm/bgm-lobby.mp3')!;
    expect(mediaBySrc.get('/audio/bgm/bgm-battle.mp3')).toBeUndefined();
    expect(lobbyAudio.loop).toBe(true);
    expect(lobbyAudio.paused).toBe(false);
    expect(engine.getActiveBgmTrack()).toBe('lobby');

    // Switch to battle track (lazily instantiated on demand)
    engine.setBgmForPhase('ROUND_ACTIVE');
    const battleAudio = mediaBySrc.get('/audio/bgm/bgm-battle.mp3')!;
    expect(lobbyAudio.paused).toBe(true);
    expect(battleAudio.paused).toBe(false);
    const fullBgmVol = battleAudio.volume;
    expect(fullBgmVol).toBeGreaterThan(0);

    // Fire Gemini announcer clip -> ducks battle BGM until onended restores it
    expect(engine.playAnnouncer('announce_ko')).toBe(true);
    const koClip = mediaBySrc.get('/audio/announcer/ko.mp3')!;
    expect(koClip.playCount).toBe(1);
    expect(engine.isBgmDucked()).toBe(true);
    expect(battleAudio.volume).toBeLessThan(fullBgmVol);

    koClip.onended?.();
    expect(engine.isBgmDucked()).toBe(false);
    expect(battleAudio.volume).toBeCloseTo(fullBgmVol, 5);

    // Independent music mute pauses BGM while SFX & announcer still work!
    engine.toggleMusicMuted();
    expect(engine.isMusicMuted()).toBe(true);
    expect(battleAudio.paused).toBe(true);
    expect(engine.play('hit_smash')).toBe(true);

    engine.dispose();
  });

  it('applies per-SFX cooldown anti-clipping and ±8% pitch jitter', () => {
    const mock = createMockAudioContext();
    let now = 500;
    let rngVal = 0; // -8% jitter -> 0.92x
    const engine = new SfxEngine({
      createAudioContext: () => mock.ctx,
      createMediaAudio: () => null,
      nowMs: () => now,
      rng: () => rngVal,
    });

    expect(engine.play('pop')).toBe(true);
    now += 10;
    expect(engine.play('pop')).toBe(false);
    expect(engine.play('bonk')).toBe(true);

    now += 100;
    rngVal = 1;
    expect(engine.play('pop')).toBe(true);

    const popStartLow = mock.createdOscillators[0]?.startFreqs[0];
    const popStartHigh = mock.createdOscillators[mock.createdOscillators.length - 1]?.startFreqs[0];
    expect(popStartLow).toBeCloseTo(280 * 0.92, 2);
    expect(popStartHigh).toBeCloseTo(280 * 1.08, 2);
  });

  it('respects mute toggle and lazy unlock without throwing when AudioContext/Audio are absent', () => {
    const mock = createMockAudioContext();
    const engine = new SfxEngine({
      createAudioContext: () => mock.ctx,
      createMediaAudio: () => null,
      nowMs: () => 1000,
    });

    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(engine.play('boing')).toBe(false);
    expect(engine.playAnnouncer('announce_fight')).toBe(false);
    expect(mock.createdOscillators).toHaveLength(0);

    engine.toggleMuted();
    expect(engine.isMuted()).toBe(false);
    expect(engine.play('boing')).toBe(true);

    const headless = new SfxEngine({
      createAudioContext: () => null,
      createMediaAudio: () => null,
    });
    expect(headless.unlock()).toBe(false);
    expect(headless.play('boing')).toBe(false);
    expect(headless.playAnnouncer('announce_ready')).toBe(false);
  });

  describe('announcer duck lifecycle, overlapping replay, mute/dispose cleanup & snapshot voice dedup', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('releases prior duck reference on overlapping replay of same AnnouncerVoiceId and restores BGM cleanly', () => {
      vi.useFakeTimers();
      let now = 1000;
      const mediaBySrc = new Map<string, FakeMediaAudio>();
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        nowMs: () => now,
      });

      engine.setBgmVolume(0.5);
      engine.setBgmTrack('battle');
      engine.unlock();
      const battleAudio = mediaBySrc.get('/audio/bgm/bgm-battle.mp3')!;
      const fullVol = battleAudio.volume;

      // First trigger at t = 1000ms
      expect(engine.playAnnouncer('announce_ready')).toBe(true);
      const readyClip = mediaBySrc.get('/audio/announcer/ready.mp3')!;
      expect(engine.isBgmDucked()).toBe(true);

      // Overlapping replay at t = 1250ms (> 180ms cooldown) BEFORE clip #1 fires onended
      now = 1250;
      expect(engine.playAnnouncer('announce_ready')).toBe(true);
      expect(engine.isBgmDucked()).toBe(true);

      // When clip #2 ends, BGM MUST immediately restore to fullVol (no leaked duckCount!)
      readyClip.onended?.();
      expect(engine.isBgmDucked()).toBe(false);
      expect(battleAudio.volume).toBeCloseTo(fullVol, 5);

      // Fallback timer releases ducking if onended never fires, and onerror also recovers
      now = 2000;
      expect(engine.playAnnouncer('announce_ko')).toBe(true);
      expect(engine.isBgmDucked()).toBe(true);
      vi.advanceTimersByTime(1700);
      expect(engine.isBgmDucked()).toBe(false);

      now = 4000;
      expect(engine.playAnnouncer('announce_fight')).toBe(true);
      const fightClip = mediaBySrc.get('/audio/announcer/fight.mp3')!;
      fightClip.onerror?.();
      expect(engine.isBgmDucked()).toBe(false);

      // setBgmTrack(null) stops BGM cleanly
      engine.setBgmTrack(null);
      expect(engine.getActiveBgmTrack()).toBeNull();
      expect(battleAudio.paused).toBe(true);
      engine.dispose();
    });

    it('immediately silences and pauses in-flight announcer clips on setMuted(true) and dispose()', () => {
      const mediaBySrc = new Map<string, FakeMediaAudio>();
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        nowMs: () => 5000,
      });

      engine.setBgmTrack('battle');
      engine.unlock();
      expect(engine.playAnnouncer('announce_victory')).toBe(true);
      const victoryClip = mediaBySrc.get('/audio/announcer/victory.mp3')!;
      expect(victoryClip.paused).toBe(false);
      expect(engine.isBgmDucked()).toBe(true);

      // Muting immediately stops the in-flight announcer and clears duck state
      engine.setMuted(true);
      expect(victoryClip.paused).toBe(true);
      expect(victoryClip.volume).toBe(0);
      expect(engine.isBgmDucked()).toBe(false);

      // Unmuting, playing again, then calling dispose() stops clip and detaches handlers
      engine.setMuted(false);
      expect(engine.playAnnouncer('announce_boss_warning')).toBe(true);
      const bossClip = mediaBySrc.get('/audio/announcer/boss-warning.mp3')!;
      expect(bossClip.paused).toBe(false);
      engine.dispose();
      expect(bossClip.paused).toBe(true);
      expect(bossClip.onended).toBeNull();
      expect(bossClip.onerror).toBeNull();
      expect(engine.isBgmDucked()).toBe(false);
    });

    it('deduplicates same-tick voice and announce.voiceId events while preserving explicit voice.vol', () => {
      const batch: SensoryEvent[] = [
        { k: 'announce', text: 'DOUBLE K.O.!', tone: 'ko', voiceId: 'announce_double_ko' },
        { k: 'voice', id: 'announce_double_ko', vol: 0.72 },
        { k: 'announce', text: 'SUDDEN DEATH!', tone: 'warning', voiceId: 'announce_sudden_death' },
      ];
      const dispatches = collectDedupedSnapshotVoices(batch);
      expect(dispatches).toEqual([
        { id: 'announce_double_ko', vol: 0.72 },
        { id: 'announce_sudden_death' },
      ]);
    });

    it('switches between EN and ZH announcer audio paths for playable callouts via setLocale()', () => {
      expect(ANNOUNCER_VOICE_IDS).toHaveLength(25);
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_stage_collapse');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_armor_break');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_combo');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_ultimate');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_event');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_wave_start');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_boss_warning');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_boss_enrage');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_chapter_clear');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_campaign_victory');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_team_defeat');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_side_quest_clear');
      expect(ANNOUNCER_VOICE_IDS).toContain('announce_easter_egg');

      const mediaBySrc = new Map<string, FakeMediaAudio>();
      let now = 1000;
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        nowMs: () => now,
      });

      expect(engine.getLocale()).toBe('en');
      for (const id of ANNOUNCER_VOICE_IDS) {
        if (!PLAYABLE_ANNOUNCER_VOICE_IDS.some((playable) => playable === id)) {
          expect(engine.playAnnouncer(id)).toBe(false);
        }
      }
      expect(mediaBySrc.size).toBe(0);
      expect(engine.playAnnouncer('announce_ready')).toBe(true);
      const readyClip = mediaBySrc.get('/audio/announcer/ready.mp3');
      expect(readyClip).toBeDefined();
      expect(readyClip?.playCount).toBe(1);
      readyClip?.onended?.();

      // Switch to zh-CN -> loads /audio/announcer/zh/*.mp3 independently from EN pool
      engine.setLocale('zh-CN');
      expect(engine.getLocale()).toBe('zh-CN');
      for (const id of PLAYABLE_ANNOUNCER_VOICE_IDS) {
        now += 300;
        expect(engine.playAnnouncer(id)).toBe(true);
      }

      expect(mediaBySrc.get('/audio/announcer/zh/ready.mp3')?.playCount).toBe(1);
      expect(mediaBySrc.has('/audio/announcer/zh/combo.mp3')).toBe(false);
      expect(mediaBySrc.has('/audio/announcer/zh/ultimate.mp3')).toBe(false);
      expect(mediaBySrc.get('/audio/announcer/zh/event.mp3')?.playCount).toBe(1);
      expect(mediaBySrc.get('/audio/announcer/zh/boss-warning.mp3')?.playCount).toBe(1);
      expect(mediaBySrc.get('/audio/announcer/zh/easter-egg.mp3')?.playCount).toBe(1);
      expect(mediaBySrc.get('/audio/announcer/zh/victory.mp3')?.playCount).toBe(1);

      engine.dispose();
    });

    it('resolves all 7 BGM tracks (lobby/battle/story/boss/overworld/crossroads/boss_final) via phase + hasActiveBoss + missionId', () => {
      expect(BGM_TRACK_IDS).toEqual([
        'lobby',
        'battle',
        'story',
        'boss',
        'overworld',
        'crossroads',
        'boss_final',
      ]);
      expect(resolveBgmTrackForPhase('WORLD_MAP')).toBe('overworld');
      expect(resolveBgmTrackForPhase('PVE_CROSSROADS')).toBe('crossroads');
      expect(resolveBgmTrackForPhase('STORY_BRIEFING')).toBe('story');
      expect(resolveBgmTrackForPhase('CHAPTER_COMPLETE')).toBe('story');
      expect(resolveBgmTrackForPhase('CAMPAIGN_VICTORY')).toBe('story');
      expect(resolveBgmTrackForPhase('ROUND_ACTIVE', true)).toBe('boss');
      expect(resolveBgmTrackForPhase('ROUND_ACTIVE', true, 'ch8_astral_colosseum')).toBe(
        'boss_final',
      );
      expect(resolveBgmTrackForPhase('WAVE_CLEAR', true)).toBe('boss');
      expect(resolveBgmTrackForPhase('WAVE_CLEAR', false)).toBe('battle');
      expect(resolveBgmTrackForPhase('ROUND_END')).toBe('battle');
      expect(resolveBgmTrackForPhase('CAMPAIGN_DEFEAT')).toBe('lobby');
      expect(resolveBgmTrackForPhase(null)).toBe('lobby');

      const mediaBySrc = new Map<string, FakeMediaAudio>();
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        nowMs: () => 5000,
      });

      engine.unlock();
      engine.setBgmForPhase('STORY_BRIEFING');
      expect(engine.getActiveBgmTrack()).toBe('story');
      expect(mediaBySrc.get('/audio/bgm/bgm-story.mp3')?.paused).toBe(false);

      engine.setBgmForPhase('ROUND_ACTIVE', true);
      expect(engine.getActiveBgmTrack()).toBe('boss');
      expect(mediaBySrc.get('/audio/bgm/bgm-story.mp3')?.paused).toBe(true);
      expect(mediaBySrc.get('/audio/bgm/bgm-boss.mp3')?.paused).toBe(false);

      engine.setBgmForPhase('ROUND_ACTIVE');
      expect(engine.getActiveBgmTrack()).toBe('battle');
      expect(mediaBySrc.get('/audio/bgm/bgm-boss.mp3')?.paused).toBe(true);
      expect(mediaBySrc.get('/audio/bgm/bgm-battle.mp3')?.paused).toBe(false);

      engine.dispose();
    });

    it('lazy-loads Story Narration clips (never preloaded) with 15000ms BGM ducking and clean stop/overlap/mute lifecycle', () => {
      vi.useFakeTimers();
      const mediaBySrc = new Map<string, FakeMediaAudio>();
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        nowMs: () => 5000,
      });

      engine.setBgmVolume(0.5);
      engine.setBgmForPhase('STORY_BRIEFING');
      engine.unlock();
      engine.setLocale('zh-CN');
      engine.setLocale('en');

      // Story clips MUST NOT be preloaded by unlock() or setLocale()
      const preloadedStoryPaths = Array.from(mediaBySrc.keys()).filter((src) =>
        src.includes('/audio/story/'),
      );
      expect(preloadedStoryPaths).toHaveLength(0);

      const storyBgm = mediaBySrc.get('/audio/bgm/bgm-story.mp3')!;
      const fullBgmVol = storyBgm.volume;
      expect(fullBgmVol).toBeGreaterThan(0);

      // 1) Lazy-load EN ch1-intro -> ducks BGM, stays ducked past 1.6s announcer timeout, restores at 15s fallback
      engine.playStoryNarration('ch1-intro', 'en');
      const ch1En = mediaBySrc.get('/audio/story/ch1-intro.mp3');
      expect(ch1En).toBeDefined();
      expect(ch1En?.playCount).toBe(1);
      expect(ch1En?.paused).toBe(false);
      expect(engine.isBgmDucked()).toBe(true);
      expect(storyBgm.volume).toBeLessThan(fullBgmVol);

      vi.advanceTimersByTime(3000);
      expect(engine.isBgmDucked()).toBe(true);

      // 2) Switching immediately to ZH ch8-intro stops ch1-intro without leaking duckCount
      engine.playStoryNarration('ch8-intro', 'zh-CN');
      const ch8Zh = mediaBySrc.get('/audio/story/zh/ch8-intro.mp3');
      expect(ch1En?.paused).toBe(true);
      expect(ch8Zh?.playCount).toBe(1);
      expect(ch8Zh?.paused).toBe(false);
      expect(engine.isBgmDucked()).toBe(true);

      // Ending ch8-intro immediately restores BGM volume
      ch8Zh?.onended?.();
      expect(engine.isBgmDucked()).toBe(false);
      expect(storyBgm.volume).toBeCloseTo(fullBgmVol, 5);

      // 3) stopStoryNarration() pauses active clip and immediately restores BGM ducking
      engine.playStoryNarration('ch2-intro', 'en');
      const ch2En = mediaBySrc.get('/audio/story/ch2-intro.mp3')!;
      expect(ch2En.paused).toBe(false);
      expect(engine.isBgmDucked()).toBe(true);
      engine.stopStoryNarration();
      expect(ch2En.paused).toBe(true);
      expect(engine.isBgmDucked()).toBe(false);
      expect(storyBgm.volume).toBeCloseTo(fullBgmVol, 5);

      // 4) 15000ms fallback timeout releases ducking if onended/onerror never fire
      engine.playStoryNarration('ch3-intro', 'en');
      expect(engine.isBgmDucked()).toBe(true);
      vi.advanceTimersByTime(14_900);
      expect(engine.isBgmDucked()).toBe(true);
      vi.advanceTimersByTime(200);
      expect(engine.isBgmDucked()).toBe(false);

      // 5) setMuted(true) stops active narration and clears ducking; unknown clipId is ignored safely
      engine.playStoryNarration('ch4-intro', 'en');
      const ch4En = mediaBySrc.get('/audio/story/ch4-intro.mp3')!;
      expect(engine.isBgmDucked()).toBe(true);
      engine.setMuted(true);
      expect(ch4En.paused).toBe(true);
      expect(engine.isBgmDucked()).toBe(false);

      engine.setMuted(false);
      engine.playStoryNarration('not-a-valid-clip', 'en');
      expect(engine.isBgmDucked()).toBe(false);

      engine.dispose();
    });

    it('updates activeStoryAudio.volume immediately on setVolume() and resets unlocked on dispose() so setLocale() does not preload (B19)', () => {
      const createdSrcs: string[] = [];
      const mediaBySrc = new Map<string, FakeMediaAudio>();
      const engine = new SfxEngine({
        createAudioContext: () => createMockAudioContext().ctx,
        createMediaAudio: (src) => {
          createdSrcs.push(src);
          const el = new FakeMediaAudio(src);
          mediaBySrc.set(src, el);
          return el;
        },
        initialVolume: 0.8,
        nowMs: () => 5000,
      });

      engine.unlock();
      engine.playStoryNarration('ch1-intro', 'en');
      const storyEl = mediaBySrc.get('/audio/story/ch1-intro.mp3')!;
      expect(storyEl.volume).toBeCloseTo(0.8, 5);

      // Live volume adjustment must immediately update playing story narration volume
      engine.setVolume(0.25);
      expect(storyEl.volume).toBeCloseTo(0.25, 5);

      engine.setVolume(0.95);
      expect(storyEl.volume).toBeCloseTo(0.95, 5);

      // Dispose must reset unlocked=false so subsequent setLocale() creates ZERO <audio> elements
      engine.dispose();
      const countAfterDispose = createdSrcs.length;
      engine.setLocale('zh-CN');
      expect(createdSrcs.length).toBe(countAfterDispose);
    });
  });

  describe('spatial listener attenuation & crisp percussive impact transients', () => {
    it('attenuates localized SFX via setListenerPosition / clearListenerPosition while keeping global cues at unity', () => {
      const mock = createMockAudioContext();
      let now = 1000;
      const engine = new SfxEngine({
        createAudioContext: () => mock.ctx,
        createMediaAudio: () => null,
        nowMs: () => now,
        rng: () => 0.5,
      });

      const captureMaxPeakGain = (fn: () => boolean): number => {
        const startIdx = mock.createdGains.length;
        expect(fn()).toBe(true);
        let peak = 0;
        for (let i = startIdx; i < mock.createdGains.length; i++) {
          for (const ramp of mock.createdGains[i]!.linearRamps) {
            peak = Math.max(peak, ramp.value);
          }
        }
        return peak;
      };

      // 1. Default unset listener -> unity (1.0x) gain even for far coordinates
      const unsetFarPeak = captureMaxPeakGain(() =>
        engine.play('hit_light', { x: 5000, y: 0, vol: 1 }),
      );
      now += 200;

      // 2. Listener at (0, 0): at origin -> 1.0x; at 900px -> 0.5x; at >= 1800px -> clamped 0.35x
      engine.setListenerPosition(0, 0);
      const nearPeak = captureMaxPeakGain(() => engine.play('hit_light', { x: 0, y: 0, vol: 1 }));
      now += 200;
      const midPeak = captureMaxPeakGain(() => engine.play('hit_light', { x: 900, y: 0, vol: 1 }));
      now += 200;
      const farPeak = captureMaxPeakGain(() => engine.play('hit_light', { x: 4000, y: 0, vol: 1 }));
      now += 200;

      expect(nearPeak).toBeCloseTo(unsetFarPeak, 5);
      expect(midPeak).toBeCloseTo(nearPeak * 0.5, 4);
      expect(farPeak).toBeCloseTo(nearPeak * 0.35, 4);

      const nearThunder = captureMaxPeakGain(() => engine.play('thunder_strike', { x: 0, y: 0 }));
      now += 700;
      const midThunder = captureMaxPeakGain(() => engine.play('thunder_strike', { x: 900, y: 0 }));
      expect(midThunder / nearThunder).toBeGreaterThan(midPeak / nearPeak);
      expect(midThunder).toBeLessThan(nearThunder);
      now += 200;

      // 3. Non-finite listener updates are ignored without corrupting spatial state
      engine.setListenerPosition(Number.NaN, Number.POSITIVE_INFINITY);
      const stillFarPeak = captureMaxPeakGain(() =>
        engine.play('hit_light', { x: 4000, y: 0, vol: 1 }),
      );
      expect(stillFarPeak).toBeCloseTo(farPeak, 5);
      now += 200;

      // 4. Global UI / fanfare / KO / ultimate cues skip spatial attenuation even at 5000px
      const globalNearFanfare = captureMaxPeakGain(() =>
        engine.play('fanfare', { x: 0, y: 0, vol: 1 }),
      );
      now += 250;
      const globalFarFanfare = captureMaxPeakGain(() =>
        engine.play('fanfare', { x: 5000, y: 0, vol: 1 }),
      );
      expect(globalFarFanfare).toBeCloseTo(globalNearFanfare, 5);
      now += 250;

      const globalNearUlt = captureMaxPeakGain(() =>
        engine.play('ultimate_burst', { x: 0, y: 0, vol: 1 }),
      );
      now += 250;
      const globalFarUlt = captureMaxPeakGain(() =>
        engine.play('ultimate_burst', { x: 5000, y: 0, vol: 1 }),
      );
      expect(globalFarUlt).toBeCloseTo(globalNearUlt, 5);
      now += 250;

      // 5. clearListenerPosition() restores unity (1.0x) gain for far localized cues
      engine.clearListenerPosition();
      const restoredFarPeak = captureMaxPeakGain(() =>
        engine.play('hit_light', { x: 4000, y: 0, vol: 1 }),
      );
      expect(restoredFarPeak).toBeCloseTo(unsetFarPeak, 5);

      engine.dispose();
    });

    it('uses crisp 2–4ms percussive attack transients on impact SFX and adds a sub-bass thump layer on hit_heavy, hit_smash, and meteor_spike', () => {
      const mock = createMockAudioContext();
      let now = 1000;
      const engine = new SfxEngine({
        createAudioContext: () => mock.ctx,
        createMediaAudio: () => null,
        nowMs: () => now,
        rng: () => 0.5,
      });

      const impactIds = [
        'hit_light',
        'hit_heavy',
        'hit_smash',
        'meteor_spike',
        'katana_slash',
        'parry_clang',
        'shield_break',
        'ko_horn',
      ] as const;

      for (const id of impactIds) {
        const gainStart = mock.createdGains.length;
        expect(engine.play(id)).toBe(true);
        const attackDurations: number[] = [];
        for (let i = gainStart; i < mock.createdGains.length; i++) {
          const g = mock.createdGains[i]!;
          const startAt = g.setValues[0]?.startTime;
          const rampEnd = g.linearRamps[0]?.endTime;
          if (startAt !== undefined && rampEnd !== undefined) {
            attackDurations.push(rampEnd - startAt);
          }
        }
        expect(attackDurations.length, `${id} should ramp gains`).toBeGreaterThan(0);
        for (const atk of attackDurations) {
          expect(atk, `${id} attack ramp should be crisp 2-4ms`).toBeGreaterThanOrEqual(0.002);
          expect(atk, `${id} attack ramp should be crisp 2-4ms`).toBeLessThanOrEqual(0.004);
        }
        now += 250;
      }

      // Verify sub-bass thump sine layer exists on hit_heavy, hit_smash, and meteor_spike
      for (const heavyId of ['hit_heavy', 'hit_smash', 'meteor_spike'] as const) {
        const oscStart = mock.createdOscillators.length;
        expect(engine.play(heavyId)).toBe(true);
        const addedOscs = mock.createdOscillators.slice(oscStart);
        const hasSubBassThump = addedOscs.some(
          (o) =>
            o.type === 'sine' && (o.startFreqs[0] ?? 999) <= 115 && (o.endFreqs[0] ?? 999) <= 45,
        );
        expect(hasSubBassThump, `${heavyId} should include a sub-bass thump layer`).toBe(true);
        now += 250;
      }

      engine.dispose();
    });

    it('synthesizes all 12 extended arcade KO, boss, chest, loot, and fanfare SFX with sub-bass drops and zero leaks', () => {
      const mock = createMockAudioContext();
      let now = 1000;
      const engine = new SfxEngine({
        createAudioContext: () => mock.ctx,
        createMediaAudio: () => null,
        nowMs: () => now,
        rng: () => 0.5,
      });

      expect(ARCADE_EXTENDED_SFX_IDS).toHaveLength(12);
      for (const id of ARCADE_EXTENDED_SFX_IDS) {
        const beforeOsc = mock.createdOscillators.length;
        const beforeNoise = mock.createdNoiseSources.length;
        expect(engine.play(id), `Expected extended SFX "${id}" to play`).toBe(true);
        const created =
          mock.createdOscillators.length -
          beforeOsc +
          (mock.createdNoiseSources.length - beforeNoise);
        expect(created, `Expected extended SFX "${id}" to create audio nodes`).toBeGreaterThan(0);
        now += 300;
      }

      // KO cues (`ko_horn`, `enemy_ko_crunch`, `boss_explode_chain`, `ko_cannon_blast`) include sub-bass drops + noise
      for (const koId of [
        'ko_horn',
        'enemy_ko_crunch',
        'boss_explode_chain',
        'ko_cannon_blast',
      ] as const) {
        const oscStart = mock.createdOscillators.length;
        const noiseStart = mock.createdNoiseSources.length;
        expect(engine.play(koId)).toBe(true);
        const addedOscs = mock.createdOscillators.slice(oscStart);
        const hasSubDrop = addedOscs.some(
          (o) =>
            o.type === 'sine' && (o.startFreqs[0] ?? 999) <= 115 && (o.endFreqs[0] ?? 999) <= 45,
        );
        expect(hasSubDrop, `${koId} should include a sub-bass drop`).toBe(true);
        expect(
          mock.createdNoiseSources.length - noiseStart,
          `${koId} should include transient impact noise`,
        ).toBeGreaterThan(0);
        now += 300;
      }

      expect(mock.createdOscillators.every((o) => o.started && o.stopped)).toBe(true);
      expect(mock.createdNoiseSources.every((s) => s.started && s.stopped)).toBe(true);
      engine.dispose();
    });
  });
});
