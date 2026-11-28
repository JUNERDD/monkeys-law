import {
  PVE_BOUNTY_IDS,
  ConservedEpochStateSchema,
  PVE_KINGDOM_IDS,
  createInitialEpochState,
} from '@monkeys-law/shared';
import type {
  CampaignCycle,
  ChallengerFighterId,
  ConservedEpochState,
  ForgedPveGear,
  HeroPveProgress,
  PackedPveBountyProgress,
  PackedPveState,
  PveBountyId,
  PveKingdomId,
  SyncCampaignProgressMessage,
} from '@monkeys-law/shared';
import { VESPER_SKETCH_BRAWL_MATCHES_REQUIRED } from '../../storage.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';

const CYCLE_RANK: Readonly<Record<CampaignCycle, number>> = {
  chronicle_1: 1,
  chronicle_2: 2,
  convergence_act5: 3,
};
const BOUNTY_ID_SET: ReadonlySet<string> = new Set<string>(PVE_BOUNTY_IDS);

export function parseConservedEpochState(raw: unknown): ConservedEpochState | undefined {
  if (raw === undefined || raw === null) return undefined;
  const parsed = ConservedEpochStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

function readEpochSketchBrawlMatches(epoch: ConservedEpochState | undefined): number {
  const count = (epoch as { readonly sketchBrawlMatches?: unknown } | undefined)
    ?.sketchBrawlMatches;
  return typeof count === 'number' && Number.isFinite(count) && count > 0
    ? Math.min(9999, Math.floor(count))
    : 0;
}

export function isFreshDefaultEpochState(epoch: ConservedEpochState | undefined): boolean {
  if (!epoch) return true;
  return (
    epoch.cycle === 'chronicle_1' &&
    epoch.rewindCount === 0 &&
    epoch.chronometerAnchorSource === 'none' &&
    !epoch.chronometerMainspringSnapped &&
    epoch.plantedSeals.length === 0 &&
    epoch.blindSpotFlags.length === 0 &&
    epoch.awakenedFighterIds.length === 0 &&
    epoch.unlockedChallengerIds.length === 0 &&
    readEpochSketchBrawlMatches(epoch) === 0
  );
}

export function isFreshDefaultHeroProgress(hero: HeroPveProgress | undefined): boolean {
  if (!hero) return true;
  return (
    hero.level <= 1 &&
    hero.xp === 0 &&
    hero.statPoints === 0 &&
    hero.unlockedWeaponIds.length <= 1 &&
    hero.unlockedCompanionIds.length === 0 &&
    hero.potions <= 1 &&
    hero.tonics === 0
  );
}

export function mergeHeroProgress(
  base: HeroPveProgress | undefined,
  incoming: HeroPveProgress | undefined,
  preserveBaseWhenFresh: boolean,
): { readonly value: HeroPveProgress | undefined; readonly changed: boolean } {
  if (!incoming) return { value: base, changed: false };
  if (!base) return { value: incoming, changed: true };
  if (preserveBaseWhenFresh && !isFreshDefaultHeroProgress(base)) {
    return { value: base, changed: false };
  }
  const unlockedWeaponIds = Array.from(
    new Set([...base.unlockedWeaponIds, ...incoming.unlockedWeaponIds]),
  ).slice(0, 32);
  const unlockedCompanionIds = Array.from(
    new Set([...base.unlockedCompanionIds, ...incoming.unlockedCompanionIds]),
  ).slice(0, 16);
  const next: HeroPveProgress = { ...incoming, unlockedWeaponIds, unlockedCompanionIds };
  const changed = JSON.stringify(base) !== JSON.stringify(next);
  return { value: changed ? next : base, changed };
}

export function mergeForgedGear(
  base: readonly ForgedPveGear[] | undefined,
  incoming: readonly ForgedPveGear[] | undefined,
): { readonly value: readonly ForgedPveGear[] | undefined; readonly changed: boolean } {
  if (incoming === undefined) return { value: base, changed: false };
  const map = new Map<string, ForgedPveGear>((base ?? []).map((g) => [g.id, g]));
  let gearChanged = base === undefined;
  for (const g of incoming) {
    if (!map.has(g.id)) {
      map.set(g.id, g);
      gearChanged = true;
    }
  }
  return gearChanged
    ? { value: Array.from(map.values()).slice(0, 24), changed: true }
    : { value: base, changed: false };
}

export function mergeActiveBounties(
  base: readonly PackedPveBountyProgress[] | undefined,
  incoming: readonly PackedPveBountyProgress[] | undefined,
  completedSet: ReadonlySet<PveBountyId>,
  preserveBaseWhenFresh: boolean,
): { readonly value: readonly PackedPveBountyProgress[] | undefined; readonly changed: boolean } {
  if (incoming === undefined) {
    if (!base) return { value: undefined, changed: false };
    const filtered = base.filter((b) => !completedSet.has(b.bountyId));
    return filtered.length !== base.length
      ? { value: filtered, changed: true }
      : { value: base, changed: false };
  }
  if (preserveBaseWhenFresh && (base?.length ?? 0) > 0 && incoming.length === 0) {
    return { value: base, changed: false };
  }
  const next: PackedPveBountyProgress[] = [];
  const seen = new Set<PveBountyId>();
  for (const item of incoming) {
    if (
      !BOUNTY_ID_SET.has(item.bountyId) ||
      completedSet.has(item.bountyId) ||
      seen.has(item.bountyId)
    ) {
      continue;
    }
    seen.add(item.bountyId);
    next.push({
      bountyId: item.bountyId,
      progress: Math.max(0, Math.floor(item.progress)),
      completed: Boolean(item.completed),
    });
    if (next.length >= 4) break;
  }
  const changed = JSON.stringify(base ?? null) !== JSON.stringify(next);
  return { value: changed ? next : base, changed };
}

function mergeUniqueOrdered<T extends string>(a: readonly T[], b: readonly T[], cap: number): T[] {
  const out: T[] = [];
  const seen = new Set<T>();
  for (const item of [...a, ...b]) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= cap) break;
    }
  }
  return out;
}

export function mergeConservedEpochState(
  base: ConservedEpochState | undefined,
  incoming: ConservedEpochState | undefined,
): { readonly value: ConservedEpochState | undefined; readonly changed: boolean } {
  if (!incoming) return { value: base, changed: false };
  if (!base) return { value: incoming, changed: true };

  const cycle = CYCLE_RANK[incoming.cycle] >= CYCLE_RANK[base.cycle] ? incoming.cycle : base.cycle;
  const rewindCount = Math.max(base.rewindCount, incoming.rewindCount);
  const chronometerAnchorSource =
    incoming.chronometerAnchorSource !== 'none'
      ? incoming.chronometerAnchorSource
      : base.chronometerAnchorSource;
  const chronometerMainspringSnapped =
    base.chronometerMainspringSnapped || incoming.chronometerMainspringSnapped;
  const realmVeilIntegrity = Object.fromEntries(
    PVE_KINGDOM_IDS.map((k) => [
      k,
      Math.min(base.realmVeilIntegrity[k] ?? 1, incoming.realmVeilIntegrity[k] ?? 1),
    ]),
  ) as Record<PveKingdomId, number>;

  const sketchBrawlMatches = Math.max(
    readEpochSketchBrawlMatches(base),
    readEpochSketchBrawlMatches(incoming),
  );
  const next: ConservedEpochState = {
    cycle,
    rewindCount,
    chronometerAnchorSource,
    chronometerMainspringSnapped,
    oracleRememberedHeroIds: mergeUniqueOrdered(
      base.oracleRememberedHeroIds,
      incoming.oracleRememberedHeroIds,
      10,
    ),
    plantedSeals: mergeUniqueOrdered(base.plantedSeals, incoming.plantedSeals, 6),
    blindSpotFlags: mergeUniqueOrdered(base.blindSpotFlags, incoming.blindSpotFlags, 16),
    awakenedFighterIds: mergeUniqueOrdered(
      base.awakenedFighterIds,
      incoming.awakenedFighterIds,
      10,
    ),
    unlockedChallengerIds: mergeUniqueOrdered(
      base.unlockedChallengerIds,
      incoming.unlockedChallengerIds,
      4,
    ),
    realmVeilIntegrity,
    ...(sketchBrawlMatches > 0 ? { sketchBrawlMatches } : {}),
  } as ConservedEpochState;
  const changed = JSON.stringify(base) !== JSON.stringify(next);
  return { value: changed ? next : base, changed };
}

export function sameEpochOrCutsceneState(
  prev: PackedPveState,
  next: PackedPveState,
  sameStringArray: (a: readonly string[] | undefined, b: readonly string[] | undefined) => boolean,
): boolean {
  const pc = prev.activeCutscene;
  const nc = next.activeCutscene;
  if (
    pc !== nc &&
    (!pc ||
      !nc ||
      pc.scriptId !== nc.scriptId ||
      pc.elapsedTicks !== nc.elapsedTicks ||
      pc.skippable !== nc.skippable ||
      pc.mode !== nc.mode)
  ) {
    return false;
  }
  const pe = prev.epochState;
  const ne = next.epochState;
  if (pe === ne) return true;
  if (!pe || !ne) return false;
  return (
    pe.cycle === ne.cycle &&
    pe.rewindCount === ne.rewindCount &&
    pe.chronometerAnchorSource === ne.chronometerAnchorSource &&
    pe.chronometerMainspringSnapped === ne.chronometerMainspringSnapped &&
    sameStringArray(pe.plantedSeals, ne.plantedSeals) &&
    sameStringArray(pe.blindSpotFlags, ne.blindSpotFlags) &&
    sameStringArray(pe.awakenedFighterIds, ne.awakenedFighterIds) &&
    sameStringArray(pe.unlockedChallengerIds, ne.unlockedChallengerIds)
  );
}

export function withSketchBrawlVesperUnlock(
  epochState: ConservedEpochState | undefined,
  sketchBrawlMatches: number,
): ConservedEpochState | undefined {
  const existingMatches = readEpochSketchBrawlMatches(epochState);
  const effectiveMatches = Math.max(existingMatches, Math.max(0, Math.floor(sketchBrawlMatches)));
  if (effectiveMatches === 0 && !epochState) return undefined;
  const base = epochState ?? createInitialEpochState();
  const unlockedChallengerIds: ChallengerFighterId[] =
    effectiveMatches >= VESPER_SKETCH_BRAWL_MATCHES_REQUIRED &&
    !base.unlockedChallengerIds.includes('vesper_playable')
      ? [...base.unlockedChallengerIds, 'vesper_playable' as const].slice(0, 4)
      : [...base.unlockedChallengerIds];
  return {
    ...base,
    unlockedChallengerIds,
    ...(effectiveMatches > 0 ? { sketchBrawlMatches: effectiveMatches } : {}),
  } as ConservedEpochState;
}

export function buildV4SyncCampaignProgressMessage(
  progress: LocalCampaignProgress,
  sketchBrawlMatches = 0,
  profileId?: string,
): SyncCampaignProgressMessage {
  const effectiveEpoch = withSketchBrawlVesperUnlock(progress.epochState, sketchBrawlMatches);
  const hasV4 = progress.schemaVersion === 4 || effectiveEpoch !== undefined;
  const hasV3 =
    hasV4 ||
    progress.schemaVersion === 3 ||
    progress.talkedNpcIds !== undefined ||
    progress.activeTownBuff !== undefined ||
    progress.activeBounties !== undefined ||
    progress.completedBountyIds !== undefined ||
    progress.purchasedCurioIds !== undefined;
  const hasV2 =
    hasV3 ||
    progress.schemaVersion === 2 ||
    progress.partyGold !== undefined ||
    progress.unlockedNodeIds !== undefined ||
    progress.completedNodeIds !== undefined ||
    progress.heroProgress !== undefined ||
    progress.forgedGear !== undefined;

  return {
    type: 'SYNC_CAMPAIGN_PROGRESS',
    completedChapters: [...progress.completedChapters],
    completedSideQuests: [...progress.completedSideQuests],
    discoveredSecrets: [...progress.discoveredSecrets],
    ...(hasV4
      ? { schemaVersion: 4 }
      : hasV3
        ? { schemaVersion: 3 }
        : hasV2
          ? { schemaVersion: 2 }
          : {}),
    ...(profileId ? { profileId } : {}),
    ...(progress.partyGold !== undefined ? { partyGold: progress.partyGold } : {}),
    ...(progress.unlockedNodeIds !== undefined
      ? { unlockedNodeIds: [...progress.unlockedNodeIds] }
      : {}),
    ...(progress.completedNodeIds !== undefined
      ? { completedNodeIds: [...progress.completedNodeIds] }
      : {}),
    ...(progress.heroProgress !== undefined ? { heroProgress: progress.heroProgress } : {}),
    ...(progress.forgedGear !== undefined ? { forgedGear: [...progress.forgedGear] } : {}),
    ...(progress.talkedNpcIds !== undefined ? { talkedNpcIds: [...progress.talkedNpcIds] } : {}),
    ...(progress.activeTownBuff !== undefined ? { activeTownBuff: progress.activeTownBuff } : {}),
    ...(progress.activeBounties !== undefined
      ? { activeBounties: progress.activeBounties.map((b) => ({ ...b })) }
      : {}),
    ...(progress.completedBountyIds !== undefined
      ? { completedBountyIds: [...progress.completedBountyIds] }
      : {}),
    ...(progress.purchasedCurioIds !== undefined
      ? { purchasedCurioIds: [...progress.purchasedCurioIds] }
      : {}),
    ...(effectiveEpoch !== undefined ? { epochState: effectiveEpoch } : {}),
  } as SyncCampaignProgressMessage;
}
