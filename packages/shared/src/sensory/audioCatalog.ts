import { z } from 'zod';

// ---------------------------------------------------------------------------
// Unified Audio Catalog (Mod SFX, Engine SFX, Announcer Voices, BGM, Story)
// ---------------------------------------------------------------------------

export const MOD_SFX_IDS = [
  'boing',
  'bonk',
  'honk',
  'slip',
  'boom',
  'zap',
  'whoosh',
  'fanfare',
  'trombone',
  'pop',
  'gong',
  'laugh',
] as const;

export type ModSfxId = (typeof MOD_SFX_IDS)[number];
export const ModSfxIdSchema = z.enum(MOD_SFX_IDS);

export const ENGINE_SFX_IDS = [
  // Core Engine / UI SFX
  'dash_whoosh',
  'slap_bonk',
  'knockback_heavy',
  'fall_scream_whistle',
  'lava_splash',
  'ko_horn',
  'card_flip',
  'card_legendary',
  'rule_evict_shred',
  'countdown_tick',
  'countdown_go',
  // Platform-Fighter Combat & Stage SFX
  'hit_light',
  'hit_heavy',
  'hit_smash',
  'meteor_spike',
  'parry_clang',
  'shield_break',
  'jump_whoosh',
  'double_jump',
  'item_pickup',
  'bomb_explode',
  'star_ko_ding',
  // Environmental Scenery & Prop Destruction SFX
  'wood_crack',
  'wood_shatter',
  'stone_crack',
  'stone_shatter',
  'glass_shatter',
  'barrel_ignite',
  'crystal_shatter',
  // Combo, Skill, Ultimate, Weapon & Arena Event SFX
  'combo_hit',
  'skill_cast',
  'ultimate_burst',
  'ultimate_ready',
  'katana_slash',
  'railgun_fire',
  'frost_cast',
  'event_alert',
  // 2.5D Belt-Scroll PvE, KO Juice, Loot, Magic & Crossroads SFX
  'enemy_ko_crunch',
  'boss_explode_chain',
  'ko_cannon_blast',
  'loot_gold_chime',
  'chest_smash_open',
  'food_chomp',
  'potion_gulp',
  'magic_cast',
  'go_arrow_horn',
  'level_up_fanfare',
  'bargain_seal',
  'titan_transform',
  // Restrained Non-Verbal Character Micro-SFX
  'char_effort',
  'char_hop',
  'char_hurt',
  'char_focus',
  'char_ko',
  // Ink Forge Sketchcraft SFX
  'chalk_draw',
  'chalk_peel',
  'chalk_erase',
] as const;

export type EngineSfxId = (typeof ENGINE_SFX_IDS)[number];
export const EngineSfxIdSchema = z.enum(ENGINE_SFX_IDS);

export const SFX_IDS = [...MOD_SFX_IDS, ...ENGINE_SFX_IDS] as const;
export type SfxId = ModSfxId | EngineSfxId;
export const SfxIdSchema = z.enum(SFX_IDS);

export const ANNOUNCER_VOICE_IDS = [
  'announce_ready',
  'announce_fight',
  'announce_ko',
  'announce_double_ko',
  'announce_star_ko',
  'announce_monkeys_paw',
  'announce_sudden_death',
  'announce_victory',
  // Combo, Ultimate, Arena Event
  'announce_combo',
  'announce_ultimate',
  'announce_event',
  // Co-op PvE Campaign, Bosses, Side Quests & Easter Eggs
  'announce_wave_start',
  'announce_boss_warning',
  'announce_boss_enrage',
  'announce_chapter_clear',
  'announce_campaign_victory',
  'announce_team_defeat',
  'announce_side_quest_clear',
  'announce_easter_egg',
  // 2.5D Belt-Scroll & RPG Callouts
  'go_arrow',
  'boss_defeated',
  'ally_down',
  'level_up',
] as const;

export type AnnouncerVoiceId = (typeof ANNOUNCER_VOICE_IDS)[number];
export const AnnouncerVoiceIdSchema = z.enum(ANNOUNCER_VOICE_IDS);

export const ANNOUNCER_AUDIO_PATHS: Readonly<Record<AnnouncerVoiceId, string>> = {
  announce_ready: '/audio/announcer/ready.mp3',
  announce_fight: '/audio/announcer/fight.mp3',
  announce_ko: '/audio/announcer/ko.mp3',
  announce_double_ko: '/audio/announcer/double-ko.mp3',
  announce_star_ko: '/audio/announcer/star-ko.mp3',
  announce_monkeys_paw: '/audio/announcer/monkeys-paw.mp3',
  announce_sudden_death: '/audio/announcer/sudden-death.mp3',
  announce_victory: '/audio/announcer/victory.mp3',
  announce_combo: '/audio/announcer/combo.mp3',
  announce_ultimate: '/audio/announcer/ultimate.mp3',
  announce_event: '/audio/announcer/event.mp3',
  announce_wave_start: '/audio/announcer/wave-start.mp3',
  announce_boss_warning: '/audio/announcer/boss-warning.mp3',
  announce_boss_enrage: '/audio/announcer/boss-enrage.mp3',
  announce_chapter_clear: '/audio/announcer/chapter-clear.mp3',
  announce_campaign_victory: '/audio/announcer/campaign-victory.mp3',
  announce_team_defeat: '/audio/announcer/team-defeat.mp3',
  announce_side_quest_clear: '/audio/announcer/side-quest-clear.mp3',
  announce_easter_egg: '/audio/announcer/easter-egg.mp3',
  go_arrow: '/audio/announcer/go-arrow.mp3',
  boss_defeated: '/audio/announcer/boss-defeated.mp3',
  ally_down: '/audio/announcer/ally-down.mp3',
  level_up: '/audio/announcer/level-up.mp3',
};

export const ANNOUNCER_AUDIO_PATHS_ZH: Readonly<Record<AnnouncerVoiceId, string>> = {
  announce_ready: '/audio/announcer/zh/ready.mp3',
  announce_fight: '/audio/announcer/zh/fight.mp3',
  announce_ko: '/audio/announcer/zh/ko.mp3',
  announce_double_ko: '/audio/announcer/zh/double-ko.mp3',
  announce_star_ko: '/audio/announcer/zh/star-ko.mp3',
  announce_monkeys_paw: '/audio/announcer/zh/monkeys-paw.mp3',
  announce_sudden_death: '/audio/announcer/zh/sudden-death.mp3',
  announce_victory: '/audio/announcer/zh/victory.mp3',
  announce_combo: '/audio/announcer/zh/combo.mp3',
  announce_ultimate: '/audio/announcer/zh/ultimate.mp3',
  announce_event: '/audio/announcer/zh/event.mp3',
  announce_wave_start: '/audio/announcer/zh/wave-start.mp3',
  announce_boss_warning: '/audio/announcer/zh/boss-warning.mp3',
  announce_boss_enrage: '/audio/announcer/zh/boss-enrage.mp3',
  announce_chapter_clear: '/audio/announcer/zh/chapter-clear.mp3',
  announce_campaign_victory: '/audio/announcer/zh/campaign-victory.mp3',
  announce_team_defeat: '/audio/announcer/zh/team-defeat.mp3',
  announce_side_quest_clear: '/audio/announcer/zh/side-quest-clear.mp3',
  announce_easter_egg: '/audio/announcer/zh/easter-egg.mp3',
  go_arrow: '/audio/announcer/zh/go-arrow.mp3',
  boss_defeated: '/audio/announcer/zh/boss-defeated.mp3',
  ally_down: '/audio/announcer/zh/ally-down.mp3',
  level_up: '/audio/announcer/zh/level-up.mp3',
};

export function getAnnouncerAudioPath(id: AnnouncerVoiceId, locale: 'en' | 'zh-CN' = 'en'): string {
  return locale === 'zh-CN' ? ANNOUNCER_AUDIO_PATHS_ZH[id] : ANNOUNCER_AUDIO_PATHS[id];
}

export const BGM_TRACK_IDS = [
  'lobby',
  'battle',
  'story',
  'boss',
  'overworld',
  'crossroads',
  'boss_final',
] as const;
export type BgmTrackId = (typeof BGM_TRACK_IDS)[number];
export const BgmTrackIdSchema = z.enum(BGM_TRACK_IDS);
export const BGM_AUDIO_PATHS: Readonly<Record<BgmTrackId, string>> = {
  lobby: '/audio/bgm/bgm-lobby.mp3',
  battle: '/audio/bgm/bgm-battle.mp3',
  story: '/audio/bgm/bgm-story.mp3',
  boss: '/audio/bgm/bgm-boss.mp3',
  overworld: '/audio/bgm/bgm-overworld.mp3',
  crossroads: '/audio/bgm/bgm-crossroads.mp3',
  boss_final: '/audio/bgm/bgm-boss-final.mp3',
};

export const STORY_INTRO_CLIP_IDS = [
  'ch1-intro',
  'ch2-intro',
  'ch3-intro',
  'ch4-intro',
  'ch5-intro',
  'ch6-intro',
  'ch7-intro',
  'ch8-intro',
] as const;
export type StoryIntroClipId = (typeof STORY_INTRO_CLIP_IDS)[number];
export const StoryIntroClipIdSchema = z.enum(STORY_INTRO_CLIP_IDS);

export const STORY_INTRO_AUDIO_PATHS: Readonly<Record<StoryIntroClipId, string>> = {
  'ch1-intro': '/audio/story/ch1-intro.mp3',
  'ch2-intro': '/audio/story/ch2-intro.mp3',
  'ch3-intro': '/audio/story/ch3-intro.mp3',
  'ch4-intro': '/audio/story/ch4-intro.mp3',
  'ch5-intro': '/audio/story/ch5-intro.mp3',
  'ch6-intro': '/audio/story/ch6-intro.mp3',
  'ch7-intro': '/audio/story/ch7-intro.mp3',
  'ch8-intro': '/audio/story/ch8-intro.mp3',
};

export const STORY_INTRO_AUDIO_PATHS_ZH: Readonly<Record<StoryIntroClipId, string>> = {
  'ch1-intro': '/audio/story/zh/ch1-intro.mp3',
  'ch2-intro': '/audio/story/zh/ch2-intro.mp3',
  'ch3-intro': '/audio/story/zh/ch3-intro.mp3',
  'ch4-intro': '/audio/story/zh/ch4-intro.mp3',
  'ch5-intro': '/audio/story/zh/ch5-intro.mp3',
  'ch6-intro': '/audio/story/zh/ch6-intro.mp3',
  'ch7-intro': '/audio/story/zh/ch7-intro.mp3',
  'ch8-intro': '/audio/story/zh/ch8-intro.mp3',
};

export function getStoryIntroAudioPath(
  chapterNumber: number,
  locale: 'en' | 'zh-CN' = 'en',
): string {
  const clamped = Math.max(
    1,
    Math.min(8, Math.trunc(Number.isFinite(chapterNumber) ? chapterNumber : 1)),
  );
  const clipId = `ch${clamped}-intro` as StoryIntroClipId;
  return locale === 'zh-CN' ? STORY_INTRO_AUDIO_PATHS_ZH[clipId] : STORY_INTRO_AUDIO_PATHS[clipId];
}

export function getStoryNarrationAudioPath(
  clipId: StoryIntroClipId,
  locale: 'en' | 'zh-CN' = 'en',
): string {
  return locale === 'zh-CN' ? STORY_INTRO_AUDIO_PATHS_ZH[clipId] : STORY_INTRO_AUDIO_PATHS[clipId];
}
