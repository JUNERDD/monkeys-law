import { PHASE_DURATIONS, WISH_TEXT_MAX_LEN } from '@monkeys-law/shared';
import type { ActiveRuleSlot, WishSlotStatus } from '@monkeys-law/shared';
import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { useI18n } from '../i18n/index.js';
import { ArenaIcon } from './icons.js';
import { ModalFrame, formatWishSlotStatus } from './primitives.js';
import { useTimeoutRegistry } from './shared/timeoutRegistry.js';
import { WishEvictionPanel } from './WishEvictionPanel.js';
import { pickRandomWishIdeaIndices } from './wishIdeas.js';

export interface WishModalProps {
  readonly round: number;
  readonly matchId: string;
  readonly timeLeftSec: number;
  readonly localPlayerId: string | null;
  readonly wishSlots: readonly WishSlotStatus[];
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly onSubmitWish: (text: string, wishEpoch: string) => void;
  readonly onVoteEvict: (ruleId: string) => void;
  readonly onVibeReact: (emoji: string) => void;
}

interface FloatingVibe {
  readonly id: number;
  readonly emoji: string;
  readonly offsetPct: number;
}

export function WishModal({
  round,
  matchId,
  timeLeftSec,
  localPlayerId,
  wishSlots,
  activeRules,
  onSubmitWish,
  onVoteEvict,
  onVibeReact,
}: WishModalProps) {
  const { locale, messages } = useI18n();
  const [wishText, setWishText] = useState('');
  const [ideaIndices, setIdeaIndices] = useState<number[]>(() =>
    pickRandomWishIdeaIndices(3, [], messages.wishModal.ideas.length),
  );
  const [localSubmitted, setLocalSubmitted] = useState(false);
  const [votedRuleId, setVotedRuleId] = useState<string | null>(null);
  const [floatingVibes, setFloatingVibes] = useState<FloatingVibe[]>([]);
  const vibeTimers = useTimeoutRegistry();

  const ideas = ideaIndices
    .map((idx) => messages.wishModal.ideas[idx])
    .filter((idea): idea is string => idea !== undefined);

  const wishEpoch = `${matchId}:${round}`;

  const mySlot =
    localPlayerId !== null ? (wishSlots.find((s) => s.playerId === localPlayerId) ?? null) : null;
  const isWisher = mySlot !== null;
  const alreadySubmitted = localSubmitted || Boolean(mySlot?.submitted);

  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));
  const timerScale = Math.min(1, Math.max(0, timeLeftSec / PHASE_DURATIONS.WISH_PHASE));
  const urgentTimer = clampedTime <= 5;

  const modalTitle =
    isWisher && !alreadySubmitted
      ? messages.wishModal.titleCompose
      : isWisher
        ? messages.wishModal.titleLocked
        : messages.wishModal.titleVote;

  const handleSubmit = (ev?: FormEvent) => {
    ev?.preventDefault();
    const cleaned = wishText.trim().slice(0, WISH_TEXT_MAX_LEN);
    if (!cleaned || alreadySubmitted || !isWisher) {
      return;
    }
    setLocalSubmitted(true);
    onSubmitWish(cleaned, wishEpoch);
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
      ev.preventDefault();
      handleSubmit();
    }
  };

  const handleVibeClick = (emoji: string) => {
    onVibeReact(emoji);
    const id = Date.now() + Math.random();
    const offsetPct = 15 + Math.random() * 70;
    setFloatingVibes((prev) => [...prev.slice(-10), { id, emoji, offsetPct }]);
    vibeTimers.schedule(() => {
      setFloatingVibes((prev) => prev.filter((item) => item.id !== id));
    }, 1550);
  };

  const handleVote = (ruleId: string) => {
    setVotedRuleId(ruleId);
    onVoteEvict(ruleId);
  };

  return (
    <ModalFrame
      maxWidth="xl"
      title={modalTitle}
      subtitle={messages.wishModal.beforeRound(round + 1)}
      headerRight={
        <div
          aria-live="polite"
          className={`va-text-heading tabular-nums font-extrabold ${
            urgentTimer ? 'text-[var(--tone-danger)]' : 'text-[var(--ink-primary)]'
          }`}
        >
          {messages.common.secondsShort(clampedTime)}
        </div>
      }
    >
      <div className="relative">
        {/* Floating reaction bursts */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {floatingVibes.map((item) => (
            <span
              key={item.id}
              aria-hidden="true"
              className="va-float-up absolute bottom-4"
              style={{ left: `${item.offsetPct}%`, fontSize: '1.6rem', lineHeight: 1 }}
            >
              {item.emoji}
            </span>
          ))}
        </div>

        {/* GPU scaleX countdown bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-input)]">
          <div
            className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              urgentTimer ? 'bg-[var(--tone-danger)]' : 'bg-[var(--accent-bright)]'
            }`}
            style={{ transform: `scaleX(${timerScale})` }}
          />
        </div>

        {/* Live WISH_PROGRESS roster strip */}
        {wishSlots.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-b border-[var(--border-hairline)] pb-4">
            {wishSlots.map((slot) => {
              const status = formatWishSlotStatus(slot.status, locale);
              return (
                <div
                  key={slot.playerId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-tint)] px-2.5 py-1.5"
                >
                  {slot.isBot && (
                    <ArenaIcon name="bot" size={15} className="shrink-0 text-[var(--ink-muted)]" />
                  )}
                  <span className="va-text-sm font-bold text-[var(--ink-primary)]">
                    {slot.playerName}
                  </span>
                  <span className="va-text-sm text-[var(--ink-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className={`va-text-sm font-semibold ${status.toneClass}`}>
                    {status.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Active wisher composer */}
        {isWisher && !alreadySubmitted ? (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <textarea
                value={wishText}
                onChange={(ev) => setWishText(ev.target.value.slice(0, WISH_TEXT_MAX_LEN))}
                onKeyDown={handleKeyDown}
                maxLength={WISH_TEXT_MAX_LEN}
                rows={3}
                placeholder={messages.wishModal.placeholder}
                className="va-text-body w-full resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] p-3.5 text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[var(--accent-bright)] focus:outline-none"
                autoFocus
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 va-text-sm text-[var(--ink-muted)]">
                <span>{messages.wishModal.refereeHint}</span>
                <span className="tabular-nums font-bold text-[var(--ink-primary)]">
                  {wishText.length}/{WISH_TEXT_MAX_LEN}
                </span>
              </div>
            </div>

            {/* 3 randomized interactive inspiration prompts */}
            <div className="border-t border-[var(--border-hairline)] pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="va-text-sm font-bold text-[var(--ink-primary)]">
                  {messages.wishModal.inspirationPrompts}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setIdeaIndices((prev) =>
                      pickRandomWishIdeaIndices(3, prev, messages.wishModal.ideas.length),
                    )
                  }
                  className="va-text-sm inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-[var(--accent-text)] transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]"
                >
                  <ArenaIcon name="shuffle" size={14} />
                  <span>{messages.wishModal.shuffle}</span>
                </button>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2">
                {ideas.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setWishText(idea.slice(0, WISH_TEXT_MAX_LEN))}
                    className="va-text-body rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] px-3.5 py-2 text-left text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)]"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={wishText.trim().length === 0}
              className="va-text-body inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArenaIcon name="spark" size={17} />
              <span>{messages.wishModal.lockInWish}</span>
            </button>
          </form>
        ) : (
          <WishEvictionPanel
            showLockedNotice={isWisher && alreadySubmitted}
            activeRules={activeRules}
            votedRuleId={votedRuleId}
            onVoteEvict={handleVote}
            onVibeReact={handleVibeClick}
          />
        )}
      </div>
    </ModalFrame>
  );
}
