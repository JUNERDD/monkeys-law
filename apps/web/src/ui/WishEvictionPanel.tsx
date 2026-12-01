import type { ActiveRuleSlot } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeRuleCard, useI18n } from '../i18n/index.js';
import { ArenaIcon, CategoryGlyph } from './icons.js';
import { VIBE_EMOJIS, VibeEmoteGlyph } from './icons/cardEmblems.js';
import { CATEGORY_META, getCategoryLabel } from './primitives.js';

export interface WishEvictionPanelProps {
  readonly showLockedNotice: boolean;
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly votedRuleId: string | null;
  readonly onVoteEvict?: (ruleId: string) => void;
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
  const canVote = typeof onVoteEvict === 'function';

  return (
    <div className="mt-4 space-y-5">
      {showLockedNotice && (
        <div className="flex items-center gap-2.5 rounded-xl border-2 border-[#181412] bg-gradient-to-r from-[#133223] to-[#10241a] px-3.5 py-2.5 shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#5ee08d]/45">
          <ArenaIcon name="check" size={16} className="shrink-0 text-[#5ee08d]" />
          <p className="va-text-body font-bold text-[#ecfdf5]">{messages.wishModal.lockedNotice}</p>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="va-text-body font-extrabold text-[#fff8e6]">
            {messages.wishModal.evictionVote}
          </h3>
          <span className="va-text-sm text-[var(--ink-muted)]">
            {activeRules.length > 0
              ? canVote
                ? messages.wishModal.evictionVoteHint
                : messages.agentSpectator.spectatingBadge
              : messages.wishModal.noActiveRules}
          </span>
        </div>

        {activeRules.length > 0 ? (
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeRules.map((slot) => {
              const localizedRule = localizeRuleCard(slot.rule, locale);
              const isVoted = canVote && votedRuleId === slot.rule.id;
              const meta = CATEGORY_META[localizedRule.category];
              const cardContent = (
                <>
                  <div
                    className="flex w-full items-center justify-between gap-2 border-b-2 border-[#181412] px-3 py-1.5"
                    style={{
                      background: `linear-gradient(180deg, ${meta.enamelFrom} 0%, ${meta.enamelTo} 100%)`,
                    }}
                  >
                    <span className="inline-flex items-center gap-1 text-[#fffdf5] [text-shadow:0_1px_0_#181412]">
                      <CategoryGlyph category={localizedRule.category} size={13} />
                      <span className="text-[11px] font-extrabold">
                        {getCategoryLabel(localizedRule.category, locale)}
                      </span>
                    </span>
                    <span
                      className={`rounded-[5px] border border-[#181412] px-1.5 py-0.5 text-[10.5px] tabular-nums font-black ${
                        isVoted || slot.evictVotes > 0
                          ? 'bg-[#4f1114] text-[#fca5a5]'
                          : 'bg-[#140f0b]/80 text-[#fde68a]'
                      }`}
                    >
                      {messages.wishModal.votesCount(slot.evictVotes)}
                    </span>
                  </div>
                  <div className="w-full p-3">
                    <div className="va-text-body line-clamp-1 font-extrabold text-[#fff8e6]">
                      {localizedRule.title}
                    </div>
                    <p className="va-text-sm mt-1 line-clamp-2 text-[#cbb996]">
                      {localizedRule.monkeyPawNote}
                    </p>
                  </div>
                </>
              );
              if (!canVote) {
                return (
                  <div
                    key={slot.rule.id}
                    data-testid={`wish-rule-readonly-${slot.rule.id}`}
                    className="relative flex flex-col items-start overflow-hidden rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251d16] to-[#16110d] text-left shadow-[0_3.5px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/35"
                  >
                    {cardContent}
                  </div>
                );
              }
              return (
                <button
                  key={slot.rule.id}
                  type="button"
                  aria-pressed={isVoted}
                  onClick={() => onVoteEvict(slot.rule.id)}
                  className={`relative flex cursor-pointer flex-col items-start overflow-hidden rounded-xl border-[2.5px] border-[#181412] text-left shadow-[0_3.5px_0_#0d0a08] transition-[transform,box-shadow,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0.5 ${
                    isVoted
                      ? 'bg-gradient-to-b from-[#3d1718] to-[#230e0f] ring-2 ring-inset ring-[#ff6e4a]/80'
                      : 'bg-gradient-to-b from-[#251d16] to-[#16110d] ring-1 ring-inset ring-[#d4a44a]/35 hover:ring-[#f4c430]/65'
                  }`}
                >
                  {cardContent}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="va-edict-scroll-well mt-2.5 rounded-xl px-3.5 py-2.5">
            <p className="va-text-body text-[#cbb996]">{messages.wishModal.firstRulesForging}</p>
          </div>
        )}
      </div>

      <div className="border-t border-[#d4a44a]/25 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="va-text-body font-extrabold text-[#fff8e6]">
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
              className="va-hardware-switch flex h-12 cursor-pointer items-center justify-center rounded-xl hover:-translate-y-0.5"
            >
              <VibeEmoteGlyph emoji={emoji} size={26} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
