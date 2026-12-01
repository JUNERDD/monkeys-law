import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  BodyReadError,
  DEFAULT_JSON_MAX_BODY_BYTES,
  parseBearerToken,
  readBoundedJsonBody,
  sendApiError,
  sendJson,
} from '../net/ws/httpUtils.js';
import {
  buildSpectatorUrls,
  createAgentGatewayService,
  type AgentGatewayService,
} from './agentGatewayService.js';
import { AgentGatewayError } from './roomAgentBridge.js';

export {
  AgentGatewayError,
  buildSpectatorUrls,
  createAgentGatewayService,
  type AgentGatewayService,
};

export const AGENT_WAIT_MAX_BODY_BYTES = 4 * 1024;
export const AGENT_MUTATION_MAX_BODY_BYTES = 8 * 1024;

export function createAgentHttpRouteHandler(
  service: AgentGatewayService,
): (
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string,
) => Promise<boolean> {
  return async (req, res, method, pathname): Promise<boolean> => {
    if (pathname !== '/api/agent' && !pathname.startsWith('/api/agent/')) {
      return false;
    }

    try {
      if (
        method === 'POST' &&
        (pathname === '/api/agent/rooms' || pathname === '/api/agent/rooms/')
      ) {
        const body = await readBoundedJsonBody(req, DEFAULT_JSON_MAX_BODY_BYTES, true);
        const created = await service.createRoom(req, body);
        sendJson(res, 201, created, { 'cache-control': 'no-store' });
        return true;
      }

      const roomSubMatch =
        /^\/api\/agent\/rooms\/([^/]+)\/(join|wait|act|wish|pve|status)\/?$/.exec(pathname);
      if (!roomSubMatch?.[1] || !roomSubMatch[2]) {
        sendApiError(res, 404, 'NOT_FOUND', 'Agent API endpoint not found.');
        return true;
      }
      const [, rawCode, action] = roomSubMatch;
      const bearer = parseBearerToken(req.headers['authorization']);

      if (action === 'status') {
        if (method !== 'GET') {
          sendApiError(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for status.', { allow: 'GET' });
          return true;
        }
        sendJson(res, 200, service.getStatus(rawCode, bearer), { 'cache-control': 'no-store' });
        return true;
      }

      if (method !== 'POST') {
        sendApiError(res, 405, 'METHOD_NOT_ALLOWED', 'Use POST for agent actions.', {
          allow: 'POST',
        });
        return true;
      }

      if (action === 'join') {
        const body = await readBoundedJsonBody(req, DEFAULT_JSON_MAX_BODY_BYTES, true);
        sendJson(res, 200, await service.joinRoom(req, rawCode, body), {
          'cache-control': 'no-store',
        });
        return true;
      }
      if (action === 'wait') {
        const body = await readBoundedJsonBody(req, AGENT_WAIT_MAX_BODY_BYTES, true);
        const waited = await service.waitTurn(req, res, rawCode, bearer, body);
        if (waited !== null) {
          sendJson(res, 200, waited, {
            'cache-control': 'no-store',
            ...(waited.matchEnded ? { connection: 'close' } : {}),
          });
        }
        return true;
      }
      if (action === 'act') {
        const body = await readBoundedJsonBody(req, DEFAULT_JSON_MAX_BODY_BYTES, false);
        sendJson(res, 200, service.submitAct(rawCode, bearer, body), {
          'cache-control': 'no-store',
        });
        return true;
      }
      if (action === 'wish') {
        const body = await readBoundedJsonBody(req, AGENT_MUTATION_MAX_BODY_BYTES, false);
        sendJson(res, 200, service.submitWish(rawCode, bearer, body), {
          'cache-control': 'no-store',
        });
        return true;
      }
      const body = await readBoundedJsonBody(req, AGENT_MUTATION_MAX_BODY_BYTES, false);
      sendJson(res, 200, service.submitPve(rawCode, bearer, body), { 'cache-control': 'no-store' });
      return true;
    } catch (err: unknown) {
      if (err instanceof BodyReadError) {
        sendApiError(res, err.status, err.code, err.message, { connection: 'close' });
        return true;
      }
      if (err instanceof AgentGatewayError) {
        sendApiError(res, err.status, err.code, err.message);
        return true;
      }
      sendApiError(res, 500, 'INTERNAL_ERROR', 'Internal agent gateway error.');
      return true;
    }
  };
}
