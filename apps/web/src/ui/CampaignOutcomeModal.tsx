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
import { RelicGlyph } from './icons/cardEmblems.js';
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
              style={{ color: diffPreset.badgeColor }}
              className="va-stamped-tag inline-flex items-center rounded-lg px-2.5 py-1 text-[12px] font-extrabold"
            >
              {diffName}
            </span>
          )}
          <ArtImage
            src="/art/champion-trophy-crest.webp"
            alt={messages.matchAwards.trophyAlt}
            aspectClassName="h-12 w-12 aspect-square"
            className={`shrink-0 overflow-hidden rounded-xl border-[2.5px] border-[#181412] bg-[#14100c] shadow-[0_3px_0_#0d0a08] ${
              isCampaignDefeat
                ? 'ring-1 ring-inset ring-[#ef4444]/65 grayscale'
                : 'ring-1 ring-inset ring-[#f4c430]/75'
            }`}
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#14100c] text-[#f4c430]">
                <ArenaIcon name={isCampaignDefeat ? 'alert' : 'trophy'} size={24} />
              </div>
            }
          />
        </div>
      }
    >
      {isCampaignVictory && pveState?.trueEndingUnlocked && (
        <div className="va-edict-tablet-legendary va-modal-rivets mb-5 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-[#fde68a]">
            <ArenaIcon name="spark" size={18} className="text-[#f4c430]" />
            <h3 className="va-text-body font-extrabold">{messages.pve.trueEndingTitle}</h3>
          </div>
          <p className="va-text-sm mt-1.5 leading-relaxed text-[#f7ecd2]">
            {messages.pve.trueEndingBody}
          </p>
        </div>
      )}

      {pveState && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251e16] to-[#15110d] p-3 text-center shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/32">
            <div className="text-[11px] font-bold text-[#cbb996]">
              {messages.pve.elapsedTimeLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[#fff8e6]">
              {formatCampaignElapsed(pveState.campaignElapsedSec)}
            </div>
          </div>
          <div className="rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251e16] to-[#15110d] p-3 text-center shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/32">
            <div className="text-[11px] font-bold text-[#cbb996]">
              {messages.pve.chaptersClearedLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[var(--tone-success)]">
              {pveState.completedChapters.length}/{MAIN_CHAPTER_IDS.length}
            </div>
          </div>
          <div className="rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251e16] to-[#15110d] p-3 text-center shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/32">
            <div className="text-[11px] font-bold text-[#cbb996]">
              {messages.pve.enemiesDefeatedLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[var(--tone-warning)]">
              {pveState.enemiesDefeatedTotal}
            </div>
          </div>
          <div className="rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251e16] to-[#15110d] p-3 text-center shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/32">
            <div className="text-[11px] font-bold text-[#cbb996]">
              {messages.pve.secretsFoundLabel}
            </div>
            <div className="va-text-heading mt-0.5 tabular-nums text-[#f4c430]">
              {pveState.discoveredSecrets.length}/{EASTER_EGG_IDS.length}
            </div>
          </div>
        </div>
      )}

      {ranked.length > 0 && (
        <ul className="mt-4 divide-y divide-[#d4a44a]/20 rounded-xl border-[2.5px] border-[#181412] bg-[#131d17] px-4 shadow-[0_3.5px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/28">
          {ranked.map((player, idx) => (
            <li key={player.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-[#181412] text-[10px] font-black tabular-nums shadow-[0_1.5px_0_#0d0a08] ${
                    idx === 0
                      ? 'bg-[#f4c430] text-[#181412]'
                      : idx === 1
                        ? 'bg-[#cbd5e1] text-[#181412]'
                        : idx === 2
                          ? 'bg-[#e88342] text-[#181412]'
                          : 'bg-[#1f2e24] text-[#b4c8bb]'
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
                <span className="va-text-body truncate font-extrabold text-[#fff8e6]">
                  {player.name}
                </span>
              </div>
              <span className="va-text-sm shrink-0 tabular-nums font-extrabold text-[#ffd15c]">
                {messages.common.points(player.score)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {pveState && pveState.activeRelicIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {pveState.activeRelicIds.map((rid) => {
            const relic = getCampaignRelic(rid);
            const isLegendary = relic.rarity === 'legendary';
            return (
              <span
                key={rid}
                className={`va-stamped-tag inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                  isLegendary
                    ? 'text-[#fde68a] ring-1 ring-inset ring-[#f4c430]/55'
                    : 'text-[#f0e4cc]'
                }`}
              >
                <RelicGlyph relicId={rid} size={16} className="shrink-0" />
                <span>{pickBilingualText(relic.name, relic.nameZh, locale)}</span>
              </span>
            );
          })}
        </div>
      )}

      <AwardsGrid awards={awards} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#d4a44a]/25 pt-4">
        {onLeaveRoom ? (
          <button
            type="button"
            data-testid="outcome-leave-room"
            onClick={onLeaveRoom}
            className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2.5 font-extrabold text-[#d4c4aa] hover:text-[#ff9c9c]"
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
                  className="va-btn-brawler-slate va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 font-extrabold"
                >
                  <ArenaIcon name="arrowLeft" size={16} />
                  <span>{messages.pve.backToLobby}</span>
                </button>
              )}
              {isCampaignDefeat && canRetryChapter && onRetryChapter ? (
                <button
                  type="button"
                  onClick={onRetryChapter}
                  className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-extrabold"
                >
                  <ArenaIcon name="replay" size={16} />
                  <span>{messages.pve.retryChapter}</span>
                </button>
              ) : isHost ? (
                <button
                  type="button"
                  onClick={() => onPlayAgain('remix')}
                  className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-extrabold"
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
