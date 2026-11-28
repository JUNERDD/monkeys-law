import {
  CHALLENGER_FIGHTER_IDS,
  PVE_KINGDOM_IDS,
  SOVEREIGN_SEAL_IDS,
  clamp,
  createInitialEpochState,
  getCampaignMission,
  getNextMainChapterId,
  isChallengerUnlocked,
  isMainChapterId,
  type CampaignCycle,
  type ConservedEpochState,
  type CrossroadsChoiceDef,
  type MainChapterId,
  type PackedCrossroadsChoice,
  type PveKingdomId,
  type SideQuestId,
} from '@monkeys-law/shared';
import { getActiveHeroPlayers } from '../sim/pve/campaignState.js';
import { recomputeAllModifiers, type WorldState } from '../sim/world.js';

const CYCLE_ORDER: Readonly<Record<CampaignCycle, number>> = {
  chronicle_1: 0,
  chronicle_2: 1,
  convergence_act5: 2,
};

export function cloneEpochState(epoch: ConservedEpochState): ConservedEpochState {
  return {
    cycle: epoch.cycle,
    rewindCount: epoch.rewindCount,
    chronometerAnchorSource: epoch.chronometerAnchorSource,
    chronometerMainspringSnapped: epoch.chronometerMainspringSnapped,
    oracleRememberedHeroIds: [...epoch.oracleRememberedHeroIds],
    plantedSeals: [...epoch.plantedSeals],
    blindSpotFlags: [...epoch.blindSpotFlags],
    awakenedFighterIds: [...epoch.awakenedFighterIds],
    unlockedChallengerIds: [...epoch.unlockedChallengerIds],
    realmVeilIntegrity: { ...epoch.realmVeilIntegrity },
    ...(epoch.sketchBrawlMatches !== undefined
      ? { sketchBrawlMatches: clamp(Math.trunc(epoch.sketchBrawlMatches), 0, 9999) }
      : {}),
  };
}

export function isCycleSatisfied(current: CampaignCycle, required?: CampaignCycle): boolean {
  if (!required || required === 'chronicle_1') {
    return true;
  }
  return CYCLE_ORDER[current] >= CYCLE_ORDER[required];
}

export function syncDerivedChallengerUnlocks(
  epoch: ConservedEpochState,
  completedSideQuests: readonly SideQuestId[],
  pvpSketchBrawlMatches: number,
): void {
  for (const challengerId of CHALLENGER_FIGHTER_IDS) {
    if (epoch.unlockedChallengerIds.includes(challengerId)) {
      continue;
    }
    if (
      isChallengerUnlocked(challengerId, {
        unlockedChallengerIds: epoch.unlockedChallengerIds,
        completedSideQuests,
        plantedSeals: epoch.plantedSeals,
        pvpSketchBrawlMatches,
      }) &&
      epoch.unlockedChallengerIds.length < 4
    ) {
      epoch.unlockedChallengerIds.push(challengerId);
    }
  }
}

function appendUniqueBounded<T>(target: T[], incoming: readonly T[], maxLen: number): void {
  for (const id of incoming) {
    if (!target.includes(id) && target.length < maxLen) {
      target.push(id);
    }
  }
}

export function mergeEpochState(
  current: ConservedEpochState,
  incoming: ConservedEpochState,
): ConservedEpochState {
  const next = cloneEpochState(current);
  if (CYCLE_ORDER[incoming.cycle] > CYCLE_ORDER[next.cycle]) {
    next.cycle = incoming.cycle;
  }
  next.rewindCount = clamp(Math.max(next.rewindCount, Math.trunc(incoming.rewindCount)), 0, 99);
  if (incoming.chronometerAnchorSource === 'sq_harbor_automaton') {
    next.chronometerAnchorSource = 'sq_harbor_automaton';
  } else if (
    incoming.chronometerAnchorSource === 'gorim_backup_casing' &&
    next.chronometerAnchorSource === 'none'
  ) {
    next.chronometerAnchorSource = 'gorim_backup_casing';
  }
  next.chronometerMainspringSnapped =
    next.chronometerMainspringSnapped || incoming.chronometerMainspringSnapped;

  appendUniqueBounded(next.oracleRememberedHeroIds, incoming.oracleRememberedHeroIds, 10);
  appendUniqueBounded(next.plantedSeals, incoming.plantedSeals, 6);
  appendUniqueBounded(next.blindSpotFlags, incoming.blindSpotFlags, 16);
  appendUniqueBounded(next.awakenedFighterIds, incoming.awakenedFighterIds, 10);
  appendUniqueBounded(next.unlockedChallengerIds, incoming.unlockedChallengerIds, 4);
  for (const kingdomId of PVE_KINGDOM_IDS) {
    const k = kingdomId as PveKingdomId;
    next.realmVeilIntegrity[k] = clamp(
      Math.min(next.realmVeilIntegrity[k] ?? 1, incoming.realmVeilIntegrity[k] ?? 1),
      0,
      1,
    );
  }
  const mergedSketchMatches = clamp(
    Math.max(
      Math.trunc(next.sketchBrawlMatches ?? 0),
      Math.trunc(incoming.sketchBrawlMatches ?? 0),
    ),
    0,
    9999,
  );
  if (
    mergedSketchMatches > 0 ||
    next.sketchBrawlMatches !== undefined ||
    incoming.sketchBrawlMatches !== undefined
  ) {
    next.sketchBrawlMatches = mergedSketchMatches;
  }
  if (mergedSketchMatches >= 5) {
    appendUniqueBounded(next.unlockedChallengerIds, ['vesper_playable'], 4);
  }
  return next;
}

/**
 * Filters Crossroads choices for the active cycle: exposes the 3rd `'paradox_insight'`
 * choice ONLY in `'chronicle_2'` when `requiresCycle2Insight` (if any) is satisfied.
 */
export function filterCrossroadsChoicesForEpoch(
  choices: readonly CrossroadsChoiceDef[],
  epoch: ConservedEpochState,
): PackedCrossroadsChoice[] {
  const out: PackedCrossroadsChoice[] = [];
  for (const c of choices) {
    if (c.tone === 'paradox_insight') {
      if (epoch.cycle !== 'chronicle_2') {
        continue;
      }
      if (c.requiresCycle2Insight && !epoch.blindSpotFlags.includes(c.requiresCycle2Insight)) {
        continue;
      }
    }
    out.push({
      id: c.id,
      label: c.label,
      labelZh: c.labelZh,
      description: c.description,
      descriptionZh: c.descriptionZh,
      ...(c.tone !== undefined ? { tone: c.tone } : {}),
      ...(c.requiresCycle2Insight !== undefined
        ? { requiresCycle2Insight: c.requiresCycle2Insight }
        : {}),
      ...(c.grantsSealId !== undefined ? { grantsSealId: c.grantsSealId } : {}),
      ...(c.grantsBlindSpotFlag !== undefined
        ? { grantsBlindSpotFlag: c.grantsBlindSpotFlag }
        : {}),
    });
  }
  return out;
}

/**
 * Records a resolved Paradox Crossroads choice's dormant Sovereign Seal (`INV-4`)
 * and Blind-Spot Flag into the conserved epoch state.
 */
export function applyCrossroadsChoiceToEpoch(
  epoch: ConservedEpochState,
  choice: CrossroadsChoiceDef,
  completedSideQuests: readonly SideQuestId[],
  pvpSketchBrawlMatches: number,
): void {
  if (
    choice.grantsSealId &&
    !epoch.plantedSeals.includes(choice.grantsSealId) &&
    epoch.plantedSeals.length < 6
  ) {
    epoch.plantedSeals.push(choice.grantsSealId);
  }
  if (
    choice.grantsBlindSpotFlag &&
    !epoch.blindSpotFlags.includes(choice.grantsBlindSpotFlag) &&
    epoch.blindSpotFlags.length < 16
  ) {
    epoch.blindSpotFlags.push(choice.grantsBlindSpotFlag);
  }
  syncDerivedChallengerUnlocks(epoch, completedSideQuests, pvpSketchBrawlMatches);
}

export interface MissionEpochOutcome {
  readonly triggeredNg1Rewind: boolean;
  readonly triggeredAct5Fork: boolean;
  readonly completedAct5Finale: boolean;
}

/**
 * Applies Two-Cycle Epoch Rewind (`INV-2`), Cycle-2 rewards/awakenings, Lawful Fork at
 * `T_apex + ε` (`INV-6`), and Non-Resetting Eternal Crucible completion (`INV-7`).
 */
export function applyMissionCompletionToEpoch(
  world: WorldState,
  pvpSketchBrawlMatches: number,
): MissionEpochOutcome {
  const pve = world.pve;
  if (!pve) {
    return { triggeredNg1Rewind: false, triggeredAct5Fork: false, completedAct5Finale: false };
  }
  const epoch = pve.epochState;
  const mission = getCampaignMission(pve.missionId);

  // Record active squad heroes in oracleRememberedHeroIds on Ch 16 or Oracle encounters
  if (pve.oracleTriggered || pve.missionId === 'ch8_astral_colosseum') {
    for (const hero of getActiveHeroPlayers(world)) {
      if (
        !epoch.oracleRememberedHeroIds.includes(hero.fighterId) &&
        epoch.oracleRememberedHeroIds.length < 10
      ) {
        epoch.oracleRememberedHeroIds.push(hero.fighterId);
      }
    }
  }

  // Case 1: Unconditional NG1 Ch 16 Rewind (INV-2) — even at 0 side quests / 0 secrets!
  if (pve.missionId === 'ch8_astral_colosseum' && epoch.cycle === 'chronicle_1') {
    epoch.cycle = 'chronicle_2';
    epoch.rewindCount = clamp(epoch.rewindCount + 1, 0, 99);
    epoch.chronometerAnchorSource = pve.completedSideQuests.includes('sq_harbor_automaton')
      ? 'sq_harbor_automaton'
      : 'gorim_backup_casing';
    pve.nextMissionId = null;
    syncDerivedChallengerUnlocks(epoch, pve.completedSideQuests, pvpSketchBrawlMatches);
    recomputeAllModifiers(world);
    return { triggeredNg1Rewind: true, triggeredAct5Fork: false, completedAct5Finale: false };
  }

  // Case 2: Cycle 2 rewards, awakenings, Challenger unlocks & Lawful T_apex Fork (INV-6)
  if (epoch.cycle === 'chronicle_2') {
    const c2 = mission.cycle2Override;
    if (c2) {
      if (
        c2.grantsSealId &&
        !epoch.plantedSeals.includes(c2.grantsSealId) &&
        epoch.plantedSeals.length < 6
      ) {
        epoch.plantedSeals.push(c2.grantsSealId);
      }
      if (
        c2.grantsBlindSpotFlag &&
        !epoch.blindSpotFlags.includes(c2.grantsBlindSpotFlag) &&
        epoch.blindSpotFlags.length < 16
      ) {
        epoch.blindSpotFlags.push(c2.grantsBlindSpotFlag);
      }
      if (
        c2.unlocksChallengerId &&
        !epoch.unlockedChallengerIds.includes(c2.unlocksChallengerId) &&
        epoch.unlockedChallengerIds.length < 4
      ) {
        epoch.unlockedChallengerIds.push(c2.unlocksChallengerId);
      }
      if (c2.awakensFighterIds) {
        for (const fid of c2.awakensFighterIds) {
          if (!epoch.awakenedFighterIds.includes(fid) && epoch.awakenedFighterIds.length < 10) {
            epoch.awakenedFighterIds.push(fid);
          }
        }
      }
    }
    syncDerivedChallengerUnlocks(epoch, pve.completedSideQuests, pvpSketchBrawlMatches);

    if (pve.missionId === 'ch8_astral_colosseum') {
      const hasAllSixSeals = SOVEREIGN_SEAL_IDS.every((sealId) =>
        epoch.plantedSeals.includes(sealId),
      );
      if (hasAllSixSeals) {
        epoch.chronometerMainspringSnapped = true;
        epoch.cycle = 'convergence_act5';
        pve.nextMissionId = 'ch17_shattered_chancellery';
        if (!pve.unlockedNodeIds.includes('node_ch17_chancellery')) {
          pve.unlockedNodeIds.push('node_ch17_chancellery');
        }
        recomputeAllModifiers(world);
        return { triggeredNg1Rewind: false, triggeredAct5Fork: true, completedAct5Finale: false };
      }
      epoch.rewindCount = clamp(epoch.rewindCount + 1, 0, 99);
      pve.nextMissionId = null;
      recomputeAllModifiers(world);
      return { triggeredNg1Rewind: false, triggeredAct5Fork: false, completedAct5Finale: false };
    }

    recomputeAllModifiers(world);
    return { triggeredNg1Rewind: false, triggeredAct5Fork: false, completedAct5Finale: false };
  }

  // Case 3: Act V Convergence (Ch 17–20) & Non-Resetting Eternal Crucible (INV-7)
  if (epoch.cycle === 'convergence_act5') {
    if (pve.missionId === 'ch20_unwritten_dawn') {
      if (!pve.discoveredSecrets.includes('easter_true_ending')) {
        pve.discoveredSecrets.push('easter_true_ending');
      }
      pve.trueEndingUnlocked = true;
      pve.nextMissionId = null;
      recomputeAllModifiers(world);
      return { triggeredNg1Rewind: false, triggeredAct5Fork: false, completedAct5Finale: true };
    }
    if (!mission.isSideQuest && isMainChapterId(mission.id)) {
      pve.nextMissionId = getNextMainChapterId(mission.id as MainChapterId, 'convergence_act5');
    }
  }

  syncDerivedChallengerUnlocks(epoch, pve.completedSideQuests, pvpSketchBrawlMatches);
  recomputeAllModifiers(world);
  return { triggeredNg1Rewind: false, triggeredAct5Fork: false, completedAct5Finale: false };
}

export function createSanitizedEpochState(input?: ConservedEpochState): ConservedEpochState {
  if (!input) {
    return createInitialEpochState();
  }
  return cloneEpochState(input);
}
