import type {
  CampaignMissionId,
  CampaignRelicId,
  MatchAward,
  OracleProphecySnapshot,
  PveBountyId,
  PveCurioOfferId,
  PveNpcId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  RoomConfig,
  RoomConfigPatch,
  SensoryEvent,
} from '@monkeys-law/shared';
import { startPveWave, type PersistentCampaignProgress } from '../sim/pve.js';
import type { LobbyPveStateFallback } from '../sim/snapshot.js';
import type { WorldState } from '../sim/world.js';
import type { SyncWorldConfigOptions } from './configSync.js';
import {
  allocateStatPointAction,
  buyShopItemAction,
  equipPveLoadoutAction,
} from './pveArmoryShop.js';
import {
  advanceStoryAction,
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
  stepPveChapterCompleteTimeout,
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
import type {
  BossBanterInput,
  CampaignProgressSyncInput,
  CompiledRuleInput,
  CrossroadsResolutionInput,
  DynamicStoryBriefingInput,
  MatchSideEffect,
  PveActionResult,
} from './types.js';

export interface PveDirectorBridge {
  readonly world: WorldState;
  readonly getConfig: () => RoomConfig;
  readonly applyConfigAndSyncWorld: (
    nextConfig: RoomConfig,
    options?: SyncWorldConfigOptions & { readonly patch?: Partial<RoomConfig> | RoomConfigPatch },
  ) => void;
  readonly roster: RoomRosterManager;
  readonly rules: RuleSlotManager;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly setAwards: (awards: MatchAward[] | undefined) => void;
  readonly setLastCountdownSecond: (sec: number) => void;
}

/**
 * Owns persistent online co-op PvE campaign progress, World Map/Armory/Shop,
 * Sanctuary Towns, Guild Bounties, Cursed Crossroads bargains, boss banter, and waves.
 */
export class PveDirector {
  private readonly bridge: PveDirectorBridge;
  private pendingCrossroadsMutator: CompiledRuleInput | null = null;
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
  enterStoryBriefing(missionId: CampaignMissionId): void {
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

  advanceStory(playerId: string): PveActionResult {
    return advanceStoryAction(this.getTransitionContext(), playerId, (w) => this.enterWaveIntro(w));
  }
  skipStory(playerId: string): PveActionResult {
    return skipStoryAction(this.getTransitionContext(), playerId, (w) => this.enterWaveIntro(w));
  }
  pickRelic(playerId: string, relicId: CampaignRelicId): PveActionResult {
    return pickRelicAction(this.getTransitionContext(), playerId, relicId);
  }
  nextChapter(playerId: string, missionId?: CampaignMissionId): PveActionResult {
    return nextChapterAction(
      this.getTransitionContext(),
      this.trackers,
      playerId,
      () => this.autoGrantFirstRelicIfUnpicked(),
      (id) => this.enterStoryBriefing(id),
      missionId,
    );
  }
  retryChapter(playerId: string): PveActionResult {
    return retryChapterAction(this.getTransitionContext(), playerId, (id) =>
      this.enterStoryBriefing(id),
    );
  }
  selectMapNode(playerId: string, nodeId: string): PveActionResult {
    return selectMapNodeAction(this.getTransitionContext(), this.store, playerId, nodeId, () =>
      this.autoGrantFirstRelicIfUnpicked(),
    );
  }
  enterMapNode(playerId: string, nodeId: string): PveActionResult {
    return enterMapNodeAction(this.getTransitionContext(), this.store, playerId, nodeId, {
      autoGrantFirstRelic: () => this.autoGrantFirstRelicIfUnpicked(),
      enterStoryBriefing: (missionId) => this.enterStoryBriefing(missionId),
      enterCrossroads: (nid) =>
        enterPveCrossroadsAction(this.getTransitionContext(), this.epochs, this.store, nid),
      enterTown: (nid, tid) =>
        enterPveTownAction(this.getTransitionContext(), this.store, nid, tid),
    });
  }
  allocateStatPoint(playerId: string, stat: PveStatKey): PveActionResult {
    return allocateStatPointAction(this.getTransitionContext(), this.store, playerId, stat);
  }
  equipPveLoadout(
    playerId: string,
    loadout: { readonly weaponId?: string; readonly companionId?: string | null },
  ): PveActionResult {
    return equipPveLoadoutAction(this.getTransitionContext(), this.store, playerId, loadout);
  }
  buyShopItem(playerId: string, itemKind: PveShopItemKind, itemId?: string): PveActionResult {
    return buyShopItemAction(this.getTransitionContext(), this.store, playerId, itemKind, itemId);
  }
  submitCrossroadsBargain(
    playerId: string,
    bargain: { readonly choiceId?: string; readonly customWishText?: string },
  ): PveActionResult {
    return submitCrossroadsBargainAction(
      this.getTransitionContext(),
      this.epochs,
      playerId,
      bargain,
    );
  }
  townTalkNpc(playerId: string, npcId: PveNpcId): PveActionResult {
    return townTalkNpcAction(this.getTransitionContext(), this.store, playerId, npcId);
  }
  townOrderMeal(playerId: string, buffId: PveTownBuffId): PveActionResult {
    return townOrderMealAction(this.getTransitionContext(), this.store, playerId, buffId);
  }
  townAcceptBounty(playerId: string, bountyId: PveBountyId): PveActionResult {
    return townAcceptBountyAction(this.getTransitionContext(), this.store, playerId, bountyId);
  }
  townClaimBounty(playerId: string, bountyId: PveBountyId): PveActionResult {
    return townClaimBountyAction(this.getTransitionContext(), this.store, playerId, bountyId);
  }
  townBuyCurio(playerId: string, offerId: PveCurioOfferId): PveActionResult {
    return townBuyCurioAction(this.getTransitionContext(), this.store, playerId, offerId);
  }
  leaveTown(playerId: string): PveActionResult {
    return leaveTownAction(this.getTransitionContext(), this.store, playerId);
  }
  applyCrossroadsResolution(epoch: string, input: CrossroadsResolutionInput): boolean {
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
  applyBossBanter(epoch: string, banter: BossBanterInput): boolean {
    return applyBossBanterAction(this.bridge, this.epochs, epoch, banter);
  }
  syncCampaignProgress(playerId: string, progress: CampaignProgressSyncInput): PveActionResult {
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
  applyDynamicStoryBriefing(epoch: string, briefing: DynamicStoryBriefingInput): boolean {
    return applyDynamicStoryBriefingAction(this.bridge, this.epochs, epoch, briefing);
  }
  applyOracleProphecy(epoch: string, prophecy: OracleProphecySnapshot): boolean {
    return applyOracleProphecyAction(this.bridge, this.epochs, epoch, prophecy);
  }
  installBossMutator(epoch: string, compiled: CompiledRuleInput): boolean {
    return installBossMutatorAction(this.bridge, this.epochs, epoch, compiled);
  }
  handleRoundActiveTick(): void {
    stepPveRoundActivePhase(this.getTransitionContext(), this.epochs);
  }
  handleCrossroadsTick(): void {
    stepPveCrossroadsTickAction(this.getTransitionContext(), this.epochs, this.store);
  }
  handleChapterCompleteTimeout(): void {
    stepPveChapterCompleteTimeout(
      this.getTransitionContext(),
      () => this.autoGrantFirstRelicIfUnpicked(),
      (missionId) => this.enterStoryBriefing(missionId),
    );
  }
}
