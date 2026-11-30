import { isSideQuestId } from '@monkeys-law/shared';
import { startPveWave, type PersistentCampaignProgress } from '../sim/pve.js';
import type { LobbyPveStateFallback } from '../sim/snapshot.js';
import type { WorldState } from '../sim/world.js';
import type { SyncWorldConfigOptions } from './configSync.js';
import { cloneEpochState } from './epochTransition.js';
import {
  allocateStatPointAction,
  buyShopItemAction,
  equipPveLoadoutAction,
} from './pveArmoryShop.js';
import {
  advanceStoryAction,
  continueFromPveChapterComplete,
  nextChapterAction,
  pickRelicAction,
  retryChapterAction,
  skipStoryAction,
} from './pveChapterActions.js';
import {
  applyCrossroadsResolutionAction,
  enterPveCrossroadsAction,
  stepPveCrossroadsTickAction,
  submitCrossroadsBargainAction,
} from './pveCrossroads.js';
import {
  buildLobbyPveStateFallback,
  createInitialPveDirectorState,
  grantSquadRelic,
  snapshotPersistentCampaignProgress,
  syncCampaignProgressAction,
  syncTrackersAndStoreFromWorld,
  type PersistentCampaignTrackers,
} from './pveProgressSync.js';
import {
  applyBossBanterAction,
  applyDynamicStoryBriefingAction,
  applyOracleProphecyAction,
  drainPveRuntimeSideEffects,
  installBossMutatorAction,
  installPendingCrossroadsMutator,
  stepPveRoundActivePhase,
  type PveAsyncEpochState,
} from './pveRuntimeHooks.js';
import {
  applyDirectorEpochState,
  handlePveStageActionImpl,
  recordDirectorSketchBrawl,
  type PveStageActionMessage,
} from './pveStageActions.js';
import {
  enterPveTownAction,
  leaveTownAction,
  townAcceptBountyAction,
  townBuyCurioAction,
  townClaimBountyAction,
  townOrderMealAction,
  townTalkNpcAction,
} from './pveTown.js';
import {
  enterPveStoryBriefing,
  enterPveWaveIntro,
  type PveTransitionContext,
} from './pveTransitions.js';
import {
  enterMapNodeAction,
  selectMapNodeAction,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';
import type { RoomRosterManager } from './roomRoster.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import type * as T from './types.js';

export interface PveDirectorBridge {
  readonly world: WorldState;
  readonly getConfig: () => T.RoomConfig;
  readonly applyConfigAndSyncWorld: (
    nextConfig: T.RoomConfig,
    options?: SyncWorldConfigOptions & {
      readonly patch?: Partial<T.RoomConfig> | T.RoomConfigPatch;
    },
  ) => void;
  readonly roster: RoomRosterManager;
  readonly rules: RuleSlotManager;
  readonly pendingSideEffects: T.MatchSideEffect[];
  readonly pendingSensoryEvents: T.SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: T.MatchAward[] | undefined) => void;
  readonly setLastCountdownSecond: (sec: number) => void;
}

/**
 * Owns persistent online co-op PvE campaign progress, World Map/Armory/Shop,
 * Sanctuary Towns, Guild Bounties, Cursed Crossroads bargains, boss banter, and waves.
 */
export class PveDirector {
  private readonly bridge: PveDirectorBridge;
  private returnToMapAfterShrine = false;
  private pendingCrossroadsMutator: T.CompiledRuleInput | null = null;
  private readonly trackers: PersistentCampaignTrackers;
  private readonly store: PersistentWorldMapStore;
  private readonly epochs: PveAsyncEpochState;

  constructor(bridge: PveDirectorBridge) {
    this.bridge = bridge;
    const init = createInitialPveDirectorState();
    this.trackers = init.trackers;
    this.store = init.store;
    this.epochs = init.epochs;
  }

  private getTransitionContext(): PveTransitionContext {
    return {
      ...this.bridge,
      clearPveAsyncEpochs: (opts) => this.clearAsyncEpochs(opts),
      setStoryEpoch: (epoch) => {
        this.epochs.storyEpoch = epoch;
      },
      getPersistentProgress: () => this.getPersistentCampaignProgress(),
      syncPersistentFromWorld: () => this.syncPersistentCampaignFromWorld(),
      getDiscoveredSecretsCount: () => this.trackers.discoveredSecrets.length,
      getSketchBrawlMatches: () => this.store.pvpSketchBrawlMatches,
    };
  }

  clearAsyncEpochs(opts?: { readonly keepStory?: boolean }): void {
    this.epochs.pendingBossMutatorEpochs.clear();
    this.epochs.pendingBossBanterEpochs.clear();
    this.epochs.oracleEpoch = null;
    this.epochs.oracleMissionId = null;
    this.epochs.crossroadsEpoch = null;
    if (!opts?.keepStory) this.epochs.storyEpoch = null;
  }

  resetRunState(opts?: { readonly preserveActiveTownBuff?: boolean }): void {
    this.trackers.activeRelicIds = [];
    this.trackers.campaignElapsedSec = 0;
    this.trackers.returnChapterAfterSideQuest = null;
    this.trackers.pendingWaveTwist = 'none';
    this.store.currentTownId = null;
    if (!opts?.preserveActiveTownBuff) {
      this.store.activeTownBuff = null;
    }
    this.pendingCrossroadsMutator = null;
    this.epochs.bossMutatorSeq = 0;
    this.epochs.bossBanterSeq = 0;
    this.clearAsyncEpochs();
  }

  getPersistentCampaignProgress(): PersistentCampaignProgress {
    return snapshotPersistentCampaignProgress(this.trackers, this.store);
  }
  syncPersistentCampaignFromWorld(): void {
    syncTrackersAndStoreFromWorld(this.bridge.world.pve, this.trackers, this.store);
  }
  getLobbyPveFallback(): LobbyPveStateFallback {
    return buildLobbyPveStateFallback(
      this.bridge.getConfig().campaignMissionId,
      this.trackers,
      this.store,
    );
  }
  enterStoryBriefing(missionId: T.CampaignMissionId, returnToMapAfterShrine = false): void {
    this.returnToMapAfterShrine = returnToMapAfterShrine;
    enterPveStoryBriefing(this.getTransitionContext(), missionId);
  }
  enterWaveIntro(waveIndex: number): void {
    enterPveWaveIntro(this.getTransitionContext(), waveIndex);
  }

  onRoundActiveStart(): void {
    const wave = Math.max(1, this.bridge.world.round);
    startPveWave(this.bridge.world, wave);
    if (wave === 1 && this.pendingCrossroadsMutator) {
      const mutator = this.pendingCrossroadsMutator;
      this.pendingCrossroadsMutator = null;
      installPendingCrossroadsMutator(this.bridge, mutator, wave);
    }
    drainPveRuntimeSideEffects(this.bridge, this.epochs);
  }

  private autoGrantFirstRelicIfUnpicked(): void {
    const pve = this.bridge.world.pve;
    const first =
      pve && pve.relicPickedId === null && pve.relicChoices.length > 0 ? pve.relicChoices[0] : null;
    if (first && grantSquadRelic(this.bridge.world, first)) {
      this.syncPersistentCampaignFromWorld();
    }
  }

  private readonly continueChapter = (missionId: T.CampaignMissionId | null): void =>
    continueFromPveChapterComplete(this.getTransitionContext(), this.store, missionId, {
      autoGrantFirstRelic: () => this.autoGrantFirstRelicIfUnpicked(),
      enterStoryBriefing: (id) => this.enterStoryBriefing(id),
      returnToMapAfterShrine: this.returnToMapAfterShrine,
    });

  advanceStory(playerId: string): T.PveActionResult {
    return advanceStoryAction(this.getTransitionContext(), playerId, (w) => this.enterWaveIntro(w));
  }
  skipStory(playerId: string): T.PveActionResult {
    return skipStoryAction(this.getTransitionContext(), playerId, (w) => this.enterWaveIntro(w));
  }
  pickRelic(playerId: string, relicId: T.CampaignRelicId): T.PveActionResult {
    return pickRelicAction(this.getTransitionContext(), playerId, relicId);
  }
  nextChapter(playerId: string, missionId?: T.CampaignMissionId): T.PveActionResult {
    return nextChapterAction(
      this.getTransitionContext(),
      this.trackers,
      playerId,
      this.continueChapter,
      missionId,
    );
  }
  retryChapter(playerId: string): T.PveActionResult {
    return retryChapterAction(this.getTransitionContext(), playerId, (id) =>
      this.enterStoryBriefing(id, this.returnToMapAfterShrine),
    );
  }
  selectMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return selectMapNodeAction(this.getTransitionContext(), this.store, playerId, nodeId, () =>
      this.autoGrantFirstRelicIfUnpicked(),
    );
  }
  enterMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return enterMapNodeAction(this.getTransitionContext(), this.store, playerId, nodeId, {
      autoGrantFirstRelic: () => this.autoGrantFirstRelicIfUnpicked(),
      enterStoryBriefing: (missionId) => {
        const fromCampaignMap =
          this.bridge.world.phase !== 'LOBBY_WARMUP' ||
          this.bridge.getConfig().matchMode === 'pve_campaign';
        this.trackers.returnChapterAfterSideQuest = null;
        this.enterStoryBriefing(missionId, fromCampaignMap && isSideQuestId(missionId));
      },
      enterCrossroads: (nid) =>
        enterPveCrossroadsAction(this.getTransitionContext(), this.epochs, this.store, nid),
      enterTown: (nid, tid) =>
        enterPveTownAction(this.getTransitionContext(), this.store, nid, tid),
    });
  }
  allocateStatPoint(playerId: string, stat: T.PveStatKey): T.PveActionResult {
    return allocateStatPointAction(this.getTransitionContext(), this.store, playerId, stat);
  }
  equipPveLoadout(
    playerId: string,
    loadout: { readonly weaponId?: string; readonly companionId?: string | null },
  ): T.PveActionResult {
    return equipPveLoadoutAction(this.getTransitionContext(), this.store, playerId, loadout);
  }
  buyShopItem(playerId: string, itemKind: T.PveShopItemKind, itemId?: string): T.PveActionResult {
    return buyShopItemAction(this.getTransitionContext(), this.store, playerId, itemKind, itemId);
  }
  submitCrossroadsBargain(
    playerId: string,
    bargain: { readonly choiceId?: string; readonly customWishText?: string },
  ): T.PveActionResult {
    return submitCrossroadsBargainAction(
      this.getTransitionContext(),
      this.epochs,
      playerId,
      bargain,
    );
  }
  townTalkNpc(playerId: string, npcId: T.AllTownNpcId): T.PveActionResult {
    return townTalkNpcAction(this.getTransitionContext(), this.store, playerId, npcId);
  }
  handlePveStageAction(clientId: string, msg: PveStageActionMessage): boolean {
    return handlePveStageActionImpl(this.getTransitionContext(), clientId, msg);
  }
  getEpochState(): T.ConservedEpochState {
    return cloneEpochState(this.bridge.world.pve?.epochState ?? this.store.epochState);
  }
  setEpochState(state: T.ConservedEpochState): void {
    applyDirectorEpochState(
      this.bridge.world,
      this.store,
      this.trackers.completedChapters,
      this.trackers.completedSideQuests,
      state,
      () => this.bridge.markRoomStateDirty(),
    );
  }
  recordSketchBrawlCompletion(): T.ConservedEpochState {
    return recordDirectorSketchBrawl(
      this.bridge.world,
      this.store,
      this.trackers.completedSideQuests,
    );
  }
  townOrderMeal(playerId: string, buffId: T.PveTownBuffId): T.PveActionResult {
    return townOrderMealAction(this.getTransitionContext(), this.store, playerId, buffId);
  }
  townAcceptBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return townAcceptBountyAction(this.getTransitionContext(), this.store, playerId, bountyId);
  }
  townClaimBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return townClaimBountyAction(this.getTransitionContext(), this.store, playerId, bountyId);
  }
  townBuyCurio(playerId: string, offerId: T.PveCurioOfferId): T.PveActionResult {
    return townBuyCurioAction(this.getTransitionContext(), this.store, playerId, offerId);
  }
  leaveTown(playerId: string): T.PveActionResult {
    return leaveTownAction(this.getTransitionContext(), this.store, playerId);
  }
  applyCrossroadsResolution(epoch: string, input: T.CrossroadsResolutionInput): boolean {
    return applyCrossroadsResolutionAction(
      this.getTransitionContext(),
      this.epochs,
      this.store,
      epoch,
      input,
      (m) => {
        this.pendingCrossroadsMutator = m;
      },
    );
  }
  applyBossBanter(epoch: string, banter: T.BossBanterInput): boolean {
    return applyBossBanterAction(this.bridge, this.epochs, epoch, banter);
  }
  syncCampaignProgress(playerId: string, progress: T.CampaignProgressSyncInput): T.PveActionResult {
    return syncCampaignProgressAction(
      this.bridge.world,
      this.bridge.roster,
      this.trackers,
      this.store,
      () => this.bridge.markRoomStateDirty(),
      playerId,
      progress,
    );
  }
  applyDynamicStoryBriefing(epoch: string, briefing: T.DynamicStoryBriefingInput): boolean {
    return applyDynamicStoryBriefingAction(this.bridge, this.epochs, epoch, briefing);
  }
  applyOracleProphecy(epoch: string, prophecy: T.OracleProphecySnapshot): boolean {
    return applyOracleProphecyAction(this.bridge, this.epochs, epoch, prophecy);
  }
  installBossMutator(epoch: string, compiled: T.CompiledRuleInput): boolean {
    return installBossMutatorAction(this.bridge, this.epochs, epoch, compiled);
  }
  handleRoundActiveTick(): void {
    stepPveRoundActivePhase(this.getTransitionContext(), this.epochs);
  }
  handleCrossroadsTick(): void {
    stepPveCrossroadsTickAction(this.getTransitionContext(), this.epochs, this.store);
  }
  handleChapterCompleteTimeout(): void {
    this.continueChapter(this.bridge.world.pve?.nextMissionId ?? null);
  }
}
