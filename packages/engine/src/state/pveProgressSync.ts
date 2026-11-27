import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  EASTER_EGG_IDS,
  clamp,
  computeSquadRelicBonuses,
  getInitialUnlockedMapNodeIds,
  isCampaignMissionId,
  isMainChapterId,
  isSideQuestId,
  normalizeCampaignMissionId,
  type CampaignMissionId,
  type CampaignRelicId,
  type CrossroadsWaveTwist,
  type EasterEggId,
  type HeroPveProgress,
  type MainChapterId,
  type SideQuestId,
} from '@monkeys-law/shared';
import type { PersistentCampaignProgress } from '../sim/pve.js';
import { cloneBountyProgress } from '../sim/pve/pveTownBuffsAndBounties.js';
import { cloneHeroProgress } from '../sim/pve/rpgStats.js';
import type { LobbyPveStateFallback } from '../sim/snapshot.js';
import {
  findPlayer,
  recomputeAllModifiers,
  type PveWorldRuntimeState,
  type WorldState,
} from '../sim/world.js';
import type { PveAsyncEpochState } from './pveRuntimeHooks.js';
import { mergeSyncedTownProgress } from './pveTownSync.js';
import { enterPveCampaignVictory, type PveTransitionContext } from './pveTransitions.js';
import {
  isValidWorldMapNodeId,
  recomputeUnlockedMapNodes,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';
import type { RoomRosterManager } from './roomRoster.js';
import type { CampaignProgressSyncInput, PveActionResult } from './types.js';

export interface PersistentCampaignTrackers {
  activeRelicIds: CampaignRelicId[];
  completedChapters: MainChapterId[];
  completedSideQuests: SideQuestId[];
  discoveredSecrets: EasterEggId[];
  campaignElapsedSec: number;
  returnChapterAfterSideQuest: MainChapterId | null;
  pendingWaveTwist: CrossroadsWaveTwist;
}

export function createInitialPveDirectorState(): {
  readonly trackers: PersistentCampaignTrackers;
  readonly store: PersistentWorldMapStore;
  readonly epochs: PveAsyncEpochState;
} {
  return {
    trackers: {
      activeRelicIds: [],
      completedChapters: [],
      completedSideQuests: [],
      discoveredSecrets: [],
      campaignElapsedSec: 0,
      returnChapterAfterSideQuest: null,
      pendingWaveTwist: 'none',
    },
    store: {
      currentNodeId: 'node_ch1_keep',
      unlockedNodeIds: [...getInitialUnlockedMapNodeIds()],
      completedNodeIds: [],
      partyGold: 0,
      heroProgress: {},
      forgedGear: [],
      chronicleEvents: [],
      currentTownId: null,
      talkedNpcIds: [],
      activeTownBuff: null,
      activeBounties: [],
      completedBountyIds: [],
      purchasedCurioIds: [],
    },
    epochs: {
      storyEpoch: null,
      oracleEpoch: null,
      oracleMissionId: null,
      crossroadsEpoch: null,
      pendingBossMutatorEpochs: new Set<string>(),
      pendingBossBanterEpochs: new Set<string>(),
      bossMutatorSeq: 0,
      bossBanterSeq: 0,
    },
  };
}

export function snapshotPersistentCampaignProgress(
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
): PersistentCampaignProgress {
  const heroProgress: Record<string, HeroPveProgress> = {};
  for (const [id, prog] of Object.entries(store.heroProgress)) {
    heroProgress[id] = cloneHeroProgress(prog);
  }
  return {
    activeRelicIds: [...trackers.activeRelicIds],
    completedChapters: [...trackers.completedChapters],
    completedSideQuests: [...trackers.completedSideQuests],
    discoveredSecrets: [...trackers.discoveredSecrets],
    campaignElapsedSec: trackers.campaignElapsedSec,
    returnChapterAfterSideQuest: trackers.returnChapterAfterSideQuest,
    currentNodeId: store.currentNodeId,
    unlockedNodeIds: [...store.unlockedNodeIds],
    completedNodeIds: [...store.completedNodeIds],
    partyGold: store.partyGold,
    heroProgress,
    forgedGear: store.forgedGear.map((g) => ({ ...g })),
    pendingWaveTwist: trackers.pendingWaveTwist,
    chronicleEvents: [...store.chronicleEvents],
    currentTownId: store.currentTownId,
    talkedNpcIds: [...store.talkedNpcIds],
    activeTownBuff: store.activeTownBuff,
    activeBounties: store.activeBounties.map(cloneBountyProgress),
    completedBountyIds: [...store.completedBountyIds],
    purchasedCurioIds: [...store.purchasedCurioIds],
  };
}

export function syncTrackersAndStoreFromWorld(
  pve: PveWorldRuntimeState | null,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
): void {
  if (!pve) return;
  trackers.activeRelicIds = [...pve.activeRelicIds];
  trackers.completedChapters = [...pve.completedChapters];
  trackers.completedSideQuests = [...pve.completedSideQuests];
  trackers.discoveredSecrets = [...pve.discoveredSecrets];
  trackers.campaignElapsedSec = pve.campaignElapsedSec;
  trackers.returnChapterAfterSideQuest = pve.returnChapterAfterSideQuest;
  trackers.pendingWaveTwist = pve.pendingWaveTwist;
  store.currentNodeId = pve.currentNodeId;
  store.unlockedNodeIds = [...pve.unlockedNodeIds];
  store.completedNodeIds = [...pve.completedNodeIds];
  store.partyGold = pve.partyGold;
  store.forgedGear = pve.forgedGear.map((g) => ({ ...g }));
  store.chronicleEvents = [...pve.chronicleEvents];
  store.currentTownId = pve.currentTownId;
  store.talkedNpcIds = [...pve.talkedNpcIds];
  store.activeTownBuff = pve.activeTownBuff;
  store.activeBounties = pve.activeBounties.map(cloneBountyProgress);
  store.completedBountyIds = [...pve.completedBountyIds];
  store.purchasedCurioIds = [...pve.purchasedCurioIds];
  for (const [id, prog] of Object.entries(pve.heroProgress)) {
    store.heroProgress[id] = cloneHeroProgress(prog);
  }
}

export function buildLobbyPveStateFallback(
  missionId: CampaignMissionId | undefined,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
): LobbyPveStateFallback {
  return {
    missionId: normalizeCampaignMissionId(missionId ?? DEFAULT_CAMPAIGN_MISSION_ID),
    activeRelicIds: [...trackers.activeRelicIds],
    completedChapters: [...trackers.completedChapters],
    completedSideQuests: [...trackers.completedSideQuests],
    discoveredSecrets: [...trackers.discoveredSecrets],
    campaignElapsedSec: trackers.campaignElapsedSec,
    currentNodeId: store.currentNodeId,
    unlockedNodeIds: [...store.unlockedNodeIds],
    completedNodeIds: [...store.completedNodeIds],
    partyGold: store.partyGold,
    heroProgress: store.heroProgress,
    forgedGear: store.forgedGear,
    currentTownId: store.currentTownId,
    talkedNpcIds: [...store.talkedNpcIds],
    activeTownBuff: store.activeTownBuff,
    activeBounties: store.activeBounties.map(cloneBountyProgress),
    completedBountyIds: [...store.completedBountyIds],
    purchasedCurioIds: [...store.purchasedCurioIds],
  };
}

export function mergeSyncedCampaignProgress(
  completedChapters: MainChapterId[],
  completedSideQuests: SideQuestId[],
  discoveredSecrets: EasterEggId[],
  progress: CampaignProgressSyncInput,
  store?: PersistentWorldMapStore,
  syncPlayerId?: string,
): void {
  const validEggs = new Set<string>(EASTER_EGG_IDS);
  for (const ch of progress.completedChapters) {
    if (isMainChapterId(ch) && !completedChapters.includes(ch)) {
      completedChapters.push(ch);
    }
  }
  for (const sq of progress.completedSideQuests) {
    if (isSideQuestId(sq) && !completedSideQuests.includes(sq)) {
      completedSideQuests.push(sq);
    }
  }
  for (const egg of progress.discoveredSecrets) {
    if (validEggs.has(egg) && !discoveredSecrets.includes(egg)) {
      discoveredSecrets.push(egg);
    }
  }
  if (!store) return;

  if (progress.partyGold !== undefined) {
    store.partyGold = Math.max(store.partyGold, clamp(Math.trunc(progress.partyGold), 0, 999999));
  }
  if (progress.completedNodeIds) {
    for (const nid of progress.completedNodeIds) {
      if (isValidWorldMapNodeId(nid) && !store.completedNodeIds.includes(nid)) {
        store.completedNodeIds.push(nid);
      }
    }
  }
  if (progress.unlockedNodeIds) {
    for (const nid of progress.unlockedNodeIds) {
      if (isValidWorldMapNodeId(nid) && !store.unlockedNodeIds.includes(nid)) {
        store.unlockedNodeIds.push(nid);
      }
    }
  }
  const recomputed = recomputeUnlockedMapNodes(
    store.completedNodeIds,
    completedChapters,
    completedSideQuests,
    store.unlockedNodeIds,
  );
  store.completedNodeIds = recomputed.completedNodeIds;
  store.unlockedNodeIds = recomputed.unlockedNodeIds;

  if (progress.heroProgress && syncPlayerId) {
    store.heroProgress[syncPlayerId] = cloneHeroProgress(progress.heroProgress);
  }
  if (progress.forgedGear) {
    for (const gear of progress.forgedGear) {
      if (!store.forgedGear.some((g) => g.id === gear.id) && store.forgedGear.length < 24) {
        store.forgedGear.push({ ...gear });
      }
    }
  }
  mergeSyncedTownProgress(store, progress);
}

export function resolveNextChapterMission(
  pve: PveWorldRuntimeState,
  currentReturnChapter: MainChapterId | null,
  missionId?: CampaignMissionId,
): {
  readonly ok: boolean;
  readonly targetMissionId: CampaignMissionId | null;
  readonly updatedReturnChapter: MainChapterId | null;
} {
  if (missionId === undefined) {
    return {
      ok: true,
      targetMissionId: pve.nextMissionId,
      updatedReturnChapter: currentReturnChapter,
    };
  }
  const isAllowedNext = pve.nextMissionId !== null && missionId === pve.nextMissionId;
  const isAllowedSideQuest =
    pve.unlockedSideQuestId !== null && missionId === pve.unlockedSideQuestId;
  if (!isCampaignMissionId(missionId) || (!isAllowedNext && !isAllowedSideQuest)) {
    return { ok: false, targetMissionId: null, updatedReturnChapter: currentReturnChapter };
  }
  let updatedReturnChapter = currentReturnChapter;
  if (isAllowedSideQuest) {
    const returnMain =
      pve.nextMissionId && isMainChapterId(pve.nextMissionId)
        ? pve.nextMissionId
        : currentReturnChapter;
    pve.returnChapterAfterSideQuest = returnMain;
    updatedReturnChapter = returnMain;
  }
  return { ok: true, targetMissionId: missionId, updatedReturnChapter };
}

export function grantSquadRelic(world: WorldState, relicId: CampaignRelicId): boolean {
  const pve = world.pve;
  if (!pve) return false;
  if (!pve.activeRelicIds.includes(relicId)) {
    pve.activeRelicIds.push(relicId);
  }
  pve.relicPickedId = relicId;
  pve.relicBonuses = computeSquadRelicBonuses(pve.activeRelicIds);
  recomputeAllModifiers(world);
  return true;
}

export function syncCampaignProgressAction(
  world: WorldState,
  roster: RoomRosterManager,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
  markRoomStateDirty: () => void,
  playerId: string,
  progress: CampaignProgressSyncInput,
): PveActionResult {
  if (world.phase !== 'LOBBY_WARMUP') return { ok: false, reason: 'INVALID_PHASE' };
  const isHost = roster.isAuthorizedHost(playerId);
  const isPerPlayerV2HeroSync =
    (progress.schemaVersion === 2 || progress.schemaVersion === 3) &&
    progress.heroProgress !== undefined &&
    findPlayer(world, playerId) !== undefined;
  if (!isHost && !isPerPlayerV2HeroSync) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (isHost) {
    mergeSyncedCampaignProgress(
      trackers.completedChapters,
      trackers.completedSideQuests,
      trackers.discoveredSecrets,
      progress,
      store,
      playerId,
    );
  } else if (progress.heroProgress) {
    store.heroProgress[playerId] = cloneHeroProgress(progress.heroProgress);
  }
  markRoomStateDirty();
  return { ok: true };
}

export function stepPveChapterCompleteTimeout(
  ctx: PveTransitionContext,
  autoGrantFirstRelic: () => void,
  enterStoryBriefing: (missionId: CampaignMissionId) => void,
): void {
  const pve = ctx.world.pve;
  if (!pve) return;
  autoGrantFirstRelic();
  if (pve.nextMissionId) {
    enterStoryBriefing(pve.nextMissionId);
  } else {
    enterPveCampaignVictory(ctx);
  }
}
