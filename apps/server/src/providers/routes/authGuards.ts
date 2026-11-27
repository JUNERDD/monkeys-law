import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ProviderAccessResponseSchema } from '@monkeys-law/shared';
import { extractClientNetworkContext, isLoopbackIp, type ServerConfig } from '../../config.js';
import type { ProviderService } from '../providerService.js';
import { sendApiError, sendNoStoreJson } from './httpHelpers.js';

// ---------------------------------------------------------------------------
// Provider Admin Authorization, Header Checks & Access Discovery Route
// ---------------------------------------------------------------------------

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
  if (provided.length === 0 || expected.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expected));
}

export function parseBearerToken(headerValue: string | string[] | undefined): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof raw !== 'string') {
    return null;
  }
  const match = /^Bearer\s+([^\s]+)\s*$/i.exec(raw.trim());
  return match?.[1] ? match[1] : null;
}

export function getHeaderSingle(headerValue: string | string[] | undefined): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  return typeof raw === 'string' ? raw : null;
}

export function hasJsonContentType(headerValue: string | string[] | undefined): boolean {
  const raw = getHeaderSingle(headerValue);
  if (raw === null) {
    return false;
  }
  const mediaType = raw.split(';', 1)[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

export function isCrossSiteFetch(req: IncomingMessage): boolean {
  const secFetchSite = getHeaderSingle(req.headers['sec-fetch-site']);
  return secFetchSite !== null && secFetchSite.trim().toLowerCase() === 'cross-site';
}

function isAllowedLoopbackOrigin(rawOrigin: string): boolean {
  const trimmed = rawOrigin.trim();
  if (trimmed.length === 0 || trimmed.toLowerCase() === 'null') {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function hasDisallowedLoopbackOrigin(req: IncomingMessage): boolean {
  const origin = getHeaderSingle(req.headers['origin']);
  if (origin === null) {
    return false;
  }
  return !isAllowedLoopbackOrigin(origin);
}

export function requireJsonContentType(req: IncomingMessage, res: ServerResponse): boolean {
  if (!hasJsonContentType(req.headers['content-type'])) {
    sendApiError(res, 415, 'INVALID_REQUEST', 'Content-Type must be application/json.');
    return false;
  }
  return true;
}

export function authorizeProviderAdmin(
  req: IncomingMessage,
  res: ServerResponse,
  config: ServerConfig,
): boolean {
  if (isCrossSiteFetch(req)) {
    sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Cross-site requests to provider administration are forbidden.',
    );
    return false;
  }

  const netCtx = extractClientNetworkContext(req, config.trustProxyHops);

  if (config.providerAdminToken !== undefined) {
    if (!netCtx.isSecureTransport) {
      sendApiError(
        res,
        403,
        'INSECURE_TRANSPORT',
        'Provider administration requires HTTPS (or direct loopback with TRUST_PROXY=0).',
      );
      return false;
    }
    const bearer = parseBearerToken(req.headers['authorization']);
    if (!bearer) {
      sendApiError(
        res,
        401,
        'UNAUTHORIZED',
        'Missing Authorization: Bearer <PROVIDER_ADMIN_TOKEN> header.',
      );
      return false;
    }
    if (!timingSafeTokenEqual(bearer, config.providerAdminToken)) {
      sendApiError(res, 403, 'FORBIDDEN', 'Invalid provider administration token.');
      return false;
    }
    return true;
  }

  if (hasDisallowedLoopbackOrigin(req)) {
    sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Non-loopback Origin header is forbidden for local provider administration.',
    );
    return false;
  }

  if (config.trustProxyHops !== 0 || !isLoopbackIp(netCtx.remoteAddress)) {
    sendApiError(
      res,
      403,
      'FORBIDDEN',
      'Server provider management requires direct loopback (TRUST_PROXY=0) or PROVIDER_ADMIN_TOKEN.',
    );
    return false;
  }

  return true;
}

export async function handleProviderAccessRoute(
  req: IncomingMessage,
  res: ServerResponse,
  config: ServerConfig,
  providerService: ProviderService,
): Promise<void> {
  const netCtx = extractClientNetworkContext(req, config.trustProxyHops);
  const crossSite = isCrossSiteFetch(req);

  if (config.providerAdminToken !== undefined) {
    const bearer = parseBearerToken(req.headers['authorization']);
    const canManage =
      !crossSite &&
      netCtx.isSecureTransport &&
      bearer !== null &&
      timingSafeTokenEqual(bearer, config.providerAdminToken);
    if (canManage) {
      await providerService.ensureBackendProbed();
    }
    const payload = ProviderAccessResponseSchema.parse({
      canManage,
      requiresToken: true,
      ...(canManage ? { credentialBackend: providerService.getCredentialBackendStatus() } : {}),
    });
    sendNoStoreJson(res, 200, payload);
    return;
  }

  const canManage =
    !crossSite &&
    !hasDisallowedLoopbackOrigin(req) &&
    config.trustProxyHops === 0 &&
    isLoopbackIp(netCtx.remoteAddress);
  if (canManage) {
    await providerService.ensureBackendProbed();
  }
  const payload = ProviderAccessResponseSchema.parse({
    canManage,
    requiresToken: false,
    ...(canManage ? { credentialBackend: providerService.getCredentialBackendStatus() } : {}),
  });
  sendNoStoreJson(res, 200, payload);
}
