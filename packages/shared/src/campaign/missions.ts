import { FINALE_CAMPAIGN_CHAPTER } from './chapterFinale.js';
import { ACT1_CAMPAIGN_CHAPTERS } from './chaptersAct1.js';
import { ACT2_CAMPAIGN_CHAPTERS } from './chaptersAct2.js';
import { ACT3_CAMPAIGN_CHAPTERS } from './chaptersAct3.js';
import { ACT4_CAMPAIGN_CHAPTERS } from './chaptersAct4.js';
import { ACT5_CAMPAIGN_CHAPTERS } from './chaptersAct5.js';
import { EXPANSION_EARLY_CHAPTERS } from './chaptersExpansionEarly.js';
import { EXPANSION_HARBOR_CHAPTERS } from './chaptersExpansionHarbor.js';
import { EXPANSION_LATE_CHAPTERS } from './chaptersExpansionLate.js';
import { EXPANSION_SUNSPIRE_CHAPTERS } from './chaptersExpansionSunspire.js';
import type { CampaignCycle } from './epochTypes.js';
import { CYCLE2_SIDE_QUEST_MISSIONS } from './sideQuestsCycle2.js';
import { EARLY_SIDE_QUEST_MISSIONS } from './sideQuestsEarly.js';
import { EXPANSION_SIDE_QUEST_MISSIONS } from './sideQuestsExpansion.js';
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
// Unified Campaign & Side-Quest Mission Registry (20 Main + 10 Side Quests)
// ---------------------------------------------------------------------------

export const MAIN_CAMPAIGN_CHAPTERS: readonly CampaignMissionDef[] = [
  ACT1_CAMPAIGN_CHAPTERS[0]!, // 1: ch1_crownhold_keep
  EXPANSION_EARLY_CHAPTERS[0]!, // 2: ch_1b_river_rapids
  ACT1_CAMPAIGN_CHAPTERS[1]!, // 3: ch2_emerald_canopy
  ACT2_CAMPAIGN_CHAPTERS[0]!, // 4: ch3_sky_citadel
  EXPANSION_EARLY_CHAPTERS[1]!, // 5: ch_2b_goblin_siege
  ACT2_CAMPAIGN_CHAPTERS[1]!, // 6: ch4_frostpeak_glacier
  EXPANSION_SUNSPIRE_CHAPTERS[0]!, // 7: ch_2c_sunspire_caravan
  EXPANSION_SUNSPIRE_CHAPTERS[1]!, // 8: ch_2d_mirage_citadel
  ACT3_CAMPAIGN_CHAPTERS[0]!, // 9: ch5_magma_foundry
  ACT3_CAMPAIGN_CHAPTERS[1]!, // 10: ch6_neon_arcade
  EXPANSION_HARBOR_CHAPTERS[0]!, // 11: ch_3c_clockwork_docks
  EXPANSION_LATE_CHAPTERS[0]!, // 12: ch_3b_necromancer_crypt
  ACT4_CAMPAIGN_CHAPTERS[0]!, // 13: ch7_sunken_abyss
  EXPANSION_LATE_CHAPTERS[1]!, // 14: ch_4a_astral_gauntlet
  EXPANSION_HARBOR_CHAPTERS[1]!, // 15: ch_4b_obsidian_tribunal
  FINALE_CAMPAIGN_CHAPTER, // 16: ch8_astral_colosseum
  ...ACT5_CAMPAIGN_CHAPTERS, // 17..20: ch17..ch20
];

export const SIDE_QUEST_MISSIONS: readonly CampaignMissionDef[] = [
  ...EARLY_SIDE_QUEST_MISSIONS,
  ...LATE_SIDE_QUEST_MISSIONS,
  ...EXPANSION_SIDE_QUEST_MISSIONS,
  ...CYCLE2_SIDE_QUEST_MISSIONS,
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

/**
 * Resolves the next main chapter id for the given campaign cycle.
 * In `chronicle_1` and `chronicle_2`, progression halts at Ch 16 (`ch8_astral_colosseum`)
 * until the lawful T_apex fork transitions into `convergence_act5`, which then advances Ch 17 -> Ch 20.
 */
export function getNextMainChapterId(
  current: MainChapterId,
  cycle: CampaignCycle = 'chronicle_1',
): MainChapterId | null {
  if (current === 'ch8_astral_colosseum') {
    return cycle === 'convergence_act5' ? 'ch17_shattered_chancellery' : null;
  }
  const idx = MAIN_CHAPTER_IDS.indexOf(current);
  if (idx < 0 || idx + 1 >= MAIN_CHAPTER_IDS.length) {
    return null;
  }
  return MAIN_CHAPTER_IDS[idx + 1] ?? null;
}
