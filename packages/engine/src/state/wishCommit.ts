import { MAX_WISHERS_PER_ROUND, PHASE_DURATIONS } from '@monkeys-law/shared';
import type { ActiveRuleSlot, RoomConfig, SensoryEvent } from '@monkeys-law/shared';
import type { WorldState } from '../sim/world.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import { cloneRuleCardMeta, type WishSlotInternal } from './internalTypes.js';
import type { CompiledRuleInput, MatchMachineOptions, MatchSideEffect } from './types.js';

export interface WishCommitContext {
  readonly world: WorldState;
  readonly rules: RuleSlotManager;
  readonly fallbackRuleProvider: MatchMachineOptions['fallbackRuleProvider'];
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
  readonly enterRoundIntro: () => void;
}

export function selectWishersForRound(
  world: WorldState,
  config: RoomConfig,
  wishesGrantedCount: ReadonlyMap<string, number>,
): WishSlotInternal[] {
  const connectedHumans = world.players
    .filter((p) => !p.isBot && p.connected && p.lifecycle !== 'SPECTATOR_QUEUED')
    .sort((a, b) => {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      const grantsA = wishesGrantedCount.get(a.id) ?? 0;
      const grantsB = wishesGrantedCount.get(b.id) ?? 0;
      if (grantsA !== grantsB) {
        return grantsA - grantsB;
      }
      return a.joinedOrder - b.joinedOrder;
    });

  const selected: WishSlotInternal[] = [];
  for (let i = 0; i < Math.min(MAX_WISHERS_PER_ROUND, connectedHumans.length); i++) {
    const h = connectedHumans[i];
    if (h) {
      selected.push({
        playerId: h.id,
        playerName: h.name,
        isBot: false,
        submitted: false,
        status: 'pending',
      });
    }
  }

  if (selected.length < MAX_WISHERS_PER_ROUND && config.chaosBotEnabled) {
    const botCandidates = world.players.filter(
      (p) => p.isBot && p.lifecycle !== 'SPECTATOR_QUEUED',
    );
    if (connectedHumans.length === 1) {
      const bot = botCandidates[0];
      selected.push({
        playerId: bot?.id ?? 'chaos_bot',
        playerName: bot?.name ?? 'Chaos Bot',
        isBot: true,
        submitted: false,
        status: 'pending',
      });
    } else if (connectedHumans.length === 0) {
      for (let i = 0; i < Math.min(MAX_WISHERS_PER_ROUND, botCandidates.length); i++) {
        const bot = botCandidates[i];
        if (bot) {
          selected.push({
            playerId: bot.id,
            playerName: bot.name,
            isBot: true,
            submitted: false,
            status: 'pending',
          });
        }
      }
    }
  }

  return selected;
}

export function applyCompileBudgetFallbacks(
  ctx: WishCommitContext,
  wishEpoch: string,
  wishSlots: WishSlotInternal[],
): void {
  const pendingIds: string[] = [];
  let fallbackIndex = 0;
  for (const slot of wishSlots) {
    if (slot.status === 'compiling') {
      pendingIds.push(slot.playerId);
      const fallback = ctx.fallbackRuleProvider?.(wishEpoch, slot.playerId, fallbackIndex++);
      if (fallback) {
        slot.status = 'ready';
        slot.compiled = {
          meta: {
            ...cloneRuleCardMeta(fallback.meta),
            authorId: fallback.meta.authorId ?? slot.playerId,
            authorName: fallback.meta.authorName ?? slot.playerName,
          },
          code: fallback.code,
        };
      } else {
        slot.status = 'skipped';
      }
    }
  }
  if (pendingIds.length > 0) {
    ctx.pendingSideEffects.push({
      type: 'COMPILE_BUDGET_EXPIRED',
      wishEpoch,
      pendingPlayerIds: pendingIds,
    });
  }
}

export function commitCompiledWishesAndReveal(
  ctx: WishCommitContext,
  wishSlots: readonly WishSlotInternal[],
): void {
  const { world } = ctx;
  const readyCompiled: CompiledRuleInput[] = [];
  for (const slot of wishSlots) {
    if (slot.status === 'ready' && slot.compiled) {
      readyCompiled.push(slot.compiled);
    }
  }
  if (readyCompiled.length === 0) {
    ctx.enterRoundIntro();
    return;
  }

  const targetActivationRound = world.round + 1;
  const evictedRuleIds = ctx.rules.evictSlotsForIncoming(readyCompiled.length);
  const newlyAdded: ActiveRuleSlot[] = [];

  for (const incoming of readyCompiled) {
    const freeSlotIndex = ctx.rules.findLowestFreeSlotIndex();
    if (freeSlotIndex === -1) {
      break;
    }
    const installed = ctx.rules.installRuleIntoSlot(freeSlotIndex, incoming, targetActivationRound);
    newlyAdded.push({
      slotIndex: installed.slotIndex,
      rule: cloneRuleCardMeta(installed.rule),
      status: installed.status,
      activatedAtRound: installed.activatedAtRound,
      evictVotes: installed.evictVotes,
    });
    if (incoming.meta.authorId) {
      world.wisherId = incoming.meta.authorId;
    }
  }

  ctx.rules.syncWorldModSlots();

  const from = world.phase;
  world.phase = 'CARD_REVEAL';
  world.phaseTimeLeftSec = PHASE_DURATIONS.CARD_REVEAL;

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'card_flip' },
    { k: 'voice', id: 'announce_monkeys_paw' },
  );
  ctx.pendingSideEffects.push(
    { type: 'RULE_REVEAL', round: targetActivationRound, cards: newlyAdded, evictedRuleIds },
    { type: 'PHASE_CHANGED', from, to: 'CARD_REVEAL', round: world.round },
  );
  ctx.markRoomStateDirty();
}
