import type {
  ActiveRuleSlot,
  CreateDeckResponse,
  MatchAward,
  RoomPlayerSummary,
} from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { localizeRuleCard, localizeServerError, useI18n } from '../i18n/index.js';
import { ApiClientError } from '../transport/GameTransport.js';
import { AwardsGrid } from './awards/AwardsGrid.js';
import { formatCampaignElapsed } from './CampaignOutcomeModal.js';
import { ArenaIcon, FighterAvatar } from './icons.js';
import { ArtImage, ModalFrame } from './primitives.js';
import { useClipboardCopy } from './shared/timeoutRegistry.js';

export { formatCampaignElapsed };

export interface MatchAwardsModalProps {
  readonly roomId: string;
  readonly matchId: string;
  readonly timeLeftSec: number;
  readonly players: readonly RoomPlayerSummary[];
  readonly awards: readonly MatchAward[];
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly isHost: boolean;
  readonly onSaveDeck: (roomId: string, matchId: string) => Promise<CreateDeckResponse>;
  readonly onPlayAgain: (mode: 'replay' | 'remix') => void;
  readonly onLeaveRoom?: () => void;
}

export function MatchAwardsModal({
  roomId,
  matchId,
  timeLeftSec,
  players,
  awards,
  activeRules,
  isHost,
  onSaveDeck,
  onPlayAgain,
  onLeaveRoom,
}: MatchAwardsModalProps): JSX.Element {
  const { locale, messages } = useI18n();
  const [savingDeck, setSavingDeck] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const { copied, copy: copyShareLink, timers } = useClipboardCopy(2000);

  const ranked = [...players].sort((a, b) => b.score - a.score);
  const topThree = ranked.slice(0, 3);
  const canShareDeck = activeRules.length > 0;
  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));

  const handleShareDeck = async () => {
    setShareError(null);
    if (shareUrl) {
      await copyShareLink(shareUrl, 2000);
      return;
    }

    setSavingDeck(true);
    try {
      const res = await onSaveDeck(roomId, matchId);
      if (timers.isDisposed) return;
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const fullUrl = `${origin}/?deck=${encodeURIComponent(res.deckId)}`;
      setShareUrl(fullUrl);
      await copyShareLink(fullUrl, 2400);
    } catch (err: unknown) {
      if (timers.isDisposed) return;
      const msg =
        err instanceof ApiClientError
          ? localizeServerError(err.code, err.message, locale)
          : err instanceof Error
            ? localizeServerError(undefined, err.message, locale)
            : messages.matchAwards.saveDeckFailed;
      setShareError(msg);
    } finally {
      if (!timers.isDisposed) {
        setSavingDeck(false);
      }
    }
  };

  return (
    <ModalFrame
      maxWidth="2xl"
      title={messages.matchAwards.title}
      subtitle={messages.matchAwards.returningIn(clampedTime)}
      headerRight={
        <ArtImage
          src="/art/champion-trophy-crest.jpg"
          alt={messages.matchAwards.trophyAlt}
          aspectClassName="h-14 w-14 aspect-square"
          className="shrink-0 overflow-hidden rounded-xl border border-[#f4c430]/55 bg-[var(--bg-stage)]"
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-[var(--bg-stage)] text-[#f4c430]">
              <ArenaIcon name="trophy" size={26} />
            </div>
          }
        />
      }
    >
      {topThree.length > 0 && (
        <div
          className={`grid grid-cols-1 gap-3 ${
            topThree.length === 2 ? 'sm:grid-cols-2 sm:items-end' : 'sm:grid-cols-3 sm:items-end'
          }`}
        >
          {topThree.map((player, idx) => {
            const isChampion = idx === 0;
            const orderClass =
              topThree.length === 3
                ? idx === 0
                  ? 'sm:order-2'
                  : idx === 1
                    ? 'sm:order-1'
                    : 'sm:order-3'
                : '';
            const pedestalStyle = isChampion
              ? 'border-[2.5px] border-[#181412] bg-[var(--surface-elevated)] shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/55 sm:min-h-[196px]'
              : idx === 1
                ? 'border-[2.5px] border-[#181412] bg-[var(--surface-input)]/95 shadow-[0_3px_0_#12100e] sm:min-h-[168px]'
                : 'border-[2.5px] border-[#181412] bg-[var(--surface-input)]/95 shadow-[0_3px_0_#12100e] sm:min-h-[148px]';
            const bevelGradient = isChampion
              ? 'from-[#fde68a] via-[#f4c430] to-[#b45309]'
              : idx === 1
                ? 'from-[#f1f5f9] via-[#cbd5e1] to-[#64748b]'
                : 'from-[#fdba74] via-[#e88342] to-[#9a3412]';
            const medallionStyle = isChampion
              ? 'bg-[#f4c430] text-[#181412]'
              : idx === 1
                ? 'bg-[#cbd5e1] text-[#181412]'
                : 'bg-[#e88342] text-[#181412]';

            return (
              <div
                key={player.id}
                className={`relative flex flex-col items-center justify-center overflow-hidden rounded-2xl px-4 pb-4 pt-5 text-center ${orderClass} ${pedestalStyle}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-2 border-b-[1.5px] border-[#181412] bg-gradient-to-r ${bevelGradient}`}
                />
                <span
                  className={`inline-flex items-center gap-1 rounded-full border-2 border-[#181412] px-2.5 py-0.5 text-[11px] font-black shadow-[0_2px_0_#12100e] ${medallionStyle}`}
                >
                  <span>#{idx + 1}</span>
                  <span>·</span>
                  <span>{messages.matchAwards.rankLabel(idx)}</span>
                </span>
                <div className="mt-2">
                  <FighterAvatar
                    color={player.color}
                    name={player.name}
                    fighterId={player.fighterId}
                    size={isChampion ? 'lg' : 'md'}
                    isBot={player.isBot}
                    isLeader={isChampion}
                  />
                </div>
                <div className="va-text-body mt-2.5 max-w-full truncate font-bold text-[var(--ink-primary)]">
                  {player.name}
                </div>
                <div
                  className={`va-text-heading mt-0.5 tabular-nums ${
                    isChampion ? 'text-[var(--tone-warning)]' : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {messages.common.points(player.score)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ranked.length > 3 && (
        <ul className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {ranked.slice(3).map((player, idx) => (
            <li key={player.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="va-text-sm w-6 tabular-nums font-bold text-[var(--ink-muted)]">
                  #{idx + 4}
                </span>
                <FighterAvatar
                  color={player.color}
                  name={player.name}
                  fighterId={player.fighterId}
                  size="sm"
                  isBot={player.isBot}
                />
                <span className="va-text-body truncate font-semibold text-[var(--ink-primary)]">
                  {player.name}
                </span>
              </div>
              <span className="va-text-body shrink-0 tabular-nums font-bold text-[var(--ink-muted)]">
                {messages.common.points(player.score)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <AwardsGrid awards={awards} />

      <section className="mt-5 border-t border-[var(--border-hairline)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
              {messages.matchAwards.shareDeckTitle(activeRules.length)}
            </h3>
            <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
              {messages.matchAwards.shareDeckDesc}
            </p>
          </div>
          <button
            type="button"
            disabled={!canShareDeck || savingDeck}
            onClick={() => void handleShareDeck()}
            className="va-text-sm inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-2 font-bold text-[var(--ink-primary)] transition-[border-color,background-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--tone-info)] hover:text-[var(--tone-info)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon name={copied ? 'check' : 'share'} size={15} />
            <span>
              {savingDeck
                ? messages.matchAwards.savingDeck
                : copied
                  ? messages.matchAwards.linkCopied
                  : shareUrl
                    ? messages.matchAwards.copyDeckLink
                    : messages.matchAwards.sharePlayableDeck}
            </span>
          </button>
        </div>

        {activeRules.length > 0 && (
          <p className="va-text-sm mt-2.5 text-[var(--ink-muted)]">
            {activeRules.map((slot) => localizeRuleCard(slot.rule, locale).title).join(' · ')}
          </p>
        )}

        {shareUrl && (
          <div className="va-text-sm mt-2.5 truncate border-l-2 border-[var(--tone-info)] bg-[var(--surface-tint)] px-3 py-2 tabular-nums text-[var(--tone-info)]">
            {shareUrl}
          </div>
        )}

        {shareError && (
          <p className="va-text-sm mt-2 font-semibold text-[var(--tone-danger)]">{shareError}</p>
        )}
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
        {onLeaveRoom ? (
          <button
            type="button"
            data-testid="awards-leave-room"
            onClick={onLeaveRoom}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3.5 py-2.5 font-bold text-[var(--ink-muted)] transition-[border-color,color,background-color] duration-150 hover:border-[var(--tone-danger)] hover:text-[var(--tone-danger)]"
          >
            <ArenaIcon name="leave" size={15} />
            <span>{messages.matchMenu.leaveRoomButton}</span>
          </button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={() => onPlayAgain('remix')}
                className="va-text-body inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-2.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--accent-bright)]"
              >
                <ArenaIcon name="remix" size={16} />
                <span>{messages.matchAwards.remixWithCurrentRules}</span>
              </button>
              <button
                type="button"
                onClick={() => onPlayAgain('replay')}
                className="va-text-body inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)] active:translate-y-0.5"
              >
                <ArenaIcon name="replay" size={16} />
                <span>{messages.matchAwards.playAgain}</span>
              </button>
            </>
          ) : (
            <p className="va-text-sm font-semibold text-[var(--ink-muted)]">
              {messages.matchAwards.waitingNextMatch}
            </p>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
