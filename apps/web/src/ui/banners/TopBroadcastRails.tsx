import type { GamePhase, PackedPveState, RoomPlayerSummary } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import { LanguageToggle } from '../LanguageToggle.js';
import {
  CameraCycleButton,
  MusicToggleButton,
  MuteToggleButton,
} from '../shared/MediaControlButtons.js';

export interface TopBroadcastRailsProps {
  readonly phase: GamePhase;
  readonly phaseTimeLeftSec: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly shrinkWarning: boolean;
  readonly suddenDeath: boolean;
  readonly isPveActive: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly isMatchActivePhase: boolean;
  readonly isLobbyPhase: boolean;
  readonly pveState: PackedPveState | null;
  readonly activeMapName: string | null;
  readonly sortedPlayers: readonly RoomPlayerSummary[];
  readonly aliveCount: number;
  readonly topScore: number;
  readonly resolvedLocalId: string | null;
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly onOpenCodex?: () => void;
}

function TopBroadcastRailsInner({
  phase,
  phaseTimeLeftSec,
  round,
  totalRounds,
  shrinkWarning,
  suddenDeath,
  isPveActive,
  isBeltScrollHud = false,
  isMatchActivePhase,
  isLobbyPhase,
  pveState,
  activeMapName,
  sortedPlayers,
  aliveCount,
  topScore,
  resolvedLocalId,
  cameraMode,
  onChangeCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  onOpenCodex,
}: TopBroadcastRailsProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <>
      {!isPveActive && isMatchActivePhase && sortedPlayers.length > 0 && (
        <aside
          aria-label={messages.phaseBanners.matchStandingsAria}
          className="fixed left-3 top-2 z-30 hidden h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] px-3 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] xl:flex"
        >
          <span className="va-text-sm shrink-0 tabular-nums font-bold text-[var(--tone-success)]">
            {messages.phaseBanners.aliveCount(aliveCount)}
          </span>
          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-[var(--border-hairline)]" />
          <div className="flex items-center gap-1.5">
            {sortedPlayers.map((p) => {
              const isLocal = resolvedLocalId !== null && p.id === resolvedLocalId;
              const isLeader = topScore > 0 && p.score === topScore;
              const isEliminated =
                p.lifecycle === 'ELIMINATED' || p.lifecycle === 'SPECTATOR_QUEUED';
              return (
                <div
                  key={p.id}
                  title={messages.phaseBanners.playerPointsTitle(p.name, p.score)}
                  className={`flex items-center gap-1 rounded-lg px-1 py-0.5 ${
                    isLocal ? 'bg-[var(--surface-tint)]' : ''
                  }`}
                >
                  <FighterAvatar
                    color={p.color}
                    name={p.name}
                    fighterId={p.fighterId}
                    size="sm"
                    isBot={p.isBot}
                    isLeader={isLeader}
                    isLocal={isLocal}
                    eliminated={isEliminated}
                  />
                  <span
                    className={`va-text-sm tabular-nums font-bold ${
                      isEliminated
                        ? 'text-[var(--ink-muted)] line-through'
                        : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {isLobbyPhase && (
        <div className="fixed right-2 top-2 z-30 hidden h-11 items-center gap-1 md:flex 2xl:right-3 2xl:gap-1.5">
          {onOpenCodex && (
            <button
              type="button"
              onClick={(ev) => {
                onOpenCodex();
                ev.currentTarget.blur();
              }}
              title={messages.pve.codexShort}
              aria-label={messages.pve.codexShort}
              className="va-text-sm inline-flex h-11 w-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#f4c430]/55 bg-[#2a210c]/90 font-bold text-[#f4c430] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 hover:bg-[#3a2d10] 2xl:w-auto 2xl:px-3"
            >
              <ArenaIcon name="star" size={14} />
              <span className="hidden 2xl:inline">{messages.pve.codexShort}</span>
            </button>
          )}
          <LanguageToggle variant="pill" size="md" className="px-2! 2xl:px-3!" />
          <CameraCycleButton
            cameraMode={cameraMode}
            onCycle={(next) => onChangeCameraMode?.(next)}
            variant="rail"
          />
          <MusicToggleButton
            muted={muted}
            musicMuted={musicMuted}
            onToggleMusic={onToggleMusic}
            variant="rail"
          />
          <MuteToggleButton muted={muted} onToggleMute={onToggleMute} variant="rail" />
        </div>
      )}

      {isMatchActivePhase && !isBeltScrollHud && (
        <div className="pointer-events-none fixed right-2 top-[58px] z-30 flex h-10 items-center gap-1.5 xl:right-3 xl:top-2 xl:h-11">
          {isPveActive && onOpenCodex && (
            <button
              type="button"
              onClick={(ev) => {
                onOpenCodex();
                ev.currentTarget.blur();
              }}
              className="pointer-events-auto va-text-sm inline-flex h-full cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4c430]/55 bg-[#2a210c]/90 px-2.5 font-bold text-[#f4c430] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] hover:bg-[#3a2d10]"
            >
              <ArenaIcon name="star" size={14} />
              <span className="hidden lg:inline">{messages.pve.codexShort}</span>
            </button>
          )}
          <div
            className={`va-text-sm flex h-full items-center gap-2 rounded-xl border px-3 font-bold tabular-nums shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] ${
              suddenDeath || shrinkWarning
                ? 'border-[var(--tone-danger)]/85 bg-[var(--surface-danger-bg)] text-[var(--tone-danger)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-panel-glass)] text-[var(--ink-primary)]'
            }`}
          >
            <span
              className={
                suddenDeath || shrinkWarning
                  ? 'text-[var(--tone-danger)]/90'
                  : isPveActive && phase === 'ROUND_ACTIVE'
                    ? 'text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)]'
              }
            >
              {isPveActive && pveState
                ? messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)
                : messages.phaseBanners.roundShort(round, totalRounds)}
            </span>
            {!(isPveActive && phase === 'ROUND_ACTIVE') && (
              <>
                <span aria-hidden="true" className="text-[var(--border-strong)]">
                  ·
                </span>
                <span>
                  {messages.common.secondsShort(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
                </span>
              </>
            )}
            {activeMapName && (
              <>
                <span aria-hidden="true" className="hidden text-[var(--border-strong)] lg:inline">
                  ·
                </span>
                <span className="hidden text-[var(--ink-muted)] lg:inline">{activeMapName}</span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export const TopBroadcastRails = memo(TopBroadcastRailsInner);
