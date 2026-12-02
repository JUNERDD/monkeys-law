import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ProviderSecurityConfig } from '@monkeys-law/compiler';
import {
  CreateDeckRequestSchema,
  CreateRoomRequestSchema,
  CreateRoomResponseSchema,
  GetDeckResponseSchema,
} from '@monkeys-law/shared';
import { isValidEpochProfileId } from '../../api/epochStore.js';
import { createAgentGatewayService, createAgentHttpRouteHandler } from '../../agent/agentRoutes.js';
import { createMcpHttpHandler } from '../../agent/mcpHttpHandler.js';
import { extractClientNetworkContext } from '../../config.js';
import { createProviderRouteHandler } from '../../providers/providerRoutes.js';
import type { HttpWsServerDeps } from '../wsHandler.js';
import { handleRoomLlmConfigRoute } from './byokRoute.js';
import {
  BYOK_CONFIG_MUTATIONS_PER_MINUTE,
  BodyReadError,
  DEFAULT_JSON_MAX_BODY_BYTES,
  ONE_MINUTE_MS,
  createKeyedSlidingWindowLimiter,
  readBoundedJsonBody,
  safeDecodePathSegment,
  sendApiError,
  sendJson,
} from './httpUtils.js';
import { desktopInvitation } from './desktopInvitation.js';
import { serveOfficialSite } from './officialSite.js';

async function readJsonOrRespondError(
  req: IncomingMessage,
  res: ServerResponse,
  maxBytes: number,
  allowEmptyObject: boolean,
): Promise<{ readonly ok: true; readonly body: unknown } | { readonly ok: false }> {
  try {
    const body = await readBoundedJsonBody(req, maxBytes, allowEmptyObject);
    return { ok: true, body };
  } catch (err: unknown) {
    if (err instanceof BodyReadError) {
      sendApiError(res, err.status, err.code, err.message, { connection: 'close' });
      return { ok: false };
    }
    sendApiError(res, 400, 'BAD_REQUEST', 'Invalid request body.');
    return { ok: false };
  }
}

export function createHttpRequestHandler(
  deps: HttpWsServerDeps,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const providerSecurity: ProviderSecurityConfig = {
    allowLocalOllama: deps.config.allowLocalOllama,
    allowLocalProviders: deps.config.allowLocalLlmProviders,
    allowCustomBaseUrl: deps.config.allowCustomLlmBaseUrl,
  };

  const nowMs = deps.nowMs ?? (() => Date.now());
  const tryConsumeByokConfigRateLimit = createKeyedSlidingWindowLimiter(
    BYOK_CONFIG_MUTATIONS_PER_MINUTE,
    ONE_MINUTE_MS,
    nowMs,
  );

  const handleProviderRoute = deps.providerService
    ? createProviderRouteHandler({
        config: deps.config,
        providerService: deps.providerService,
        roomManager: deps.roomManager,
        nowMs,
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      })
    : null;

  const agentService = createAgentGatewayService(deps);
  const handleAgentRoute = createAgentHttpRouteHandler(agentService);
  const handleMcpRoute = createMcpHttpHandler(agentService, deps);

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const method = (req.method ?? 'GET').toUpperCase();
    const rawUrl = req.url ?? '/';
    let parsedUrl: URL;
    let pathname = '/';
    try {
      parsedUrl = new URL(rawUrl, 'http://localhost');
      pathname = parsedUrl.pathname;
    } catch {
      sendApiError(res, 400, 'BAD_REQUEST', 'Malformed request URL.');
      return;
    }

    // 0. Server Provider Management & Host BYOK Verify/Refresh Routes
    if (handleProviderRoute && (await handleProviderRoute(req, res, parsedUrl))) {
      return;
    }

    // 1. Health Endpoint
    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        rooms: deps.roomManager.getRoomCount(),
        maxRooms: deps.roomManager.maxRooms,
      });
      return;
    }

    // 2. POST /api/rooms
    if (method === 'POST' && pathname === '/api/rooms') {
      const read = await readJsonOrRespondError(req, res, DEFAULT_JSON_MAX_BODY_BYTES, true);
      if (!read.ok) {
        return;
      }

      const parsed = CreateRoomRequestSchema.safeParse(read.body);
      if (!parsed.success) {
        const customIssue = parsed.error.issues.find((i) => i.code === 'custom');
        sendApiError(
          res,
          400,
          'INVALID_REQUEST',
          customIssue?.message ?? 'Invalid room creation payload.',
        );
        return;
      }

      const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
      const created = await deps.roomManager.createRoom({
        ...(parsed.data.deckId ? { deckId: parsed.data.deckId } : {}),
        ...(parsed.data.mapId ? { mapId: parsed.data.mapId } : {}),
        ...(parsed.data.stocks !== undefined ? { stocks: parsed.data.stocks } : {}),
        ...(parsed.data.difficulty !== undefined ? { difficulty: parsed.data.difficulty } : {}),
        ...(parsed.data.matchMode !== undefined ? { matchMode: parsed.data.matchMode } : {}),
        ...(parsed.data.campaignMissionId !== undefined
          ? { campaignMissionId: parsed.data.campaignMissionId }
          : {}),
        clientIp: netCtx.clientIp,
      });

      if (!created.ok) {
        const status =
          created.code === 'DECK_NOT_FOUND'
            ? 404
            : created.code === 'ROOM_LIMIT_REACHED'
              ? 503
              : created.code === 'RATE_LIMITED'
                ? 429
                : 400;
        sendApiError(res, status, created.code, created.message);
        return;
      }

      const response = CreateRoomResponseSchema.parse({
        roomCode: created.roomCode,
        roomId: created.roomId,
      });
      sendJson(res, 201, response, { 'cache-control': 'no-store' });
      return;
    }

    // 3. GET /api/decks/:id (Safe Metadata Preview ONLY — ZERO JS / ZERO Keys)
    const getDeckMatch = /^\/api\/decks\/([^/]+)\/?$/.exec(pathname);
    if (method === 'GET' && getDeckMatch?.[1]) {
      const deckId = safeDecodePathSegment(getDeckMatch[1]);
      if (!deckId) {
        sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid deck identifier.');
        return;
      }
      const preview = deps.deckStore.getDeckPreview(deckId);
      if (!preview) {
        sendApiError(res, 404, 'DECK_NOT_FOUND', 'Playable rule deck not found.');
        return;
      }
      sendJson(res, 200, GetDeckResponseSchema.parse({ preview }));
      return;
    }

    // 4. POST /api/decks (Strictly `{ roomId, matchId }` — Server Snapshot Only)
    if (method === 'POST' && pathname === '/api/decks') {
      const read = await readJsonOrRespondError(req, res, DEFAULT_JSON_MAX_BODY_BYTES, false);
      if (!read.ok) {
        return;
      }

      const parsed = CreateDeckRequestSchema.safeParse(read.body);
      if (!parsed.success) {
        sendApiError(
          res,
          400,
          'INVALID_REQUEST',
          'POST /api/decks accepts strictly { roomId, matchId } only; raw JS or rule uploads are forbidden.',
        );
        return;
      }

      const entries = deps.roomManager.getDeckEntriesForMatch(
        parsed.data.roomId,
        parsed.data.matchId,
      );
      if (entries === null) {
        sendApiError(res, 404, 'MATCH_NOT_FOUND', 'Matching room or match snapshot not found.');
        return;
      }

      const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
      const saved = deps.deckStore.saveRoomDeck({
        roomId: parsed.data.roomId,
        matchId: parsed.data.matchId,
        entries,
        clientIp: netCtx.clientIp,
      });

      if (!saved.ok) {
        sendApiError(res, saved.code === 'RATE_LIMITED' ? 429 : 400, saved.code, saved.message);
        return;
      }

      sendJson(res, 201, saved.response, { 'cache-control': 'no-store' });
      return;
    }

    // 5. GET /api/epoch/:profileId (Read-Only ConservedEpochState + Sketch-Brawl Counter)
    const getEpochMatch = /^\/api\/epoch\/([^/]+)\/?$/.exec(pathname);
    if (method === 'GET' && getEpochMatch?.[1]) {
      const profileId = safeDecodePathSegment(getEpochMatch[1]);
      if (!profileId || !isValidEpochProfileId(profileId)) {
        sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid epoch profile identifier.');
        return;
      }
      const record = deps.epochStore?.getProfile(profileId) ?? null;
      if (!record) {
        sendApiError(res, 404, 'NOT_FOUND', 'Epoch profile not found.');
        return;
      }
      sendJson(res, 200, record, { 'cache-control': 'no-store' });
      return;
    }

    // 6. POST / DELETE /api/rooms/:code/llm-config (Host RAM-Only BYOK)
    const llmConfigMatch = /^\/api\/rooms\/([^/]+)\/llm-config\/?$/.exec(pathname);
    if (llmConfigMatch?.[1] && (method === 'POST' || method === 'DELETE')) {
      await handleRoomLlmConfigRoute(
        req,
        res,
        method,
        llmConfigMatch[1],
        deps,
        providerSecurity,
        tryConsumeByokConfigRateLimit,
      );
      return;
    }

    // 7. Authoritative Agent Gateway (`/api/agent/*`) & Streamable HTTP `POST /mcp`
    if (await handleAgentRoute(req, res, method, pathname)) return;
    if (await handleMcpRoute(req, res, method, pathname)) return;

    // Keep unknown API paths separate from desktop invitations.
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      sendApiError(res, 404, 'NOT_FOUND', 'API endpoint not found.');
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      const invitation = desktopInvitation(req, parsedUrl, deps.config.trustProxyHops);
      if (invitation) {
        res.writeHead(302, {
          location: invitation,
          'cache-control': 'no-store',
        });
        res.end();
        return;
      }
      if (await serveOfficialSite(req, res, parsedUrl)) return;
    }

    sendApiError(res, 404, 'NOT_FOUND', 'Resource not found.');
  };
}
