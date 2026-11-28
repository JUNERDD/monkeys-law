import type { CommitSketchMessage, ServerErrorCode } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';
import {
  SKETCH_COMMIT_COOLDOWN_MS,
  SKETCH_ERROR_COOLDOWN_MS,
  type RoomClientRecord,
} from './types.js';

function sendThrottledSketchError(
  ctx: MessageRouterContext,
  socket: WebSocket,
  client: RoomClientRecord,
  now: number,
  code: ServerErrorCode,
  message: string,
): void {
  if (now - (client.lastSketchErrorMs ?? 0) < SKETCH_ERROR_COOLDOWN_MS) {
    return;
  }
  client.lastSketchErrorMs = now;
  ctx.clients.sendError(socket, code, message);
}

/**
 * Rate-limited handler for `COMMIT_SKETCH` C2S messages in `sketch_brawl` rooms.
 */
export function routeCommitSketchMessage(
  ctx: MessageRouterContext,
  socket: WebSocket,
  playerId: string,
  msg: CommitSketchMessage,
): void {
  const client = ctx.clients.getClient(playerId);
  const now = Date.now();
  if (!client) {
    ctx.clients.sendError(socket, 'RATE_LIMITED', 'Sketching too quickly; wait a moment.');
    return;
  }
  if (now - (client.lastSketchCommitMs ?? 0) < SKETCH_COMMIT_COOLDOWN_MS) {
    sendThrottledSketchError(
      ctx,
      socket,
      client,
      now,
      'RATE_LIMITED',
      'Sketching too quickly; wait a moment.',
    );
    return;
  }

  client.lastSketchCommitMs = now;

  const payload = {
    ...(msg.strokes !== undefined ? { strokes: msg.strokes } : {}),
    ...(msg.gamepadPreset !== undefined ? { gamepadPreset: msg.gamepadPreset } : {}),
    ...(msg.color !== undefined ? { color: msg.color } : {}),
  };
  const res = ctx.machine.commitSketch(playerId, payload);
  if (!res.ok) {
    if (res.reason === 'INVALID_MODE' || res.reason === 'INVALID_PHASE') {
      sendThrottledSketchError(
        ctx,
        socket,
        client,
        now,
        'INVALID_PHASE',
        'Sketching is only active in Ink Forge brawl.',
      );
    }
    return;
  }

  ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
}
