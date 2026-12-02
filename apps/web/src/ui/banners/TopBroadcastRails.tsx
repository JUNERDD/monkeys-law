import type { GamePhase, PackedPveState, RoomPlayerSummary } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import { LanguageToggle } from '../LanguageToggle.js';
import {
  SHORT_LANDSCAPE_MAX_HEIGHT_PX,
  useDeviceCapabilities,
} from '../mobile/useDeviceCapabilities.js';
import {
  CameraCycleButton,
  MusicToggleButton,
  MuteToggleButton,
} from '../shared/MediaControlButtons.js';
import { CrossedSwordsEmblem, PlaqueCornerRivets } from './HeroDockArtwork.js';

export interface TopBroadcastRailsProps {
  readonly phase: GamePhase;
  readonly phaseTimeLeftSec: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly shrinkWarning: boolean;
  readonly suddenDeath?: boolean;
  readonly collapseProgress?: number;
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
  readonly touchHudActive?: boolean;
  readonly hideMatchBannerInTouchHeader?: boolean;
}

function TopBroadcastRailsInner({
  phase,
  phaseTimeLeftSec,
  round,
  totalRounds,
  shrinkWarning,
  suddenDeath = false,
  collapseProgress,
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
  touchHudActive = false,
  hideMatchBannerInTouchHeader = false,
}: TopBroadcastRailsProps): JSX.Element {
  const { messages } = useI18n();
  const { isCompactViewport, viewportHeight } = useDeviceCapabilities();
  const collapseActive =
    !isPveActive &&
    phase === 'ROUND_ACTIVE' &&
    collapseProgress !== undefined &&
    collapseProgress > 0;
  const isDangerClock = suddenDeath || shrinkWarning || collapseActive;
  const showMatchTimer = phase !== 'ROUND_ACTIVE' && phase !== 'LOBBY_WARMUP';
  const isShortViewport = viewportHeight < SHORT_LANDSCAPE_MAX_HEIGHT_PX;

  return (
    <>
      {/* Top-Left Heraldic Alive & Score Battle Crest */}
      {!touchHudActive && !isPveActive && isMatchActivePhase && sortedPlayers.length > 0 && (
        <aside
          aria-label={messages.phaseBanners.matchStandingsAria}
          data-testid="pvp-standings-crest"
          style={{
            top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
            left: 'calc(env(safe-area-inset-left, 0px) + 12px)',
          }}
          className="va-crest-plaque fixed z-30 hidden h-12 items-center gap-2 rounded-[14px] px-2.5 xl:flex"
        >
          <PlaqueCornerRivets />

          <div className="relative z-10 flex shrink-0 items-center gap-1.5 rounded-lg border-[2px] border-[#181412] bg-[#131d16] px-2 py-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]">
            <CrossedSwordsEmblem />
            <span
              className="va-cel-ink-text-sm tabular-nums text-[12px] font-black leading-none text-[#6EE7B7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {messages.phaseBanners.aliveCount(aliveCount)}
            </span>
          </div>

          <span
            aria-hidden="true"
            className="relative z-10 h-6 w-[2px] shrink-0 rounded-full bg-gradient-to-b from-transparent via-[#d4a44a]/60 to-transparent"
          />

          <div className="relative z-10 flex items-center gap-1.5">
            {sortedPlayers.map((p) => {
              const isLocal = resolvedLocalId !== null && p.id === resolvedLocalId;
              const isLeader = topScore > 0 && p.score === topScore;
              const isEliminated =
                p.lifecycle === 'ELIMINATED' || p.lifecycle === 'SPECTATOR_QUEUED';
              return (
                <div
                  key={p.id}
                  title={messages.phaseBanners.playerPointsTitle(p.name, p.score)}
                  className={`flex items-center gap-1 rounded-lg border-[1.5px] px-1.5 py-0.5 ${
                    isLocal
                      ? 'border-[#f4c430]/80 bg-[#2a210d] shadow-[0_1.5px_0_#12100e]'
                      : 'border-[#181412] bg-[#121b15]'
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
                    className="!h-[26px] !w-[26px]"
                  />
                  <span
                    className={`va-cel-ink-text-sm min-w-[14px] text-center tabular-nums text-[12px] font-black leading-none ${
                      isEliminated
                        ? 'text-[#94a3b8] line-through opacity-75'
                        : isLeader
                          ? 'text-[#F4C430]'
                          : 'text-[#FFFDF5]'
                    }`}
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Top-Right Lobby Hardware Switch Rail */}
      {isLobbyPhase && !isCompactViewport && (
        <div
          data-testid="lobby-desktop-hardware-rail"
          style={{
            top: 'calc(env(safe-area-inset-top, 0px) + 8px)',
            right: 'calc(env(safe-area-inset-right, 0px) + 8px)',
          }}
          className="fixed z-30 flex h-11 items-center gap-1.5"
        >
          {onOpenCodex && (
            <button
              type="button"
              onClick={(ev) => {
                onOpenCodex();
                ev.currentTarget.blur();
              }}
              title={messages.pve.codexShort}
              aria-label={messages.pve.codexShort}
              className="va-hardware-switch-active va-text-sm inline-flex h-10 w-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl font-extrabold 2xl:w-auto 2xl:px-3"
            >
              <ArenaIcon name="star" size={14} className="shrink-0 text-[#f4c430]" />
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

      {/* Top-Right Chunky Game-Style Match Banner with Carved Timer Shield */}
      {isMatchActivePhase &&
        !isBeltScrollHud &&
        (touchHudActive ? (
          hideMatchBannerInTouchHeader ? (
            isPveActive && onOpenCodex ? (
              <div
                data-testid="pvp-match-banner-compact"
                style={{
                  top: 'calc(env(safe-area-inset-top, 0px) + 46px)',
                  right: 'calc(env(safe-area-inset-right, 0px) + 8px)',
                }}
                className="pointer-events-none fixed z-30 flex items-center"
              >
                <button
                  type="button"
                  onClick={(ev) => {
                    onOpenCodex();
                    ev.currentTarget.blur();
                  }}
                  aria-label={messages.pve.codexShort}
                  title={messages.pve.codexShort}
                  className="va-hardware-switch-active pointer-events-auto inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[10px] font-extrabold"
                >
                  <ArenaIcon name="star" size={12} className="text-[#f4c430]" />
                  <span>{messages.pve.codexShort}</span>
                </button>
              </div>
            ) : null
          ) : (
            <div
              data-testid="pvp-match-banner-compact"
              style={{
                top: 'calc(env(safe-area-inset-top, 0px) + 46px)',
                right: 'calc(env(safe-area-inset-right, 0px) + 8px)',
              }}
              className="pointer-events-none fixed z-30 flex items-center gap-1"
            >
              <div
                className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg border-[2px] border-[#181412] px-2 text-[10.5px] font-black shadow-[0_2px_0_#12100e] ${
                  isDangerClock ? 'bg-[#451215] text-[#FFE4E6]' : 'bg-[#17251d]/95 text-[#F4D474]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <span>
                  {isPveActive && pveState
                    ? messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)
                    : messages.phaseBanners.roundShort(round, totalRounds)}
                </span>
                {showMatchTimer && (
                  <span className="tabular-nums text-[#FEF08A]">
                    {messages.common.secondsShort(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
                  </span>
                )}
              </div>
            </div>
          )
        ) : (
          <div
            data-testid="pvp-match-banner"
            style={{
              right: 'calc(env(safe-area-inset-right, 0px) + 8px)',
              paddingTop: 'env(safe-area-inset-top, 0px)',
            }}
            className={`pointer-events-none fixed z-30 flex items-center gap-1.5 ${
              isShortViewport ? 'top-[48px]' : 'top-[58px] xl:top-2'
            }`}
          >
            {isPveActive && onOpenCodex && (
              <button
                type="button"
                onClick={(ev) => {
                  onOpenCodex();
                  ev.currentTarget.blur();
                }}
                className="va-hardware-switch-active pointer-events-auto va-text-sm inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 font-extrabold"
              >
                <ArenaIcon name="star" size={14} className="text-[#f4c430]" />
                <span className="hidden lg:inline">{messages.pve.codexShort}</span>
              </button>
            )}

            <div
              className={`relative flex items-center gap-1.5 overflow-visible rounded-[14px] px-2.5 ${
                isShortViewport ? 'h-8' : 'h-11'
              } ${isDangerClock ? 'va-crest-plaque-danger' : 'va-crest-plaque'}`}
            >
              <PlaqueCornerRivets gilded={isDangerClock} />

              {/* Left Ribbon Plate: ROUND X/Y or WAVE X/Y */}
              <div className="relative z-10 flex items-center rounded-md border-[1.5px] border-[#181412] bg-[#121a15] px-2 py-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)]">
                <span
                  className={`text-[11px] font-black uppercase leading-none tracking-wide ${
                    isDangerClock ? 'text-[#FCA5A5]' : 'text-[#F4D474]'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {isPveActive && pveState
                    ? messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)
                    : messages.phaseBanners.roundShort(round, totalRounds)}
                </span>
              </div>

              {/* Center Carved Timer Shield */}
              {showMatchTimer && (
                <div
                  data-testid="pvp-timer-shield"
                  className={`relative z-20 -my-1 flex min-w-[56px] items-center justify-center rounded-[11px] px-2.5 py-1.5 ${
                    isDangerClock ? 'va-timer-shield-danger animate-pulse' : 'va-timer-shield'
                  }`}
                >
                  <span
                    className={`va-cel-ink-text tabular-nums text-[16px] font-black leading-none tracking-tight ${
                      isDangerClock ? 'text-[#FFE4E6]' : 'text-[#FEF08A]'
                    }`}
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {messages.common.secondsShort(Math.max(0, Math.ceil(phaseTimeLeftSec)))}
                  </span>
                </div>
              )}

              {/* Right Heraldic Stage Plate */}
              {activeMapName && (
                <div className="relative z-10 hidden items-center gap-1.5 pl-0.5 pr-1 lg:flex">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rotate-45 border border-[#181412] bg-[#D4A44A]"
                  />
                  <span className="max-w-[144px] truncate text-[12px] font-extrabold text-[#F5F7F0]">
                    {activeMapName}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
    </>
  );
}

export const TopBroadcastRails = memo(TopBroadcastRailsInner);
