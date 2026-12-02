import { decodeBinaryClientFrame, encodeBinaryPong } from '@monkeys-law/shared';
import type { RawData, WebSocket } from 'ws';
import type { RoomInstance } from '../../rooms/roomInstance.js';
import type { HttpWsServerDeps } from '../wsHandler.js';
import {
  WS_MAX_PAYLOAD_BYTES,
  parseIncomingJsonFrame,
  rawDataToUint8Array,
  sendWsBinary,
  sendWsError,
  sendWsMessage,
} from './wsFrameCodec.js';
import { dispatchWsJoinRoom } from './wsJoinDispatcher.js';

export { WS_MAX_PAYLOAD_BYTES };

// Per-socket WS frame throttle (supports 30Hz INPUT heartbeat + immediate event-driven flushes while defeating floods)
const WS_FRAME_BURST = 120;
const WS_FRAME_REFILL_PER_SEC = 150;
const WS_RATE_ERROR_COOLDOWN_MS = 250;
const WS_SEVERE_FLOOD_VIOLATIONS = 50;
const WS_CLOSE_FORCE_TERMINATE_MS = 2_000;

export interface AttachWsConnectionHooks {
  readonly onActivity?: () => void;
}

export function attachWsConnection(
  ws: WebSocket,
  clientIp: string | null,
  deps: HttpWsServerDeps,
  hooks?: AttachWsConnectionHooks,
): void {
  let activeRoom: RoomInstance | null = null;
  let joining = false;
  let closed = false;
  let unjoinedTimedOut = false;
  let unjoinedTimer: ReturnType<typeof setTimeout> | null = null;
  let forceTerminateTimer: ReturnType<typeof setTimeout> | null = null;

  const clearUnjoinedTimer = (): void => {
    if (unjoinedTimer !== null) {
      clearTimeout(unjoinedTimer);
      unjoinedTimer = null;
    }
  };

  const clearForceTerminateTimer = (): void => {
    if (forceTerminateTimer !== null) {
      clearTimeout(forceTerminateTimer);
      forceTerminateTimer = null;
    }
  };

  const closeWithTerminateFallback = (code: number, reason: string): void => {
    if (closed) {
      return;
    }
    try {
      ws.close(code, reason);
    } catch {
      try {
        ws.terminate();
      } catch {
        // Ignore terminate errors
      }
      return;
    }
    if (forceTerminateTimer === null) {
      forceTerminateTimer = setTimeout(() => {
        forceTerminateTimer = null;
        if (!closed) {
          try {
            ws.terminate();
          } catch {
            // Ignore terminate errors
          }
        }
      }, WS_CLOSE_FORCE_TERMINATE_MS);
      forceTerminateTimer.unref();
    }
  };

  if (deps.config.wsUnjoinedTimeoutMs > 0) {
    unjoinedTimer = setTimeout(() => {
      unjoinedTimer = null;
      if (closed || activeRoom !== null) {
        return;
      }
      unjoinedTimedOut = true;
      if (joining) {
        return;
      }
      closeWithTerminateFallback(1008, 'join_timeout');
    }, deps.config.wsUnjoinedTimeoutMs);
    unjoinedTimer.unref();
  }

  let frameTokens = WS_FRAME_BURST;
  let lastRefillMs = Date.now();
  let lastRateErrorMs = 0;
  let floodViolations = 0;

  const consumeFrameToken = (): boolean => {
    const now = Date.now();
    const elapsedSec = Math.max(0, (now - lastRefillMs) / 1000);
    frameTokens = Math.min(WS_FRAME_BURST, frameTokens + elapsedSec * WS_FRAME_REFILL_PER_SEC);
    lastRefillMs = now;

    if (frameTokens >= 1) {
      frameTokens -= 1;
      if (floodViolations > 0 && elapsedSec >= 0.5) {
        floodViolations = 0;
      }
      return true;
    }

    floodViolations += 1;
    if (now - lastRateErrorMs >= WS_RATE_ERROR_COOLDOWN_MS) {
      lastRateErrorMs = now;
      sendWsError(ws, 'RATE_LIMITED', 'WebSocket frame rate limit exceeded; slow down.');
    }
    if (floodViolations >= WS_SEVERE_FLOOD_VIOLATIONS) {
      closeWithTerminateFallback(1008, 'rate_limit_exceeded');
    }
    return false;
  };

  ws.on('message', (data: RawData, isBinary: boolean) => {
    if (!consumeFrameToken()) {
      return;
    }
    hooks?.onActivity?.();

    if (isBinary) {
      const bytes = rawDataToUint8Array(data);
      const binMsg =
        bytes !== null && bytes.byteLength <= WS_MAX_PAYLOAD_BYTES
          ? decodeBinaryClientFrame(bytes)
          : null;
      if (!binMsg) {
        sendWsError(ws, 'INVALID_MESSAGE', 'Invalid binary WebSocket frame.');
        return;
      }
      if (binMsg.type === 'PING') {
        sendWsBinary(
          ws,
          encodeBinaryPong({
            type: 'PONG',
            clientTimeMs: binMsg.clientTimeMs,
            serverTimeMs: Date.now(),
          }),
        );
        return;
      }
      if (!activeRoom) {
        sendWsError(ws, 'UNAUTHORIZED', 'Must send JOIN_ROOM before sending other messages.');
        return;
      }
      activeRoom.handleClientMessage(ws, binMsg);
      return;
    }

    const parsed = parseIncomingJsonFrame(data);
    if (!parsed.ok) {
      sendWsError(ws, 'INVALID_MESSAGE', parsed.message);
      return;
    }
    const msg = parsed.msg;

    if (msg.type === 'PING' && !activeRoom) {
      sendWsMessage(ws, {
        type: 'PONG',
        clientTimeMs: msg.clientTimeMs,
        serverTimeMs: Date.now(),
      });
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      if (activeRoom || joining) {
        return;
      }
      joining = true;
      void (async () => {
        try {
          const joinedRoom = await dispatchWsJoinRoom({ ws, msg, clientIp, deps });
          if (joinedRoom) {
            activeRoom = joinedRoom;
            unjoinedTimedOut = false;
            clearUnjoinedTimer();
          }
        } finally {
          joining = false;
          if (!closed && activeRoom === null && unjoinedTimedOut) {
            closeWithTerminateFallback(1008, 'join_timeout');
          }
        }
      })();
      return;
    }

    if (!activeRoom) {
      sendWsError(ws, 'UNAUTHORIZED', 'Must send JOIN_ROOM before sending other messages.');
      return;
    }

    activeRoom.handleClientMessage(ws, msg);
  });

  ws.on('close', () => {
    closed = true;
    clearUnjoinedTimer();
    clearForceTerminateTimer();
    if (activeRoom) {
      const room = activeRoom;
      activeRoom = null;
      room.handleSocketDisconnect(ws);
    }
  });

  ws.on('error', () => {
    // `close` event handles room cleanup
  });
}
