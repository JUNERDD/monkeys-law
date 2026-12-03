export interface P2pHostMessages {
  readonly p2pHost: {
    readonly modeTitle: string;
    readonly modeBadge: string;
    readonly tagline: string;
    readonly arenaModeDesc: string;
    readonly storyModeDesc: (total: number) => string;
    readonly hintTitle: string;
    readonly hintBadge: string;
    readonly hintFallbackAndByok: string;
    readonly startingHostServer: string;
    readonly hostBridgeUnavailable: string;
    readonly hostStartFailed: string;
    readonly statusHostBadge: (guests: number) => string;
    readonly statusHostCompact: (guests: number) => string;
    readonly statusHostPathBreakdown: (direct: number, relay: number) => string;
    readonly statusGuestDirect: string;
    readonly statusGuestRelay: string;
    readonly statusGuestConnecting: string;
    readonly statusSignalingReconnecting: string;
    readonly statusSignalingExpired: string;
    readonly statusBadgeAria: string;
    readonly copyRoomCodeAria: string;
    readonly copyRoomCode: string;
    readonly roomCodeCopied: string;
    readonly closeConfirmTitle: string;
    readonly closeConfirmDetail: (guests: number) => string;
  };
}
