import { pickChaosBotWish, redactSecrets, selectFallbackCard } from '@monkeys-law/compiler';
import type { CompiledRuleInput, MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import type { RuleDeckEntry } from '@monkeys-law/shared';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { LlmQuotaManager, RoomLlmKeyVault } from '../../api/llmQuota.js';
import { MAX_MATCH_HISTORY_SNAPSHOTS, compiledModToRuleMeta } from './types.js';

export interface WishCoordinatorHost {
  readonly roomId: string;
  readonly roomCode: string;
  readonly machine: MatchMachine;
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly isDisposed: () => boolean;
  readonly getHostIp: () => string | null;
  readonly isHostConnected: () => boolean;
  readonly nextModId: (prefix: string) => string;
  readonly trackInFlight: (promise: Promise<void>) => void;
  readonly broadcastUpdatedLlmStatusAfterCompile: () => void;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly broadcastRoomState: () => void;
  readonly log: (message: string) => void;
}

/**
 * Owns PvP wish compilation dispatch, Chaos Bot wish selection, deterministic
 * synchronous fallback rules, and bounded recent match rule-deck history.
 */
export class WishCompileCoordinator {
  private readonly host: WishCoordinatorHost;
  private readonly matchHistoryRules = new Map<string, RuleDeckEntry[]>();
  private readonly usedChaosBotWishes = new Set<string>();
  private readonly usedFallbackIds = new Set<string>();

  constructor(host: WishCoordinatorHost) {
    this.host = host;
  }

  resetMatchState(): void {
    this.usedChaosBotWishes.clear();
    this.usedFallbackIds.clear();
  }

  archiveCurrentMatchRules(): void {
    const matchId = this.host.machine.getMatchId();
    const entries = this.host.machine.getActiveRuleDeckEntries();
    this.matchHistoryRules.set(matchId, entries);
    if (this.matchHistoryRules.size > MAX_MATCH_HISTORY_SNAPSHOTS) {
      const oldestKey = this.matchHistoryRules.keys().next().value;
      if (oldestKey !== undefined && oldestKey !== matchId) {
        this.matchHistoryRules.delete(oldestKey);
      }
    }
  }

  getRuleDeckEntriesForMatch(matchId: string): RuleDeckEntry[] | null {
    if (this.host.machine.getMatchId() === matchId) {
      return this.host.machine.getActiveRuleDeckEntries();
    }
    const archived = this.matchHistoryRules.get(matchId);
    return archived ? archived.map((e) => ({ meta: { ...e.meta }, code: e.code })) : null;
  }

  buildSyncFallbackRule(wishEpoch: string, playerId: string, index: number): CompiledRuleInput {
    const card = selectFallbackCard(
      `${this.host.roomId}:${wishEpoch}:${playerId}:${index}`,
      this.usedFallbackIds,
    );
    this.usedFallbackIds.add(card.id);
    const modId = this.host.nextModId('mod_fb');
    const slot = this.host.machine.getWishSlotStatuses().find((s) => s.playerId === playerId);
    return {
      meta: compiledModToRuleMeta(modId, card, 'fallback', playerId, slot?.playerName ?? 'Referee'),
      code: card.code,
    };
  }

  triggerChaosBotWishes(
    wishEpoch: string,
    slots: readonly {
      readonly playerId: string;
      readonly isBot: boolean;
      readonly status: string;
    }[],
  ): void {
    for (const slot of slots) {
      if (!slot.isBot || slot.status !== 'pending') {
        continue;
      }
      const wishText = pickChaosBotWish(
        this.host.machine.world.matchSeed,
        this.host.machine.world.round,
        this.usedChaosBotWishes,
      );
      this.usedChaosBotWishes.add(wishText);
      const res = this.host.machine.submitWish(slot.playerId, wishText, wishEpoch);
      if (res.ok) {
        this.host.dispatchSideEffects(this.host.machine.drainPendingSideEffects());
      }
    }
  }

  startWishCompilation(effect: {
    readonly wishEpoch: string;
    readonly playerId: string;
    readonly playerName: string;
    readonly text: string;
  }): void {
    if (this.host.isDisposed()) {
      return;
    }

    const matchId = this.host.machine.getMatchId();
    const round = this.host.machine.world.round;
    const wishEpoch = effect.wishEpoch;
    const existingRuleTitles = this.host.machine.getActiveRules().map((slot) => slot.rule.title);

    const authorizer = this.host.quotaManager.createCompileAuthorizer({
      roomId: this.host.roomId,
      matchId,
      getHostIp: () => this.host.getHostIp(),
      isHostConnected: () => this.host.isHostConnected(),
      vault: this.host.llmKeyVault,
    });

    const jobPromise = (async () => {
      try {
        const outcome = await this.host.compileQueue.enqueueWishCompile({
          roomId: this.host.roomId,
          matchId,
          round,
          wishEpoch,
          playerId: effect.playerId,
          playerName: effect.playerName,
          wishText: effect.text,
          existingRuleTitles,
          excludeFallbackIds: this.usedFallbackIds,
          fallbackOnly: authorizer.fallbackOnly,
          ...(authorizer.beforeAttempt ? { beforeAttempt: authorizer.beforeAttempt } : {}),
          ...(authorizer.byokSignal ? { byokSignal: authorizer.byokSignal } : {}),
          dryRunSeed: this.host.machine.world.matchSeed + round,
          getCurrentWishEpoch: () => this.host.machine.getWishEpoch(),
        });

        if (this.host.isDisposed()) {
          return;
        }

        this.host.broadcastUpdatedLlmStatusAfterCompile();

        // Enforce strict (roomId, matchId, round, wishEpoch) fencing
        if (outcome.stale || this.host.machine.getWishEpoch() !== wishEpoch) {
          return;
        }

        if (outcome.result.fallbackId) {
          this.usedFallbackIds.add(outcome.result.fallbackId);
        }

        const modId = this.host.nextModId(`mod_r${round}`);
        const compiledRule: CompiledRuleInput = {
          meta: compiledModToRuleMeta(
            modId,
            outcome.result.mod,
            outcome.result.status,
            effect.playerId,
            effect.playerName,
            effect.text,
          ),
          code: outcome.result.mod.code,
        };

        const delivered = this.host.machine.deliverCompiledWish(
          wishEpoch,
          effect.playerId,
          compiledRule,
        );
        if (delivered.accepted) {
          this.host.dispatchSideEffects(this.host.machine.drainPendingSideEffects());
          this.host.broadcastRoomState();
        }
      } catch (err: unknown) {
        const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
        this.host.log(`[room:${this.host.roomCode}] compile error: ${cleanMsg}`);
      }
    })();

    this.host.trackInFlight(jobPromise);
  }
}
