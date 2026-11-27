import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ProviderConnectRequestSchema,
  ProviderCreateRequestSchema,
  ProviderDefaultRequestSchema,
  ProviderDisconnectRequestSchema,
  ProviderUpdateRequestSchema,
  ProviderVerifyRequestSchema,
} from '@monkeys-law/shared';
import type { ProviderService } from '../providerService.js';
import {
  ADMIN_JSON_MAX_BODY_BYTES,
  handleProviderRouteError,
  readBoundedJsonBody,
  safeDecodePathSegment,
  sendApiError,
  sendNoStoreJson,
  sendZodValidationError,
  type SlidingMinuteRateLimiter,
} from './httpHelpers.js';

// ---------------------------------------------------------------------------
// Admin-Guarded Server Provider Connection Routes (`/api/providers/*`)
// ---------------------------------------------------------------------------

export async function handleAdminProviderRoutes(params: {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
  readonly method: string;
  readonly parsedUrl: URL;
  readonly providerService: ProviderService;
  readonly adminOpLimiter: SlidingMinuteRateLimiter;
}): Promise<void> {
  const { req, res, method, parsedUrl, providerService, adminOpLimiter } = params;
  const pathname = parsedUrl.pathname;

  try {
    // GET /api/providers
    if (method === 'GET' && (pathname === '/api/providers' || pathname === '/api/providers/')) {
      await providerService.ensureBackendProbed();
      const payload = providerService.listConnections();
      sendNoStoreJson(res, 200, payload);
      return;
    }

    // POST /api/providers
    if (method === 'POST' && (pathname === '/api/providers' || pathname === '/api/providers/')) {
      const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, false);
      const parsed = ProviderCreateRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        sendZodValidationError(
          res,
          parsed.error.issues,
          'Invalid provider connection creation payload.',
        );
        return;
      }
      const connection = await providerService.createConnection(parsed.data);
      sendNoStoreJson(res, 201, { connection });
      return;
    }

    // DELETE /api/providers/default (must match BEFORE /api/providers/:id)
    if (method === 'DELETE' && /^\/api\/providers\/default\/?$/.test(pathname)) {
      const payload = await providerService.clearDefaultConnection();
      sendNoStoreJson(res, 200, payload);
      return;
    }

    // Sub-resource routes: /api/providers/:id/<action>
    const actionMatch =
      /^\/api\/providers\/([^/]+)\/(status|connect|disconnect|default|verify|refresh)\/?$/.exec(
        pathname,
      );
    if (actionMatch?.[1] && actionMatch[2]) {
      const connectionId = safeDecodePathSegment(actionMatch[1]);
      const action = actionMatch[2];
      if (!connectionId) {
        sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid connection identifier.');
        return;
      }

      if (action === 'status' && method === 'GET') {
        const payload = await providerService.getConnectionStatus(connectionId);
        sendNoStoreJson(res, 200, payload);
        return;
      }

      if (action === 'connect' && method === 'POST') {
        const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, false);
        const parsed = ProviderConnectRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendZodValidationError(res, parsed.error.issues, 'Invalid connect payload.');
          return;
        }
        const connection = await providerService.connectConnection(connectionId, parsed.data);
        sendNoStoreJson(res, 200, { connection });
        return;
      }

      if (action === 'disconnect' && method === 'POST') {
        const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, false);
        const parsed = ProviderDisconnectRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendZodValidationError(res, parsed.error.issues, 'Invalid disconnect payload.');
          return;
        }
        const connection = await providerService.disconnectConnection(connectionId, parsed.data);
        sendNoStoreJson(res, 200, { connection });
        return;
      }

      if (action === 'default' && method === 'POST') {
        const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, false);
        const parsed = ProviderDefaultRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendZodValidationError(res, parsed.error.issues, 'Invalid set-default payload.');
          return;
        }
        const payload = await providerService.setDefaultConnection(connectionId, parsed.data);
        sendNoStoreJson(res, 200, payload);
        return;
      }

      if (action === 'verify' && method === 'POST') {
        if (!adminOpLimiter.tryConsume('admin')) {
          sendApiError(
            res,
            429,
            'RATE_LIMITED',
            'Too many verify/refresh requests. Please wait a minute.',
          );
          return;
        }
        const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, true);
        const parsed = ProviderVerifyRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendZodValidationError(res, parsed.error.issues, 'Invalid verify payload.');
          return;
        }
        const payload = await providerService.verifyConnection(connectionId, parsed.data);
        sendNoStoreJson(res, 200, payload);
        return;
      }

      if (action === 'refresh' && method === 'POST') {
        if (!adminOpLimiter.tryConsume('admin')) {
          sendApiError(
            res,
            429,
            'RATE_LIMITED',
            'Too many verify/refresh requests. Please wait a minute.',
          );
          return;
        }
        const payload = await providerService.refreshConnectionModels(connectionId);
        sendNoStoreJson(res, 200, payload);
        return;
      }

      sendApiError(res, 404, 'NOT_FOUND', 'Provider endpoint not found.');
      return;
    }

    // Single-resource routes: /api/providers/:id
    const idMatch = /^\/api\/providers\/([^/]+)\/?$/.exec(pathname);
    if (idMatch?.[1]) {
      const connectionId = safeDecodePathSegment(idMatch[1]);
      if (!connectionId) {
        sendApiError(res, 400, 'INVALID_REQUEST', 'Invalid connection identifier.');
        return;
      }

      if (method === 'GET') {
        const connection = providerService.getConnection(connectionId);
        sendNoStoreJson(res, 200, { connection });
        return;
      }

      if (method === 'PUT') {
        const rawBody = await readBoundedJsonBody(req, ADMIN_JSON_MAX_BODY_BYTES, false);
        const parsed = ProviderUpdateRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendZodValidationError(res, parsed.error.issues, 'Invalid provider update payload.');
          return;
        }
        const connection = await providerService.updateConnection(connectionId, parsed.data);
        sendNoStoreJson(res, 200, { connection });
        return;
      }

      if (method === 'DELETE') {
        const rawRev = parsedUrl.searchParams.get('expectedRevision');
        if (!rawRev || !/^\d+$/.test(rawRev)) {
          sendApiError(
            res,
            400,
            'INVALID_REQUEST',
            'DELETE /api/providers/:id requires a positive integer expectedRevision query parameter.',
          );
          return;
        }
        const expectedRevision = Number.parseInt(rawRev, 10);
        if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
          sendApiError(res, 400, 'INVALID_REQUEST', 'expectedRevision must be a positive integer.');
          return;
        }
        const payload = await providerService.deleteConnection(connectionId, expectedRevision);
        sendNoStoreJson(res, 200, payload);
        return;
      }
    }

    sendApiError(res, 404, 'NOT_FOUND', 'Provider endpoint not found.');
  } catch (err: unknown) {
    handleProviderRouteError(res, err);
  }
}
