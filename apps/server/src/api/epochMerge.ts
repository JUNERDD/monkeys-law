import {
  PVE_KINGDOM_IDS,
  type CampaignCycle,
  type ChronometerAnchorSource,
  type ConservedEpochState,
  type PveKingdomId,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Monotonic ConservedEpochState Merge (Prevents Cycle/Seal/Unlock Rollbacks)
// ---------------------------------------------------------------------------

const CYCLE_RANK: Readonly<Record<CampaignCycle, number>> = {
  chronicle_1: 0,
  chronicle_2: 1,
  convergence_act5: 2,
};

const ANCHOR_RANK: Readonly<Record<ChronometerAnchorSource, number>> = {
  none: 0,
  gorim_backup_casing: 1,
  sq_harbor_automaton: 2,
};

function mergeUniqueCapped<T>(a: readonly T[], b: readonly T[], maxLen: number): T[] {
  const out: T[] = [];
  for (const item of a) {
    if (!out.includes(item) && out.length < maxLen) {
      out.push(item);
    }
  }
  for (const item of b) {
    if (!out.includes(item) && out.length < maxLen) {
      out.push(item);
    }
  }
  return out;
}

/**
 * Extracts optional `sketchBrawlMatches` if present on a `ConservedEpochState` payload.
 */
export function readEpochSketchBrawlMatches(state: ConservedEpochState): number {
  const raw = (state as { readonly sketchBrawlMatches?: unknown }).sketchBrawlMatches;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.trunc(raw);
  }
  return 0;
}

/**
 * Monotonically merges two validated `ConservedEpochState` objects so stale client
 * syncs or cross-room writes can NEVER roll back `convergence_act5 -> chronicle_1`,
 * erase planted Sovereign Seals, clear blind-spot flags, or lose unlocked challengers.
 */
export function mergeMonotonicEpochState(
  existing: ConservedEpochState,
  incoming: ConservedEpochState,
): ConservedEpochState {
  const cycle: CampaignCycle =
    CYCLE_RANK[incoming.cycle] >= CYCLE_RANK[existing.cycle] ? incoming.cycle : existing.cycle;
  const chronometerAnchorSource: ChronometerAnchorSource =
    ANCHOR_RANK[incoming.chronometerAnchorSource] >= ANCHOR_RANK[existing.chronometerAnchorSource]
      ? incoming.chronometerAnchorSource
      : existing.chronometerAnchorSource;

  const realmVeilIntegrity = Object.fromEntries(
    PVE_KINGDOM_IDS.map((kingdomId) => [
      kingdomId,
      Math.min(
        existing.realmVeilIntegrity[kingdomId] ?? 1,
        incoming.realmVeilIntegrity[kingdomId] ?? 1,
      ),
    ]),
  ) as Record<PveKingdomId, number>;

  const merged: ConservedEpochState = {
    cycle,
    rewindCount: Math.max(existing.rewindCount, incoming.rewindCount),
    chronometerAnchorSource,
    chronometerMainspringSnapped:
      existing.chronometerMainspringSnapped || incoming.chronometerMainspringSnapped,
    oracleRememberedHeroIds: mergeUniqueCapped(
      existing.oracleRememberedHeroIds,
      incoming.oracleRememberedHeroIds,
      10,
    ),
    plantedSeals: mergeUniqueCapped(existing.plantedSeals, incoming.plantedSeals, 6),
    blindSpotFlags: mergeUniqueCapped(existing.blindSpotFlags, incoming.blindSpotFlags, 16),
    awakenedFighterIds: mergeUniqueCapped(
      existing.awakenedFighterIds,
      incoming.awakenedFighterIds,
      10,
    ),
    unlockedChallengerIds: mergeUniqueCapped(
      existing.unlockedChallengerIds,
      incoming.unlockedChallengerIds,
      4,
    ),
    realmVeilIntegrity,
  };

  const maxSketchMatches = Math.min(
    9999,
    Math.max(readEpochSketchBrawlMatches(existing), readEpochSketchBrawlMatches(incoming)),
  );
  const unlockedChallengerIds =
    maxSketchMatches >= 5
      ? mergeUniqueCapped(merged.unlockedChallengerIds, ['vesper_playable'] as const, 4)
      : merged.unlockedChallengerIds;

  if (
    maxSketchMatches > 0 ||
    existing.sketchBrawlMatches !== undefined ||
    incoming.sketchBrawlMatches !== undefined
  ) {
    return {
      ...merged,
      unlockedChallengerIds,
      sketchBrawlMatches: maxSketchMatches,
    };
  }

  return merged;
}
