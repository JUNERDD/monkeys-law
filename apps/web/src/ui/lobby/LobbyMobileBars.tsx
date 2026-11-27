import { FIGHTER_BY_ID, MAX_PLAYERS } from '@monkeys-law/shared';
import type { FighterId, RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import type { LobbyActiveDrawer } from '../LobbyOverlay.js';

export interface LobbyMobileBarsProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly canStart: boolean;
  readonly copied: boolean;
  readonly setupOpen: boolean;
  readonly activeFighterId: FighterId;
  readonly startButtonLabel: string;
  readonly onCopyInvite: () => void;
  readonly onToggleDrawer: (target: Exclude<LobbyActiveDrawer, 'none'>) => void;
  readonly onLeaveRoom: () => void;
  readonly onStartMatch: () => void;
}

export function LobbyMobileBars({
  roomState,
  isHost,
  canStart,
  copied,
  setupOpen,
  activeFighterId,
  startButtonLabel,
  onCopyInvite,
  onToggleDrawer,
  onLeaveRoom,
  onStartMatch,
}: LobbyMobileBarsProps): JSX.Element {
  const { messages } = useI18n();
  const activeFighterDef = FIGHTER_BY_ID[activeFighterId];
  const activeFighterText = messages.fighters[activeFighterId];

  return (
    <>
      <div className="va-lobby-stage-banner pointer-events-auto fixed inset-x-2 top-[58px] z-30 flex h-11 items-center justify-between gap-2 rounded-xl px-2.5 md:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="va-cel-ink-text-sm tabular-nums text-[15px] font-black tracking-wide text-[#F4D474]">
            {roomState.roomCode}
          </span>
          <button
            type="button"
            onClick={(ev) => {
              ev.currentTarget.blur();
              onCopyInvite();
            }}
            aria-label={messages.lobby.copyInviteAria}
            className="va-hardware-switch va-text-sm inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-2 font-bold"
          >
            <ArenaIcon name={copied ? 'check' : 'copy'} size={13} />
            <span>{copied ? messages.common.copied : messages.common.copy}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleDrawer('fighter')}
            className="va-hardware-switch inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-bold"
          >
            <FighterAvatar
              color={activeFighterDef.color}
              name={activeFighterText.name}
              fighterId={activeFighterId}
              size="sm"
              className="!h-5 !w-5"
            />
            <span>{activeFighterText.name}</span>
          </button>
          <button
            type="button"
            aria-expanded={setupOpen}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onToggleDrawer('setup');
            }}
            className="va-hardware-switch va-text-sm inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-2 font-bold tabular-nums"
          >
            <ArenaIcon name={setupOpen ? 'close' : 'users'} size={13} />
            <span>
              {setupOpen
                ? messages.common.close
                : messages.lobby.setupMobileCount(roomState.players.length, MAX_PLAYERS)}
            </span>
          </button>
          <button
            type="button"
            onClick={(ev) => {
              ev.currentTarget.blur();
              onLeaveRoom();
            }}
            aria-label={messages.lobby.leaveRoom}
            className="va-hardware-switch inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--tone-danger)]"
          >
            <ArenaIcon name="leave" size={14} />
          </button>
        </div>
      </div>

      <div className="pointer-events-auto fixed left-16 right-3 bottom-3 z-30 flex h-12 items-center md:hidden">
        {isHost ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onStartMatch();
            }}
            className="va-btn-start-brawl va-text-body inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon name="play" size={17} className="text-[#FEF08A]" />
            <span className="va-cel-ink-text-sm">
              {canStart ? startButtonLabel : messages.lobby.needPlayersOrBots}
            </span>
          </button>
        ) : (
          <div className="va-crest-plaque va-text-sm flex h-12 w-full items-center justify-center rounded-xl px-3 font-bold text-[var(--ink-muted)]">
            {messages.lobby.waitingForHostStart}
          </div>
        )}
      </div>
    </>
  );
}
