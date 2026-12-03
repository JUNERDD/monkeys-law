import { isP2pRoomCode } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { useP2pUiStatus, type P2pUiStatusSnapshot } from './p2pStatusStore.js';

export interface LobbyP2pStatusBadgeProps {
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly compact?: boolean;
  readonly showBreakdown?: boolean;
  readonly statusOverride?: P2pUiStatusSnapshot;
}

export function LobbyP2pStatusBadge({
  roomCode,
  isHost,
  isLocalSolo = false,
  compact = false,
  showBreakdown = false,
  statusOverride,
}: LobbyP2pStatusBadgeProps): JSX.Element | null {
  const { messages } = useI18n();
  const liveStatus = useP2pUiStatus();
  const status = statusOverride ?? liveStatus;

  if (isLocalSolo || !isP2pRoomCode(roomCode)) {
    return null;
  }

  const p2p = messages.p2pHost;
  const isGuestPath = status.pathMode === 'direct' || status.pathMode === 'relay';
  const showAsHost = status.pathMode === 'host_local' || (isHost && !isGuestPath);

  if (showAsHost) {
    const guests = status.hostStats?.connectedGuests ?? 0;
    const directCount = status.hostStats?.directCount ?? 0;
    const relayCount = status.hostStats?.relayCount ?? 0;
    const signalingExpired = Boolean(status.hostStats?.signalingExpired);
    const signalingReconnecting =
      !signalingExpired &&
      status.hostStats !== null &&
      status.hostStats.signalingConnected === false;
    const hasBreakdown = guests > 0 && (directCount > 0 || relayCount > 0);
    const breakdownText = hasBreakdown ? p2p.statusHostPathBreakdown(directCount, relayCount) : '';
    const label = compact ? p2p.statusHostCompact(guests) : p2p.statusHostBadge(guests);
    const titleParts = [p2p.statusHostBadge(guests)];
    if (breakdownText) titleParts.push(breakdownText);
    if (signalingExpired) titleParts.push(p2p.statusSignalingExpired);
    else if (signalingReconnecting) titleParts.push(p2p.statusSignalingReconnecting);

    return (
      <span
        data-testid="lobby-p2p-status-badge"
        data-p2p-role="host"
        data-p2p-path="host_local"
        data-p2p-signaling={
          signalingExpired ? 'expired' : signalingReconnecting ? 'reconnecting' : 'connected'
        }
        aria-label={p2p.statusBadgeAria}
        title={titleParts.join(' · ')}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] border-[2px] border-[#181412] bg-[#10261c] font-extrabold text-[#bbf7d0] shadow-[0_2px_0_#12100e] ring-1 ring-inset ring-[#5ee08d]/45 ${
          compact ? 'h-8 px-2 text-[10.5px]' : 'h-9 px-2.5 text-[11px]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full border border-[#181412] ${
            signalingExpired
              ? 'bg-[#fb7185]'
              : signalingReconnecting
                ? 'bg-[#f4c430]'
                : 'bg-[#5ee08d]'
          }`}
        />
        <ArenaIcon name="server" size={12} className="shrink-0 text-[#5ee08d]" />
        {compact || showBreakdown ? (
          <span className="tabular-nums">{label}</span>
        ) : (
          <>
            <span className="tabular-nums 2xl:hidden">{p2p.statusHostCompact(guests)}</span>
            <span className="hidden tabular-nums 2xl:inline">{p2p.statusHostBadge(guests)}</span>
          </>
        )}
        {hasBreakdown && (
          <span
            data-testid="lobby-p2p-path-breakdown"
            className={`${showBreakdown ? 'inline' : 'hidden 2xl:inline'} rounded border border-[#181412] bg-[#0a1b13] px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums text-[#86efac]`}
          >
            {breakdownText}
          </span>
        )}
      </span>
    );
  }

  const isDirect = status.pathMode === 'direct';
  const isRelay = status.pathMode === 'relay';
  const pathKey = isDirect ? 'direct' : isRelay ? 'relay' : 'connecting';
  const label = isDirect
    ? p2p.statusGuestDirect
    : isRelay
      ? p2p.statusGuestRelay
      : p2p.statusGuestConnecting;

  const toneClass = isDirect
    ? 'bg-[#10261c] text-[#bbf7d0] ring-[#5ee08d]/45'
    : isRelay
      ? 'bg-[#281e0c] text-[#fde68a] ring-[#f4c430]/50'
      : 'bg-[#172124] text-[#cbd5e1] ring-[#94a3b8]/40';
  const dotClass = isDirect ? 'bg-[#5ee08d]' : isRelay ? 'bg-[#f4c430]' : 'bg-[#94a3b8]';
  const iconClass = isDirect ? 'text-[#5ee08d]' : isRelay ? 'text-[#f4c430]' : 'text-[#94a3b8]';

  return (
    <span
      data-testid="lobby-p2p-status-badge"
      data-p2p-role="guest"
      data-p2p-path={pathKey}
      aria-label={p2p.statusBadgeAria}
      title={label}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] border-[2px] border-[#181412] font-extrabold shadow-[0_2px_0_#12100e] ring-1 ring-inset ${toneClass} ${
        compact ? 'h-8 px-2 text-[10.5px]' : 'h-9 px-2.5 text-[11px]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full border border-[#181412] ${dotClass}`}
      />
      <ArenaIcon name={isRelay ? 'globe' : 'bolt'} size={12} className={`shrink-0 ${iconClass}`} />
      <span>{label}</span>
    </span>
  );
}
