import { FIGHTER_BY_ID, MAX_PLAYERS } from '@monkeys-law/shared';
import type { FighterId, RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import type { LobbyActiveDrawer } from '../LobbyOverlay.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { LobbyP2pStatusBadge } from './LobbyP2pStatusBadge.js';

export interface LobbyMobileBarsProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly isLocalSpectator?: boolean;
  readonly isLocalSolo?: boolean;
  readonly isPve?: boolean;
  readonly canStart: boolean;
  readonly copied: boolean;
  readonly setupOpen: boolean;
  readonly fighterOpen?: boolean;
  readonly activeFighterId: FighterId;
  readonly startButtonLabel: string;
  readonly onCopyInvite: () => void;
  readonly onToggleDrawer: (target: Exclude<LobbyActiveDrawer, 'none'>) => void;
  readonly onOpenWorldMap?: (() => void) | undefined;
  readonly onLeaveRoom: () => void;
  readonly onStartMatch: () => void;
}

export function LobbyMobileBars({
  roomState,
  isHost,
  isLocalSpectator = false,
  isLocalSolo = false,
  isPve = false,
  canStart,
  copied,
  setupOpen,
  fighterOpen = false,
  activeFighterId,
  startButtonLabel,
  onCopyInvite,
  onToggleDrawer,
  onOpenWorldMap,
  onLeaveRoom,
  onStartMatch,
}: LobbyMobileBarsProps): JSX.Element | null {
  const { messages } = useI18n();
  const { isCompactViewport } = useDeviceCapabilities();

  if (!isCompactViewport) {
    return null;
  }

  const activeFighterDef = FIGHTER_BY_ID[activeFighterId];
  const activeFighterText = messages.fighters[activeFighterId];
  const openFightersLabel = messages.mobile.lobbyOpenFighters;
  const openSetupLabel = messages.mobile.lobbyOpenSetup;

  return (
    <>
      <div
        data-testid="lobby-mobile-top-bar"
        style={{
          top: 'calc(env(safe-area-inset-top, 0px) + 44px)',
          left: 'calc(env(safe-area-inset-left, 0px) + 8px)',
          right: 'calc(env(safe-area-inset-right, 0px) + 8px)',
        }}
        className="va-lobby-stage-banner pointer-events-auto fixed z-30 flex min-h-[48px] items-center justify-between gap-1.5 rounded-xl px-2 py-1"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="va-cel-ink-text-sm tabular-nums text-[14px] font-black tracking-wide text-[#F4D474]">
            {isLocalSolo ? messages.startScreen.networkModeLocalSoloTitle : roomState.roomCode}
          </span>
          {!isLocalSolo && (
            <button
              type="button"
              data-testid="lobby-mobile-copy-btn"
              onClick={(ev) => {
                ev.currentTarget.blur();
                onCopyInvite();
              }}
              aria-label={messages.lobby.copyInviteAria}
              className="va-hardware-switch va-text-sm inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 font-bold"
            >
              <ArenaIcon name={copied ? 'check' : 'copy'} size={14} />
              <span className="hidden sm:inline">
                {copied ? messages.common.copied : messages.common.copy}
              </span>
            </button>
          )}
          <LobbyP2pStatusBadge
            roomCode={roomState.roomCode}
            isHost={isHost}
            isLocalSolo={isLocalSolo}
            compact
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isPve && onOpenWorldMap && (
            <button
              type="button"
              data-testid="lobby-mobile-worldmap-btn"
              onClick={(ev) => {
                ev.currentTarget.blur();
                onOpenWorldMap();
              }}
              aria-label={messages.pve.worldMapTitle}
              title={messages.pve.worldMapTitle}
              className="va-hardware-switch inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg px-2.5 text-[12px] font-bold text-[#F4D474]"
            >
              <ArenaIcon name="map" size={15} className="shrink-0 text-[#F4C430]" />
            </button>
          )}
          {!isLocalSpectator && (
            <button
              type="button"
              data-testid="lobby-mobile-fighter-btn"
              aria-expanded={fighterOpen}
              aria-label={openFightersLabel}
              title={openFightersLabel}
              onClick={(ev) => {
                ev.currentTarget.blur();
                onToggleDrawer('fighter');
              }}
              className={`inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12px] font-bold ${
                fighterOpen ? 'va-hardware-switch-active' : 'va-hardware-switch'
              }`}
            >
              <FighterAvatar
                color={activeFighterDef.color}
                name={activeFighterText.name}
                fighterId={activeFighterId}
                size="sm"
                className="!h-6 !w-6"
              />
              <span className="hidden max-w-[84px] truncate sm:inline">
                {activeFighterText.name}
              </span>
            </button>
          )}
          <button
            type="button"
            data-testid="lobby-mobile-setup-btn"
            aria-expanded={setupOpen}
            aria-label={openSetupLabel}
            title={openSetupLabel}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onToggleDrawer('setup');
            }}
            className={`va-text-sm inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 font-bold tabular-nums ${
              setupOpen ? 'va-hardware-switch-active' : 'va-hardware-switch'
            }`}
          >
            <ArenaIcon name={setupOpen ? 'close' : 'sliders'} size={14} className="shrink-0" />
            <span>
              {setupOpen
                ? messages.common.close
                : messages.lobby.setupMobileCount(roomState.players.length, MAX_PLAYERS)}
            </span>
          </button>
          <button
            type="button"
            data-testid="lobby-mobile-leave-btn"
            onClick={(ev) => {
              ev.currentTarget.blur();
              onLeaveRoom();
            }}
            aria-label={messages.lobby.leaveRoom}
            title={messages.lobby.leaveRoom}
            className="va-hardware-switch inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--tone-danger)]"
          >
            <ArenaIcon name="leave" size={15} />
          </button>
        </div>
      </div>

      <div
        data-testid="lobby-mobile-bottom-bar"
        style={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          left: 'calc(env(safe-area-inset-left, 0px) + 68px)',
          right: 'calc(env(safe-area-inset-right, 0px) + 12px)',
        }}
        className="pointer-events-auto fixed z-30 flex min-h-12 items-center"
      >
        {isHost ? (
          <button
            type="button"
            data-game-initial
            data-testid="lobby-mobile-start-btn"
            disabled={!canStart}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onStartMatch();
            }}
            className="va-btn-start-brawl va-text-body inline-flex min-h-11 h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon name="play" size={17} className="text-[#FEF08A]" />
            <span className="va-cel-ink-text-sm">
              {canStart ? startButtonLabel : messages.lobby.needPlayersOrBots}
            </span>
          </button>
        ) : (
          <div className="va-crest-plaque va-text-sm flex min-h-11 h-12 w-full items-center justify-center rounded-xl px-3 font-bold text-[var(--ink-muted)]">
            {messages.lobby.waitingForHostStart}
          </div>
        )}
      </div>
    </>
  );
}
