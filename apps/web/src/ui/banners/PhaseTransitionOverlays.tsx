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
          <div className="va-pop-in rounded-3xl border-2 border-[#10B981]/80 bg-[#0a2219]/92 px-8 py-5 shadow-[var(--shadow-modal)] ring-1 ring-[#f4c430]/50">
            <div className="inline-flex items-center gap-2 text-[#34D399]">
              <ArenaIcon name="check" size={20} />
              <span className="va-text-heading font-extrabold">
                {messages.pve.waveClearTitle(Math.max(1, pveState.waveIndex), pveState.totalWaves)}
              </span>
            </div>
            <p className="va-text-body mt-1 font-semibold text-[#d1fae5]">
              {messages.pve.waveClearSubtitle}
            </p>
            <p className="va-text-sm mt-2 tabular-nums font-bold text-[#f4c430]">
              {messages.pve.nextWaveIn(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
            </p>
          </div>
        </div>
      )}

      {phase === 'ROUND_INTRO' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center px-4 text-center">
          <div className="va-text-heading text-[#f5f7f0] [text-shadow:0_3px_0_#09120c,0_0_20px_rgba(9,18,12,0.85)]">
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
          <div className="va-text-body mt-2 rounded-full bg-[#09120c]/65 px-4 py-1 font-bold text-[#f5f7f0]">
            {isPveActive && pveState?.objective
              ? pickBilingualText(pveState.objective.label, pveState.objective.labelZh, locale)
              : messages.phaseBanners.roundIntroHint}
          </div>
        </div>
      )}

      {phase === 'ROUND_END' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="va-pop-in w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]">
            <div className="border-b border-[var(--border-hairline)] px-6 py-4 text-center">
              <h2 className="va-text-heading text-[var(--ink-primary)]">{winnerHeadline}</h2>
              <p className="va-text-sm mt-1 tabular-nums text-[var(--ink-muted)]">
                {messages.phaseBanners.roundComplete(lastRoundSummary?.round ?? round)}
              </p>
            </div>

            {lastRoundSummary && (
              <ul className="divide-y divide-[var(--border-hairline)] px-6 py-2">
                {Object.entries(lastRoundSummary.scoreDeltas)
                  .filter(([, delta]) => delta !== 0)
                  .sort(([, a], [, b]) => b - a)
                  .map(([pid, delta]) => {
                    const p = playerMap.get(pid);
                    const isLocal = resolvedLocalId !== null && pid === resolvedLocalId;
                    return (
                      <li key={pid} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FighterAvatar
                            color={p?.color ?? '#f4c430'}
                            name={p?.name ?? pid}
                            {...(p?.fighterId ? { fighterId: p.fighterId } : {})}
                            size="sm"
                            isBot={p?.isBot ?? false}
                            isLocal={isLocal}
                          />
                          <span className="va-text-body truncate font-semibold text-[var(--ink-primary)]">
                            {p?.name ?? pid}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
                          <span className="va-text-body font-bold text-[var(--tone-success)]">
                            +{delta}
                          </span>
                          {p && (
                            <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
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
          <div className="va-pop-in w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] p-6 text-center shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]">
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
              <div
                aria-hidden="true"
                className="va-orbit-spin pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-[var(--accent-bright)]/70"
              />
              <ArtImage
                src="/art/referee-forge-medallion.jpg"
                alt={messages.phaseBanners.forgeMedallionAlt}
                aspectClassName="h-20 w-20 aspect-square rounded-full"
                className="border-2 border-[var(--border-strong)] bg-[var(--surface-elevated)]"
                fallback={
                  <div className="flex h-full w-full items-center justify-center bg-[var(--surface-elevated)] text-[var(--tone-warning)]">
                    <ArenaIcon name="paw" size={30} />
                  </div>
                }
              />
            </div>

            <h2 className="va-text-heading mt-4 text-[var(--ink-primary)]">
              {messages.phaseBanners.forgingHeading}
            </h2>
            <p className="va-text-sm mt-1 tabular-nums text-[var(--ink-muted)]">
              {messages.phaseBanners.forgingSubtitle(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
            </p>

            {wishSlots.length > 0 && (
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-1 text-left">
                {wishSlots.map((slot) => {
                  const statusMeta = formatWishSlotStatus(slot.status, locale);
                  return (
                    <li
                      key={slot.playerId}
                      className="va-text-sm flex items-center justify-between gap-3 py-2"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                        {slot.isBot && (
                          <ArenaIcon
                            name="bot"
                            size={14}
                            className="shrink-0 text-[var(--ink-muted)]"
                          />
                        )}
                        <span className="truncate">{slot.playerName}</span>
                      </span>
                      <span className={`shrink-0 font-bold ${statusMeta.toneClass}`}>
                        {statusMeta.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export const PhaseTransitionOverlays = memo(PhaseTransitionOverlaysInner);
