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
    <section className="border-t border-[var(--border-hairline)] pt-5">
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
              toneClass:
                'border-[var(--tone-warning)]/50 bg-[var(--tone-warning)]/15 text-[var(--tone-warning)]',
            });
          }
          if (isLocal) {
            badges.push({
              label: messages.lobby.roleYou,
              toneClass:
                'border-[var(--tone-info)]/50 bg-[var(--tone-info)]/15 text-[var(--tone-info)]',
            });
          }
          if (p.isBot) {
            badges.push({
              label: messages.lobby.roleBot,
              toneClass:
                'border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[var(--ink-muted)]',
            });
          }
          if (!p.connected) {
            badges.push({
              label: messages.lobby.roleOffline,
              toneClass:
                'border-[var(--tone-danger)]/50 bg-[var(--tone-danger)]/15 text-[var(--tone-danger)]',
            });
          }
          const fName = messages.fighters[p.fighterId]?.name;

          return (
            <li
              key={p.id}
              style={{ borderLeftColor: p.color }}
              className={`flex items-center justify-between gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 shadow-[0_2px_0_#09120c] ${
                isLocal
                  ? 'border-[#d4a44a]/70 bg-[var(--surface-elevated)]/85'
                  : 'border-[#5ee08d]/25 bg-[var(--surface-input)]/85'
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
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.toneClass}`}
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
