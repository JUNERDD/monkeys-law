import { isValidFastPveDmSummary } from '../agent/pveDm.js';
import { PVE_ROAD_ACTIONS } from '../campaign/scrollStageTypes.js';
import {
  CAMPAIGN_MISSION_IDS,
  CAMPAIGN_RELIC_IDS,
  EASTER_EGG_IDS,
  MAIN_CHAPTER_IDS,
  PVE_ENCOUNTER_KINDS,
  SIDE_QUEST_IDS,
} from '../campaign/types.js';
import { DIFFICULTY_LEVELS } from '../difficulty.js';
import {
  hasOnlyKnownKeys,
  isFiniteNum,
  isInSet,
  isIntInRange,
  isNonNegInt,
  isNonNegNum,
  isPlainRecord,
  isPosInt,
  isPosNum,
  isStrLen,
  isStringArrayInSet,
} from './fastPrimitives.js';
import {
  isStringArrayLen,
  isValidFastCrossroadsState,
  isValidFastCutsceneState,
  isValidFastEpochState,
  isValidFastForgedGear,
  isValidFastHeroProgress,
  isValidFastPveTownFields,
} from './fastPveTownValidators.js';

const MISSION_ID_SET = new Set<string>(CAMPAIGN_MISSION_IDS);
const DIFFICULTY_SET = new Set<string>(DIFFICULTY_LEVELS);
const PVE_ENCOUNTER_SET = new Set<string>(PVE_ENCOUNTER_KINDS);
const RELIC_ID_SET = new Set<string>(CAMPAIGN_RELIC_IDS);
const MAIN_CHAPTER_SET = new Set<string>(MAIN_CHAPTER_IDS);
const SIDE_QUEST_SET = new Set<string>(SIDE_QUEST_IDS);
const EASTER_EGG_SET = new Set<string>(EASTER_EGG_IDS);

const PVE_ROAD_ACTION_SET = new Set<string>(PVE_ROAD_ACTIONS);
const PVE_OBJ_OPT_KEYS = ['timeLeftSec', 'focusX', 'focusY', 'focusZ', 'roadAction'] as const;
const DIALOGUE_OPT_KEYS = ['audioClipId'] as const;
const PVE_STATE_OPT_KEYS = [
  'objective',
  'sideObjective',
  'dialogueLines',
  'dialogueIndex',
  'storySource',
  'relicChoices',
  'relicPickedId',
  'unlockedSideQuestId',
  'nextMissionId',
  'oracleProphecy',
  'stageStyle',
  'scrollBounds',
  'currentNodeId',
  'unlockedNodeIds',
  'completedNodeIds',
  'partyGold',
  'heroProgress',
  'forgedGear',
  'crossroads',
  'currentTownId',
  'talkedNpcIds',
  'activeTownBuff',
  'activeBounties',
  'completedBountyIds',
  'purchasedCurioIds',
  'epochState',
  'activeCutscene',
  'dmState',
] as const;

function isValidFastPveObjective(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isInSet(val.kind, PVE_ENCOUNTER_SET) &&
    isStrLen(val.label, 1, 96) &&
    isStrLen(val.labelZh, 1, 96) &&
    isNonNegNum(val.progress) &&
    isPosNum(val.target) &&
    (val.timeLeftSec === undefined || isNonNegNum(val.timeLeftSec)) &&
    (val.focusX === undefined || isFiniteNum(val.focusX)) &&
    (val.focusY === undefined || isFiniteNum(val.focusY)) &&
    (val.focusZ === undefined || isFiniteNum(val.focusZ)) &&
    (val.roadAction === undefined || isInSet(val.roadAction, PVE_ROAD_ACTION_SET)) &&
    hasOnlyKnownKeys(val, 5, PVE_OBJ_OPT_KEYS)
  );
}

function isValidFastPveSideObjective(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 48) &&
    isStrLen(val.title, 1, 64) &&
    isStrLen(val.titleZh, 1, 64) &&
    isNonNegNum(val.progress) &&
    isPosNum(val.target) &&
    (val.status === 'active' || val.status === 'completed' || val.status === 'failed') &&
    hasOnlyKnownKeys(val, 6)
  );
}

function isValidFastDialogueLine(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.speaker, 1, 48) &&
    isStrLen(val.speakerZh, 1, 48) &&
    isStrLen(val.portraitId, 1, 64) &&
    isStrLen(val.text, 1, 240) &&
    isStrLen(val.textZh, 1, 240) &&
    (val.audioClipId === undefined || isStrLen(val.audioClipId, 1, 64)) &&
    hasOnlyKnownKeys(val, 5, DIALOGUE_OPT_KEYS)
  );
}

function isValidFastOracleProphecy(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.title, 1, 64) &&
    isStrLen(val.titleZh, 1, 64) &&
    isStrLen(val.text, 1, 240) &&
    isStrLen(val.textZh, 1, 240) &&
    (val.source === 'gemini' || val.source === 'fallback') &&
    hasOnlyKnownKeys(val, 5)
  );
}

function isValidFastScrollBounds(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isFiniteNum(val.minX) &&
    isFiniteNum(val.maxX) &&
    val.minX < val.maxX &&
    typeof val.locked === 'boolean' &&
    typeof val.goArrow === 'boolean' &&
    isNonNegInt(val.zoneIndex) &&
    isPosInt(val.totalZones) &&
    hasOnlyKnownKeys(val, 6)
  );
}

export function isValidFastPveState(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  if (
    !isInSet(val.missionId, MISSION_ID_SET) ||
    typeof val.isSideQuest !== 'boolean' ||
    !isIntInRange(val.chapterNumber, 0, 24) ||
    !isStrLen(val.chapterTitle, 1, 64) ||
    !isStrLen(val.chapterTitleZh, 1, 64) ||
    !isInSet(val.difficulty, DIFFICULTY_SET) ||
    !isIntInRange(val.waveIndex, 0, 12) ||
    !isIntInRange(val.totalWaves, 1, 12) ||
    !isNonNegInt(val.enemiesRemaining) ||
    !isNonNegInt(val.enemiesDefeatedTotal) ||
    !isStringArrayInSet(val.activeRelicIds, RELIC_ID_SET, 16) ||
    !isStringArrayInSet(val.completedChapters, MAIN_CHAPTER_SET, 24) ||
    !isStringArrayInSet(val.completedSideQuests, SIDE_QUEST_SET, 12) ||
    !isStringArrayInSet(val.discoveredSecrets, EASTER_EGG_SET, 18) ||
    typeof val.trueEndingUnlocked !== 'boolean' ||
    !isNonNegNum(val.campaignElapsedSec)
  ) {
    return false;
  }
  if (val.objective !== undefined && !isValidFastPveObjective(val.objective)) return false;
  if (val.sideObjective !== undefined && !isValidFastPveSideObjective(val.sideObjective)) {
    return false;
  }
  if (val.dialogueLines !== undefined) {
    if (!Array.isArray(val.dialogueLines) || val.dialogueLines.length > 10) return false;
    for (let i = 0; i < val.dialogueLines.length; i++) {
      if (!isValidFastDialogueLine(val.dialogueLines[i])) return false;
    }
  }
  if (val.dialogueIndex !== undefined && !isNonNegInt(val.dialogueIndex)) return false;
  if (
    val.storySource !== undefined &&
    val.storySource !== 'gemini' &&
    val.storySource !== 'fallback'
  ) {
    return false;
  }
  if (val.relicChoices !== undefined && !isStringArrayInSet(val.relicChoices, RELIC_ID_SET, 3)) {
    return false;
  }
  if (
    val.relicPickedId !== undefined &&
    val.relicPickedId !== null &&
    !isInSet(val.relicPickedId, RELIC_ID_SET)
  ) {
    return false;
  }
  if (
    val.unlockedSideQuestId !== undefined &&
    val.unlockedSideQuestId !== null &&
    !isInSet(val.unlockedSideQuestId, SIDE_QUEST_SET)
  ) {
    return false;
  }
  if (
    val.nextMissionId !== undefined &&
    val.nextMissionId !== null &&
    !isInSet(val.nextMissionId, MISSION_ID_SET)
  ) {
    return false;
  }
  if (val.oracleProphecy !== undefined && !isValidFastOracleProphecy(val.oracleProphecy)) {
    return false;
  }
  if (
    val.stageStyle !== undefined &&
    val.stageStyle !== 'arena' &&
    val.stageStyle !== 'belt_scroll' &&
    val.stageStyle !== 'walkable_town'
  ) {
    return false;
  }
  if (val.scrollBounds !== undefined && !isValidFastScrollBounds(val.scrollBounds)) return false;
  if (val.currentNodeId !== undefined && !isStrLen(val.currentNodeId, 1, 64)) return false;
  if (val.unlockedNodeIds !== undefined && !isStringArrayLen(val.unlockedNodeIds, 1, 64, 64)) {
    return false;
  }
  if (val.completedNodeIds !== undefined && !isStringArrayLen(val.completedNodeIds, 1, 64, 64)) {
    return false;
  }
  if (val.partyGold !== undefined && !isNonNegInt(val.partyGold)) return false;
  if (val.heroProgress !== undefined) {
    if (!isPlainRecord(val.heroProgress)) return false;
    const keys = Object.keys(val.heroProgress);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]!;
      if (!isStrLen(k, 1, 64) || !isValidFastHeroProgress(val.heroProgress[k])) return false;
    }
  }
  if (val.forgedGear !== undefined) {
    if (!Array.isArray(val.forgedGear) || val.forgedGear.length > 24) return false;
    for (let i = 0; i < val.forgedGear.length; i++) {
      if (!isValidFastForgedGear(val.forgedGear[i])) return false;
    }
  }
  if (val.crossroads !== undefined && !isValidFastCrossroadsState(val.crossroads)) return false;
  if (!isValidFastPveTownFields(val)) return false;
  if (val.epochState !== undefined && !isValidFastEpochState(val.epochState)) return false;
  if (val.activeCutscene !== undefined && !isValidFastCutsceneState(val.activeCutscene)) {
    return false;
  }
  if (val.dmState !== undefined && !isValidFastPveDmSummary(val.dmState)) {
    return false;
  }
  return hasOnlyKnownKeys(val, 16, PVE_STATE_OPT_KEYS);
}
