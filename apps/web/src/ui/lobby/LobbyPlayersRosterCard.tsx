import { MAX_PLAYERS } from '@monkeys-law/shared';
import type { RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { FighterAvatar } from '../icons.js';

export interface LobbyPlayersRosterCardProps {
  readonly roomState: RoomStatePayload;
  readonly localPlayerId: string | null;
  readonly humanCount: number;
}

export function LobbyPlayersRosterCard({
  roomState,
  localPlayerId,
  humanCount,
}: LobbyPlayersRosterCardProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <section className="border-t-2 border-[#181412] pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.lobby.players}
        </h4>
        <span className="va-text-sm tabular-nums font-semibold text-[var(--ink-muted)]">
          {messages.lobby.playersCount(roomState.players.length, MAX_PLAYERS, humanCount)}
        </span>
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {roomState.players.map((p) => {
          const isLocal = p.id === localPlayerId;
          const badges: { readonly label: string; readonly toneClass: string }[] = [];
          if (p.isHost) {
            badges.push({
              label: messages.lobby.roleHost,
              toneClass: 'bg-[#2c210b] text-[#ffd15c]',
            });
          }
          if (isLocal) {
            badges.push({
              label: messages.lobby.roleYou,
              toneClass: 'bg-[#0f2c24] text-[#54d6b4]',
            });
          }
          if (p.isBot) {
            badges.push({
              label: messages.lobby.roleBot,
              toneClass: 'bg-[#1a2820] text-[var(--ink-muted)]',
            });
          }
          if (!p.connected) {
            badges.push({
              label: messages.lobby.roleOffline,
              toneClass: 'bg-[#341614] text-[#ff8c8c]',
            });
          }
          const fName = messages.fighters[p.fighterId]?.name;

          return (
            <li
              key={p.id}
              style={{ borderLeftColor: p.color }}
              className={`flex items-center justify-between gap-2.5 rounded-xl border-2 border-[#181412] border-l-4 px-3 py-2.5 shadow-[0_2.5px_0_#12100e] ${
                isLocal
                  ? 'bg-[#213328] ring-1 ring-inset ring-[#f4c430]/55'
                  : 'bg-[#121c16] ring-1 ring-inset ring-[#d4a44a]/18'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FighterAvatar
                  color={p.color}
                  name={p.name}
                  fighterId={p.fighterId}
                  size="sm"
                  isBot={p.isBot}
                  isLeader={p.isHost}
                  isLocal={isLocal}
                />
                <div className="min-w-0">
                  <div
                    className={`va-text-sm truncate ${
                      isLocal
                        ? 'font-bold text-[var(--ink-primary)]'
                        : 'font-semibold text-[var(--ink-primary)]/90'
                    }`}
                  >
                    {p.name}
                  </div>
                  {fName && (
                    <div className="truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                      {fName}
                    </div>
                  )}
                </div>
              </div>

              {badges.length > 0 && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                  {badges.map((badge) => (
                    <span
                      key={badge.label}
                      className={`rounded-[6px] border-[1.5px] border-[#181412] px-2 py-0.5 text-[10px] font-extrabold shadow-[0_1.5px_0_#12100e] ${badge.toneClass}`}
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
