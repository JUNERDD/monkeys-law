import type { ActiveRuleSlot } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeRuleCard, useI18n } from '../i18n/index.js';
import { CategoryGlyph } from './icons.js';
import { CATEGORY_META, getCategoryLabel } from './primitives.js';

const VIBE_EMOJIS = ['😂', '🔥', '💀', '🤯', '👑', '🍌'] as const;

export interface WishEvictionPanelProps {
  readonly showLockedNotice: boolean;
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly votedRuleId: string | null;
  readonly onVoteEvict: (ruleId: string) => void;
  readonly onVibeReact: (emoji: string) => void;
}

export function WishEvictionPanel({
  showLockedNotice,
  activeRules,
  votedRuleId,
  onVoteEvict,
  onVibeReact,
}: WishEvictionPanelProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div className="mt-4 space-y-5">
      {showLockedNotice && (
        <p className="va-text-body border-l-2 border-[var(--tone-success)] bg-[var(--surface-tint)] py-2.5 pl-3.5 pr-3 text-[var(--ink-primary)]">
          {messages.wishModal.lockedNotice}
        </p>
      )}

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.wishModal.evictionVote}
          </h3>
          <span className="va-text-sm text-[var(--ink-muted)]">
            {activeRules.length > 0
              ? messages.wishModal.evictionVoteHint
              : messages.wishModal.noActiveRules}
          </span>
        </div>

        {activeRules.length > 0 ? (
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeRules.map((slot) => {
              const localizedRule = localizeRuleCard(slot.rule, locale);
              const isVoted = votedRuleId === slot.rule.id;
              const meta = CATEGORY_META[localizedRule.category];
              return (
                <button
                  key={slot.rule.id}
                  type="button"
                  aria-pressed={isVoted}
                  onClick={() => onVoteEvict(slot.rule.id)}
                  style={{ borderLeftColor: meta.accentHex }}
                  className={`flex flex-col items-start rounded-xl border border-l-[3px] p-3 text-left transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                    isVoted
                      ? 'border-[var(--tone-danger)] bg-[var(--surface-elevated)] ring-1 ring-[var(--tone-danger)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-input)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 ${meta.inkOnPanelClass}`}>
                      <CategoryGlyph category={localizedRule.category} size={15} />
                      <span className="va-text-sm font-bold">
                        {getCategoryLabel(localizedRule.category, locale)}
                      </span>
                    </span>
                    <span
                      className={`va-text-sm tabular-nums font-bold ${
                        isVoted || slot.evictVotes > 0
                          ? 'text-[var(--tone-danger)]'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {messages.wishModal.votesCount(slot.evictVotes)}
                    </span>
                  </div>
                  <div className="va-text-body mt-1.5 line-clamp-1 font-bold text-[var(--ink-primary)]">
                    {localizedRule.title}
                  </div>
                  <p className="va-text-sm mt-1 line-clamp-2 text-[var(--ink-muted)]">
                    {localizedRule.monkeyPawNote}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="va-text-body mt-2.5 border-l-2 border-[var(--border-strong)] pl-3 text-[var(--ink-muted)]">
            {messages.wishModal.firstRulesForging}
          </p>
        )}
      </div>

      <div className="border-t border-[var(--border-hairline)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.wishModal.crowdReactions}
          </h3>
          <span className="va-text-sm text-[var(--ink-muted)]">{messages.wishModal.tapToSend}</span>
        </div>
        <div className="mt-2.5 grid grid-cols-6 gap-2">
          {VIBE_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={messages.wishModal.sendReactionAria(emoji)}
              onClick={() => onVibeReact(emoji)}
              className="flex h-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] active:scale-95"
            >
              <span aria-hidden="true" style={{ fontSize: '1.35rem', lineHeight: 1 }}>
                {emoji}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
