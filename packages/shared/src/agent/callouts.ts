import { z } from 'zod';
import { type SafeEmojiSchema } from '../rules.js';
import type { SpeechBubbleTone } from '../sensory/events.js';

// ---------------------------------------------------------------------------
// Bilingual Safe Preset Callouts (Zero Free-Text Spectator Banter)
// ---------------------------------------------------------------------------

export type SafeEmoji = z.infer<typeof SafeEmojiSchema>;

export const CALLOUT_PRESET_IDS = [
  'gl_hf',
  'rush_in',
  'hold_distance',
  'edge_pressure',
  'item_contest',
  'ult_ready',
  'nice_clash',
  'need_revive',
  'focus_objective',
  'wish_counter',
  'gg_well_played',
  'dm_wave_incoming',
  'dm_hazard_warning',
  'dm_boss_curse',
] as const;

export type CalloutPresetId = (typeof CALLOUT_PRESET_IDS)[number];
export const CalloutPresetIdSchema = z.enum(CALLOUT_PRESET_IDS);

export interface CalloutPresetEntry {
  readonly id: CalloutPresetId;
  readonly en: string;
  readonly zhCN: string;
  readonly tone: SpeechBubbleTone;
  readonly emoji: SafeEmoji;
}

export const CALLOUT_PRESET_CATALOG: readonly CalloutPresetEntry[] = [
  {
    id: 'gl_hf',
    en: 'Good luck, have fun!',
    zhCN: '祝你好运，痛快一战！',
    tone: 'chronicler',
    emoji: '🤝',
  },
  {
    id: 'rush_in',
    en: 'Closing in — no breathing room!',
    zhCN: '全速突进，不给喘息机会！',
    tone: 'taunt',
    emoji: '⚡',
  },
  {
    id: 'hold_distance',
    en: 'Holding spacing — come and catch me!',
    zhCN: '拉扯控距，有本事追上来！',
    tone: 'taunt',
    emoji: '🎯',
  },
  {
    id: 'edge_pressure',
    en: 'Edge pressure locked — mind the drop!',
    zhCN: '封锁崖边，小心脚下深渊！',
    tone: 'taunt',
    emoji: '🌊',
  },
  {
    id: 'item_contest',
    en: 'That stage pickup is mine!',
    zhCN: '这件舞台道具归我了！',
    tone: 'taunt',
    emoji: '📦',
  },
  {
    id: 'ult_ready',
    en: 'Ultimate charged — brace yourself!',
    zhCN: '终极大招就绪，准备接招！',
    tone: 'taunt',
    emoji: '🔥',
  },
  {
    id: 'nice_clash',
    en: 'What a clash!',
    zhCN: '好一场硬碰硬的交锋！',
    tone: 'chronicler',
    emoji: '💥',
  },
  {
    id: 'need_revive',
    en: 'Downed — need a revive!',
    zhCN: '我倒下了，快拉我一把！',
    tone: 'panic',
    emoji: '🆘',
  },
  {
    id: 'focus_objective',
    en: 'Locking onto the stage objective!',
    zhCN: '全员集火推进当前目标！',
    tone: 'chronicler',
    emoji: '🚩',
  },
  {
    id: 'wish_counter',
    en: 'Rule wish incoming — adapt to this!',
    zhCN: '猴爪反制愿望降临，准备接招！',
    tone: 'taunt',
    emoji: '🐒',
  },
  {
    id: 'gg_well_played',
    en: 'GG — well played!',
    zhCN: '承让了，精彩的对局！',
    tone: 'chronicler',
    emoji: '🏆',
  },
  {
    id: 'dm_wave_incoming',
    en: 'Reinforcements deployed — hold the line!',
    zhCN: '伏兵编队出击，看看你们怎么守！',
    tone: 'taunt',
    emoji: '💀',
  },
  {
    id: 'dm_hazard_warning',
    en: 'Arena cataclysm incoming — scatter!',
    zhCN: '天灾机关降临，快闪开！',
    tone: 'panic',
    emoji: '☄️',
  },
  {
    id: 'dm_boss_curse',
    en: 'The Boss Curse seals your fate!',
    zhCN: '首领诅咒降临，迎战狂暴！',
    tone: 'taunt',
    emoji: '👑',
  },
] as const;

export const CALLOUT_PRESET_BY_ID: Readonly<Record<CalloutPresetId, CalloutPresetEntry>> =
  Object.fromEntries(CALLOUT_PRESET_CATALOG.map((entry) => [entry.id, entry])) as Record<
    CalloutPresetId,
    CalloutPresetEntry
  >;

export function getCalloutPreset(id: CalloutPresetId): CalloutPresetEntry {
  return CALLOUT_PRESET_BY_ID[id];
}
