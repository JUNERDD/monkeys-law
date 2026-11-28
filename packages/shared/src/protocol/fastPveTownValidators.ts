import { PVE_GEAR_ELEMENTS } from '../campaign/armory.js';
import {
  CROSSROADS_CHOICE_TONES,
  CROSSROADS_ENCOUNTER_IDS,
  CROSSROADS_WAVE_TWISTS,
} from '../campaign/crossroadsTypes.js';
import {
  BLIND_SPOT_FLAG_IDS,
  CAMPAIGN_CYCLES,
  CHRONOMETER_ANCHOR_SOURCES,
  SOVEREIGN_SEAL_IDS,
} from '../campaign/epochTypes.js';
import { STAGE_BEAT_MODES } from '../campaign/stageBeatTypes.js';
import {
  PVE_BOUNTY_IDS,
  PVE_CURIO_OFFER_IDS,
  PVE_KINGDOM_IDS,
  PVE_TOWN_BUFF_IDS,
  PVE_TOWN_IDS,
} from '../campaign/townTypes.js';
import { ALL_TOWN_NPC_IDS } from '../campaign/walkableTownTypes.js';
import { CHALLENGER_FIGHTER_IDS, FIGHTER_IDS } from '../fightersCore.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isInSet,
  isIntInRange,
  isNonNegInt,
  isPlainRecord,
  isPosInt,
  isStrLen,
  isStringArrayInSet,
} from './fastPrimitives.js';

const GEAR_ELEMENT_SET = new Set<string>(PVE_GEAR_ELEMENTS);
const CROSSROADS_ENCOUNTER_SET = new Set<string>(CROSSROADS_ENCOUNTER_IDS);
const CROSSROADS_TWIST_SET = new Set<string>(CROSSROADS_WAVE_TWISTS);
const CROSSROADS_TONE_SET = new Set<string>(CROSSROADS_CHOICE_TONES);
const TOWN_ID_SET = new Set<string>(PVE_TOWN_IDS);
const NPC_ID_SET = new Set<string>(ALL_TOWN_NPC_IDS);
const TOWN_BUFF_ID_SET = new Set<string>(PVE_TOWN_BUFF_IDS);
const BOUNTY_ID_SET = new Set<string>(PVE_BOUNTY_IDS);
const CURIO_OFFER_ID_SET = new Set<string>(PVE_CURIO_OFFER_IDS);
const CAMPAIGN_CYCLE_SET = new Set<string>(CAMPAIGN_CYCLES);
const CHRONOMETER_ANCHOR_SET = new Set<string>(CHRONOMETER_ANCHOR_SOURCES);
const FIGHTER_ID_SET = new Set<string>(FIGHTER_IDS);
const CHALLENGER_ID_SET = new Set<string>(CHALLENGER_FIGHTER_IDS);
const SEAL_ID_SET = new Set<string>(SOVEREIGN_SEAL_IDS);
const BLIND_SPOT_FLAG_SET = new Set<string>(BLIND_SPOT_FLAG_IDS);
const STAGE_BEAT_MODE_SET = new Set<string>(STAGE_BEAT_MODES);

const CROSSROADS_CHOICE_OPT_KEYS = [
  'tone',
  'requiresCycle2Insight',
  'grantsSealId',
  'grantsBlindSpotFlag',
] as const;
const CROSSROADS_RES_OPT_KEYS = ['waveTwist', 'forgedGear'] as const;
const CROSSROADS_OPT_KEYS = ['selectedChoiceId', 'customWishText', 'resolution'] as const;

export function isStringArrayLen(
  val: unknown,
  minLen: number,
  maxLen: number,
  maxItems: number,
): boolean {
  if (!Array.isArray(val) || val.length > maxItems) return false;
  for (let i = 0; i < val.length; i++) {
    if (!isStrLen(val[i], minLen, maxLen)) return false;
  }
  return true;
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

export function isValidFastHeroProgress(val: unknown): boolean {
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

export function isValidFastForgedGear(val: unknown): boolean {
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
    (val.tone === undefined || isInSet(val.tone, CROSSROADS_TONE_SET)) &&
    (val.requiresCycle2Insight === undefined ||
      isInSet(val.requiresCycle2Insight, BLIND_SPOT_FLAG_SET)) &&
    (val.grantsSealId === undefined || isInSet(val.grantsSealId, SEAL_ID_SET)) &&
    (val.grantsBlindSpotFlag === undefined ||
      isInSet(val.grantsBlindSpotFlag, BLIND_SPOT_FLAG_SET)) &&
    hasOnlyKnownKeys(val, 5, CROSSROADS_CHOICE_OPT_KEYS)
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

export function isValidFastCrossroadsState(val: unknown): boolean {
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

export function isValidFastBountyProgress(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isInSet(val.bountyId, BOUNTY_ID_SET) &&
    isNonNegInt(val.progress) &&
    typeof val.completed === 'boolean' &&
    hasOnlyKnownKeys(val, 3)
  );
}

const EPOCH_OPT_KEYS = ['sketchBrawlMatches'] as const;

export function isValidFastEpochState(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  if (
    !isInSet(val.cycle, CAMPAIGN_CYCLE_SET) ||
    !isIntInRange(val.rewindCount, 0, 99) ||
    !isInSet(val.chronometerAnchorSource, CHRONOMETER_ANCHOR_SET) ||
    typeof val.chronometerMainspringSnapped !== 'boolean' ||
    !isStringArrayInSet(val.oracleRememberedHeroIds, FIGHTER_ID_SET, 10) ||
    !isStringArrayInSet(val.plantedSeals, SEAL_ID_SET, 6) ||
    !isStringArrayInSet(val.blindSpotFlags, BLIND_SPOT_FLAG_SET, 16) ||
    !isStringArrayInSet(val.awakenedFighterIds, FIGHTER_ID_SET, 10) ||
    !isStringArrayInSet(val.unlockedChallengerIds, CHALLENGER_ID_SET, 4) ||
    !isPlainRecord(val.realmVeilIntegrity) ||
    (val.sketchBrawlMatches !== undefined && !isIntInRange(val.sketchBrawlMatches, 0, 9999))
  ) {
    return false;
  }
  const veil = val.realmVeilIntegrity;
  for (let i = 0; i < PVE_KINGDOM_IDS.length; i++) {
    const k = PVE_KINGDOM_IDS[i]!;
    if (!Object.hasOwn(veil, k) || !isFiniteInRange(veil[k], 0, 1)) return false;
  }
  if (Object.keys(veil).length !== PVE_KINGDOM_IDS.length) return false;
  return hasOnlyKnownKeys(val, 10, EPOCH_OPT_KEYS);
}

export function isValidFastCutsceneState(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.scriptId, 1, 64) &&
    isIntInRange(val.elapsedTicks, 0, 1800) &&
    typeof val.skippable === 'boolean' &&
    isInSet(val.mode, STAGE_BEAT_MODE_SET) &&
    hasOnlyKnownKeys(val, 4)
  );
}

export function isValidFastPveTownFields(val: Record<string, unknown>): boolean {
  if (val.currentTownId !== undefined && !isInSet(val.currentTownId, TOWN_ID_SET)) {
    return false;
  }
  if (val.talkedNpcIds !== undefined && !isStringArrayInSet(val.talkedNpcIds, NPC_ID_SET, 24)) {
    return false;
  }
  if (val.activeTownBuff !== undefined && !isInSet(val.activeTownBuff, TOWN_BUFF_ID_SET)) {
    return false;
  }
  if (val.activeBounties !== undefined) {
    if (!Array.isArray(val.activeBounties) || val.activeBounties.length > 4) return false;
    for (let i = 0; i < val.activeBounties.length; i++) {
      if (!isValidFastBountyProgress(val.activeBounties[i])) return false;
    }
  }
  if (
    val.completedBountyIds !== undefined &&
    !isStringArrayInSet(val.completedBountyIds, BOUNTY_ID_SET, 24)
  ) {
    return false;
  }
  if (
    val.purchasedCurioIds !== undefined &&
    !isStringArrayInSet(val.purchasedCurioIds, CURIO_OFFER_ID_SET, 16)
  ) {
    return false;
  }
  return true;
}
