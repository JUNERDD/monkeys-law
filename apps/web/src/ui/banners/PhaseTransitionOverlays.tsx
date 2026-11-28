import type {
  GamePhase,
  PackedPveState,
  RoomPlayerSummary,
  RoundSummary,
  WishSlotStatus,
} from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import { ArtImage, formatWishSlotStatus } from '../primitives.js';

export interface PhaseTransitionOverlaysProps {
  readonly phase: GamePhase;
  readonly phaseTimeLeftSec: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly isPveActive: boolean;
  readonly pveState: PackedPveState | null;
  readonly lastRoundSummary?: RoundSummary;
  readonly playerMap: ReadonlyMap<string, RoomPlayerSummary>;
  readonly resolvedLocalId: string | null;
  readonly wishSlots: readonly WishSlotStatus[];
}

function PhaseTransitionOverlaysInner({
  phase,
  phaseTimeLeftSec,
  round,
  totalRounds,
  isPveActive,
  pveState,
  lastRoundSummary,
  playerMap,
  resolvedLocalId,
  wishSlots,
}: PhaseTransitionOverlaysProps): JSX.Element {
  const { locale, messages } = useI18n();
  const countdownNum = Math.ceil(phaseTimeLeftSec);
  const isCountdownGo = countdownNum <= 0;
  const countdownText = isCountdownGo ? messages.phaseBanners.countdownGo : String(countdownNum);

  const winnerHeadline =
    lastRoundSummary && lastRoundSummary.winnerIds.length === 1
      ? messages.phaseBanners.winsRound(
          playerMap.get(lastRoundSummary.winnerIds[0] ?? '')?.name ??
            messages.phaseBanners.survivorFallback,
        )
      : lastRoundSummary && lastRoundSummary.winnerIds.length > 1
        ? messages.phaseBanners.sharedSurvival
        : messages.phaseBanners.doubleWipeout;

  return (
    <>
      {phase === 'WAVE_CLEAR' && pveState && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center px-4 text-center">
          <div className="va-pop-in va-brawler-plaque relative overflow-hidden rounded-2xl px-8 py-5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#10B981] via-[#f4c430] to-[#10B981]"
            />
            <span
              aria-hidden="true"
              className="absolute left-2.5 top-2.5 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
            />
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
            />
            <div className="inline-flex items-center gap-2 text-[#5ee08d]">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#102d20] shadow-[0_2px_0_#12100e]">
                <ArenaIcon name="check" size={16} />
              </span>
              <span className="va-text-heading va-cel-ink-text font-extrabold">
                {messages.pve.waveClearTitle(Math.max(1, pveState.waveIndex), pveState.totalWaves)}
              </span>
            </div>
            <p className="va-text-body mt-1.5 font-semibold text-[#d1fae5]">
              {messages.pve.waveClearSubtitle}
            </p>
            <p className="va-text-sm mt-2 inline-flex items-center rounded-[6px] border-[1.5px] border-[#181412] bg-[#241b0c] px-2.5 py-0.5 tabular-nums font-extrabold text-[#f4c430] shadow-[0_2px_0_#12100e]">
              {messages.pve.nextWaveIn(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
            </p>
          </div>
        </div>
      )}

      {phase === 'ROUND_INTRO' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center px-4 text-center">
          <div className="va-text-heading va-cel-ink-text text-[#f5f7f0]">
            {isPveActive && pveState
              ? `${pickBilingualText(pveState.chapterTitle, pveState.chapterTitleZh, locale)} · ${messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)}`
              : messages.phaseBanners.roundOf(round, totalRounds)}
          </div>
          <div
            key={countdownText}
            className={`va-countdown-pulse va-text-countdown mt-1 tabular-nums [text-shadow:0_5px_0_#09120c,0_12px_28px_rgba(9,18,12,0.75)] ${
              isCountdownGo ? 'text-[#ffd15c]' : 'text-[#ffffff]'
            }`}
          >
            {countdownText}
          </div>
          <div className="va-realm-scroll-banner va-text-body mt-2.5 rounded-lg px-4 py-1 font-extrabold text-[#fffdf5]">
            {isPveActive && pveState?.objective
              ? pickBilingualText(pveState.objective.label, pveState.objective.labelZh, locale)
              : messages.phaseBanners.roundIntroHint}
          </div>
        </div>
      )}

      {phase === 'ROUND_END' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="va-pop-in va-brawler-plaque relative w-full max-w-md overflow-hidden rounded-2xl">
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-[#8b5e1a] via-[#f4c430] to-[#8b5e1a]"
            />
            <div className="va-cel-modal-header relative border-b-2 border-[#181412] px-6 py-4 text-center">
              <span
                aria-hidden="true"
                className="absolute left-3 top-3 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
              />
              <span
                aria-hidden="true"
                className="absolute right-3 top-3 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
              />
              <h2 className="va-text-heading va-cel-ink-text text-[var(--ink-primary)]">
                {winnerHeadline}
              </h2>
              <p className="va-text-sm mt-1 tabular-nums font-bold text-[#e2d4b7]">
                {messages.phaseBanners.roundComplete(lastRoundSummary?.round ?? round)}
              </p>
            </div>

            {lastRoundSummary && (
              <ul className="space-y-1.5 px-5 py-3.5">
                {Object.entries(lastRoundSummary.scoreDeltas)
                  .filter(([, delta]) => delta !== 0)
                  .sort(([, a], [, b]) => b - a)
                  .map(([pid, delta]) => {
                    const p = playerMap.get(pid);
                    const isLocal = resolvedLocalId !== null && pid === resolvedLocalId;
                    return (
                      <li
                        key={pid}
                        className={`flex items-center justify-between gap-3 rounded-xl border-2 border-[#181412] px-3 py-2 shadow-[0_2px_0_#12100e] ${
                          isLocal
                            ? 'bg-[#243429] ring-1 ring-inset ring-[#f4c430]/55'
                            : 'bg-[#121a15]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FighterAvatar
                            color={p?.color ?? '#f4c430'}
                            name={p?.name ?? pid}
                            {...(p?.fighterId ? { fighterId: p.fighterId } : {})}
                            size="sm"
                            isBot={p?.isBot ?? false}
                            isLocal={isLocal}
                          />
                          <span className="va-text-body truncate font-bold text-[var(--ink-primary)]">
                            {p?.name ?? pid}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2.5 tabular-nums">
                          <span className="va-text-body font-extrabold text-[var(--tone-success)]">
                            +{delta}
                          </span>
                          {p && (
                            <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#1c1610] px-2 py-0.5 text-[11px] font-extrabold text-[#f4c430]">
                              {messages.common.points(p.score)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </div>
      )}

      {phase === 'COMPILING' && (
        <div className="pointer-events-none fixed inset-0 z-35 flex items-center justify-center p-4">
          <div className="va-pop-in va-brawler-plaque relative w-full max-w-md overflow-hidden rounded-2xl text-center">
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-[#8b5e1a] via-[#f4c430] to-[#8b5e1a]"
            />
            <div className="relative p-6">
              <span
                aria-hidden="true"
                className="absolute left-3 top-3 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
              />
              <span
                aria-hidden="true"
                className="absolute right-3 top-3 h-1.5 w-1.5 rounded-full border border-[#181412] bg-[#d4a44a]"
              />
              <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="va-orbit-spin pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-[#f4c430]/80"
                />
                <ArtImage
                  src="/art/referee-forge-medallion.webp"
                  alt={messages.phaseBanners.forgeMedallionAlt}
                  aspectClassName="h-20 w-20 aspect-square rounded-full"
                  className="border-[2.5px] border-[#181412] bg-[var(--surface-elevated)] shadow-[0_3px_0_#12100e] ring-2 ring-[#d4a44a]/65"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-[var(--surface-elevated)] text-[var(--tone-warning)]">
                      <ArenaIcon name="paw" size={30} />
                    </div>
                  }
                />
              </div>

              <h2 className="va-text-heading va-cel-ink-text mt-4 text-[var(--ink-primary)]">
                {messages.phaseBanners.forgingHeading}
              </h2>
              <p className="va-text-sm mt-1 tabular-nums font-bold text-[#e2d4b7]">
                {messages.phaseBanners.forgingSubtitle(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
              </p>

              {wishSlots.length > 0 && (
                <ul className="mt-4 space-y-1.5 border-t-2 border-[#181412] pt-3 text-left">
                  {wishSlots.map((slot) => {
                    const statusMeta = formatWishSlotStatus(slot.status, locale);
                    return (
                      <li
                        key={slot.playerId}
                        className="va-text-sm flex items-center justify-between gap-3 rounded-lg border-2 border-[#181412] bg-[#121a15] px-3 py-1.5 shadow-[0_2px_0_#12100e]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-bold text-[var(--ink-primary)]">
                          {slot.isBot && (
                            <ArenaIcon
                              name="bot"
                              size={14}
                              className="shrink-0 text-[var(--ink-muted)]"
                            />
                          )}
                          <span className="truncate">{slot.playerName}</span>
                        </span>
                        <span className={`shrink-0 font-extrabold ${statusMeta.toneClass}`}>
                          {statusMeta.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export const PhaseTransitionOverlays = memo(PhaseTransitionOverlaysInner);
