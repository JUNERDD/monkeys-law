import { PVE_GEAR_ELEMENTS } from '../campaign/armory.js';
import { CROSSROADS_ENCOUNTER_IDS, CROSSROADS_WAVE_TWISTS } from '../campaign/crossroadsTypes.js';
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

const MISSION_ID_SET = new Set<string>(CAMPAIGN_MISSION_IDS);
const DIFFICULTY_SET = new Set<string>(DIFFICULTY_LEVELS);
const PVE_ENCOUNTER_SET = new Set<string>(PVE_ENCOUNTER_KINDS);
const RELIC_ID_SET = new Set<string>(CAMPAIGN_RELIC_IDS);
const MAIN_CHAPTER_SET = new Set<string>(MAIN_CHAPTER_IDS);
const SIDE_QUEST_SET = new Set<string>(SIDE_QUEST_IDS);
const EASTER_EGG_SET = new Set<string>(EASTER_EGG_IDS);
const GEAR_ELEMENT_SET = new Set<string>(PVE_GEAR_ELEMENTS);
const CROSSROADS_ENCOUNTER_SET = new Set<string>(CROSSROADS_ENCOUNTER_IDS);
const CROSSROADS_TWIST_SET = new Set<string>(CROSSROADS_WAVE_TWISTS);

const PVE_OBJ_OPT_KEYS = ['timeLeftSec', 'focusX', 'focusY'] as const;
const DIALOGUE_OPT_KEYS = ['audioClipId'] as const;
const CROSSROADS_RES_OPT_KEYS = ['waveTwist', 'forgedGear'] as const;
const CROSSROADS_OPT_KEYS = ['selectedChoiceId', 'customWishText', 'resolution'] as const;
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
] as const;

function isStringArrayLen(val: unknown, minLen: number, maxLen: number, maxItems: number): boolean {
  if (!Array.isArray(val) || val.length > maxItems) return false;
  for (let i = 0; i < val.length; i++) {
    if (!isStrLen(val[i], minLen, maxLen)) return false;
  }
  return true;
}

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

function isValidFastStatBlock(val: unknown, min: number, max: number): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isIntInRange(val.str, min, max) &&
    isIntInRange(val.mag, min, max) &&
    isIntInRange(val.def, min, max) &&
    isIntInRange(val.agi, min, max) &&
    hasOnlyKnownKeys(val, 4)
  );
}

function isValidFastHeroProgress(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isIntInRange(val.level, 1, 99) &&
    isNonNegInt(val.xp) &&
    isPosInt(val.xpToNext) &&
    isIntInRange(val.statPoints, 0, 200) &&
    isValidFastStatBlock(val.stats, 0, 50) &&
    isStrLen(val.equippedWeaponId, 1, 64) &&
    (val.equippedCompanionId === null || isStrLen(val.equippedCompanionId, 1, 64)) &&
    isStringArrayLen(val.unlockedWeaponIds, 1, 64, 32) &&
    isStringArrayLen(val.unlockedCompanionIds, 1, 64, 16) &&
    isIntInRange(val.potions, 0, 9) &&
    isIntInRange(val.tonics, 0, 9) &&
    hasOnlyKnownKeys(val, 11)
  );
}

function isValidFastForgedGear(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 64) &&
    isStrLen(val.name, 1, 64) &&
    isStrLen(val.nameZh, 1, 64) &&
    isStrLen(val.flavor, 1, 160) &&
    isStrLen(val.flavorZh, 1, 160) &&
    (val.slot === 'weapon' || val.slot === 'companion') &&
    isStrLen(val.baseId, 1, 64) &&
    isInSet(val.element, GEAR_ELEMENT_SET) &&
    isValidFastStatBlock(val.statDelta, -10, 15) &&
    isInSet(val.procTag, GEAR_ELEMENT_SET) &&
    isStrLen(val.curseSummary, 1, 120) &&
    isStrLen(val.curseSummaryZh, 1, 120) &&
    hasOnlyKnownKeys(val, 12)
  );
}

function isValidFastCrossroadsChoice(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 48) &&
    isStrLen(val.label, 1, 80) &&
    isStrLen(val.labelZh, 1, 80) &&
    isStrLen(val.description, 1, 160) &&
    isStrLen(val.descriptionZh, 1, 160) &&
    hasOnlyKnownKeys(val, 5)
  );
}

function isValidFastCrossroadsResolution(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.summary, 1, 240) &&
    isStrLen(val.summaryZh, 1, 240) &&
    isIntInRange(val.goldDelta, -9999, 9999) &&
    (val.waveTwist === undefined || isInSet(val.waveTwist, CROSSROADS_TWIST_SET)) &&
    (val.forgedGear === undefined || isValidFastForgedGear(val.forgedGear)) &&
    (val.source === 'gemini' || val.source === 'fallback') &&
    hasOnlyKnownKeys(val, 4, CROSSROADS_RES_OPT_KEYS)
  );
}

function isValidFastCrossroadsState(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  if (
    !isStrLen(val.nodeId, 1, 64) ||
    !isInSet(val.encounterId, CROSSROADS_ENCOUNTER_SET) ||
    !isStrLen(val.npcName, 1, 64) ||
    !isStrLen(val.npcNameZh, 1, 64) ||
    !isStrLen(val.npcEmoji, 1, 8) ||
    !isStrLen(val.prompt, 1, 240) ||
    !isStrLen(val.promptZh, 1, 240) ||
    !isStrLen(val.wishHint, 1, 120) ||
    !isStrLen(val.wishHintZh, 1, 120) ||
    !Array.isArray(val.choices) ||
    val.choices.length > 3 ||
    (val.status !== 'choosing' && val.status !== 'forging' && val.status !== 'resolved') ||
    (val.selectedChoiceId !== undefined &&
      val.selectedChoiceId !== null &&
      !isStrLen(val.selectedChoiceId, 1, 48)) ||
    (val.customWishText !== undefined &&
      val.customWishText !== null &&
      !isStrLen(val.customWishText, 1, 160)) ||
    (val.resolution !== undefined && !isValidFastCrossroadsResolution(val.resolution)) ||
    !hasOnlyKnownKeys(val, 11, CROSSROADS_OPT_KEYS)
  ) {
    return false;
  }
  for (let i = 0; i < val.choices.length; i++) {
    if (!isValidFastCrossroadsChoice(val.choices[i])) return false;
  }
  return true;
}

export function isValidFastPveState(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  if (
    !isInSet(val.missionId, MISSION_ID_SET) ||
    typeof val.isSideQuest !== 'boolean' ||
    !isIntInRange(val.chapterNumber, 0, 12) ||
    !isStrLen(val.chapterTitle, 1, 64) ||
    !isStrLen(val.chapterTitleZh, 1, 64) ||
    !isInSet(val.difficulty, DIFFICULTY_SET) ||
    !isIntInRange(val.waveIndex, 0, 8) ||
    !isIntInRange(val.totalWaves, 1, 8) ||
    !isNonNegInt(val.enemiesRemaining) ||
    !isNonNegInt(val.enemiesDefeatedTotal) ||
    !isStringArrayInSet(val.activeRelicIds, RELIC_ID_SET, 16) ||
    !isStringArrayInSet(val.completedChapters, MAIN_CHAPTER_SET, 12) ||
    !isStringArrayInSet(val.completedSideQuests, SIDE_QUEST_SET, 4) ||
    !isStringArrayInSet(val.discoveredSecrets, EASTER_EGG_SET, 6) ||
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
  if (val.oracleProphecy !== undefined && !isValidFastOracleProphecy(val.oracleProphecy))
    return false;
  if (
    val.stageStyle !== undefined &&
    val.stageStyle !== 'arena' &&
    val.stageStyle !== 'belt_scroll'
  ) {
    return false;
  }
  if (val.scrollBounds !== undefined && !isValidFastScrollBounds(val.scrollBounds)) return false;
  if (val.currentNodeId !== undefined && !isStrLen(val.currentNodeId, 1, 64)) return false;
  if (val.unlockedNodeIds !== undefined && !isStringArrayLen(val.unlockedNodeIds, 1, 64, 32)) {
    return false;
  }
  if (val.completedNodeIds !== undefined && !isStringArrayLen(val.completedNodeIds, 1, 64, 32)) {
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
    if (!Array.isArray(val.forgedGear) || val.forgedGear.length > 16) return false;
    for (let i = 0; i < val.forgedGear.length; i++) {
      if (!isValidFastForgedGear(val.forgedGear[i])) return false;
    }
  }
  if (val.crossroads !== undefined && !isValidFastCrossroadsState(val.crossroads)) return false;
  return hasOnlyKnownKeys(val, 16, PVE_STATE_OPT_KEYS);
}
