import { PHASE_DURATIONS, WISH_TEXT_MAX_LEN, sanitizeText } from '@monkeys-law/shared';
import type { RoundSummary, WishSlotStatus } from '@monkeys-law/shared';
import { getOrCreatePlayerTelemetry } from '../sim/world.js';
import {
  enterPvpMatchAwards,
  enterPvpRoundEnd,
  enterPvpRoundIntro,
  enterRoundActivePhase,
  trackRoundIntroCountdown,
  type PvpRoundFlowBridge,
  type PvpRoundFlowState,
} from './pvpRoundFlow.js';
import { cloneRuleCardMeta, type WishSlotInternal } from './internalTypes.js';
import type {
  CompiledRuleInput,
  DeliverCompiledWishResult,
  MatchMachineOptions,
  SubmitWishResult,
} from './types.js';
import {
  applyCompileBudgetFallbacks,
  commitCompiledWishesAndReveal,
  selectWishersForRound,
  type WishCommitContext,
} from './wishCommit.js';

export interface WishFlowBridge extends PvpRoundFlowBridge {
  readonly fallbackRuleProvider: MatchMachineOptions['fallbackRuleProvider'];
}

/**
 * Owns wish-phase slot state, wish submission, compiled-rule delivery, and timeout
 * transitions, delegating PvP round phases to `pvpRoundFlow.ts` and card-reveal
 * commitment to `wishCommit.ts`.
 */
export class WishFlowManager {
  private readonly bridge: WishFlowBridge;
  private wishSlots: WishSlotInternal[] = [];
  private wishEpoch = '';
  private readonly wishesGrantedCount = new Map<string, number>();
  private readonly roundState: PvpRoundFlowState = {
    lastRoundSummary: undefined,
    lastCountdownSecond: 0,
  };

  constructor(bridge: WishFlowBridge) {
    this.bridge = bridge;
  }

  private getCommitContext(): WishCommitContext {
    return {
      world: this.bridge.world,
      rules: this.bridge.rules,
      fallbackRuleProvider: this.bridge.fallbackRuleProvider,
      pendingSideEffects: this.bridge.pendingSideEffects,
      pendingSensoryEvents: this.bridge.pendingSensoryEvents,
      markRoomStateDirty: this.bridge.markRoomStateDirty,
      enterRoundIntro: () => this.enterRoundIntro(),
    };
  }

  getWishEpoch(): string {
    return this.wishEpoch;
  }

  getLastRoundSummary(): RoundSummary | undefined {
    return this.roundState.lastRoundSummary;
  }

  getWishSlotStatuses(): WishSlotStatus[] {
    return this.wishSlots.map((slot) => ({
      playerId: slot.playerId,
      playerName: slot.playerName,
      isBot: slot.isBot,
      submitted: slot.submitted,
      status: slot.status,
    }));
  }

  setLastCountdownSecond(sec: number): void {
    this.roundState.lastCountdownSecond = sec;
  }

  resetForNewMatch(clearWishSlots = true): void {
    if (clearWishSlots) {
      this.wishSlots = [];
      this.wishEpoch = '';
    }
    this.roundState.lastRoundSummary = undefined;
    this.wishesGrantedCount.clear();
  }

  trackRoundIntroCountdown(introSecBefore: number): void {
    trackRoundIntroCountdown(this.bridge, this.roundState, introSecBefore);
  }

  enterRoundIntro(): void {
    enterPvpRoundIntro(this.bridge, this.roundState);
  }

  enterRoundActive(): void {
    enterRoundActivePhase(this.bridge);
  }

  enterRoundEnd(): void {
    enterPvpRoundEnd(this.bridge, this.roundState);
  }

  enterMatchAwards(): void {
    enterPvpMatchAwards(this.bridge);
  }

  submitWish(playerId: string, rawText: string, providedEpoch?: string): SubmitWishResult {
    if (this.bridge.world.phase !== 'WISH_PHASE') {
      return { ok: false, wishEpoch: this.wishEpoch, reason: 'INVALID_PHASE' };
    }
    if (providedEpoch !== undefined && providedEpoch !== this.wishEpoch) {
      return { ok: false, wishEpoch: this.wishEpoch, reason: 'STALE_EPOCH' };
    }

    const slot = this.wishSlots.find((s) => s.playerId === playerId);
    if (!slot) {
      return { ok: false, wishEpoch: this.wishEpoch, reason: 'NOT_A_WISHER' };
    }
    if (slot.submitted || slot.status !== 'pending') {
      return { ok: false, wishEpoch: this.wishEpoch, reason: 'WISH_ALREADY_SUBMITTED' };
    }

    const sanitizedText = sanitizeText(rawText, WISH_TEXT_MAX_LEN);
    if (sanitizedText.length === 0) {
      return { ok: false, wishEpoch: this.wishEpoch, reason: 'EMPTY_WISH' };
    }

    slot.submitted = true;
    slot.status = 'compiling';
    slot.wishText = sanitizedText;

    getOrCreatePlayerTelemetry(this.bridge.world.telemetry, playerId).wishesSubmitted += 1;
    this.wishesGrantedCount.set(playerId, (this.wishesGrantedCount.get(playerId) ?? 0) + 1);

    this.bridge.pendingSideEffects.push(
      {
        type: 'WISH_LOCKED',
        wishEpoch: this.wishEpoch,
        playerId: slot.playerId,
        playerName: slot.playerName,
        isBot: slot.isBot,
        text: sanitizedText,
      },
      {
        type: 'WISH_PROGRESS',
        wishEpoch: this.wishEpoch,
        slots: this.getWishSlotStatuses(),
      },
    );
    this.bridge.markRoomStateDirty();
    this.checkAllWishersResolved();
    return { ok: true, wishEpoch: this.wishEpoch, sanitizedText };
  }

  deliverCompiledWish(
    wishEpoch: string,
    playerId: string,
    compiled: CompiledRuleInput,
  ): DeliverCompiledWishResult {
    if (wishEpoch !== this.wishEpoch) {
      return { accepted: false, reason: 'STALE_EPOCH' };
    }
    const phase = this.bridge.world.phase;
    if (phase !== 'WISH_PHASE' && phase !== 'COMPILING') {
      return { accepted: false, reason: 'INVALID_PHASE' };
    }

    const slot = this.wishSlots.find((s) => s.playerId === playerId);
    if (!slot) {
      return { accepted: false, reason: 'UNKNOWN_SLOT' };
    }
    if (slot.status === 'skipped' || slot.status === 'ready') {
      return { accepted: false, reason: 'STALE_EPOCH' };
    }

    slot.submitted = true;
    slot.status = 'ready';
    slot.compiled = {
      meta: {
        ...cloneRuleCardMeta(compiled.meta),
        authorId: compiled.meta.authorId ?? slot.playerId,
        authorName: compiled.meta.authorName ?? slot.playerName,
        ...(slot.wishText !== undefined && compiled.meta.wishText === undefined
          ? { wishText: slot.wishText }
          : {}),
      },
      code: compiled.code,
    };

    this.bridge.pendingSideEffects.push({
      type: 'WISH_PROGRESS',
      wishEpoch: this.wishEpoch,
      slots: this.getWishSlotStatuses(),
    });
    this.bridge.markRoomStateDirty();
    this.checkAllWishersResolved();
    return { accepted: true };
  }

  skipUnsubmittedWishSlot(playerId: string): void {
    const slot = this.wishSlots.find((s) => s.playerId === playerId);
    if (!slot || slot.status !== 'pending') {
      return;
    }
    slot.status = 'skipped';
    this.bridge.pendingSideEffects.push({
      type: 'WISH_PROGRESS',
      wishEpoch: this.wishEpoch,
      slots: this.getWishSlotStatuses(),
    });
    this.checkAllWishersResolved();
  }

  enterWishPhase(): void {
    const world = this.bridge.world;
    const from = world.phase;
    world.phase = 'WISH_PHASE';
    world.phaseTimeLeftSec = PHASE_DURATIONS.WISH_PHASE;
    this.wishEpoch = `${world.matchId}:${world.round}`;
    this.bridge.rules.clearEvictVotes();

    this.wishSlots = selectWishersForRound(world, this.bridge.getConfig(), this.wishesGrantedCount);
    this.bridge.pendingSideEffects.push(
      { type: 'PHASE_CHANGED', from, to: 'WISH_PHASE', round: world.round },
      { type: 'WISH_PHASE_STARTED', wishEpoch: this.wishEpoch, slots: this.getWishSlotStatuses() },
    );
    this.bridge.markRoomStateDirty();

    if (this.wishSlots.length === 0) {
      this.enterRoundIntro();
    }
  }

  handleWishPhaseTimeout(): void {
    for (const slot of this.wishSlots) {
      if (slot.status === 'pending') {
        slot.status = 'skipped';
      }
    }
    this.bridge.pendingSideEffects.push({
      type: 'WISH_PROGRESS',
      wishEpoch: this.wishEpoch,
      slots: this.getWishSlotStatuses(),
    });
    this.finishWishPhaseOrCompile();
  }

  handleCompileBudgetExpired(): void {
    const commitCtx = this.getCommitContext();
    applyCompileBudgetFallbacks(commitCtx, this.wishEpoch, this.wishSlots);
    commitCompiledWishesAndReveal(commitCtx, this.wishSlots);
  }

  private checkAllWishersResolved(): void {
    const phase = this.bridge.world.phase;
    if (phase === 'WISH_PHASE') {
      if (!this.wishSlots.some((s) => s.status === 'pending')) {
        this.finishWishPhaseOrCompile();
      }
    } else if (phase === 'COMPILING') {
      if (!this.wishSlots.some((s) => s.status === 'compiling')) {
        commitCompiledWishesAndReveal(this.getCommitContext(), this.wishSlots);
      }
    }
  }

  private finishWishPhaseOrCompile(): void {
    const world = this.bridge.world;
    if (this.wishSlots.some((s) => s.status === 'compiling')) {
      const from = world.phase;
      world.phase = 'COMPILING';
      world.phaseTimeLeftSec = PHASE_DURATIONS.COMPILING_BUDGET;
      this.bridge.pendingSideEffects.push({
        type: 'PHASE_CHANGED',
        from,
        to: 'COMPILING',
        round: world.round,
      });
      this.bridge.markRoomStateDirty();
      return;
    }
    commitCompiledWishesAndReveal(this.getCommitContext(), this.wishSlots);
  }
}
