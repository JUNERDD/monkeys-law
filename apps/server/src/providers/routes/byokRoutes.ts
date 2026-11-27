import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  discoverProviderModels,
  redactSecrets,
  verifyProviderConnection,
  type ProviderSecurityConfig,
  type TransportFetchFn,
} from '@monkeys-law/compiler';
import {
  HostByokRefreshRequestSchema,
  HostByokVerifyRequestSchema,
  LLM_CONFIG_MAX_BODY_BYTES,
  ProviderRefreshResponseSchema,
  ProviderVerifyResponseSchema,
  extractValidBaseUrlHost,
  type LlmProvider,
} from '@monkeys-law/shared';
import { extractClientNetworkContext, type ServerConfig } from '../../config.js';
import type { RoomManager } from '../../rooms/roomManager.js';
import { parseBearerToken, requireJsonContentType } from './authGuards.js';
import {
  handleProviderRouteError,
  readBoundedJsonBody,
  safeDecodePathSegment,
  sendApiError,
  sendNoStoreJson,
  sendZodValidationError,
  type SlidingMinuteRateLimiter,
} from './httpHelpers.js';

// ---------------------------------------------------------------------------
// Host BYOK Verify & Refresh Routes (RAM-Only, ZERO Persistence)
// ---------------------------------------------------------------------------

function normalizeOriginForCompare(raw: string, parsed: URL): string {
  const validHost = extractValidBaseUrlHost(raw);
  if (!validHost) {
    return parsed.origin.toLowerCase();
  }
  const portSuffix = parsed.port.length > 0 ? `:${parsed.port}` : '';
  return `${validHost.scheme}://${validHost.host}${portSuffix}`;
}

/**
 * Normalizes a provider `baseUrl` against each protocol's canonical default so
 * `useActiveRoomKey: true` matches omitted-vs-default official endpoints and
 * trailing-dot FQDNs without ever permitting a different host or endpoint path.
 */
function normalizeBaseUrlForCompare(provider: LlmProvider, baseUrl: string | undefined): string {
  if (provider === 'gemini') {
    return '';
  }
  const raw = (baseUrl ?? '').trim().replace(/\/+$/, '');
  if (provider === 'anthropic') {
    if (raw.length === 0) {
      return 'https://api.anthropic.com';
    }
    try {
      const parsed = new URL(raw);
      let normalizedPath = parsed.pathname.replace(/\/+$/, '');
      if (normalizedPath.endsWith('/v1/messages')) {
        normalizedPath = normalizedPath.slice(0, -'/v1/messages'.length);
      } else if (normalizedPath.endsWith('/v1')) {
        normalizedPath = normalizedPath.slice(0, -'/v1'.length);
      }
      return `${normalizeOriginForCompare(raw, parsed)}${normalizedPath}`;
    } catch {
      return raw;
    }
  }

  if (raw.length === 0) {
    return 'https://api.openai.com/v1';
  }
  try {
    const parsed = new URL(raw);
    let normalizedPath = parsed.pathname.replace(/\/+$/, '');
    if (normalizedPath.endsWith('/chat/completions')) {
      normalizedPath = normalizedPath.slice(0, -'/chat/completions'.length);
    }
    if (normalizedPath.length === 0) {
      normalizedPath = '/v1';
    }
    return `${normalizeOriginForCompare(raw, parsed)}${normalizedPath}`;
  } catch {
    return raw;
  }
}

export async function handleHostByokVerifyOrRefreshRoute(params: {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
  readonly roomCodeSegment: string;
  readonly op: 'verify' | 'refresh';
  readonly config: ServerConfig;
  readonly roomManager: RoomManager;
  readonly byokOpLimiter: SlidingMinuteRateLimiter;
  readonly byokSecurity: ProviderSecurityConfig;
  readonly fetchImpl: TransportFetchFn | undefined;
}): Promise<void> {
  const {
    req,
    res,
    roomCodeSegment,
    op,
    config,
    roomManager,
    byokOpLimiter,
    byokSecurity,
    fetchImpl,
  } = params;

  const roomCode = safeDecodePathSegment(roomCodeSegment);
  if (!roomCode) {
    sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid room code.');
    return;
  }

  const netCtx = extractClientNetworkContext(req, config.trustProxyHops);
  if (!netCtx.isSecureTransport) {
    sendApiError(
      res,
      403,
      'INSECURE_TRANSPORT',
      'Host BYOK operations require HTTPS (or direct loopback with TRUST_PROXY=0).',
    );
    return;
  }

  const room = roomManager.getRoomByCode(roomCode);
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
      'Only the active room host with a valid reconnectToken may test BYOK configuration.',
    );
    return;
  }

  if (!requireJsonContentType(req, res)) {
    return;
  }

  if (!byokOpLimiter.tryConsume(room.roomId)) {
    sendApiError(
      res,
      429,
      'RATE_LIMITED',
      'Too many BYOK verify/refresh requests for this room. Please wait a minute.',
    );
    return;
  }

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJsonBody(req, LLM_CONFIG_MAX_BODY_BYTES, false);
  } catch (err: unknown) {
    handleProviderRouteError(res, err);
    return;
  }

  const schema = op === 'verify' ? HostByokVerifyRequestSchema : HostByokRefreshRequestSchema;
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    sendZodValidationError(res, parsed.error.issues, 'Invalid BYOK request payload.');
    return;
  }

  let apiKey = parsed.data.apiKey ?? '';
  let baseUrl = parsed.data.baseUrl;
  let model = parsed.data.model;
  let presetId = parsed.data.presetId;
  let byokSignal: AbortSignal | undefined;

  if (parsed.data.useActiveRoomKey) {
    const snap = room.llmKeyVault.getCredentialsSnapshot();
    if (!snap) {
      sendApiError(res, 400, 'CREDENTIAL_MISSING', 'No active BYOK key is stored in room RAM.');
      return;
    }
    const providerMatches = parsed.data.provider === snap.provider;
    const baseUrlMatches =
      parsed.data.baseUrl === undefined ||
      normalizeBaseUrlForCompare(parsed.data.provider, parsed.data.baseUrl) ===
        normalizeBaseUrlForCompare(snap.provider, snap.baseUrl);
    if (!providerMatches || !baseUrlMatches) {
      sendApiError(
        res,
        400,
        'BASE_URL_KEY_REENTRY_REQUIRED',
        'Changing provider or baseUrl requires re-entering the API key.',
      );
      return;
    }
    apiKey = snap.apiKey;
    baseUrl = snap.baseUrl;
    model = parsed.data.model ?? snap.model;
    presetId = parsed.data.presetId ?? snap.presetId;
    byokSignal = snap.signal;
  }

  if (op === 'verify') {
    const verifyRes = await verifyProviderConnection({
      provider: parsed.data.provider,
      apiKey,
      ...(model !== undefined ? { model } : {}),
      ...(baseUrl !== undefined ? { baseUrl } : {}),
      ...(presetId !== undefined ? { presetId } : {}),
      security: byokSecurity,
      ...(byokSignal ? { signal: byokSignal } : {}),
      ...(fetchImpl ? { fetchImpl } : {}),
    });

    const payload = ProviderVerifyResponseSchema.parse({
      ok: verifyRes.ok,
      model: verifyRes.model,
      latencyMs: verifyRes.latencyMs,
      ...(verifyRes.errorCode ? { errorCode: verifyRes.errorCode.slice(0, 64) } : {}),
      ...(verifyRes.message ? { message: redactSecrets(verifyRes.message).slice(0, 256) } : {}),
    });
    sendNoStoreJson(res, 200, payload);
    return;
  }

  const refreshRes = await discoverProviderModels({
    provider: parsed.data.provider,
    apiKey,
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    security: byokSecurity,
    ...(byokSignal ? { signal: byokSignal } : {}),
    ...(fetchImpl ? { fetchImpl } : {}),
  });

  const payload = ProviderRefreshResponseSchema.parse({
    ok: refreshRes.ok,
    models: refreshRes.models.map((m) => ({ ...m })),
    ...(refreshRes.errorCode ? { errorCode: refreshRes.errorCode.slice(0, 64) } : {}),
    ...(refreshRes.message ? { message: redactSecrets(refreshRes.message).slice(0, 256) } : {}),
  });
  sendNoStoreJson(res, 200, payload);
}
