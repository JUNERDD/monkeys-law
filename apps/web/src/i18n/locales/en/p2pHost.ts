import type { P2pHostMessages } from '../../types/p2pHost.js';

export const EN_P2P_HOST_MESSAGES: P2pHostMessages = {
  p2pHost: {
    modeTitle: 'Host Room',
    modeBadge: 'P2P',
    tagline:
      'Host a zero-latency room directly from your desktop — friends join with a P2P room code.',
    arenaModeDesc: 'Host locally with 0ms loopback & P2P links',
    storyModeDesc: (total) => `Shattered Crown · ${total} chapters over P2P`,
    hintTitle: 'Built-in Listen Server',
    hintBadge: '0ms Host',
    hintFallbackAndByok:
      "Curated Monkey's Paw decks work out of the box. Add a Host BYOK key in the lobby to enable custom AI wishes.",
    startingHostServer: 'Starting local host room…',
    hostBridgeUnavailable: 'Built-in P2P hosting is only available in the desktop app.',
    hostStartFailed: 'Failed to start the local P2P host room.',
    statusHostBadge: (guests) =>
      `Host Listen Server · ${guests} ${guests === 1 ? 'guest' : 'guests'}`,
    statusHostCompact: (guests) => `Host · ${guests}`,
    statusHostPathBreakdown: (direct, relay) => `${direct} direct · ${relay} relay`,
    statusGuestDirect: 'P2P Direct',
    statusGuestRelay: 'TURN Relay',
    statusGuestConnecting: 'P2P Linking',
    statusSignalingReconnecting: 'Signaling reconnecting…',
    statusSignalingExpired: 'Room code expired — recreate room for new players',
    statusBadgeAria: 'P2P connection status',
    copyRoomCodeAria: 'Copy P2P room code',
    copyRoomCode: 'Copy Code',
    roomCodeCopied: 'Code Copied',
    closeConfirmTitle: 'Guests are still connected to your hosted room. Close anyway?',
    closeConfirmDetail: (guests) =>
      `${guests} ${guests === 1 ? 'guest is' : 'guests are'} currently connected. Closing this window will end the room and disconnect everyone.`,
  },
};
