import { isSideQuestId } from '@monkeys-law/shared';
import type { CampaignMissionId, PveTownId, PveWorldMapNodeId } from '@monkeys-law/shared';
import { enterPveCrossroadsAction } from './pveCrossroads.js';
import type { PveDirectorBridge } from './pveDirector.js';
import {
  snapshotPersistentCampaignProgress,
  syncCampaignProgressAction,
  syncTrackersAndStoreFromWorld,
  type PersistentCampaignTrackers,
} from './pveProgressSync.js';
import type { PveAsyncEpochState } from './pveRuntimeHooks.js';
import { enterPveTownAction } from './pveTown.js';
import type { PveTransitionContext } from './pveTransitions.js';
import type { PersistentWorldMapStore } from './pveWorldMap.js';
import type { CampaignProgressSyncInput, PveActionResult } from './types.js';

export {
  allocateStatPointAction,
  buyShopItemAction,
  equipPveLoadoutAction,
} from './pveArmoryShop.js';
export {
  advanceStoryAction,
  continueFromPveChapterComplete,
  nextChapterAction,
  pickRelicAction,
  retryChapterAction,
  skipStoryAction,
} from './pveChapterActions.js';
export {
  applyCrossroadsResolutionAction,
  stepPveCrossroadsTickAction,
  submitCrossroadsBargainAction,
} from './pveCrossroads.js';
export {
  executePveDmDirectorAction,
  handleDmDisconnectedInWindow,
  syncDmSeatBoundToWorld,
} from './pveDmDirector.js';
export {
  stepPveIntermissionAutoTick,
  type PveIntermissionAutoState,
} from './pveIntermissionAuto.js';
export {
  buildLobbyPveStateFallback,
  createInitialPveDirectorState,
  grantSquadRelic,
  snapshotPersistentCampaignProgress,
  syncCampaignProgressAction,
  syncTrackersAndStoreFromWorld,
  type PersistentCampaignTrackers,
} from './pveProgressSync.js';
export {
  applyBossBanterAction,
  applyDynamicStoryBriefingAction,
  applyOracleProphecyAction,
  drainPveRuntimeSideEffects,
  installBossMutatorAction,
  installPendingCrossroadsMutator,
  stepPveRoundActivePhase,
  type PveAsyncEpochState,
} from './pveRuntimeHooks.js';
export {
  applyDirectorEpochState,
  handlePveStageActionImpl,
  recordDirectorSketchBrawl,
  type PveStageActionMessage,
} from './pveStageActions.js';
export {
  leaveTownAction,
  townAcceptBountyAction,
  townBuyCurioAction,
  townClaimBountyAction,
  townOrderMealAction,
  townTalkNpcAction,
} from './pveTown.js';
export {
  enterPveStoryBriefing,
  enterPveWaveIntro,
  type PveTransitionContext,
} from './pveTransitions.js';
export {
  enterMapNodeAction,
  selectMapNodeAction,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';

export function clearDirectorAsyncEpochs(
  epochs: PveAsyncEpochState,
  opts?: { readonly keepStory?: boolean },
): void {
  epochs.pendingBossMutatorEpochs.clear();
  epochs.pendingBossBanterEpochs.clear();
  epochs.oracleEpoch = null;
  epochs.oracleMissionId = null;
  epochs.crossroadsEpoch = null;
  if (!opts?.keepStory) epochs.storyEpoch = null;
}

export function resetDirectorRunState(
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
  epochs: PveAsyncEpochState,
  autoState: { autoLeftTownId: PveTownId | null },
  opts?: { readonly preserveActiveTownBuff?: boolean },
): void {
  trackers.activeRelicIds = [];
  trackers.campaignElapsedSec = 0;
  trackers.returnChapterAfterSideQuest = null;
  trackers.pendingWaveTwist = 'none';
  store.currentTownId = null;
  autoState.autoLeftTownId = null;
  if (!opts?.preserveActiveTownBuff) store.activeTownBuff = null;
  epochs.bossMutatorSeq = 0;
  epochs.bossBanterSeq = 0;
  clearDirectorAsyncEpochs(epochs);
}

export function syncDirectorCampaignProgress(
  bridge: PveDirectorBridge,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
  playerId: string,
  progress: CampaignProgressSyncInput,
): PveActionResult {
  return syncCampaignProgressAction(
    bridge.world,
    bridge.roster,
    trackers,
    store,
    () => bridge.markRoomStateDirty(),
    playerId,
    progress,
  );
}

export function buildDirectorTransitionContext(
  bridge: PveDirectorBridge,
  epochs: PveAsyncEpochState,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
  getDmDuelSingleChapter: () => boolean,
): PveTransitionContext {
  return {
    ...bridge,
    clearPveAsyncEpochs: (opts) => clearDirectorAsyncEpochs(epochs, opts),
    setStoryEpoch: (epoch) => {
      epochs.storyEpoch = epoch;
    },
    getPersistentProgress: () => snapshotPersistentCampaignProgress(trackers, store),
    syncPersistentFromWorld: () => syncTrackersAndStoreFromWorld(bridge.world.pve, trackers, store),
    getDiscoveredSecretsCount: () => trackers.discoveredSecrets.length,
    getSketchBrawlMatches: () => store.pvpSketchBrawlMatches,
    getDmDuelSingleChapter,
  };
}

export function buildDirectorMapEntryCallbacks(
  bridge: PveDirectorBridge,
  getCtx: () => PveTransitionContext,
  epochs: PveAsyncEpochState,
  trackers: PersistentCampaignTrackers,
  store: PersistentWorldMapStore,
  autoGrantFirstRelic: () => void,
  enterStoryBriefing: (missionId: CampaignMissionId, returnToMapAfterShrine?: boolean) => void,
) {
  return {
    autoGrantFirstRelic,
    enterStoryBriefing: (missionId: CampaignMissionId) => {
      const fromCampaignMap =
        bridge.world.phase !== 'LOBBY_WARMUP' || bridge.getConfig().matchMode === 'pve_campaign';
      trackers.returnChapterAfterSideQuest = null;
      enterStoryBriefing(missionId, fromCampaignMap && isSideQuestId(missionId));
    },
    enterCrossroads: (nid: PveWorldMapNodeId) =>
      enterPveCrossroadsAction(getCtx(), epochs, store, nid),
    enterTown: (nid: PveWorldMapNodeId, tid: PveTownId) =>
      enterPveTownAction(getCtx(), store, nid, tid),
  };
}
