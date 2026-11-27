import { MAX_ACTIVE_RULES } from '@monkeys-law/shared';
import type { ModRuntimePort, SensoryEvent } from '@monkeys-law/shared';
import type { CircuitBreaker } from '../sim/circuitBreaker.js';
import type { ResourceQuotaTracker } from '../sim/quotaTracker.js';
import type { WorldState } from '../sim/world.js';
import type { ActiveRuleSlotInternal } from './internalTypes.js';
import type { MatchSideEffect } from './types.js';

export interface RuleEvictionContext {
  readonly world: WorldState;
  readonly modRuntime: ModRuntimePort | undefined;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly circuitBreaker: CircuitBreaker;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
}

export function recountRuleEvictVotes(
  activeRules: readonly ActiveRuleSlotInternal[],
  evictVoteByPlayer: ReadonlyMap<string, string>,
): void {
  const counts = new Map<string, number>();
  for (const ruleId of evictVoteByPlayer.values()) {
    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
  for (const slot of activeRules) {
    slot.evictVotes = counts.get(slot.rule.id) ?? 0;
  }
}

export function findLowestFreeRuleSlotIndex(
  activeRules: readonly ActiveRuleSlotInternal[],
): number {
  const used = new Set(activeRules.map((r) => r.slotIndex));
  for (let i = 0; i < MAX_ACTIVE_RULES; i++) {
    if (!used.has(i)) {
      return i;
    }
  }
  return -1;
}

export function allocateUniqueRuleSlotId(
  activeRules: readonly ActiveRuleSlotInternal[],
  requestedId: string,
  nextActivatedOrder: number,
): string {
  const inUse = new Set(activeRules.map((s) => s.rule.id));
  if (!inUse.has(requestedId)) {
    return requestedId;
  }
  for (let suffix = 2; suffix < 1000; suffix++) {
    const tag = `_s${suffix}`;
    const maxBaseLen = Math.max(1, 64 - tag.length);
    const candidate = `${requestedId.slice(0, maxBaseLen)}${tag}`;
    if (!inUse.has(candidate)) {
      return candidate;
    }
  }
  const fallbackTag = `_s${nextActivatedOrder}`;
  return `${requestedId.slice(0, Math.max(1, 64 - fallbackTag.length))}${fallbackTag}`;
}

/**
 * Enforces the 6-slot rolling eviction priority:
 * `DISABLED_BY_BREAKER -> highest evictVotes -> oldest activatedAtRound -> lowest slotIndex`.
 */
export function evictRuleSlotsForIncoming(
  ctx: RuleEvictionContext,
  activeRules: ActiveRuleSlotInternal[],
  incomingCount: number,
): string[] {
  const overflow = activeRules.length + incomingCount - MAX_ACTIVE_RULES;
  if (overflow <= 0) {
    return [];
  }

  const sortedCandidates = activeRules.slice().sort((a, b) => {
    const breakerA = a.status === 'DISABLED_BY_BREAKER' ? 0 : 1;
    const breakerB = b.status === 'DISABLED_BY_BREAKER' ? 0 : 1;
    if (breakerA !== breakerB) {
      return breakerA - breakerB;
    }
    if (a.evictVotes !== b.evictVotes) {
      return b.evictVotes - a.evictVotes;
    }
    if (a.activatedAtRound !== b.activatedAtRound) {
      return a.activatedAtRound - b.activatedAtRound;
    }
    return a.slotIndex - b.slotIndex;
  });

  const toEvict = sortedCandidates.slice(0, overflow);
  const evictedIds: string[] = [];

  for (const victim of toEvict) {
    evictedIds.push(victim.rule.id);
    const idx = activeRules.findIndex((r) => r.rule.id === victim.rule.id);
    if (idx !== -1) {
      activeRules.splice(idx, 1);
    }

    if (ctx.modRuntime) {
      try {
        ctx.modRuntime.unloadMod(victim.rule.id);
      } catch {
        // Defensive teardown
      }
    }
    ctx.quotaTracker.cleanupModResources(ctx.world, victim.rule.id);
    ctx.circuitBreaker.removeMod(victim.rule.id);

    ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'rule_evict_shred' });
    ctx.pendingSideEffects.push({
      type: 'RULE_EVICTED',
      ruleId: victim.rule.id,
      slotIndex: victim.slotIndex,
      reason: 'slot_limit',
      title: victim.rule.title,
      ...(victim.rule.titleZh !== undefined ? { titleZh: victim.rule.titleZh } : {}),
      monkeyPawNote: victim.rule.monkeyPawNote,
      ...(victim.rule.monkeyPawNoteZh !== undefined
        ? { monkeyPawNoteZh: victim.rule.monkeyPawNoteZh }
        : {}),
    });
  }

  return evictedIds;
}
