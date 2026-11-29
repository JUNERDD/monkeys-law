import { MAX_ACTIVE_RULES } from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  ModRuntimePort,
  RuleCardMeta,
  RuleDeckEntry,
  RuleDeckSnapshot,
  SensoryEvent,
} from '@monkeys-law/shared';
import type { BreakerTripEvent, CircuitBreaker } from '../sim/circuitBreaker.js';
import type { ResourceQuotaTracker } from '../sim/quotaTracker.js';
import { buildWorldView } from '../sim/snapshot.js';
import { dispatchSingleModHook } from '../sim/step/modHookDispatch.js';
import {
  assertWorldFinite,
  findPlayer,
  type ActiveModSlotInfo,
  type WorldState,
} from '../sim/world.js';
import {
  allocateUniqueRuleSlotId,
  evictRuleSlotsForIncoming,
  findLowestFreeRuleSlotIndex,
  recountRuleEvictVotes,
} from './ruleSlotEviction.js';
import {
  cloneRuleCardMeta,
  cloneRuleDeckSnapshot,
  type ActiveRuleSlotInternal,
} from './internalTypes.js';
import type { CompiledRuleInput, MatchSideEffect } from './types.js';

export { dispatchSingleModHook } from '../sim/step/modHookDispatch.js';

export interface RuleSlotManagerBridge {
  readonly world: WorldState;
  readonly modRuntime: ModRuntimePort | undefined;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
}

/**
 * Owns active 6-slot rolling rule state, eviction voting, mod runtime loading/unloading,
 * circuit-breaker eviction handling, and mid-round boss-mutator `onRoundStart` dispatch.
 */
export class RuleSlotManager {
  private readonly bridge: RuleSlotManagerBridge;
  private activeRules: ActiveRuleSlotInternal[] = [];
  private originalDeck: RuleDeckSnapshot | null = null;
  private readonly evictVoteByPlayer = new Map<string, string>();
  private nextActivatedOrder = 1;

  constructor(bridge: RuleSlotManagerBridge) {
    this.bridge = bridge;
  }

  getActiveRules(): ActiveRuleSlot[] {
    return this.activeRules
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((slot) => ({
        slotIndex: slot.slotIndex,
        rule: cloneRuleCardMeta(slot.rule),
        status: slot.status,
        activatedAtRound: slot.activatedAtRound,
        evictVotes: slot.evictVotes,
      }));
  }

  getActiveRuleDeckEntries(): RuleDeckEntry[] {
    return this.activeRules
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((slot) => ({
        meta: cloneRuleCardMeta(slot.rule),
        code: slot.code,
      }));
  }

  getActiveRuleCount(): number {
    return this.activeRules.length;
  }

  getOriginalDeck(): RuleDeckSnapshot | null {
    return this.originalDeck;
  }

  loadDeckRules(snapshot: RuleDeckSnapshot): void {
    this.unloadAllActiveRules();
    this.originalDeck = cloneRuleDeckSnapshot(snapshot);
    const rulesToLoad = this.originalDeck.rules.slice(0, MAX_ACTIVE_RULES);
    for (let i = 0; i < rulesToLoad.length; i++) {
      const entry = rulesToLoad[i];
      if (!entry) {
        continue;
      }
      this.installRuleIntoSlot(i, { meta: cloneRuleCardMeta(entry.meta), code: entry.code }, 1);
    }
    this.syncWorldModSlots();
  }

  resetActiveRulesForRemix(): void {
    for (const slot of this.activeRules) {
      slot.activatedAtRound = 1;
      slot.evictVotes = 0;
    }
    this.syncWorldModSlots();
  }

  startRound(): void {
    const { world, modRuntime, quotaTracker } = this.bridge;
    for (const slot of this.activeRules) {
      slot.roundStartFired = false;
    }
    modRuntime?.resetRound(world.round, world.matchSeed);
    quotaTracker.resetRoundCounters(world.matchTick);
    this.syncWorldModSlots();
  }

  clearEvictVotes(): void {
    this.evictVoteByPlayer.clear();
    recountRuleEvictVotes(this.activeRules, this.evictVoteByPlayer);
  }

  clearPlayerEvictVote(playerId: string): void {
    this.evictVoteByPlayer.delete(playerId);
  }

  voteEvict(playerId: string, ruleId: string): boolean {
    if (this.bridge.world.phase !== 'WISH_PHASE') {
      return false;
    }
    const player = findPlayer(this.bridge.world, playerId);
    if (!player || player.isBot || !player.connected) {
      return false;
    }
    if (!this.activeRules.some((r) => r.rule.id === ruleId)) {
      return false;
    }
    if (this.evictVoteByPlayer.get(playerId) === ruleId) {
      return false;
    }
    this.evictVoteByPlayer.set(playerId, ruleId);
    recountRuleEvictVotes(this.activeRules, this.evictVoteByPlayer);
    this.bridge.markRoomStateDirty();
    return true;
  }

  evictSlotsForIncoming(incomingCount: number): string[] {
    return evictRuleSlotsForIncoming(this.bridge, this.activeRules, incomingCount);
  }

  findLowestFreeSlotIndex(): number {
    return findLowestFreeRuleSlotIndex(this.activeRules);
  }

  installRuleIntoSlot(
    slotIndex: number,
    compiled: CompiledRuleInput,
    activatedAtRound: number,
  ): ActiveRuleSlotInternal {
    const uniqueRuleId = allocateUniqueRuleSlotId(
      this.activeRules,
      compiled.meta.id,
      this.nextActivatedOrder,
    );
    const meta: RuleCardMeta = {
      ...cloneRuleCardMeta(compiled.meta),
      id: uniqueRuleId,
    };

    let status: ActiveRuleSlot['status'] = 'ACTIVE';
    if (this.bridge.modRuntime) {
      const loadRes = this.bridge.modRuntime.loadMod(uniqueRuleId, compiled.code);
      if (!loadRes.ok) {
        status = 'DISABLED_BY_BREAKER';
      }
    }

    const slot: ActiveRuleSlotInternal = {
      slotIndex,
      rule: meta,
      code: compiled.code,
      status,
      activatedAtRound,
      activatedOrder: this.nextActivatedOrder++,
      evictVotes: 0,
    };

    this.activeRules.push(slot);
    this.activeRules.sort((a, b) => a.slotIndex - b.slotIndex);
    return slot;
  }

  /**
   * Immediately initializes per-mod PRNG/store and executes `exports.onRoundStart`
   * via the shared `dispatchSingleModHook` runner so mid-round Boss Mutators take
   * effect without duplicating hook-execution or breaker logic from `step.ts`.
   */
  runImmediateRoundStartHook(installed: ActiveRuleSlotInternal, activeRound: number): void {
    const modRuntime = this.bridge.modRuntime;
    if (!modRuntime || installed.status !== 'ACTIVE') {
      installed.roundStartFired = true;
      this.syncWorldModSlots();
      return;
    }

    modRuntime.resetRound(activeRound, this.bridge.world.matchSeed, installed.rule.id);
    this.syncWorldModSlots();

    const worldSlot = this.bridge.world.activeModSlots.find((s) => s.modId === installed.rule.id);
    if (worldSlot) {
      const preEventsLen = this.bridge.world.events.length;
      const worldJson = JSON.stringify(buildWorldView(this.bridge.world));
      dispatchSingleModHook('onRoundStart', undefined, {
        world: this.bridge.world,
        slot: worldSlot,
        modRuntime,
        quotaTracker: this.bridge.quotaTracker,
        circuitBreaker: this.bridge.circuitBreaker,
        worldJson,
        onBreakerTripped: (event) => {
          this.handleBreakerTripped(event);
        },
        finalizeModTick: true,
        recordAuthorTelemetry: false,
      });
      installed.status = worldSlot.status;
      if (this.bridge.world.events.length > preEventsLen) {
        this.bridge.pendingSensoryEvents.push(...this.bridge.world.events.splice(preEventsLen));
      }
      assertWorldFinite(this.bridge.world);
    }

    installed.roundStartFired = true;
    this.syncWorldModSlots();
  }

  unloadAllActiveRules(): void {
    for (const slot of this.activeRules) {
      if (this.bridge.modRuntime) {
        try {
          this.bridge.modRuntime.unloadMod(slot.rule.id);
        } catch {
          // Defensive teardown
        }
      }
      this.bridge.quotaTracker.cleanupModResources(this.bridge.world, slot.rule.id);
      this.bridge.circuitBreaker.removeMod(slot.rule.id);
    }
    this.activeRules = [];
    this.syncWorldModSlots();
  }

  syncWorldModSlots(): void {
    const slots: ActiveModSlotInfo[] = this.activeRules
      .slice()
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((slot) => ({
        modId: slot.rule.id,
        slotIndex: slot.slotIndex,
        activatedAtRound: slot.activatedAtRound,
        activatedOrder: slot.activatedOrder,
        status: slot.status,
        title: slot.rule.title,
        ...(slot.rule.titleZh !== undefined ? { titleZh: slot.rule.titleZh } : {}),
        ...(slot.rule.authorId !== undefined ? { authorId: slot.rule.authorId } : {}),
        ...(slot.roundStartFired !== undefined ? { roundStartFired: slot.roundStartFired } : {}),
      }));
    this.bridge.world.activeModSlots = slots;
  }

  handleBreakerTripped(event: BreakerTripEvent): void {
    const slot = this.activeRules.find((r) => r.rule.id === event.modId);
    if (slot) {
      slot.status = 'DISABLED_BY_BREAKER';
      this.bridge.pendingSideEffects.push({
        type: 'RULE_EVICTED',
        ruleId: slot.rule.id,
        slotIndex: slot.slotIndex,
        reason: 'circuit_breaker',
        title: slot.rule.title,
        ...(slot.rule.titleZh !== undefined ? { titleZh: slot.rule.titleZh } : {}),
        monkeyPawNote: slot.rule.monkeyPawNote,
        ...(slot.rule.monkeyPawNoteZh !== undefined
          ? { monkeyPawNoteZh: slot.rule.monkeyPawNoteZh }
          : {}),
      });
    }
    this.bridge.pendingSideEffects.push({ type: 'BREAKER_TRIPPED', event });
    this.bridge.markRoomStateDirty();
  }
}
