import { isPveMatchMode } from '@monkeys-law/shared';
import type { PackedPveState, RoomStatePayload } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { useClipboardCopy } from '../shared/timeoutRegistry.js';
import { buildLobbyInviteUrl } from '../lobby/useLobbyController.js';
import { SpectatorDmBar } from './SpectatorDmBar.js';

export interface SpectatorHudProps {
  readonly roomState: RoomStatePayload;
  readonly pveState: PackedPveState | null;
  readonly isHost: boolean;
  readonly isBeltScrollCombat?: boolean;
  readonly onOpenByok?: () => void;
}

function SpectatorHudInner({
  roomState,
  pveState,
  isHost,
  isBeltScrollCombat = false,
  onOpenByok,
}: SpectatorHudProps): JSX.Element {
  const { messages } = useI18n();
  const ag = messages.agentSpectator;
  const { copied: codeCopied, copy: copyCode } = useClipboardCopy(1600);
  const { copied: linkCopied, copy: copyLink } = useClipboardCopy(1600);

  const combatants = roomState.players.filter(
    (player) => (player.participantRole ?? 'combatant') === 'combatant',
  );
  const showDmBar =
    isPveMatchMode(roomState.config.matchMode) &&
    Boolean(pveState?.dmState?.active || roomState.dmSeat);

  return (
    <aside
      aria-label={ag.hudAria}
      data-testid="spectator-hud"
      style={{
        top: isBeltScrollCombat
          ? 'calc(env(safe-area-inset-top, 0px) + 92px)'
          : 'calc(env(safe-area-inset-top, 0px) + 52px)',
        left: 'calc(env(safe-area-inset-left, 0px) + 10px)',
      }}
      className="va-hud-contain pointer-events-none fixed z-30 flex max-w-[min(430px,calc(100vw-20px))] flex-col items-start gap-2"
    >
      {/* Warm-ink Spectating badge + room code + one-click copy controls */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border-[2.5px] border-[#181412] bg-[#12222c]/94 px-2.5 py-1.5 text-[#e0f2fe] shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#38bdf8]/40">
        <span
          data-testid="spectator-mode-badge"
          className="inline-flex items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#38bdf8] px-2 py-0.5 text-[10px] font-black tracking-wider text-[#091821]"
        >
          <ArenaIcon name="eye" size={12} />
          <span>{isHost ? ag.spectatorHostBadge : ag.spectatingBadge}</span>
        </span>

        <span className="rounded-[7px] border-[1.5px] border-[#181412] bg-[#0e1612] px-2 py-0.5 text-[11px] font-black tracking-wider tabular-nums text-[#f4d474]">
          {roomState.roomCode}
        </span>

        <button
          type="button"
          data-testid="spectator-copy-code-btn"
          onClick={(ev) => {
            void copyCode(roomState.roomCode);
            ev.currentTarget.blur();
          }}
          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#1b2b22] px-2 text-[10px] font-extrabold text-[#fef08a] shadow-[0_1.5px_0_#12100e] hover:bg-[#24392d]"
        >
          <ArenaIcon name={codeCopied ? 'check' : 'copy'} size={11} />
          <span>{codeCopied ? ag.roomCodeCopied : ag.copyRoomCode}</span>
        </button>

        <button
          type="button"
          data-testid="spectator-copy-link-btn"
          onClick={(ev) => {
            void copyLink(buildLobbyInviteUrl(roomState.roomCode, { spectate: true }));
            ev.currentTarget.blur();
          }}
          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#183446] px-2 text-[10px] font-extrabold text-[#bae6fd] shadow-[0_1.5px_0_#12100e] hover:bg-[#1f445b]"
        >
          <ArenaIcon name={linkCopied ? 'check' : 'share'} size={11} />
          <span>{linkCopied ? ag.spectatorLinkCopied : ag.copySpectatorLink}</span>
        </button>

        {isHost && onOpenByok && (
          <button
            type="button"
            data-testid="spectator-host-byok-btn"
            onClick={(ev) => {
              onOpenByok();
              ev.currentTarget.blur();
            }}
            title={ag.byokButton}
            aria-label={ag.byokButton}
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[7px] border-[1.5px] border-[#181412] bg-[#2c210b] px-2 text-[10px] font-extrabold text-[#ffd15c] shadow-[0_1.5px_0_#12100e] hover:bg-[#3d2e10]"
          >
            <ArenaIcon name="key" size={11} />
            <span>{ag.byokButton}</span>
          </button>
        )}
      </div>

      {/* Live combatant tactical stance strip */}
      <div
        aria-label={ag.combatantsStripAria}
        data-testid="spectator-combatants-strip"
        className="pointer-events-auto flex flex-wrap items-center gap-1.5"
      >
        {combatants.length === 0 ? (
          <span className="rounded-lg border-2 border-[#181412] bg-[#121c16]/92 px-2.5 py-1 text-[10.5px] font-bold text-[#a9c2b1] shadow-[0_2px_0_#12100e]">
            {ag.waitingForCombatants}
          </span>
        ) : (
          combatants.map((combatant, index) => {
            const slotText = combatant.slotLabel ?? `P${index + 1}`;
            const fighterName = messages.fighters[combatant.fighterId]?.name ?? combatant.fighterId;
            const stanceLabel = combatant.currentStance
              ? ag.tacticalStances[combatant.currentStance]
              : null;
            const controlLabel = combatant.controlMode
              ? ag.controlModeShort[combatant.controlMode]
              : combatant.isAgent
                ? ag.controlAutopilotTag
                : null;
            const isManualWs = combatant.controlMode === 'manual_ws';

            return (
              <div
                key={combatant.id}
                data-testid={`spectator-combatant-${slotText}`}
                className="flex items-center gap-1.5 rounded-lg border-2 border-[#181412] bg-[#121c16]/94 px-2 py-1 text-[10.5px] font-bold text-[#f5f7f0] shadow-[0_2px_0_#12100e]"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#181412]"
                  style={{ backgroundColor: combatant.color }}
                />
                <span className="font-black tabular-nums text-[#f4d474]">{slotText}</span>
                <span className="max-w-[82px] truncate font-semibold text-[#e2ece4]">
                  {fighterName}
                </span>
                {stanceLabel && (
                  <span className="rounded border border-[#181412] bg-[#213328] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#fef08a]">
                    {stanceLabel}
                  </span>
                )}
                {controlLabel && (
                  <span
                    className={`rounded border border-[#181412] px-1.5 py-0.5 text-[9px] font-black tracking-wide ${
                      isManualWs ? 'bg-[#3b1e0e] text-[#fdba74]' : 'bg-[#102d25] text-[#6ee7b7]'
                    }`}
                  >
                    {controlLabel}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* PvE Dungeon Master Threat & Boss Curse Bar */}
      {showDmBar && (
        <SpectatorDmBar dmState={pveState?.dmState ?? null} dmSeat={roomState.dmSeat ?? null} />
      )}
    </aside>
  );
}

export const SpectatorHud = memo(SpectatorHudInner);
