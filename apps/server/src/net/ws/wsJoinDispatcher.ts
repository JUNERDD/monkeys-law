import { redactSecrets } from '@monkeys-law/compiler';
import type { JoinRoomMessage } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { RoomInstance } from '../../rooms/roomInstance.js';
import type { HttpWsServerDeps } from '../wsHandler.js';
import { sendWsMessage } from './wsFrameCodec.js';

export interface WsJoinDispatchParams {
  readonly ws: WebSocket;
  readonly msg: JoinRoomMessage;
  readonly clientIp: string | null;
  readonly deps: HttpWsServerDeps;
}

export async function dispatchWsJoinRoom(
  params: WsJoinDispatchParams,
): Promise<RoomInstance | null> {
  const { ws, msg, clientIp, deps } = params;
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
        return null;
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
        return null;
      }
      targetRoom = created.room;
    }

    if (ws.readyState !== 1) {
      return null;
    }

    const joined = targetRoom.handleJoin(ws, {
      playerName: msg.playerName,
      ...(msg.reconnectToken ? { reconnectToken: msg.reconnectToken } : {}),
      ...(msg.fighterId ? { fighterId: msg.fighterId } : {}),
      ...(msg.wireEncoding ? { wireEncoding: msg.wireEncoding } : {}),
      ...(msg.participantRole ? { participantRole: msg.participantRole } : {}),
      clientIp,
    });
    return joined.ok ? targetRoom : null;
  } catch (err: unknown) {
    const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
    deps.logger?.(`[ws] join error: ${cleanMsg}`);
    sendWsMessage(ws, {
      type: 'ERROR',
      code: 'INTERNAL_ERROR',
      message: 'Failed to join room.',
    });
    return null;
  }
}
