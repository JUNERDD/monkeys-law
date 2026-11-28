import type { BgmTrackId, CampaignMissionId, GamePhase } from '@monkeys-law/shared';
import { isCrossOriginAssetUrl, resolveAssetUrl } from '../render/assetUrl.js';

export type AudioLocale = 'en' | 'zh-CN';
export type AudioContextStateLike = AudioContextState | 'interrupted';

export interface SfxPlayOptions {
  readonly vol?: number;
  readonly pitch?: number;
  readonly x?: number;
  readonly y?: number;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect?(): void;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
  onended?: (() => void) | null;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface AudioBufferLike {
  readonly length: number;
  readonly sampleRate: number;
  readonly duration?: number;
  readonly numberOfChannels?: number;
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop?: boolean;
  start(when?: number, offset?: number, duration?: number): void;
  stop(when?: number): void;
  onended?: (() => void) | null;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextStateLike;
  readonly destination: AudioNodeLike;
  onstatechange?: (() => void) | null;
  resume(): Promise<void>;
  suspend?(): Promise<void>;
  close?(): Promise<void>;
  decodeAudioData?(audioData: ArrayBuffer): Promise<AudioBufferLike>;
  createOscillator(): OscillatorNodeLike;
  createGain(): GainNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
}

export interface WebAudioBusContext {
  readonly ctx: AudioContextLike;
  readonly bgmGain: GainNodeLike;
  readonly voiceGain: GainNodeLike;
}

export type FetchAudioFn = (
  input: string,
  init?: { readonly signal?: AbortSignal },
) => Promise<Response>;

export interface MediaAudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  currentTime: number;
  preload?: string;
  readonly paused: boolean;
  play(): Promise<void> | void;
  pause(): void;
  load?(): void;
  onended: (() => void) | null;
  onerror: (() => void) | null;
}

export type AudioContextFactory = () => AudioContextLike | null;
export type MediaAudioFactory = (src: string) => MediaAudioElementLike | null;

export interface SfxEngineOptions {
  readonly createAudioContext?: AudioContextFactory;
  readonly createMediaAudio?: MediaAudioFactory;
  readonly fetchAudio?: FetchAudioFn;
  readonly nowMs?: () => number;
  readonly rng?: () => number;
  readonly initialVolume?: number;
  readonly initialBgmVolume?: number;
  readonly initialMuted?: boolean;
  readonly initialMusicMuted?: boolean;
}

export const GLOBAL_NON_SPATIAL_SFX_IDS: ReadonlySet<string> = new Set<string>([
  'fanfare',
  'trombone',
  'gong',
  'ko_horn',
  'star_ko_ding',
  'card_flip',
  'card_legendary',
  'rule_evict_shred',
  'countdown_tick',
  'countdown_go',
  'ultimate_burst',
  'ultimate_ready',
  'event_alert',
  'boss_explode_chain',
  'ko_cannon_blast',
  'go_arrow_horn',
  'level_up_fanfare',
  'bargain_seal',
  'titan_transform',
]);

export const PER_SFX_COOLDOWN_MS: Readonly<Record<string, number>> = {
  boing: 55,
  bonk: 50,
  honk: 70,
  slip: 65,
  boom: 75,
  zap: 55,
  whoosh: 55,
  fanfare: 140,
  trombone: 160,
  pop: 45,
  gong: 160,
  laugh: 120,
  dash_whoosh: 50,
  slap_bonk: 50,
  knockback_heavy: 60,
  fall_scream_whistle: 120,
  lava_splash: 80,
  ko_horn: 120,
  card_flip: 75,
  card_legendary: 150,
  rule_evict_shred: 120,
  countdown_tick: 80,
  countdown_go: 120,
  hit_light: 40,
  hit_heavy: 55,
  hit_smash: 70,
  meteor_spike: 85,
  parry_clang: 75,
  shield_break: 130,
  jump_whoosh: 45,
  double_jump: 45,
  item_pickup: 65,
  bomb_explode: 85,
  star_ko_ding: 160,
  wood_crack: 55,
  wood_shatter: 75,
  stone_crack: 60,
  stone_shatter: 85,
  glass_shatter: 75,
  barrel_ignite: 70,
  crystal_shatter: 80,
  combo_hit: 38,
  skill_cast: 60,
  ultimate_burst: 140,
  ultimate_ready: 150,
  katana_slash: 45,
  railgun_fire: 90,
  frost_cast: 65,
  event_alert: 140,
  enemy_ko_crunch: 55,
  boss_explode_chain: 130,
  ko_cannon_blast: 110,
  loot_gold_chime: 45,
  chest_smash_open: 80,
  food_chomp: 65,
  potion_gulp: 70,
  magic_cast: 55,
  go_arrow_horn: 160,
  level_up_fanfare: 180,
  bargain_seal: 140,
  titan_transform: 160,
  char_effort: 480,
  char_hop: 420,
  char_hurt: 650,
  char_focus: 400,
  char_ko: 1000,
};

export function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function defaultMediaAudioFactory(src: string): MediaAudioElementLike | null {
  if (typeof Audio === 'undefined') {
    return null;
  }
  try {
    const resolvedSrc = resolveAssetUrl(src);
    const audio = new Audio();
    if (isCrossOriginAssetUrl(resolvedSrc)) {
      audio.crossOrigin = 'anonymous';
    }
    audio.preload = 'none';
    audio.src = resolvedSrc;
    return audio as unknown as MediaAudioElementLike;
  } catch {
    return null;
  }
}

export function releaseMediaAudioElement(audio: MediaAudioElementLike): void {
  audio.onended = null;
  audio.onerror = null;
  try {
    audio.pause();
  } catch {
    // Ignore headless media pause errors
  }
  try {
    audio.src = '';
    audio.load?.();
  } catch {
    // Ignore headless media teardown errors
  }
}

export function resetMediaAudioCursor(audio: MediaAudioElementLike): void {
  try {
    audio.currentTime = 0;
  } catch {
    // Ignore if media hasn't loaded metadata yet
  }
}

export function silenceMediaAudio(audio: MediaAudioElementLike, detachHandlers: boolean): void {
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

export function playMediaAudioWithFallback(
  audio: MediaAudioElementLike,
  onFail: () => void,
): boolean {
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

export function resolveBgmTrackForPhase(
  phase: GamePhase | null,
  hasActiveBoss = false,
  missionId?: CampaignMissionId | null,
): BgmTrackId {
  if (phase === null) {
    return 'lobby';
  }
  switch (phase) {
    case 'WORLD_MAP':
    case 'PVE_TOWN':
      return 'overworld';
    case 'PVE_CROSSROADS':
      return 'crossroads';
    case 'STORY_BRIEFING':
    case 'CHAPTER_COMPLETE':
    case 'CAMPAIGN_VICTORY':
      return 'story';
    case 'ROUND_ACTIVE':
    case 'WAVE_CLEAR':
      if (hasActiveBoss) {
        return missionId === 'ch8_astral_colosseum' ? 'boss_final' : 'boss';
      }
      return 'battle';
    case 'ROUND_INTRO':
    case 'ROUND_END':
      return 'battle';
    case 'LOBBY_WARMUP':
    case 'WISH_PHASE':
    case 'COMPILING':
    case 'CARD_REVEAL':
    case 'MATCH_AWARDS':
    case 'CAMPAIGN_DEFEAT':
      return 'lobby';
    default: {
      const exhaustiveCheck: never = phase;
      void exhaustiveCheck;
      return 'lobby';
    }
  }
}
