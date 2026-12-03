import { GameTransport } from './GameTransport.js';
import type {
  GameTransportCallbacks,
  GameTransportOptions,
  GameTransportP2pPathMode,
} from './GameTransport.js';

export interface ArenaTransportLifecycleHooks {
  readonly onP2pPathModeChange?: (mode: GameTransportP2pPathMode) => void;
  readonly onSessionDisconnected?: () => void;
}

export function createArenaTransport(options?: GameTransportOptions): GameTransport {
  return new GameTransport({}, options);
}

export function attachArenaTransportCallbacks(
  transport: GameTransport,
  baseCallbacks: GameTransportCallbacks,
  hooks: ArenaTransportLifecycleHooks = {},
): void {
  transport.setCallbacks({
    ...baseCallbacks,
    onP2pPathModeChange: (mode) => {
      hooks.onP2pPathModeChange?.(mode);
      baseCallbacks.onP2pPathModeChange?.(mode);
    },
    onConnectionState: (state) => {
      if (state === 'disconnected') {
        hooks.onSessionDisconnected?.();
      }
      baseCallbacks.onConnectionState?.(state);
    },
    onTerminalDisconnect: (info) => {
      hooks.onSessionDisconnected?.();
      baseCallbacks.onTerminalDisconnect?.(info);
    },
  });
}
