import { FINALE_CAMPAIGN_CHAPTER } from './chapterFinale.js';
import { ACT1_CAMPAIGN_CHAPTERS } from './chaptersAct1.js';
import { ACT2_CAMPAIGN_CHAPTERS } from './chaptersAct2.js';
import { ACT3_CAMPAIGN_CHAPTERS } from './chaptersAct3.js';
import { ACT4_CAMPAIGN_CHAPTERS } from './chaptersAct4.js';
import { EXPANSION_EARLY_CHAPTERS } from './chaptersExpansionEarly.js';
import { EXPANSION_LATE_CHAPTERS } from './chaptersExpansionLate.js';
import { EARLY_SIDE_QUEST_MISSIONS } from './sideQuestsEarly.js';
import { LATE_SIDE_QUEST_MISSIONS } from './sideQuestsLate.js';
import {
  CAMPAIGN_MISSION_IDS,
  DEFAULT_CAMPAIGN_MISSION_ID,
  MAIN_CHAPTER_IDS,
  SIDE_QUEST_IDS,
  type CampaignMissionDef,
  type CampaignMissionId,
  type MainChapterId,
  type SideQuestId,
} from './types.js';

// ---------------------------------------------------------------------------
// Unified Campaign & Side-Quest Mission Registry (12 Main + 4 Side Quests)
// ---------------------------------------------------------------------------

export const MAIN_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  ACT1_CAMPAIGN_CHAPTERS[0]!, // 1: ch1_crownhold_keep
  EXPANSION_EARLY_CHAPTERS[0]!, // 2: ch_1b_river_rapids
  ACT1_CAMPAIGN_CHAPTERS[1]!, // 3: ch2_emerald_canopy
  ACT2_CAMPAIGN_CHAPTERS[0]!, // 4: ch3_sky_citadel
  EXPANSION_EARLY_CHAPTERS[1]!, // 5: ch_2b_goblin_siege
  ACT2_CAMPAIGN_CHAPTERS[1]!, // 6: ch4_frostpeak_glacier
  ACT3_CAMPAIGN_CHAPTERS[0]!, // 7: ch5_magma_foundry
  ACT3_CAMPAIGN_CHAPTERS[1]!, // 8: ch6_neon_arcade
  EXPANSION_LATE_CHAPTERS[0]!, // 9: ch_3b_necromancer_crypt
  ACT4_CAMPAIGN_CHAPTERS[0]!, // 10: ch7_sunken_abyss
  EXPANSION_LATE_CHAPTERS[1]!, // 11: ch_4a_astral_gauntlet
  FINALE_CAMPAIGN_CHAPTER, // 12: ch8_astral_colosseum
];

export const SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  ...EARLY_SIDE_QUEST_MISSIONS,
  ...LATE_SIDE_QUEST_MISSIONS,
];

export const CAMPAIGN_MISSIONS: readonly CampaignMissionDef[] = [
  ...MAIN_CAMPAIGN_CHAPTERS,
  ...SIDE_QUEST_MISSIONS,
];

export const CAMPAIGN_MISSION_BY_ID: Readonly<Record<CampaignMissionId, CampaignMissionDef>> =
  Object.fromEntries(CAMPAIGN_MISSIONS.map((m) => [m.id, m])) as Record<
    CampaignMissionId,
    CampaignMissionDef
  >;

const MAIN_CHAPTER_SET: ReadonlySet<string> = new Set<string>(MAIN_CHAPTER_IDS);
const SIDE_QUEST_SET: ReadonlySet<string> = new Set<string>(SIDE_QUEST_IDS);
const CAMPAIGN_MISSION_SET: ReadonlySet<string> = new Set<string>(CAMPAIGN_MISSION_IDS);

export function isMainChapterId(value: unknown): value is MainChapterId {
  return typeof value === 'string' && MAIN_CHAPTER_SET.has(value);
}

export function isSideQuestId(value: unknown): value is SideQuestId {
  return typeof value === 'string' && SIDE_QUEST_SET.has(value);
}

export function isCampaignMissionId(value: unknown): value is CampaignMissionId {
  return typeof value === 'string' && CAMPAIGN_MISSION_SET.has(value);
}

export function normalizeCampaignMissionId(input: unknown): CampaignMissionId {
  return isCampaignMissionId(input) ? input : DEFAULT_CAMPAIGN_MISSION_ID;
}

export function getCampaignMission(id: CampaignMissionId): CampaignMissionDef {
  return CAMPAIGN_MISSION_BY_ID[id];
}

export function getNextMainChapterId(current: MainChapterId): MainChapterId | null {
  const idx = MAIN_CHAPTER_IDS.indexOf(current);
  if (idx < 0 || idx + 1 >= MAIN_CHAPTER_IDS.length) {
    return null;
  }
  return MAIN_CHAPTER_IDS[idx + 1] ?? null;
}
