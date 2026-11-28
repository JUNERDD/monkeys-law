import {
  ACT5_CHAPTER_IDS,
  PLAYABLE_ANNOUNCER_VOICE_IDS,
  hasAnnouncerAudio,
  BGM_AUDIO_PATHS,
  BGM_TRACK_IDS,
  STORY_INTRO_CLIP_IDS,
  getAnnouncerAudioPath,
  getStoryNarrationAudioPath,
} from '@monkeys-law/shared';
import type {
  AnnouncerVoiceId,
  PlayableAnnouncerVoiceId,
  BgmTrackId,
  CampaignCycle,
  CampaignMissionId,
  EnemyArchetypeId,
  GamePhase,
  PveTownId,
  StoryIntroClipId,
} from '@monkeys-law/shared';
import { resolveBgmTrackForPhase } from './types.js';
import type { AudioLocale } from './types.js';

export const LORE_BGM_TRACK_IDS = ['rewind', 'vellum'] as const;
export type LoreBgmTrackId = (typeof LORE_BGM_TRACK_IDS)[number];
export type ExtendedBgmTrackId = BgmTrackId | LoreBgmTrackId;

export const ALL_BGM_TRACK_IDS: readonly ExtendedBgmTrackId[] = [
  ...BGM_TRACK_IDS,
  ...LORE_BGM_TRACK_IDS,
];

export const LORE_BGM_AUDIO_PATHS: Readonly<Record<LoreBgmTrackId, string>> = {
  rewind: '/audio/bgm/bgm-rewind.mp3',
  vellum: '/audio/bgm/bgm-vellum.mp3',
};

export const ALL_BGM_AUDIO_PATHS: Readonly<Record<ExtendedBgmTrackId, string>> = {
  ...BGM_AUDIO_PATHS,
  ...LORE_BGM_AUDIO_PATHS,
};

export function getBgmAudioPath(track: ExtendedBgmTrackId): string {
  return ALL_BGM_AUDIO_PATHS[track];
}

export const LORE_STORY_CLIP_IDS = ['rewind-intro', 'act5-intro'] as const;
export type LoreStoryClipId = (typeof LORE_STORY_CLIP_IDS)[number];
export type ExtendedStoryClipId = StoryIntroClipId | LoreStoryClipId;

export const ALL_STORY_CLIP_IDS: readonly ExtendedStoryClipId[] = [
  ...STORY_INTRO_CLIP_IDS,
  ...LORE_STORY_CLIP_IDS,
];

export const LORE_STORY_AUDIO_PATHS: Readonly<Record<LoreStoryClipId, string>> = {
  'rewind-intro': '/audio/story/rewind-intro.mp3',
  'act5-intro': '/audio/story/act5-intro.mp3',
};

export const LORE_STORY_AUDIO_PATHS_ZH: Readonly<Record<LoreStoryClipId, string>> = {
  'rewind-intro': '/audio/story/zh/rewind-intro.mp3',
  'act5-intro': '/audio/story/zh/act5-intro.mp3',
};

const ALL_STORY_CLIP_SET: ReadonlySet<string> = new Set<string>(ALL_STORY_CLIP_IDS);
const LORE_STORY_CLIP_SET: ReadonlySet<string> = new Set<string>(LORE_STORY_CLIP_IDS);

export function isValidStoryClipId(clipId: string): clipId is ExtendedStoryClipId {
  return ALL_STORY_CLIP_SET.has(clipId);
}

export function resolveStoryClipAudioPath(
  clipId: ExtendedStoryClipId,
  locale: AudioLocale = 'en',
): string {
  if (LORE_STORY_CLIP_SET.has(clipId)) {
    const loreId = clipId as LoreStoryClipId;
    return locale === 'zh-CN' ? LORE_STORY_AUDIO_PATHS_ZH[loreId] : LORE_STORY_AUDIO_PATHS[loreId];
  }
  return getStoryNarrationAudioPath(clipId as StoryIntroClipId, locale);
}

export const LORE_ANNOUNCER_VOICE_IDS = [
  'sovereign_awakening',
  'epochal_rewind',
  'seal_resonance',
] as const;
export type LoreAnnouncerVoiceId = (typeof LORE_ANNOUNCER_VOICE_IDS)[number];
export type ExtendedAnnouncerVoiceId = AnnouncerVoiceId | LoreAnnouncerVoiceId;

export const ALL_ANNOUNCER_VOICE_IDS: readonly ExtendedAnnouncerVoiceId[] = [
  ...PLAYABLE_ANNOUNCER_VOICE_IDS,
  ...LORE_ANNOUNCER_VOICE_IDS,
];

export const LORE_ANNOUNCER_AUDIO_PATHS: Readonly<Record<LoreAnnouncerVoiceId, string>> = {
  sovereign_awakening: '/audio/announcer/sovereign-awakening.mp3',
  epochal_rewind: '/audio/announcer/epochal-rewind.mp3',
  seal_resonance: '/audio/announcer/seal-resonance.mp3',
};

export const LORE_ANNOUNCER_AUDIO_PATHS_ZH: Readonly<Record<LoreAnnouncerVoiceId, string>> = {
  sovereign_awakening: '/audio/announcer/zh/sovereign-awakening.mp3',
  epochal_rewind: '/audio/announcer/zh/epochal-rewind.mp3',
  seal_resonance: '/audio/announcer/zh/seal-resonance.mp3',
};

const LORE_ANNOUNCER_SET: ReadonlySet<string> = new Set<string>(LORE_ANNOUNCER_VOICE_IDS);

export type PlayableVoiceId = PlayableAnnouncerVoiceId | LoreAnnouncerVoiceId;
export function hasVoiceClip(id: ExtendedAnnouncerVoiceId): id is PlayableVoiceId {
  return hasAnnouncerAudio(id) || LORE_ANNOUNCER_SET.has(id);
}

export function resolveAnnouncerAudioPath(id: PlayableVoiceId, locale: AudioLocale = 'en'): string {
  if (LORE_ANNOUNCER_SET.has(id)) {
    const loreId = id as LoreAnnouncerVoiceId;
    return locale === 'zh-CN'
      ? LORE_ANNOUNCER_AUDIO_PATHS_ZH[loreId]
      : LORE_ANNOUNCER_AUDIO_PATHS[loreId];
  }
  return getAnnouncerAudioPath(id as PlayableAnnouncerVoiceId, locale);
}

const ACT5_MISSION_SET: ReadonlySet<string> = new Set<string>(ACT5_CHAPTER_IDS);

export interface LoreBgmContext {
  readonly cycle?: CampaignCycle;
  readonly currentTownId?: PveTownId;
  readonly activeBossKind?: EnemyArchetypeId | null;
  readonly activeCutsceneScriptId?: string | null;
}

export function resolveLoreBgmTrack(
  phase: GamePhase | null,
  hasActiveBoss = false,
  missionId?: CampaignMissionId | null,
  loreCtx?: LoreBgmContext,
): ExtendedBgmTrackId {
  if (phase === null) return 'lobby';

  const isAct5Mission = Boolean(missionId && ACT5_MISSION_SET.has(missionId));
  const isVellumBoss =
    hasActiveBoss &&
    (loreCtx?.activeBossKind === 'censor_vellum' ||
      missionId === 'ch20_unwritten_dawn' ||
      missionId === 'ch19_twenty_tick_sanctuary');

  if (isVellumBoss) return 'vellum';
  if (
    isAct5Mission &&
    (phase === 'STORY_BRIEFING' ||
      phase === 'ROUND_ACTIVE' ||
      phase === 'WAVE_CLEAR' ||
      phase === 'CHAPTER_COMPLETE')
  ) {
    return 'vellum';
  }

  if (loreCtx?.activeCutsceneScriptId && loreCtx.activeCutsceneScriptId.includes('rewind')) {
    return 'rewind';
  }

  if (
    phase === 'PVE_TOWN' &&
    (loreCtx?.currentTownId === 'town_starlight_cloister' || loreCtx?.cycle === 'chronicle_2')
  ) {
    return 'rewind';
  }

  if (
    loreCtx?.cycle === 'chronicle_2' &&
    (phase === 'WORLD_MAP' || phase === 'STORY_BRIEFING' || phase === 'PVE_CROSSROADS')
  ) {
    return 'rewind';
  }

  return resolveBgmTrackForPhase(phase, hasActiveBoss, missionId);
}
