import { redactSecrets } from '@monkeys-law/compiler';
import {
  ClientMessageSchema,
  decodeBinaryClientFrame,
  encodeBinaryPong,
  isFastValidClientVisibilityMessage,
  isFastValidInputMessage,
  type ClientMessage,
  type ServerErrorCode,
  type ServerMessage,
} from '@monkeys-law/shared';
import type { RawData, WebSocket } from 'ws';
import type { RoomInstance } from '../../rooms/roomInstance.js';
import type { HttpWsServerDeps } from '../wsHandler.js';

export const WS_MAX_PAYLOAD_BYTES = 16 * 1024;

// Per-socket WS frame throttle (supports 30Hz INPUT heartbeat + immediate event-driven flushes while defeating floods)
const WS_FRAME_BURST = 120;
const WS_FRAME_REFILL_PER_SEC = 150;
const WS_RATE_ERROR_COOLDOWN_MS = 250;
const WS_SEVERE_FLOOD_VIOLATIONS = 50;
const WS_CLOSE_FORCE_TERMINATE_MS = 2_000;

export interface AttachWsConnectionHooks {
  readonly onActivity?: () => void;
}

function sendWsMessage(socket: WebSocket, msg: ServerMessage): void {
  if (socket.readyState !== 1) return;
  try {
    socket.send(JSON.stringify(msg));
  } catch {
    // Ignore closed socket send errors
  }
}

function sendWsError(socket: WebSocket, code: ServerErrorCode, message: string): void {
  sendWsMessage(socket, { type: 'ERROR', code, message });
}

function sendWsBinary(socket: WebSocket, bytes: Uint8Array): void {
  if (socket.readyState !== 1) return;
  try {
    socket.send(bytes);
  } catch {
    // Ignore closed socket send errors
  }
}

function rawDataToUint8Array(data: RawData): Uint8Array | null {
  if (Buffer.isBuffer(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) {
    const b = Buffer.concat(data);
    return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  }
  const raw: unknown = data;
  return ArrayBuffer.isView(raw)
    ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
    : null;
}

function decodeWsPayload(data: RawData): string {
  if (typeof data === 'string') {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString('utf8');
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  return Buffer.from(data).toString('utf8');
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
        // Wait for the in-flight JOIN_ROOM to settle; if it fails, `finally` closes the socket.
        return;
      }
      closeWithTerminateFallback(1008, 'join_timeout');
    }, deps.config.wsUnjoinedTimeoutMs);
    unjoinedTimer.unref();
  }

  // Per-socket token bucket WS frame throttle (90 frames/s, burst 120)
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

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(decodeWsPayload(data)) as unknown;
    } catch {
      sendWsError(ws, 'INVALID_MESSAGE', 'Malformed JSON payload.');
      return;
    }

    let msg: ClientMessage;
    if (isFastValidInputMessage(parsedJson) || isFastValidClientVisibilityMessage(parsedJson)) {
      msg = parsedJson;
    } else {
      const parsedMsg = ClientMessageSchema.safeParse(parsedJson);
      if (!parsedMsg.success) {
        sendWsError(ws, 'INVALID_MESSAGE', 'Client message failed protocol validation.');
        return;
      }
      msg = parsedMsg.data;
    }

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
          let targetRoom: RoomInstance | undefined;
          if (msg.roomCode) {
            targetRoom = deps.roomManager.getRoomByCode(msg.roomCode);
            if (!targetRoom) {
              sendWsMessage(ws, {
                type: 'ERROR',
                code: 'ROOM_NOT_FOUND',
                message: `Room "${msg.roomCode.toUpperCase()}" was not found.`,
              });
              return;
            }
          } else {
            const created = await deps.roomManager.createRoom({
              ...(msg.deckId ? { deckId: msg.deckId } : {}),
              clientIp,
            });
            if (!created.ok) {
              sendWsMessage(ws, {
                type: 'ERROR',
                code:
                  created.code === 'DECK_NOT_FOUND'
                    ? 'DECK_NOT_FOUND'
                    : created.code === 'ROOM_LIMIT_REACHED'
                      ? 'ROOM_LIMIT_REACHED'
                      : created.code === 'RATE_LIMITED'
                        ? 'RATE_LIMITED'
                        : 'INVALID_MESSAGE',
                message: created.message,
              });
              return;
            }
            targetRoom = created.room;
          }

          if (ws.readyState !== 1) {
            return;
          }

          const joined = targetRoom.handleJoin(ws, {
            playerName: msg.playerName,
            ...(msg.reconnectToken ? { reconnectToken: msg.reconnectToken } : {}),
            ...(msg.fighterId ? { fighterId: msg.fighterId } : {}),
            ...(msg.wireEncoding ? { wireEncoding: msg.wireEncoding } : {}),
            clientIp,
          });
          if (joined.ok) {
            activeRoom = targetRoom;
            unjoinedTimedOut = false;
            clearUnjoinedTimer();
          }
        } catch (err: unknown) {
          const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
          deps.logger?.(`[ws] join error: ${cleanMsg}`);
          sendWsMessage(ws, {
            type: 'ERROR',
            code: 'INTERNAL_ERROR',
            message: 'Failed to join room.',
          });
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
