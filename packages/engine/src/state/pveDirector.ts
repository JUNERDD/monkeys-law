import type { PveDmAction } from '@monkeys-law/shared';
import { startPveWave, type PersistentCampaignProgress } from '../sim/pve.js';
import type { LobbyPveStateFallback } from '../sim/snapshot.js';
import type { WorldState } from '../sim/world.js';
import type {
  ExecutePveDmActionResult,
  NonCombatantSeat,
  SeatLifecycleEvent,
} from './agentStateTypes.js';
import type { SyncWorldConfigOptions } from './configSync.js';
import { cloneEpochState } from './epochTransition.js';
import * as H from './pveDirectorHelpers.js';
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
 * Sanctuary Towns, Guild Bounties, Cursed Crossroads bargains, DM orchestration, and waves.
 */
export class PveDirector {
  private readonly bridge: PveDirectorBridge;
  private returnToMapAfterShrine = false;
  private dmDuelSingleChapter = true;
  private pendingCrossroadsMutator: T.CompiledRuleInput | null = null;
  private readonly autoState: H.PveIntermissionAutoState = { autoLeftTownId: null };
  private readonly trackers: H.PersistentCampaignTrackers;
  private readonly store: H.PersistentWorldMapStore;
  private readonly epochs: H.PveAsyncEpochState;

  constructor(bridge: PveDirectorBridge) {
    this.bridge = bridge;
    const init = H.createInitialPveDirectorState();
    this.trackers = init.trackers;
    this.store = init.store;
    this.epochs = init.epochs;
  }

  private ctx(): H.PveTransitionContext {
    return H.buildDirectorTransitionContext(
      this.bridge,
      this.epochs,
      this.trackers,
      this.store,
      () => this.dmDuelSingleChapter,
    );
  }

  private mapEntryCallbacks() {
    return H.buildDirectorMapEntryCallbacks(
      this.bridge,
      () => this.ctx(),
      this.epochs,
      this.trackers,
      this.store,
      () => this.autoGrantFirstRelicIfUnpicked(),
      (id, ret) => this.enterStoryBriefing(id, ret),
    );
  }

  clearAsyncEpochs(opts?: { readonly keepStory?: boolean }): void {
    H.clearDirectorAsyncEpochs(this.epochs, opts);
  }

  resetRunState(opts?: { readonly preserveActiveTownBuff?: boolean }): void {
    this.pendingCrossroadsMutator = null;
    H.resetDirectorRunState(this.trackers, this.store, this.epochs, this.autoState, opts);
  }

  getPersistentCampaignProgress(): PersistentCampaignProgress {
    return H.snapshotPersistentCampaignProgress(this.trackers, this.store);
  }
  syncPersistentCampaignFromWorld(): void {
    H.syncTrackersAndStoreFromWorld(this.bridge.world.pve, this.trackers, this.store);
  }
  getLobbyPveFallback(): LobbyPveStateFallback {
    return H.buildLobbyPveStateFallback(
      this.bridge.getConfig().campaignMissionId,
      this.trackers,
      this.store,
    );
  }
  enterStoryBriefing(missionId: T.CampaignMissionId, returnToMapAfterShrine = false): void {
    this.returnToMapAfterShrine = returnToMapAfterShrine;
    H.enterPveStoryBriefing(this.ctx(), missionId);
  }
  enterWaveIntro(waveIndex: number): void {
    H.enterPveWaveIntro(this.ctx(), waveIndex);
  }

  onRoundActiveStart(): void {
    const wave = Math.max(1, this.bridge.world.round);
    startPveWave(this.bridge.world, wave);
    if (wave === 1 && this.pendingCrossroadsMutator) {
      const mutator = this.pendingCrossroadsMutator;
      this.pendingCrossroadsMutator = null;
      H.installPendingCrossroadsMutator(this.bridge, mutator, wave);
    }
    H.drainPveRuntimeSideEffects(this.bridge, this.epochs);
  }

  setDmDuelSingleChapter(enabled: boolean): void {
    this.dmDuelSingleChapter = enabled;
    if (this.bridge.world.pve?.dmState) {
      this.bridge.world.pve.dmState.duelSingleChapter = enabled;
      this.bridge.markRoomStateDirty();
    }
  }

  onDmSeatLifecycle(seat: NonCombatantSeat, event: SeatLifecycleEvent): void {
    if (seat.role !== 'pve_dm') return;
    if (event === 'added' || event === 'reconnected') {
      H.syncDmSeatBoundToWorld(this.bridge.world, seat, this.dmDuelSingleChapter);
    } else {
      H.handleDmDisconnectedInWindow(this.bridge, seat.id, () =>
        H.drainPveRuntimeSideEffects(this.bridge, this.epochs),
      );
    }
  }

  executeDmAction(participantId: string, action: PveDmAction): ExecutePveDmActionResult {
    return H.executePveDmDirectorAction(this.bridge, participantId, action, () =>
      H.drainPveRuntimeSideEffects(this.bridge, this.epochs),
    );
  }

  private autoGrantFirstRelicIfUnpicked(): void {
    const pve = this.bridge.world.pve;
    const first =
      pve && pve.relicPickedId === null && pve.relicChoices.length > 0 ? pve.relicChoices[0] : null;
    if (first && H.grantSquadRelic(this.bridge.world, first))
      this.syncPersistentCampaignFromWorld();
  }

  private readonly continueChapter = (missionId: T.CampaignMissionId | null): void =>
    H.continueFromPveChapterComplete(this.ctx(), this.store, missionId, {
      autoGrantFirstRelic: () => this.autoGrantFirstRelicIfUnpicked(),
      enterStoryBriefing: (id) => this.enterStoryBriefing(id),
      returnToMapAfterShrine: this.returnToMapAfterShrine,
    });

  advanceStory(playerId: string): T.PveActionResult {
    return H.advanceStoryAction(this.ctx(), playerId, (w) => this.enterWaveIntro(w));
  }
  skipStory(playerId: string): T.PveActionResult {
    return H.skipStoryAction(this.ctx(), playerId, (w) => this.enterWaveIntro(w));
  }
  pickRelic(playerId: string, relicId: T.CampaignRelicId): T.PveActionResult {
    return H.pickRelicAction(this.ctx(), playerId, relicId);
  }
  nextChapter(playerId: string, missionId?: T.CampaignMissionId): T.PveActionResult {
    return H.nextChapterAction(
      this.ctx(),
      this.trackers,
      playerId,
      this.continueChapter,
      missionId,
    );
  }
  retryChapter(playerId: string): T.PveActionResult {
    return H.retryChapterAction(this.ctx(), playerId, (id) =>
      this.enterStoryBriefing(id, this.returnToMapAfterShrine),
    );
  }
  selectMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return H.selectMapNodeAction(this.ctx(), this.store, playerId, nodeId, () =>
      this.autoGrantFirstRelicIfUnpicked(),
    );
  }
  enterMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return H.enterMapNodeAction(this.ctx(), this.store, playerId, nodeId, this.mapEntryCallbacks());
  }
  allocateStatPoint(playerId: string, stat: T.PveStatKey): T.PveActionResult {
    return H.allocateStatPointAction(this.ctx(), this.store, playerId, stat);
  }
  equipPveLoadout(
    playerId: string,
    loadout: { readonly weaponId?: string; readonly companionId?: string | null },
  ): T.PveActionResult {
    return H.equipPveLoadoutAction(this.ctx(), this.store, playerId, loadout);
  }
  buyShopItem(playerId: string, itemKind: T.PveShopItemKind, itemId?: string): T.PveActionResult {
    return H.buyShopItemAction(this.ctx(), this.store, playerId, itemKind, itemId);
  }
  submitCrossroadsBargain(
    playerId: string,
    bargain: { readonly choiceId?: string; readonly customWishText?: string },
  ): T.PveActionResult {
    return H.submitCrossroadsBargainAction(this.ctx(), this.epochs, playerId, bargain);
  }
  townTalkNpc(playerId: string, npcId: T.AllTownNpcId): T.PveActionResult {
    return H.townTalkNpcAction(this.ctx(), this.store, playerId, npcId);
  }
  handlePveStageAction(clientId: string, msg: H.PveStageActionMessage): boolean {
    return H.handlePveStageActionImpl(this.ctx(), clientId, msg);
  }
  getEpochState(): T.ConservedEpochState {
    return cloneEpochState(this.bridge.world.pve?.epochState ?? this.store.epochState);
  }
  setEpochState(state: T.ConservedEpochState): void {
    H.applyDirectorEpochState(
      this.bridge.world,
      this.store,
      this.trackers.completedChapters,
      this.trackers.completedSideQuests,
      state,
      () => this.bridge.markRoomStateDirty(),
    );
  }
  recordSketchBrawlCompletion(): T.ConservedEpochState {
    return H.recordDirectorSketchBrawl(
      this.bridge.world,
      this.store,
      this.trackers.completedSideQuests,
    );
  }
  townOrderMeal(playerId: string, buffId: T.PveTownBuffId): T.PveActionResult {
    return H.townOrderMealAction(this.ctx(), this.store, playerId, buffId);
  }
  townAcceptBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return H.townAcceptBountyAction(this.ctx(), this.store, playerId, bountyId);
  }
  townClaimBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return H.townClaimBountyAction(this.ctx(), this.store, playerId, bountyId);
  }
  townBuyCurio(playerId: string, offerId: T.PveCurioOfferId): T.PveActionResult {
    return H.townBuyCurioAction(this.ctx(), this.store, playerId, offerId);
  }
  leaveTown(playerId: string): T.PveActionResult {
    return H.leaveTownAction(this.ctx(), this.store, playerId);
  }
  applyCrossroadsResolution(epoch: string, input: T.CrossroadsResolutionInput): boolean {
    return H.applyCrossroadsResolutionAction(
      this.ctx(),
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
    return H.applyBossBanterAction(this.bridge, this.epochs, epoch, banter);
  }
  syncCampaignProgress(playerId: string, progress: T.CampaignProgressSyncInput): T.PveActionResult {
    return H.syncDirectorCampaignProgress(
      this.bridge,
      this.trackers,
      this.store,
      playerId,
      progress,
    );
  }
  applyDynamicStoryBriefing(epoch: string, briefing: T.DynamicStoryBriefingInput): boolean {
    return H.applyDynamicStoryBriefingAction(this.bridge, this.epochs, epoch, briefing);
  }
  applyOracleProphecy(epoch: string, prophecy: T.OracleProphecySnapshot): boolean {
    return H.applyOracleProphecyAction(this.bridge, this.epochs, epoch, prophecy);
  }
  installBossMutator(epoch: string, compiled: T.CompiledRuleInput): boolean {
    return H.installBossMutatorAction(this.bridge, this.epochs, epoch, compiled);
  }
  handleRoundActiveTick(): void {
    H.stepPveRoundActivePhase(this.ctx(), this.epochs);
  }
  handleCrossroadsTick(): void {
    H.stepPveCrossroadsTickAction(this.ctx(), this.epochs, this.store);
  }
  handleIntermissionTick(): void {
    H.stepPveIntermissionAutoTick(this.ctx(), this.store, this.autoState, this.mapEntryCallbacks());
  }
  handleChapterCompleteTimeout(): void {
    this.continueChapter(this.bridge.world.pve?.nextMissionId ?? null);
  }
}
