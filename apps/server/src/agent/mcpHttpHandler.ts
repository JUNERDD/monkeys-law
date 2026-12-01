import type { IncomingMessage, ServerResponse } from 'node:http';
import { isPlainRecord, redactSecrets } from '@monkeys-law/shared';
import { extractClientNetworkContext } from '../config.js';
import type { HttpWsServerDeps } from '../net/wsHandler.js';
import {
  BodyReadError,
  DEFAULT_JSON_MAX_BODY_BYTES,
  ONE_MINUTE_MS,
  createKeyedSlidingWindowLimiter,
  parseBearerToken,
  readBoundedJsonBody,
  sendApiError,
  sendJson,
} from '../net/ws/httpUtils.js';
import { hasJsonContentType, isCrossSiteFetch } from '../providers/routes/authGuards.js';
import { AgentGatewayError, type AgentGatewayService } from './agentRoutes.js';
import { SERVER_MCP_TOOLS } from './mcpServerToolDefs.js';
import { dispatchInProcessToolCall, isAllowedMcpOrigin } from './mcpToolDispatcher.js';

export const STREAMABLE_MCP_PROTOCOL_VERSION = '2025-03-26';
const MCP_REQUESTS_PER_IP_PER_MINUTE = 180;

type JsonRpcId = string | number | null;

function sendRpcJson(
  res: ServerResponse,
  payload: Record<string, unknown>,
  closeConnection = false,
): void {
  sendJson(res, 200, payload, {
    'cache-control': 'no-store',
    ...(closeConnection ? { connection: 'close' } : {}),
  });
}

/**
 * Zero-dependency Streamable HTTP JSON-RPC 2.0 `POST /mcp` handler supporting
 * `initialize`, `notifications/initialized` (`202`), `ping`, `tools/list`, and
 * `tools/call` across all 6 `arena_*` tools with direct in-process execution.
 */
export function createMcpHttpHandler(
  service: AgentGatewayService,
  deps: HttpWsServerDeps,
): (
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string,
) => Promise<boolean> {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const tryConsumeIpRate = createKeyedSlidingWindowLimiter(
    MCP_REQUESTS_PER_IP_PER_MINUTE,
    ONE_MINUTE_MS,
    nowMs,
  );

  return async (req, res, method, pathname): Promise<boolean> => {
    if (pathname !== '/mcp' && pathname !== '/mcp/') {
      return false;
    }
    if (method !== 'POST') {
      sendApiError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is supported on /mcp.', {
        allow: 'POST',
      });
      return true;
    }
    if (!isAllowedMcpOrigin(req, isCrossSiteFetch)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Cross-origin browser requests to /mcp are forbidden.');
      return true;
    }
    if (!hasJsonContentType(req.headers['content-type'])) {
      sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
      return true;
    }

    const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
    if (deps.config.trustProxyHops >= 1 && !netCtx.clientIp) {
      sendApiError(res, 429, 'RATE_LIMITED', 'Unable to verify client IP for /mcp.');
      return true;
    }
    if (!tryConsumeIpRate(netCtx.clientIp ?? '__local__')) {
      sendApiError(res, 429, 'RATE_LIMITED', 'MCP request rate limit exceeded.');
      return true;
    }

    let rawMsg: unknown;
    try {
      rawMsg = await readBoundedJsonBody(req, DEFAULT_JSON_MAX_BODY_BYTES, false);
    } catch (err: unknown) {
      if (err instanceof BodyReadError) {
        if (err.code === 'INVALID_JSON') {
          sendRpcJson(res, {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' },
          });
          return true;
        }
        sendApiError(res, err.status, err.code, err.message, { connection: 'close' });
        return true;
      }
      sendApiError(res, 400, 'BAD_REQUEST', 'Invalid MCP request body.');
      return true;
    }

    if (
      !isPlainRecord(rawMsg) ||
      rawMsg['jsonrpc'] !== '2.0' ||
      typeof rawMsg['method'] !== 'string'
    ) {
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid Request' },
      });
      return true;
    }

    const hasId = Object.prototype.hasOwnProperty.call(rawMsg, 'id');
    const rawId = rawMsg['id'];
    const id: JsonRpcId =
      typeof rawId === 'string' || typeof rawId === 'number' || rawId === null ? rawId : null;
    const rpcMethod = rawMsg['method'];

    if (!hasId || rpcMethod === 'notifications/initialized') {
      res.writeHead(202, {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end();
      return true;
    }

    if (rpcMethod === 'initialize') {
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: STREAMABLE_MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: 'monkeys-law-arena', version: '0.1.0' },
        },
      });
      return true;
    }
    if (rpcMethod === 'ping') {
      sendRpcJson(res, { jsonrpc: '2.0', id, result: {} });
      return true;
    }
    if (rpcMethod === 'tools/list') {
      sendRpcJson(res, { jsonrpc: '2.0', id, result: { tools: SERVER_MCP_TOOLS } });
      return true;
    }
    if (rpcMethod !== 'tools/call') {
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${rpcMethod}` },
      });
      return true;
    }

    const params = rawMsg['params'];
    if (!isPlainRecord(params) || typeof params['name'] !== 'string') {
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Invalid params: expected { name, arguments? }' },
      });
      return true;
    }
    const rawArgs = params['arguments'] ?? {};
    if (!isPlainRecord(rawArgs)) {
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Invalid params: arguments must be a JSON object' },
      });
      return true;
    }

    const headerToken = parseBearerToken(req.headers['authorization']);
    const paramToken = typeof rawArgs['sessionToken'] === 'string' ? rawArgs['sessionToken'] : null;
    const token = headerToken ?? paramToken;
    const secrets = token ? [token] : undefined;

    try {
      const outcome = await dispatchInProcessToolCall(
        req,
        res,
        service,
        params['name'],
        rawArgs,
        token,
      );
      if (outcome.aborted) return true;
      const closeConn = isPlainRecord(outcome.result) && outcome.result['matchEnded'] === true;
      sendRpcJson(
        res,
        {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(outcome.result) }],
            structuredContent: outcome.result,
            isError: false,
          },
        },
        closeConn,
      );
      return true;
    } catch (err: unknown) {
      const rawText =
        err instanceof AgentGatewayError
          ? `[${err.code}] ${err.message}`
          : err instanceof Error
            ? err.message
            : String(err);
      const safeText = redactSecrets(rawText, secrets);
      const safeLogLine = redactSecrets(
        `[mcp] tool error (${params['name']}): ${rawText}`,
        secrets,
      );
      deps.logger?.(safeLogLine);
      sendRpcJson(res, {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: safeText }], isError: true },
      });
      return true;
    }
  };
}
