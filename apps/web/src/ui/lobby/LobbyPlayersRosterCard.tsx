import { MAX_PLAYERS, isPveMatchMode } from '@monkeys-law/shared';
import type { RoomSeatSummary, RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';

export interface LobbyPlayersRosterCardProps {
  readonly roomState: RoomStatePayload;
  readonly localPlayerId: string | null;
  readonly humanCount: number;
}

interface RosterBadge {
  readonly label: string;
  readonly toneClass: string;
}

function CelBadge({ badge }: { readonly badge: RosterBadge }): JSX.Element {
  return (
    <span
      className={`rounded-[6px] border-[1.5px] border-[#181412] px-2 py-0.5 text-[10px] font-extrabold shadow-[0_1.5px_0_#12100e] ${badge.toneClass}`}
    >
      {badge.label}
    </span>
  );
}

function SeatRow({
  seat,
  isLocal,
  accentColor,
}: {
  readonly seat: RoomSeatSummary;
  readonly isLocal: boolean;
  readonly accentColor: string;
}): JSX.Element {
  const { messages } = useI18n();
  const ag = messages.agentSpectator;
  const badges: RosterBadge[] = [
    {
      label: ag.participantRoles[seat.participantRole],
      toneClass:
        seat.participantRole === 'pve_dm'
          ? 'bg-[#361529] text-[#f5a3e0]'
          : 'bg-[#122634] text-[#7dd3fc]',
    },
  ];
  if (seat.isHost) {
    badges.push({ label: messages.lobby.roleHost, toneClass: 'bg-[#2c210b] text-[#ffd15c]' });
  }
  if (isLocal) {
    badges.push({ label: messages.lobby.roleYou, toneClass: 'bg-[#0f2c24] text-[#54d6b4]' });
  }
  if (seat.isAgent) {
    badges.push({ label: ag.lobbyRoleAgent, toneClass: 'bg-[#261a3b] text-[#d8b4fe]' });
  }
  if (!seat.connected) {
    badges.push({ label: messages.lobby.roleOffline, toneClass: 'bg-[#341614] text-[#ff8c8c]' });
  }

  return (
    <li
      data-testid={`lobby-seat-${seat.participantRole}-${seat.id}`}
      style={{ borderLeftColor: accentColor }}
      className={`flex items-center justify-between gap-2.5 rounded-xl border-2 border-[#181412] border-l-4 px-3 py-2 shadow-[0_2.5px_0_#12100e] ${
        isLocal
          ? 'bg-[#213328] ring-1 ring-inset ring-[#f4c430]/55'
          : 'bg-[#121c16] ring-1 ring-inset ring-[#d4a44a]/18'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#181412] bg-[#1a2620] text-[#f4d474]">
          <ArenaIcon name={seat.participantRole === 'pve_dm' ? 'crown' : 'eye'} size={14} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="va-text-sm truncate font-bold text-[var(--ink-primary)]">
              {seat.name}
            </span>
            <span className="shrink-0 rounded border border-[#181412] bg-[#1a221d] px-1.5 py-0.2 text-[9px] font-black tabular-nums text-[#d4a44a]">
              {seat.slotLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
        {badges.map((badge) => (
          <CelBadge key={badge.label} badge={badge} />
        ))}
      </div>
    </li>
  );
}

export function LobbyPlayersRosterCard({
  roomState,
  localPlayerId,
  humanCount,
}: LobbyPlayersRosterCardProps): JSX.Element {
  const { messages } = useI18n();
  const ag = messages.agentSpectator;
  const spectators = roomState.spectators ?? [];
  const dmSeat = isPveMatchMode(roomState.config.matchMode) ? (roomState.dmSeat ?? null) : null;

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

      {roomState.players.length === 0 ? (
        <p className="va-text-sm mt-3 rounded-xl border-2 border-dashed border-[#181412] bg-[#101813]/85 px-3.5 py-3 font-semibold text-[var(--ink-muted)]">
          {ag.lobbyNoCombatantsHint}
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {roomState.players.map((p) => {
            const isLocal = p.id === localPlayerId;
            const badges: RosterBadge[] = [];
            if (p.slotLabel) {
              badges.push({
                label: p.slotLabel,
                toneClass: 'bg-[#1a221d] text-[#f4d474]',
              });
            }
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
            if (p.isAgent) {
              badges.push({
                label: ag.lobbyRoleAgent,
                toneClass: 'bg-[#261a3b] text-[#d8b4fe]',
              });
            }
            if (p.controlMode) {
              badges.push({
                label: ag.controlModeShort[p.controlMode],
                toneClass:
                  p.controlMode === 'manual_ws'
                    ? 'bg-[#361d0f] text-[#fdba74]'
                    : 'bg-[#132924] text-[#6ee7b7]',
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
                      <CelBadge key={badge.label} badge={badge} />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {dmSeat && (
        <div className="mt-4" data-testid="lobby-dm-seat-section">
          <h5 className="va-text-sm mb-2 font-bold text-[#f5a3e0]">{ag.lobbyDmSeatHeading}</h5>
          <ul className="grid grid-cols-1 gap-2">
            <SeatRow seat={dmSeat} isLocal={dmSeat.id === localPlayerId} accentColor="#d946ef" />
          </ul>
        </div>
      )}

      {spectators.length > 0 && (
        <div className="mt-4" data-testid="lobby-spectators-section">
          <h5 className="va-text-sm mb-2 font-bold text-[#7dd3fc]">
            {ag.lobbySpectatorsHeading(spectators.length)}
          </h5>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {spectators.map((seat) => (
              <SeatRow
                key={seat.id}
                seat={seat}
                isLocal={seat.id === localPlayerId}
                accentColor="#38bdf8"
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
