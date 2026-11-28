import type { CommitSketchMessage } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import type { MessageRouterContext } from './messageRouter.js';
import { SKETCH_COMMIT_COOLDOWN_MS } from './types.js';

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
  if (!client || now - (client.lastSketchCommitMs ?? 0) < SKETCH_COMMIT_COOLDOWN_MS) {
    ctx.clients.sendError(socket, 'RATE_LIMITED', 'Sketching too quickly; wait a moment.');
    return;
  }

  const payload = {
    ...(msg.strokes !== undefined ? { strokes: msg.strokes } : {}),
    ...(msg.gamepadPreset !== undefined ? { gamepadPreset: msg.gamepadPreset } : {}),
    ...(msg.color !== undefined ? { color: msg.color } : {}),
  };
  const res = ctx.machine.commitSketch(playerId, payload);
  if (!res.ok) {
    if (res.reason === 'INVALID_MODE' || res.reason === 'INVALID_PHASE') {
      ctx.clients.sendError(
        socket,
        'INVALID_PHASE',
        'Sketching is only active in Ink Forge brawl.',
      );
    }
    return;
  }

  client.lastSketchCommitMs = now;
  ctx.dispatchSideEffects(ctx.machine.drainPendingSideEffects());
}
