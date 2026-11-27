import {
  EASTER_EGG_IDS,
  MAIN_CHAPTER_IDS,
  getCampaignRelic,
  getDifficultyPreset,
} from '@monkeys-law/shared';
import type { MatchAward, PackedPveState, RoomPlayerSummary } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { AwardsGrid } from './awards/AwardsGrid.js';
import { ArenaIcon, FighterAvatar } from './icons.js';
import { ArtImage, ModalFrame } from './primitives.js';

export interface CampaignOutcomeModalProps {
  readonly phase: 'CAMPAIGN_VICTORY' | 'CAMPAIGN_DEFEAT';
  readonly timeLeftSec: number;
  readonly players: readonly RoomPlayerSummary[];
  readonly awards: readonly MatchAward[];
  readonly pveState?: PackedPveState | null;
  readonly isHost: boolean;
  readonly canRetryChapter?: boolean;
  readonly onPlayAgain: (mode: 'replay' | 'remix') => void;
  readonly onRetryChapter?: () => void;
  readonly onLeaveRoom?: () => void;
}

export function formatCampaignElapsed(elapsedSec: number): string {
  const safeSec = Math.max(0, Math.floor(elapsedSec));
  const hours = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CampaignOutcomeModal({
  phase,
  timeLeftSec,
  players,
  awards,
  pveState = null,
  isHost,
  canRetryChapter = isHost,
  onPlayAgain,
  onRetryChapter,
  onLeaveRoom,
}: CampaignOutcomeModalProps): JSX.Element {
  const { locale, messages } = useI18n();
  const ranked = [...players].sort((a, b) => b.score - a.score);
  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));

  const isCampaignVictory = phase === 'CAMPAIGN_VICTORY';
  const isCampaignDefeat = phase === 'CAMPAIGN_DEFEAT';

  const diffPreset = pveState ? getDifficultyPreset(pveState.difficulty) : null;
  const diffName = pveState ? messages.difficulties[pveState.difficulty].name : null;
  const chapterTitle = pveState
    ? pickBilingualText(pveState.chapterTitle, pveState.chapterTitleZh, locale)
    : '';

  const modalTitle = isCampaignDefeat
    ? messages.pve.campaignDefeatTitle
    : pveState?.isSideQuest
      ? messages.pve.sideQuestVictoryTitle
      : messages.pve.campaignVictoryTitle;

  const modalSubtitle = isCampaignDefeat
    ? `${chapterTitle ? `${chapterTitle} · ` : ''}${messages.pve.campaignDefeatSubtitle}`
    : messages.matchAwards.returningIn(clampedTime);

  return (
    <ModalFrame
      maxWidth="2xl"
      title={modalTitle}
      subtitle={modalSubtitle}
      headerRight={
        <div className="flex items-center gap-2">
          {diffPreset && diffName && (
            <span
              style={{ borderColor: diffPreset.badgeColor, color: diffPreset.badgeColor }}
              className="rounded-full border bg-[var(--surface-input)] px-3 py-1 text-[12px] font-extrabold"
            >
              {diffName}
            </span>
          )}
          <ArtImage
            src="/art/champion-trophy-crest.jpg"
            alt={messages.matchAwards.trophyAlt}
            aspectClassName="h-12 w-12 aspect-square"
            className={`shrink-0 overflow-hidden rounded-xl border bg-[var(--bg-stage)] ${
              isCampaignDefeat ? 'border-[#EF4444]/65 grayscale' : 'border-[#f4c430]/65'
            }`}
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[var(--bg-stage)] text-[#f4c430]">
                <ArenaIcon name={isCampaignDefeat ? 'alert' : 'trophy'} size={24} />
              </div>
            }
          />
        </div>
      }
    >
      {isCampaignVictory && pveState?.trueEndingUnlocked && (
        <div className="mb-5 rounded-2xl border-2 border-[#f4c430] bg-gradient-to-r from-[#2c2208]/95 via-[#1c233a]/95 to-[#2c2208]/95 p-4 shadow-[0_0_24px_rgba(244,196,48,0.25)]">
          <div className="flex items-center gap-2 text-[#f4c430]">
            <ArenaIcon name="spark" size={18} />
            <h3 className="va-text-body font-extrabold">{messages.pve.trueEndingTitle}</h3>
          </div>
          <p className="va-text-sm mt-1.5 leading-relaxed text-[#fef3c7]">
            {messages.pve.trueEndingBody}
          </p>
        </div>
      )}

      {pveState && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-3 text-center shadow-[0_3px_0_#12100e]">
            <div className="text-[11px] font-bold text-[var(--ink-muted)]">
              {messages.pve.elapsedTimeLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[var(--ink-primary)]">
              {formatCampaignElapsed(pveState.campaignElapsedSec)}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-3 text-center shadow-[0_3px_0_#12100e]">
            <div className="text-[11px] font-bold text-[var(--ink-muted)]">
              {messages.pve.chaptersClearedLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[var(--tone-success)]">
              {pveState.completedChapters.length}/{MAIN_CHAPTER_IDS.length}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-3 text-center shadow-[0_3px_0_#12100e]">
            <div className="text-[11px] font-bold text-[var(--ink-muted)]">
              {messages.pve.enemiesDefeatedLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[var(--tone-warning)]">
              {pveState.enemiesDefeatedTotal}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-3 text-center shadow-[0_3px_0_#12100e]">
            <div className="text-[11px] font-bold text-[var(--ink-muted)]">
              {messages.pve.secretsFoundLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[#f4c430]">
              {pveState.discoveredSecrets.length}/{EASTER_EGG_IDS.length}
            </div>
          </div>
        </div>
      )}

      {ranked.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--border-hairline)] rounded-xl border-2 border-[#181412] bg-[var(--surface-input)]/90 px-4 shadow-[0_3px_0_#12100e]">
          {ranked.map((player, idx) => (
            <li key={player.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#181412] text-[10px] font-black tabular-nums ${
                    idx === 0
                      ? 'bg-[#f4c430] text-[#181412]'
                      : idx === 1
                        ? 'bg-[#cbd5e1] text-[#181412]'
                        : idx === 2
                          ? 'bg-[#e88342] text-[#181412]'
                          : 'bg-[var(--surface-panel)] text-[var(--ink-muted)]'
                  }`}
                >
                  #{idx + 1}
                </span>
                <FighterAvatar
                  color={player.color}
                  name={player.name}
                  fighterId={player.fighterId}
                  size="sm"
                  isBot={player.isBot}
                  isLeader={player.isHost}
                />
                <span className="va-text-body truncate font-bold text-[var(--ink-primary)]">
                  {player.name}
                </span>
              </div>
              <span className="va-text-sm shrink-0 tabular-nums font-bold text-[var(--tone-warning)]">
                {messages.common.points(player.score)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {pveState && pveState.activeRelicIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {pveState.activeRelicIds.map((rid) => {
            const relic = getCampaignRelic(rid);
            return (
              <span
                key={rid}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2 py-1 text-[11px] font-bold text-[var(--ink-primary)]"
              >
                <span>{relic.iconEmoji}</span>
                <span>{pickBilingualText(relic.name, relic.nameZh, locale)}</span>
              </span>
            );
          })}
        </div>
      )}

      <AwardsGrid awards={awards} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
        {onLeaveRoom ? (
          <button
            type="button"
            data-testid="outcome-leave-room"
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
          {isHost || (isCampaignDefeat && canRetryChapter && onRetryChapter) ? (
            <>
              {isHost && (
                <button
                  type="button"
                  onClick={() => onPlayAgain('replay')}
                  className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-2.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 hover:border-[var(--accent-bright)]"
                >
                  <ArenaIcon name="arrowLeft" size={16} />
                  <span>{messages.pve.backToLobby}</span>
                </button>
              )}
              {isCampaignDefeat && canRetryChapter && onRetryChapter ? (
                <button
                  type="button"
                  onClick={onRetryChapter}
                  className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color] duration-200 hover:bg-[var(--accent-hover)] active:translate-y-0.5"
                >
                  <ArenaIcon name="replay" size={16} />
                  <span>{messages.pve.retryChapter}</span>
                </button>
              ) : isHost ? (
                <button
                  type="button"
                  onClick={() => onPlayAgain('remix')}
                  className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color] duration-200 hover:bg-[var(--accent-hover)] active:translate-y-0.5"
                >
                  <ArenaIcon name="play" size={16} />
                  <span>{messages.pve.playCampaignAgain}</span>
                </button>
              ) : null}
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
