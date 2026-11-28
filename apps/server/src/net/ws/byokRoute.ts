import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  DEFAULT_GEMINI_MODEL,
  ProviderRequestError,
  isDeprecatedGeminiModel,
  validateModelName,
  validateProviderUrl,
  type ProviderSecurityConfig,
} from '@monkeys-law/compiler';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  HostLlmConfigRequestSchema,
  HostLlmConfigResponseSchema,
  LLM_CONFIG_MAX_BODY_BYTES,
} from '@monkeys-law/shared';
import { extractClientNetworkContext } from '../../config.js';
import type { HttpWsServerDeps } from '../wsHandler.js';
import {
  BodyReadError,
  parseBearerToken,
  readBoundedJsonBody,
  safeDecodePathSegment,
  sendApiError,
  sendJson,
} from './httpUtils.js';

/**
 * Handles `POST / DELETE /api/rooms/:code/llm-config` with hop-counted `TRUST_PROXY`
 * HTTPS verification, host Bearer token auth, per-room mutation rate limits,
 * streaming 4KB body ceiling, Anthropic OAuth token blocking, and SSRF validation.
 */
export async function handleRoomLlmConfigRoute(
  req: IncomingMessage,
  res: ServerResponse,
  method: 'POST' | 'DELETE',
  rawRoomCode: string,
  deps: HttpWsServerDeps,
  providerSecurity: ProviderSecurityConfig,
  tryConsumeByokConfigRateLimit: (roomId: string) => boolean,
): Promise<void> {
  const roomCode = safeDecodePathSegment(rawRoomCode);
  if (!roomCode) {
    sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid room code.');
    return;
  }

  // Step A: Hop-counted TRUST_PROXY transport security guard
  const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
  if (!netCtx.isSecureTransport) {
    sendApiError(
      res,
      403,
      'INSECURE_TRANSPORT',
      'Host BYOK configuration requires HTTPS (or direct loopback with TRUST_PROXY=0).',
    );
    return;
  }

  // Step B: Room existence & Host-only Bearer reconnectToken guard
  const room = deps.roomManager.getRoomByCode(roomCode);
  if (!room) {
    sendApiError(res, 404, 'ROOM_NOT_FOUND', 'Room not found.');
    return;
  }

  const bearerToken = parseBearerToken(req.headers['authorization']);
  if (!bearerToken) {
    sendApiError(
      res,
      401,
      'UNAUTHORIZED',
      'Missing Authorization: Bearer <reconnectToken> header.',
    );
    return;
  }
  if (!room.verifyHostBearerToken(bearerToken)) {
    sendApiError(
      res,
      403,
      'UNAUTHORIZED',
      'Only the active room host with a valid reconnectToken may configure BYOK.',
    );
    return;
  }

  if (!tryConsumeByokConfigRateLimit(room.roomId)) {
    sendApiError(
      res,
      429,
      'RATE_LIMITED',
      'Too many BYOK configuration updates for this room. Please wait a minute.',
    );
    return;
  }

  if (method === 'DELETE') {
    const llmStatus = room.deleteHostLlmConfig();
    sendJson(res, 200, HostLlmConfigResponseSchema.parse({ ok: true, llmStatus }), {
      'cache-control': 'no-store',
    });
    return;
  }

  // POST: Strict streaming <= 4 KB body cap (never trusting Content-Length)
  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(req, LLM_CONFIG_MAX_BODY_BYTES, false);
  } catch (err: unknown) {
    if (err instanceof BodyReadError) {
      sendApiError(res, err.status, err.code, err.message, { connection: 'close' });
      return;
    }
    sendApiError(res, 400, 'BAD_REQUEST', 'Invalid request body.');
    return;
  }

  const parsed = HostLlmConfigRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const oauthIssue = parsed.error.issues.find((i) => i.message === ANTHROPIC_OAUTH_TOKEN_ERROR);
    if (oauthIssue) {
      sendApiError(res, 400, 'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN', ANTHROPIC_OAUTH_TOKEN_ERROR);
      return;
    }
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid BYOK configuration payload.';
    sendApiError(res, 400, 'INVALID_REQUEST', firstIssue);
    return;
  }

  // Validate provider URL + model against SSRF allowlist & security gates upfront
  try {
    if (parsed.data.model !== undefined) {
      validateModelName(parsed.data.model, parsed.data.provider);
      if (parsed.data.provider === 'gemini' && isDeprecatedGeminiModel(parsed.data.model)) {
        sendApiError(
          res,
          400,
          'INVALID_LLM_CONFIG',
          `Deprecated Gemini model "${parsed.data.model}" is no longer supported; use "${DEFAULT_GEMINI_MODEL}" or another Gemini 4 / 3.x model.`,
        );
        return;
      }
    }
    validateProviderUrl(
      parsed.data.provider,
      parsed.data.baseUrl,
      providerSecurity,
      parsed.data.model,
    );
  } catch (err: unknown) {
    const msg =
      err instanceof ProviderRequestError
        ? err.message
        : 'Invalid LLM provider endpoint configuration.';
    sendApiError(res, 400, 'INVALID_LLM_CONFIG', msg);
    return;
  }

  const llmStatus = room.setHostLlmConfig(parsed.data);
  sendJson(res, 200, HostLlmConfigResponseSchema.parse({ ok: true, llmStatus }), {
    'cache-control': 'no-store',
  });
}
