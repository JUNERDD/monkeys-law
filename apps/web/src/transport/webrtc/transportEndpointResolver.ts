import { isP2pRoomCode, type FighterId, type ParticipantRole } from '@monkeys-law/shared';
import type { FetchLike } from '../httpJson.js';
import type {
  GameTransportOptions,
  GameTransportP2pPathMode,
  P2pPathType,
  PeerConnectionFactory,
  WebSocketFactory,
  WebSocketLike,
} from '../wsTypes.js';
import {
  createDesktopHostLocalFetch,
  createDesktopHostLocalSocket,
  getDesktopHostBridge,
  type DesktopHostBridge,
} from './desktopHostBridge.js';
import { createWebRtcGuestFetch } from './webrtcGuestFetch.js';
import { createWebRtcGuestSocket } from './webrtcGuestSocket.js';

export type { GameTransportP2pPathMode } from '../wsTypes.js';

// ---------------------------------------------------------------------------
// Dynamic Per-Connect Endpoint Resolver (Central WS vs Guest WebRTC vs Host Loopback)
// ---------------------------------------------------------------------------

export interface HostP2pConnectParams {
  readonly playerName: string;
  readonly roomCode: string;
  readonly fighterId?: FighterId;
  readonly participantRole?: ParticipantRole;
  readonly deckId?: string;
  readonly bridge?: DesktopHostBridge;
}

export interface TransportEndpointResolverConfig {
  readonly wsUrl: string;
  readonly createWebSocket: WebSocketFactory;
  readonly signalingUrls?: readonly string[] | string;
  readonly p2pFetchImpl?: FetchLike;
  readonly p2pCreateSignalingWebSocket?: WebSocketFactory;
  readonly p2pCreatePeerConnection?: PeerConnectionFactory;
  readonly onP2pPathModeChange?: (mode: GameTransportP2pPathMode) => void;
}

export interface ResolvedTransportEndpoint {
  readonly socket: WebSocketLike;
  readonly fetchOverride?: FetchLike;
  readonly apiBaseUrlOverride?: string;
  readonly getP2pPathMode: () => GameTransportP2pPathMode;
}

function toPathMode(pathType: P2pPathType): GameTransportP2pPathMode {
  if (pathType === 'direct' || pathType === 'relay') return pathType;
  return null;
}

export function buildEndpointResolverConfig(
  wsUrl: string,
  createWebSocket: WebSocketFactory,
  options: GameTransportOptions,
  onP2pPathModeChange: (mode: GameTransportP2pPathMode) => void,
): TransportEndpointResolverConfig {
  const p2pFetchImpl = options.p2pFetchImpl ?? options.fetchImpl;
  return {
    wsUrl,
    createWebSocket,
    ...(options.p2pSignalingUrls !== undefined ? { signalingUrls: options.p2pSignalingUrls } : {}),
    ...(p2pFetchImpl ? { p2pFetchImpl } : {}),
    ...(options.p2pCreateSignalingWebSocket
      ? { p2pCreateSignalingWebSocket: options.p2pCreateSignalingWebSocket }
      : {}),
    ...(options.p2pCreatePeerConnection
      ? { p2pCreatePeerConnection: options.p2pCreatePeerConnection }
      : {}),
    onP2pPathModeChange,
  };
}

export function resolveHostP2pEndpoint(
  bridge?: DesktopHostBridge,
  onPathModeChange?: (mode: GameTransportP2pPathMode) => void,
): ResolvedTransportEndpoint {
  const resolvedBridge = bridge ?? getDesktopHostBridge();
  if (!resolvedBridge) {
    throw new Error('Desktop host bridge is unavailable.');
  }
  const socket = createDesktopHostLocalSocket(resolvedBridge, 'host');
  const fetchOverride = createDesktopHostLocalFetch(resolvedBridge, 'host');
  onPathModeChange?.('host_local');
  return {
    socket,
    fetchOverride,
    apiBaseUrlOverride: '',
    getP2pPathMode: () => 'host_local',
  };
}

export function resolveConnectEndpoint(
  roomCode: string | null | undefined,
  config: TransportEndpointResolverConfig,
  hostBridge: DesktopHostBridge | null = null,
  isReconnect = false,
): ResolvedTransportEndpoint {
  if (hostBridge) {
    return resolveHostP2pEndpoint(hostBridge, config.onP2pPathModeChange);
  }
  if (isP2pRoomCode(roomCode)) {
    const guestSocket = createWebRtcGuestSocket({
      roomCode: roomCode!,
      ...(isReconnect ? { isReconnect: true } : {}),
      ...(config.signalingUrls !== undefined ? { signalingUrls: config.signalingUrls } : {}),
      ...(config.p2pFetchImpl !== undefined ? { fetchImpl: config.p2pFetchImpl } : {}),
      ...(config.p2pCreateSignalingWebSocket !== undefined
        ? { createWebSocket: config.p2pCreateSignalingWebSocket }
        : {}),
      ...(config.p2pCreatePeerConnection !== undefined
        ? { createPeerConnection: config.p2pCreatePeerConnection }
        : {}),
      onPathTypeChange: (next) => {
        config.onP2pPathModeChange?.(toPathMode(next));
      },
    });
    const fetchOverride = createWebRtcGuestFetch(guestSocket);
    return {
      socket: guestSocket,
      fetchOverride,
      apiBaseUrlOverride: '',
      getP2pPathMode: () => toPathMode(guestSocket.getPathType()),
    };
  }

  return {
    socket: config.createWebSocket(config.wsUrl),
    getP2pPathMode: () => null,
  };
}
