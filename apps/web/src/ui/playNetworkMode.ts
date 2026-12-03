import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';
import { isDesktopHostAvailable } from '../transport/webrtc/desktopHostBridge.js';

export const PLAY_NETWORK_MODES = ['online', 'p2p_host', 'local_solo'] as const;
export type PlayNetworkMode = (typeof PLAY_NETWORK_MODES)[number];
export const DEFAULT_PLAY_NETWORK_MODE: PlayNetworkMode = 'local_solo';
export const PLAY_NETWORK_MODE_STORAGE_KEY = 'monkeys-law:play-network-mode:v1';

export interface PlayNetworkModeOptions {
  readonly desktopHostAvailable?: boolean;
}

export function normalizePlayNetworkMode(
  raw: string | null | undefined,
  options?: PlayNetworkModeOptions,
): PlayNetworkMode | null {
  if (raw === 'online' || raw === 'local_solo') {
    return raw;
  }
  if (raw === 'p2p_host') {
    const canHost = options?.desktopHostAvailable ?? isDesktopHostAvailable();
    return canHost ? 'p2p_host' : 'online';
  }
  return null;
}

export function readStoredPlayNetworkMode(
  storage?: StorageLike | null,
  options?: PlayNetworkModeOptions,
): PlayNetworkMode {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return DEFAULT_PLAY_NETWORK_MODE;
  }
  try {
    return (
      normalizePlayNetworkMode(target.getItem(PLAY_NETWORK_MODE_STORAGE_KEY), options) ??
      DEFAULT_PLAY_NETWORK_MODE
    );
  } catch {
    return DEFAULT_PLAY_NETWORK_MODE;
  }
}

export function writeStoredPlayNetworkMode(
  mode: PlayNetworkMode,
  storage?: StorageLike | null,
): void {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(PLAY_NETWORK_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
