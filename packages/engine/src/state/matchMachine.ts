import { hash32 } from '@monkeys-law/shared';
import { CircuitBreaker } from '../sim/circuitBreaker.js';
import { ingestPlayerInput } from '../sim/physics.js';
import { ResourceQuotaTracker } from '../sim/quotaTracker.js';
import type { CommitSketchResult } from '../sim/sketch.js';
import type { PlayerInput, WorldState } from '../sim/world.js';
import type { AgentMatchController } from './agentControl.js';
import { buildInitialRoomConfig, type SyncWorldConfigOptions } from './configSync.js';
import {
  executeAbortMatch,
  executeCommitSketch,
  executePlayAgain,
  executeStartMatch,
  type MatchLifecycleContext,
} from './matchLifecycle.js';
import {
  applyMatchConfigSync,
  applyMatchDeckSnapshot,
  applyMatchLobbyConfigPatch,
  buildMatchRoomStatePayload,
  createInitialMatchWorld,
  createMatchWiring,
  runMatchMachineTick,
  type MatchSubsystems,
} from './matchSubsystems.js';
import type * as T from './types.js';

export * from './types.js';
export type { AgentMatchController } from './agentControl.js';

/**
 * Authoritative platform-fighter match state machine coordinating lobby, PvP wish/deck rounds,
 * and online co-op PvE campaign phases over one synchronized `RoomConfig` + `WorldState`.
 */
export class MatchMachine {
  readonly roomId: string;
  readonly roomCode: string;
  readonly world: WorldState;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly agent: AgentMatchController;

  private readonly modRuntime: T.ModRuntimePort | undefined;
  private readonly roomCpuBudgetMs: number | undefined;
  private config: T.RoomConfig;
  private matchSeq = 1;
  private readonly baseSeed: number;
  private awards: T.MatchAward[] | undefined;

  private readonly pendingSideEffects: T.MatchSideEffect[] = [];
  private readonly pendingSensoryEvents: T.SensoryEvent[] = [];
  private dirtyRoomState = false;
  private readonly subsystems: MatchSubsystems;
  private readonly lifecycleCtx: MatchLifecycleContext;

  constructor(options: T.MatchMachineOptions = {}) {
    this.roomId = options.roomId ?? 'room_local';
    this.roomCode = options.roomCode ?? 'LOCAL';
    this.baseSeed = options.matchSeed ?? 1337;
    this.modRuntime = options.modRuntime;
    this.roomCpuBudgetMs = options.roomCpuBudgetMs;
    this.config = buildInitialRoomConfig(options.config);
    this.world = createInitialMatchWorld(
      `${this.roomId}_m${this.matchSeq}`,
      this.baseSeed,
      this.config,
    );
    this.quotaTracker = new ResourceQuotaTracker(0);
    this.circuitBreaker = new CircuitBreaker();

    const wiring = createMatchWiring({
      world: this.world,
      modRuntime: this.modRuntime,
      quotaTracker: this.quotaTracker,
      circuitBreaker: this.circuitBreaker,
      fallbackRuleProvider: options.fallbackRuleProvider,
      pendingSideEffects: this.pendingSideEffects,
      pendingSensoryEvents: this.pendingSensoryEvents,
      getConfig: () => this.config,
      applyConfigAndSyncWorld: (next, syncOpts) => this.applyConfigAndSyncWorld(next, syncOpts),
      markRoomStateDirty: () => {
        this.dirtyRoomState = true;
      },
      setAwards: (awards) => {
        this.awards = awards;
      },
      loadDeck: (snapshot, opts) => this.loadDeck(snapshot, opts),
      nextMatchSequence: () => ({
        matchId: `${this.roomId}_m${++this.matchSeq}`,
        matchSeed: hash32(this.baseSeed, this.matchSeq),
      }),
    });
    this.subsystems = wiring.subsystems;
    this.agent = wiring.subsystems.agent;
    this.lifecycleCtx = wiring.lifecycleCtx;
    this.applyConfigAndSyncWorld(this.config, { syncArenaMapId: true });
  }

  private applyConfigAndSyncWorld(
    nextConfig: T.RoomConfig,
    options: SyncWorldConfigOptions = {},
  ): void {
    this.config = applyMatchConfigSync(
      this.world,
      this.config,
      nextConfig,
      options,
      this.subsystems.roster,
    );
  }

  getPhase(): T.GamePhase {
    return this.world.phase;
  }
  getMatchId(): string {
    return this.world.matchId;
  }
  getWishEpoch(): string {
    return this.subsystems.wishFlow.getWishEpoch();
  }
  getHostPlayerId(): string | null {
    return this.subsystems.roster.getHostPlayerId();
  }
  isHostConnected(): boolean {
    return this.subsystems.roster.isHostConnected();
  }
  getConfig(): Readonly<T.RoomConfig> {
    return { ...this.config };
  }
  getActiveRules(): T.ActiveRuleSlot[] {
    return this.subsystems.rules.getActiveRules();
  }
  getActiveRuleDeckEntries(): T.RuleDeckEntry[] {
    return this.subsystems.rules.getActiveRuleDeckEntries();
  }
  getWishSlotStatuses(): T.WishSlotStatus[] {
    return this.subsystems.wishFlow.getWishSlotStatuses();
  }
  getLastRoundSummary(): T.RoundSummary | undefined {
    return this.subsystems.wishFlow.getLastRoundSummary();
  }
  getAwards(): readonly T.MatchAward[] | undefined {
    return this.awards;
  }
  getConnectedHumanCount(): number {
    return this.subsystems.roster.getConnectedHumanCount();
  }
  getHumanCount(): number {
    return this.subsystems.roster.getHumanCount();
  }

  getRoomStatePayload(llmStatus: T.LlmStatusSummary): T.RoomStatePayload {
    return buildMatchRoomStatePayload(
      this.roomId,
      this.roomCode,
      this.world,
      this.config,
      this.subsystems,
      this.awards,
      llmStatus,
    );
  }

  drainPendingSideEffects(): T.MatchSideEffect[] {
    return this.pendingSideEffects.length === 0 ? [] : this.pendingSideEffects.splice(0);
  }

  updateConfig(patch: T.RoomConfigPatch): T.RoomConfig {
    const res = applyMatchLobbyConfigPatch(this.lifecycleCtx, this.config, patch);
    if (res.changed) {
      this.config = res.config;
      this.dirtyRoomState = true;
    }
    return { ...this.config };
  }

  setPlayerFighter(playerId: string, fighterId: T.FighterId): boolean {
    return this.subsystems.roster.setPlayerFighter(playerId, fighterId);
  }

  loadDeck(snapshot: T.RuleDeckSnapshot, options?: { readonly pureDeckReplay?: boolean }): void {
    this.config = applyMatchDeckSnapshot(this.lifecycleCtx, this.config, snapshot, options);
    this.dirtyRoomState = true;
  }

  addPlayer(options: T.AddPlayerOptions): T.AddPlayerResult {
    return this.subsystems.roster.addPlayer(options);
  }
  disconnectPlayer(playerId: string): boolean {
    return this.subsystems.roster.disconnectPlayer(playerId);
  }
  reconnectPlayer(playerId: string, reconnectToken?: string): boolean {
    return this.subsystems.roster.reconnectPlayer(playerId, reconnectToken);
  }
  removePlayer(playerId: string, reason: 'disconnect_grace_expired' | 'left' = 'left'): boolean {
    return this.subsystems.roster.removePlayer(playerId, reason);
  }
  ingestInput(playerId: string, input: PlayerInput): boolean {
    return ingestPlayerInput(this.world, playerId, input);
  }
  commitSketch(playerId: string, payload: T.SketchCommitPayload): CommitSketchResult {
    return executeCommitSketch(this.lifecycleCtx, playerId, payload);
  }
  startMatch(): {
    readonly ok: boolean;
    readonly reason?: 'INVALID_PHASE' | 'INSUFFICIENT_COMBATANTS';
  } {
    return executeStartMatch(this.lifecycleCtx);
  }
  advanceStory(playerId: string): T.PveActionResult {
    return this.subsystems.pve.advanceStory(playerId);
  }
  skipStory(playerId: string): T.PveActionResult {
    return this.subsystems.pve.skipStory(playerId);
  }
  pickRelic(playerId: string, relicId: T.CampaignRelicId): T.PveActionResult {
    return this.subsystems.pve.pickRelic(playerId, relicId);
  }
  nextChapter(playerId: string, missionId?: T.CampaignMissionId): T.PveActionResult {
    return this.subsystems.pve.nextChapter(playerId, missionId);
  }
  retryChapter(playerId: string): T.PveActionResult {
    return this.subsystems.pve.retryChapter(playerId);
  }
  selectMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return this.subsystems.pve.selectMapNode(playerId, nodeId);
  }
  enterMapNode(playerId: string, nodeId: string): T.PveActionResult {
    return this.subsystems.pve.enterMapNode(playerId, nodeId);
  }
  allocateStatPoint(playerId: string, stat: T.PveStatKey): T.PveActionResult {
    return this.subsystems.pve.allocateStatPoint(playerId, stat);
  }
  equipPveLoadout(
    playerId: string,
    loadout: { readonly weaponId?: string; readonly companionId?: string | null },
  ): T.PveActionResult {
    return this.subsystems.pve.equipPveLoadout(playerId, loadout);
  }
  buyShopItem(playerId: string, itemKind: T.PveShopItemKind, itemId?: string): T.PveActionResult {
    return this.subsystems.pve.buyShopItem(playerId, itemKind, itemId);
  }
  submitCrossroadsBargain(
    playerId: string,
    bargain: { readonly choiceId?: string; readonly customWishText?: string },
  ): T.PveActionResult {
    return this.subsystems.pve.submitCrossroadsBargain(playerId, bargain);
  }
  townTalkNpc(playerId: string, npcId: T.AllTownNpcId): T.PveActionResult {
    return this.subsystems.pve.townTalkNpc(playerId, npcId);
  }
  talkTownNpc(clientId: string, npcId: T.AllTownNpcId): boolean {
    return this.townTalkNpc(clientId, npcId).ok;
  }
  handlePveStageAction(
    clientId: string,
    msg: T.SkipStageCutsceneMessage | T.InteractTownPropMessage | T.TownMoveIntentMessage,
  ): boolean {
    return this.subsystems.pve.handlePveStageAction(clientId, msg);
  }
  getEpochState(): T.ConservedEpochState {
    return this.subsystems.pve.getEpochState();
  }
  setEpochState(state: T.ConservedEpochState): void {
    this.subsystems.pve.setEpochState(state);
  }
  recordSketchBrawlCompletion(): T.ConservedEpochState {
    return this.subsystems.pve.recordSketchBrawlCompletion();
  }
  townOrderMeal(playerId: string, buffId: T.PveTownBuffId): T.PveActionResult {
    return this.subsystems.pve.townOrderMeal(playerId, buffId);
  }
  townAcceptBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return this.subsystems.pve.townAcceptBounty(playerId, bountyId);
  }
  townClaimBounty(playerId: string, bountyId: T.PveBountyId): T.PveActionResult {
    return this.subsystems.pve.townClaimBounty(playerId, bountyId);
  }
  townBuyCurio(playerId: string, offerId: T.PveCurioOfferId): T.PveActionResult {
    return this.subsystems.pve.townBuyCurio(playerId, offerId);
  }
  leaveTown(playerId: string): T.PveActionResult {
    return this.subsystems.pve.leaveTown(playerId);
  }
  applyCrossroadsResolution(epoch: string, input: T.CrossroadsResolutionInput): boolean {
    return this.subsystems.pve.applyCrossroadsResolution(epoch, input);
  }
  applyBossBanter(epoch: string, banter: T.BossBanterInput): boolean {
    return this.subsystems.pve.applyBossBanter(epoch, banter);
  }
  syncCampaignProgress(playerId: string, progress: T.CampaignProgressSyncInput): T.PveActionResult {
    return this.subsystems.pve.syncCampaignProgress(playerId, progress);
  }
  applyDynamicStoryBriefing(epoch: string, briefing: T.DynamicStoryBriefingInput): boolean {
    return this.subsystems.pve.applyDynamicStoryBriefing(epoch, briefing);
  }
  applyOracleProphecy(epoch: string, prophecy: T.OracleProphecySnapshot): boolean {
    return this.subsystems.pve.applyOracleProphecy(epoch, prophecy);
  }
  installBossMutator(epoch: string, compiled: T.CompiledRuleInput): boolean {
    return this.subsystems.pve.installBossMutator(epoch, compiled);
  }
  submitWish(playerId: string, rawText: string, providedEpoch?: string): T.SubmitWishResult {
    return this.subsystems.wishFlow.submitWish(playerId, rawText, providedEpoch);
  }
  deliverCompiledWish(
    wishEpoch: string,
    playerId: string,
    compiled: T.CompiledRuleInput,
  ): T.DeliverCompiledWishResult {
    return this.subsystems.wishFlow.deliverCompiledWish(wishEpoch, playerId, compiled);
  }
  voteEvict(playerId: string, ruleId: string): boolean {
    return this.subsystems.rules.voteEvict(playerId, ruleId);
  }
  playAgain(mode: 'replay' | 'remix' = 'replay'): void {
    executePlayAgain(this.lifecycleCtx, mode);
  }
  abortMatch(playerId: string): T.AbortMatchResult {
    return executeAbortMatch(this.lifecycleCtx, playerId);
  }

  tick(): T.MatchTickResult {
    return runMatchMachineTick({
      world: this.world,
      modRuntime: this.modRuntime,
      quotaTracker: this.quotaTracker,
      circuitBreaker: this.circuitBreaker,
      roomCpuBudgetMs: this.roomCpuBudgetMs,
      subsystems: this.subsystems,
      lifecycleCtx: this.lifecycleCtx,
      pendingSensoryEvents: this.pendingSensoryEvents,
      resetDirtyRoomState: () => {
        this.dirtyRoomState = false;
      },
      isRoomStateDirty: () => this.dirtyRoomState,
      pushSideEffect: (effect) => {
        this.pendingSideEffects.push(effect);
      },
      drainSideEffects: () => this.drainPendingSideEffects(),
      onAutoReplay: () => this.playAgain('replay'),
    });
  }
}
