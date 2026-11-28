import {
  ALL_TOWN_NPC_IDS,
  EASTER_EGG_IDS,
  MAIN_CHAPTER_IDS,
  PVE_BOUNTY_IDS,
  PVE_CURIO_OFFER_IDS,
  PVE_TOWN_BUFF_IDS,
  PVE_WORLD_MAP_NODE_IDS,
  SIDE_QUEST_IDS,
} from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  GamePhase,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveWorldMapNodeId,
} from '@monkeys-law/shared';
import type { IncomingCampaignProgress, LocalCampaignProgress } from './campaignProgressStorage.js';
import {
  isFreshDefaultEpochState,
  isFreshDefaultHeroProgress,
  mergeActiveBounties,
  mergeConservedEpochState,
  mergeForgedGear,
  mergeHeroProgress,
} from './epochProgressMerge.js';

const WORLD_MAP_NODE_ID_SET: ReadonlySet<string> = new Set<string>(PVE_WORLD_MAP_NODE_IDS);
const NPC_ID_SET: ReadonlySet<string> = new Set<string>(ALL_TOWN_NPC_IDS);
const TOWN_BUFF_ID_SET: ReadonlySet<string> = new Set<string>(PVE_TOWN_BUFF_IDS);
const BOUNTY_ID_SET: ReadonlySet<string> = new Set<string>(PVE_BOUNTY_IDS);
const CURIO_ID_SET: ReadonlySet<string> = new Set<string>(PVE_CURIO_OFFER_IDS);

export function isWorldMapNodeId(value: unknown): value is PveWorldMapNodeId {
  return typeof value === 'string' && WORLD_MAP_NODE_ID_SET.has(value);
}

/**
 * Detects an uninitialized fresh room payload (e.g., initial `ROOM_STATE` before
 * `SYNC_CAMPAIGN_PROGRESS` is acknowledged) so saved local `partyGold`, hero stats,
 * and town/bounty progress are never clobbered back to defaults on room join.
 */
export function isUninitializedIncomingProgress(incoming: IncomingCampaignProgress): boolean {
  return (
    (incoming.partyGold ?? 0) === 0 &&
    incoming.completedChapters.length === 0 &&
    incoming.completedSideQuests.length === 0 &&
    incoming.discoveredSecrets.length === 0 &&
    (incoming.completedNodeIds?.length ?? 0) === 0 &&
    (incoming.forgedGear?.length ?? 0) === 0 &&
    (incoming.talkedNpcIds?.length ?? 0) === 0 &&
    !incoming.activeTownBuff &&
    (incoming.activeBounties?.length ?? 0) === 0 &&
    (incoming.completedBountyIds?.length ?? 0) === 0 &&
    (incoming.purchasedCurioIds?.length ?? 0) === 0 &&
    isFreshDefaultEpochState(incoming.epochState) &&
    isFreshDefaultHeroProgress(incoming.heroProgress)
  );
}

function mergeAllowedSet<T extends string>(
  base: readonly T[] | undefined,
  incoming: readonly string[] | undefined,
  allowed: ReadonlySet<string>,
  cap: number,
): { readonly value: readonly T[] | undefined; readonly changed: boolean } {
  if (incoming === undefined) return { value: base, changed: false };
  const set = new Set<T>(base ?? []);
  const before = set.size;
  for (const id of incoming) if (allowed.has(id)) set.add(id as T);
  if (base !== undefined && set.size === before) return { value: base, changed: false };
  return { value: Array.from(set).slice(0, cap), changed: true };
}

export function extractIncomingFromPveState(
  pveState: PackedPveState,
  localPlayerId?: string | null,
  phase?: GamePhase,
): IncomingCampaignProgress {
  const localHero =
    localPlayerId && pveState.heroProgress ? pveState.heroProgress[localPlayerId] : undefined;
  return {
    completedChapters: pveState.completedChapters,
    completedSideQuests: pveState.completedSideQuests,
    discoveredSecrets: pveState.discoveredSecrets,
    ...(pveState.partyGold !== undefined ? { partyGold: pveState.partyGold } : {}),
    ...(pveState.unlockedNodeIds !== undefined
      ? { unlockedNodeIds: pveState.unlockedNodeIds }
      : {}),
    ...(pveState.completedNodeIds !== undefined
      ? { completedNodeIds: pveState.completedNodeIds }
      : {}),
    ...(localHero !== undefined ? { heroProgress: localHero } : {}),
    ...(pveState.forgedGear !== undefined ? { forgedGear: pveState.forgedGear } : {}),
    ...(pveState.talkedNpcIds !== undefined ? { talkedNpcIds: pveState.talkedNpcIds } : {}),
    ...(pveState.activeTownBuff !== undefined
      ? { activeTownBuff: pveState.activeTownBuff }
      : phase !== undefined && phase !== 'LOBBY_WARMUP'
        ? { activeTownBuff: null, authoritativeTownBuffClear: true }
        : phase === undefined
          ? { activeTownBuff: null }
          : {}),
    ...(pveState.activeBounties !== undefined ? { activeBounties: pveState.activeBounties } : {}),
    ...(pveState.completedBountyIds !== undefined
      ? { completedBountyIds: pveState.completedBountyIds }
      : {}),
    ...(pveState.purchasedCurioIds !== undefined
      ? { purchasedCurioIds: pveState.purchasedCurioIds }
      : {}),
    ...(pveState.epochState !== undefined ? { epochState: pveState.epochState } : {}),
  };
}

function mergeUniqueAllowed<T extends string>(
  base: readonly T[],
  incoming: readonly T[],
  allowed: readonly T[],
  cap: number,
): { readonly value: readonly T[]; readonly changed: boolean } {
  const set = new Set<T>(base);
  const before = set.size;
  for (const item of incoming) if (allowed.includes(item)) set.add(item);
  return { value: Array.from(set).slice(0, cap), changed: set.size !== before };
}

export function mergeCampaignProgress(
  base: LocalCampaignProgress,
  incoming: IncomingCampaignProgress,
): { readonly progress: LocalCampaignProgress; readonly changed: boolean } {
  const ch = mergeUniqueAllowed(
    base.completedChapters,
    incoming.completedChapters,
    MAIN_CHAPTER_IDS,
    24,
  );
  const sq = mergeUniqueAllowed(
    base.completedSideQuests,
    incoming.completedSideQuests,
    SIDE_QUEST_IDS,
    12,
  );
  const sec = mergeUniqueAllowed(
    base.discoveredSecrets,
    incoming.discoveredSecrets,
    EASTER_EGG_IDS,
    18,
  );
  const fresh = isUninitializedIncomingProgress(incoming);

  let partyGold = base.partyGold;
  let goldChanged = false;
  if (incoming.partyGold !== undefined) {
    const nextGold = Math.min(999999, Math.max(0, Math.floor(incoming.partyGold)));
    if (!(fresh && (partyGold ?? 0) > 0 && nextGold === 0) && partyGold !== nextGold) {
      partyGold = nextGold;
      goldChanged = true;
    }
  }

  const unlocked = mergeAllowedSet<PveWorldMapNodeId>(
    base.unlockedNodeIds,
    incoming.unlockedNodeIds,
    WORLD_MAP_NODE_ID_SET,
    64,
  );
  const completed = mergeAllowedSet<PveWorldMapNodeId>(
    base.completedNodeIds,
    incoming.completedNodeIds,
    WORLD_MAP_NODE_ID_SET,
    64,
  );
  const hero = mergeHeroProgress(base.heroProgress, incoming.heroProgress, fresh);
  const gear = mergeForgedGear(base.forgedGear, incoming.forgedGear);
  const npcs = mergeAllowedSet<AllTownNpcId>(
    base.talkedNpcIds,
    incoming.talkedNpcIds,
    NPC_ID_SET,
    24,
  );
  const doneBounties = mergeAllowedSet<PveBountyId>(
    base.completedBountyIds,
    incoming.completedBountyIds,
    BOUNTY_ID_SET,
    24,
  );
  const curios = mergeAllowedSet<PveCurioOfferId>(
    base.purchasedCurioIds,
    incoming.purchasedCurioIds,
    CURIO_ID_SET,
    16,
  );
  const activeBounties = mergeActiveBounties(
    base.activeBounties,
    incoming.activeBounties,
    new Set<PveBountyId>(doneBounties.value ?? []),
    fresh,
  );
  const epoch = mergeConservedEpochState(base.epochState, incoming.epochState);

  let activeTownBuff = base.activeTownBuff;
  let buffChanged = false;
  if (
    incoming.activeTownBuff === null &&
    (!fresh || incoming.authoritativeTownBuffClear) &&
    activeTownBuff !== undefined
  ) {
    activeTownBuff = undefined;
    buffChanged = true;
  } else if (
    incoming.activeTownBuff &&
    TOWN_BUFF_ID_SET.has(incoming.activeTownBuff) &&
    activeTownBuff !== incoming.activeTownBuff
  ) {
    activeTownBuff = incoming.activeTownBuff;
    buffChanged = true;
  }

  const changed =
    goldChanged ||
    buffChanged ||
    [
      ch,
      sq,
      sec,
      unlocked,
      completed,
      hero,
      gear,
      npcs,
      doneBounties,
      curios,
      activeBounties,
      epoch,
    ].some((r) => r.changed);
  if (!changed) return { progress: base, changed: false };

  const hasV4 =
    base.schemaVersion === 4 || incoming.schemaVersion === 4 || epoch.value !== undefined;
  const hasV3 =
    hasV4 ||
    base.schemaVersion === 3 ||
    incoming.schemaVersion === 3 ||
    npcs.value !== undefined ||
    activeTownBuff !== undefined ||
    activeBounties.value !== undefined ||
    doneBounties.value !== undefined ||
    curios.value !== undefined;
  const hasV2 =
    hasV3 ||
    base.schemaVersion === 2 ||
    incoming.schemaVersion === 2 ||
    partyGold !== undefined ||
    unlocked.value !== undefined ||
    completed.value !== undefined ||
    hero.value !== undefined ||
    gear.value !== undefined;
  const schemaVersion = hasV4
    ? (4 as const)
    : hasV3
      ? (3 as const)
      : hasV2
        ? (2 as const)
        : undefined;

  return {
    progress: {
      completedChapters: ch.value,
      completedSideQuests: sq.value,
      discoveredSecrets: sec.value,
      ...(schemaVersion !== undefined ? { schemaVersion } : {}),
      ...(partyGold !== undefined ? { partyGold } : {}),
      ...(unlocked.value !== undefined ? { unlockedNodeIds: unlocked.value } : {}),
      ...(completed.value !== undefined ? { completedNodeIds: completed.value } : {}),
      ...(hero.value !== undefined ? { heroProgress: hero.value } : {}),
      ...(gear.value !== undefined ? { forgedGear: gear.value } : {}),
      ...(npcs.value !== undefined ? { talkedNpcIds: npcs.value } : {}),
      ...(activeTownBuff !== undefined ? { activeTownBuff } : {}),
      ...(activeBounties.value !== undefined ? { activeBounties: activeBounties.value } : {}),
      ...(doneBounties.value !== undefined ? { completedBountyIds: doneBounties.value } : {}),
      ...(curios.value !== undefined ? { purchasedCurioIds: curios.value } : {}),
      ...(epoch.value !== undefined ? { epochState: epoch.value } : {}),
    },
    changed: true,
  };
}
