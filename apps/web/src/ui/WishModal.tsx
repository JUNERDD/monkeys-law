import { PHASE_DURATIONS, WISH_TEXT_MAX_LEN } from '@monkeys-law/shared';
import type { ActiveRuleSlot, WishSlotStatus } from '@monkeys-law/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/index.js';
import { ArenaIcon } from './icons.js';
import { VibeEmoteGlyph } from './icons/cardEmblems.js';
import { MobileWishComposer } from './mobile/MobileWishComposer.js';
import { ModalFrame, formatWishSlotStatus } from './primitives.js';
import { useTimeoutRegistry } from './shared/timeoutRegistry.js';
import { WishEvictionPanel } from './WishEvictionPanel.js';
import { pickRandomWishIdeaIndices } from './wishIdeas.js';

export interface WishModalProps {
  readonly round: number;
  readonly matchId: string;
  readonly timeLeftSec: number;
  readonly localPlayerId: string | null;
  readonly isLocalSpectator?: boolean;
  readonly wishSlots: readonly WishSlotStatus[];
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly onSubmitWish: (text: string, wishEpoch: string) => void;
  readonly onVoteEvict?: (ruleId: string) => void;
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
  isLocalSpectator = false,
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
  const isWisher = !isLocalSpectator && mySlot !== null;
  const canVoteEvict = !isLocalSpectator && typeof onVoteEvict === 'function';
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

  const submitWishText = (rawText: string) => {
    const cleaned = rawText.trim().slice(0, WISH_TEXT_MAX_LEN);
    if (!cleaned || alreadySubmitted || !isWisher) {
      return;
    }
    setLocalSubmitted(true);
    onSubmitWish(cleaned, wishEpoch);
  };

  const handleQuickLockIdea = (idea: string) => {
    const cleaned = idea.trim().slice(0, WISH_TEXT_MAX_LEN);
    if (!cleaned || alreadySubmitted || !isWisher) {
      return;
    }
    setWishText(cleaned);
    setLocalSubmitted(true);
    onSubmitWish(cleaned, wishEpoch);
  };

  const handleShuffleIdeas = () => {
    setIdeaIndices((prev) => pickRandomWishIdeaIndices(3, prev, messages.wishModal.ideas.length));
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
    if (!canVoteEvict) return;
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
          <MobileWishComposer
            wishText={wishText}
            ideas={ideas}
            onChangeWishText={setWishText}
            onShuffleIdeas={handleShuffleIdeas}
            onSubmitWishText={submitWishText}
            onQuickLockIdea={handleQuickLockIdea}
          />
        ) : (
          <WishEvictionPanel
            showLockedNotice={isWisher && alreadySubmitted}
            activeRules={activeRules}
            votedRuleId={votedRuleId}
            {...(canVoteEvict ? { onVoteEvict: handleVote } : {})}
            onVibeReact={handleVibeClick}
          />
        )}
      </div>
    </ModalFrame>
  );
}
