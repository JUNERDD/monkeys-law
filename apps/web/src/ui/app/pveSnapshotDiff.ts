import type { PackedPveDmSummary, PackedPveState } from '@monkeys-law/shared';
import { sameEpochOrCutsceneState } from './epochProgressMerge.js';

export function sameFields<K extends PropertyKey>(
  a: Partial<Record<K, unknown>> | undefined,
  b: Partial<Record<K, unknown>> | undefined,
  keys: readonly K[],
): boolean {
  return a === b || (Boolean(a && b) && keys.every((k) => a![k] === b![k]));
}

export function sameStringArray(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
): boolean {
  if (a === b) return true;
  const aLen = a?.length ?? 0;
  if (aLen !== (b?.length ?? 0)) return false;
  if (aLen === 0 || !a || !b) return aLen === 0;
  for (let i = 0; i < aLen; i++) if (a[i] !== b[i]) return false;
  return true;
}

const PVE_A = ['missionId', 'isSideQuest', 'chapterNumber', 'chapterTitle'] as const;
const PVE_B = ['chapterTitleZh', 'difficulty', 'waveIndex', 'totalWaves'] as const;
const PVE_C = [
  'relicPickedId',
  'nextMissionId',
  'unlockedSideQuestId',
  'trueEndingUnlocked',
  'stageStyle',
  'currentNodeId',
  'partyGold',
  'currentTownId',
  'activeTownBuff',
] as const;
const SCROLL_KEYS = ['minX', 'maxX', 'locked', 'goArrow', 'zoneIndex', 'totalZones'] as const;
const CROSSROADS_KEYS = [
  'nodeId',
  'encounterId',
  'status',
  'selectedChoiceId',
  'customWishText',
] as const;
const ORACLE_KEYS = ['title', 'titleZh', 'text', 'textZh', 'source'] as const;
const LINE_KEYS = ['speaker', 'speakerZh', 'portraitId', 'text', 'textZh', 'audioClipId'] as const;
const OBJ_KEYS = ['kind', 'progress', 'target', 'label', 'labelZh', 'focusX', 'focusY'] as const;
const SIDE_KEYS = ['id', 'status', 'progress', 'target'] as const;
const PVE_ARRAY_KEYS = [
  'activeRelicIds',
  'relicChoices',
  'completedChapters',
  'completedSideQuests',
  'discoveredSecrets',
  'unlockedNodeIds',
  'completedNodeIds',
  'talkedNpcIds',
  'completedBountyIds',
  'purchasedCurioIds',
] as const;

function sameActiveBounties(
  a: PackedPveState['activeBounties'],
  b: PackedPveState['activeBounties'],
): boolean {
  if (a === b) return true;
  const aLen = a?.length ?? 0;
  if (aLen !== (b?.length ?? 0)) return false;
  if (aLen === 0 || !a || !b) return aLen === 0;
  for (let i = 0; i < aLen; i++) {
    const av = a[i];
    const bv = b[i];
    if (
      !av ||
      !bv ||
      av.bountyId !== bv.bountyId ||
      av.progress !== bv.progress ||
      av.completed !== bv.completed
    ) {
      return false;
    }
  }
  return true;
}

function sameCrossroads(a: PackedPveState['crossroads'], b: PackedPveState['crossroads']): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (!sameFields(a, b, CROSSROADS_KEYS)) return false;
  if (a.resolution === b.resolution) return true;
  if (!a.resolution || !b.resolution) return false;
  return (
    a.resolution.summary === b.resolution.summary &&
    a.resolution.goldDelta === b.resolution.goldDelta &&
    a.resolution.waveTwist === b.resolution.waveTwist &&
    a.resolution.forgedGear?.id === b.resolution.forgedGear?.id
  );
}

function sameHeroProgressMap(
  a: PackedPveState['heroProgress'],
  b: PackedPveState['heroProgress'],
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const av = a[k];
    const bv = b[k];
    if (!av || !bv) return false;
    if (
      av.level !== bv.level ||
      av.xp !== bv.xp ||
      av.statPoints !== bv.statPoints ||
      av.equippedWeaponId !== bv.equippedWeaponId ||
      av.equippedCompanionId !== bv.equippedCompanionId ||
      av.potions !== bv.potions ||
      av.tonics !== bv.tonics ||
      av.stats.str !== bv.stats.str ||
      av.stats.mag !== bv.stats.mag ||
      av.stats.def !== bv.stats.def ||
      av.stats.agi !== bv.stats.agi ||
      !sameStringArray(av.unlockedWeaponIds, bv.unlockedWeaponIds) ||
      !sameStringArray(av.unlockedCompanionIds, bv.unlockedCompanionIds)
    ) {
      return false;
    }
  }
  return true;
}

export function sameDmSummary(
  a: PackedPveDmSummary | undefined,
  b: PackedPveDmSummary | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.active === b.active &&
    Math.round(a.threat) === Math.round(b.threat) &&
    a.maxThreat === b.maxThreat &&
    Math.ceil(a.eventCooldownSec) === Math.ceil(b.eventCooldownSec) &&
    Math.ceil(a.curseWindowRemainingSec) === Math.ceil(b.curseWindowRemainingSec) &&
    a.curseUsedThisChapter === b.curseUsedThisChapter &&
    a.bossFocusSlot === b.bossFocusSlot &&
    a.bossAggression === b.bossAggression &&
    a.matchOutcome === b.matchOutcome
  );
}

/** Canonical `PackedPveState` inequality check shared by 30Hz snapshot dispatch and `ROOM_STATE` sync. */
export function hasPackedPveStateChanged(
  prev: PackedPveState | undefined,
  next: PackedPveState | undefined,
  options: { readonly includeDialogue?: boolean; readonly includeCombatCounters?: boolean } = {},
): boolean {
  if (prev === next) return false;
  if (!prev || !next) return true;
  const { includeDialogue = true, includeCombatCounters = true } = options;

  if (
    !sameFields(prev, next, PVE_A) ||
    !sameFields(prev, next, PVE_B) ||
    !sameFields(prev, next, PVE_C) ||
    PVE_ARRAY_KEYS.some((k) => !sameStringArray(prev[k], next[k])) ||
    !sameFields(prev.oracleProphecy, next.oracleProphecy, ORACLE_KEYS) ||
    !sameFields(prev.scrollBounds, next.scrollBounds, SCROLL_KEYS) ||
    !sameEpochOrCutsceneState(prev, next, sameStringArray) ||
    !sameCrossroads(prev.crossroads, next.crossroads) ||
    !sameActiveBounties(prev.activeBounties, next.activeBounties) ||
    !sameHeroProgressMap(prev.heroProgress, next.heroProgress) ||
    !sameDmSummary(prev.dmState, next.dmState) ||
    (prev.forgedGear?.length ?? 0) !== (next.forgedGear?.length ?? 0)
  ) {
    return true;
  }

  if (
    includeDialogue &&
    (prev.dialogueIndex !== next.dialogueIndex ||
      prev.storySource !== next.storySource ||
      (prev.dialogueLines !== next.dialogueLines &&
        (!prev.dialogueLines ||
          !next.dialogueLines ||
          prev.dialogueLines.length !== next.dialogueLines.length ||
          !prev.dialogueLines.every((l, i) => sameFields(l, next.dialogueLines![i], LINE_KEYS)))))
  ) {
    return true;
  }

  if (!includeCombatCounters) return false;
  return (
    prev.enemiesRemaining !== next.enemiesRemaining ||
    !sameFields(prev.objective, next.objective, OBJ_KEYS) ||
    prev.objective?.roadAction !== next.objective?.roadAction ||
    prev.objective?.focusZ !== next.objective?.focusZ ||
    Math.ceil(prev.objective?.timeLeftSec ?? -1) !== Math.ceil(next.objective?.timeLeftSec ?? -1) ||
    !sameFields(prev.sideObjective, next.sideObjective, SIDE_KEYS)
  );
}
