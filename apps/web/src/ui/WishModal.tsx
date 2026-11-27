import { PHASE_DURATIONS, WISH_TEXT_MAX_LEN } from '@monkeys-law/shared';
import type { ActiveRuleSlot, WishSlotStatus } from '@monkeys-law/shared';
import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { useI18n } from '../i18n/index.js';
import { ArenaIcon } from './icons.js';
import { VibeEmoteGlyph } from './icons/cardEmblems.js';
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
          className={`inline-flex min-w-[66px] items-center justify-center rounded-xl px-3.5 py-1.5 tabular-nums font-black ${
            urgentTimer ? 'va-timer-shield-danger text-[#fff1f2]' : 'va-timer-shield text-[#fef08a]'
          }`}
        >
          <span className="va-text-heading va-cel-ink-text-sm">
            {messages.common.secondsShort(clampedTime)}
          </span>
        </div>
      }
    >
      <div className="relative">
        {/* Floating cel-vector reaction medallions */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {floatingVibes.map((item) => (
            <span
              key={item.id}
              aria-hidden="true"
              className="va-float-up absolute bottom-4 inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#181412] bg-[#1e1711] shadow-[0_3px_0_#0d0a08]"
              style={{ left: `${item.offsetPct}%` }}
            >
              <VibeEmoteGlyph emoji={item.emoji} size={26} />
            </span>
          ))}
        </div>

        {/* Inked cel-shaded countdown gauge */}
        <div className="h-2.5 w-full overflow-hidden rounded-full border-2 border-[#181412] bg-[#0b130e] p-[1px] shadow-[inset_0_2px_4px_rgba(0,0,0,0.75)]">
          <div
            className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              urgentTimer
                ? 'bg-gradient-to-r from-[#dc2626] via-[#ff6b4a] to-[#fca5a5]'
                : 'bg-gradient-to-r from-[#d43b18] via-[#f97316] to-[#f4c430]'
            }`}
            style={{ transform: `scaleX(${timerScale})` }}
          />
        </div>

        {/* Live WISH_PROGRESS riveted status plaques */}
        {wishSlots.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-b border-[#d4a44a]/25 pb-4">
            {wishSlots.map((slot) => {
              const status = formatWishSlotStatus(slot.status, locale);
              return (
                <div
                  key={slot.playerId}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#181412] bg-gradient-to-b from-[#233228] to-[#151f18] px-2.5 py-1 shadow-[0_2px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/25"
                >
                  {slot.isBot && (
                    <ArenaIcon name="bot" size={14} className="shrink-0 text-[var(--ink-muted)]" />
                  )}
                  <span className="va-text-sm font-extrabold text-[var(--ink-primary)]">
                    {slot.playerName}
                  </span>
                  <span className="va-text-sm text-[#a6926c]" aria-hidden="true">
                    ·
                  </span>
                  <span className={`va-text-sm font-bold ${status.toneClass}`}>{status.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Active wisher decree composer */}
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
                className="va-recessed-well va-text-body w-full resize-none rounded-xl border-[2.5px] border-[#181412] p-3.5 text-[#fff8e6] placeholder:text-[#a9c2b1]/60 ring-1 ring-inset ring-[#d4a44a]/28 transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#f4c430] focus:ring-[#f4c430]/60 focus:outline-none"
                autoFocus
              />
              <div className="va-text-sm mt-1.5 flex items-center justify-between gap-2 text-[var(--ink-muted)]">
                <span>{messages.wishModal.refereeHint}</span>
                <span className="va-stamped-tag rounded-md px-2 py-0.5 text-[11px] tabular-nums font-extrabold text-[#fde68a]">
                  {wishText.length}/{WISH_TEXT_MAX_LEN}
                </span>
              </div>
            </div>

            {/* 3 randomized riveted inspiration plaques */}
            <div className="border-t border-[#d4a44a]/25 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="va-text-sm inline-flex items-center gap-1.5 font-extrabold text-[#fff8e6]">
                  <ArenaIcon name="spark" size={14} className="text-[#f4c430]" />
                  <span>{messages.wishModal.inspirationPrompts}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setIdeaIndices((prev) =>
                      pickRandomWishIdeaIndices(3, prev, messages.wishModal.ideas.length),
                    )
                  }
                  className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-extrabold text-[#fde68a]"
                >
                  <ArenaIcon name="shuffle" size={14} />
                  <span>{messages.wishModal.shuffle}</span>
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2">
                {ideas.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setWishText(idea.slice(0, WISH_TEXT_MAX_LEN))}
                    className="group va-text-body flex cursor-pointer items-center gap-2.5 rounded-xl border-2 border-[#181412] bg-gradient-to-b from-[#251e16] to-[#16120d] px-3.5 py-2.5 text-left text-[#f5ebd6] shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/30 transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:from-[#30261b] hover:to-[#1d1710] hover:ring-[#f4c430]/65 active:translate-y-0.5"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rotate-45 border border-[#181412] bg-[#d4a44a] transition-colors group-hover:bg-[#f4c430]"
                    />
                    <span>{idea}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={wishText.trim().length === 0}
              className="va-btn-start-brawl va-text-body inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 font-black tracking-wide disabled:cursor-not-allowed disabled:opacity-45"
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
