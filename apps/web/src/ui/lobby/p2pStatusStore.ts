import { useSyncExternalStore } from 'react';
import type { GameTransportP2pPathMode } from '../../transport/GameTransport.js';
import type { HostP2pBridgeStats } from '../../transport/webrtc/index.js';

export type P2pHostUiStats = HostP2pBridgeStats & {
  readonly signalingExpired?: boolean;
};

export interface P2pUiStatusSnapshot {
  readonly pathMode: GameTransportP2pPathMode;
  readonly hostStats: P2pHostUiStats | null;
  readonly hostedRoomCode: string | null;
}

const INITIAL_SNAPSHOT: P2pUiStatusSnapshot = {
  pathMode: null,
  hostStats: null,
  hostedRoomCode: null,
};

let currentSnapshot: P2pUiStatusSnapshot = INITIAL_SNAPSHOT;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function sameHostStats(a: P2pHostUiStats | null, b: P2pHostUiStats | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.connectedGuests === b.connectedGuests &&
    a.directCount === b.directCount &&
    a.relayCount === b.relayCount &&
    a.signalingConnected === b.signalingConnected &&
    Boolean(a.signalingExpired) === Boolean(b.signalingExpired)
  );
}

export function getP2pUiStatusSnapshot(): P2pUiStatusSnapshot {
  return currentSnapshot;
}

export function subscribeP2pUiStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setP2pPathMode(pathMode: GameTransportP2pPathMode): void {
  if (currentSnapshot.pathMode === pathMode) return;
  currentSnapshot = {
    ...currentSnapshot,
    pathMode,
  };
  emit();
}

export function setP2pHostStats(
  hostStats: P2pHostUiStats | null,
  hostedRoomCode: string | null = hostStats ? currentSnapshot.hostedRoomCode : null,
): void {
  if (
    sameHostStats(currentSnapshot.hostStats, hostStats) &&
    currentSnapshot.hostedRoomCode === hostedRoomCode
  ) {
    return;
  }
  currentSnapshot = {
    ...currentSnapshot,
    hostStats,
    hostedRoomCode,
  };
  emit();
}

export function resetP2pUiStatus(): void {
  if (currentSnapshot === INITIAL_SNAPSHOT) return;
  currentSnapshot = INITIAL_SNAPSHOT;
  emit();
}

export function useP2pUiStatus(): P2pUiStatusSnapshot {
  return useSyncExternalStore(subscribeP2pUiStatus, getP2pUiStatusSnapshot, getP2pUiStatusSnapshot);
}
