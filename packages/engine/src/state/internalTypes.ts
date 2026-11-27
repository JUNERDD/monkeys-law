import type { ActiveRuleSlot, RuleCardMeta, RuleDeckSnapshot } from '@monkeys-law/shared';
import type { CompiledRuleInput } from './types.js';

export interface ActiveRuleSlotInternal {
  slotIndex: number;
  rule: RuleCardMeta;
  code: string;
  status: ActiveRuleSlot['status'];
  activatedAtRound: number;
  activatedOrder: number;
  evictVotes: number;
  roundStartFired?: boolean;
}

export interface WishSlotInternal {
  readonly playerId: string;
  readonly playerName: string;
  readonly isBot: boolean;
  submitted: boolean;
  status: 'pending' | 'compiling' | 'ready' | 'skipped';
  wishText?: string;
  compiled?: CompiledRuleInput;
}

export function cloneRuleCardMeta(meta: RuleCardMeta): RuleCardMeta {
  return { ...meta };
}

export function cloneRuleDeckSnapshot(snapshot: RuleDeckSnapshot): RuleDeckSnapshot {
  return {
    schemaVersion: snapshot.schemaVersion,
    deckId: snapshot.deckId,
    createdAt: snapshot.createdAt,
    ...(snapshot.title !== undefined ? { title: snapshot.title } : {}),
    rules: snapshot.rules.map((entry) => ({
      meta: cloneRuleCardMeta(entry.meta),
      code: entry.code,
    })),
  };
}
