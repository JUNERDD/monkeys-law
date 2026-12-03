import path from 'node:path';

// ---------------------------------------------------------------------------
// Pure Security Policy, Env Sanitization & Signaling Helpers for Desktop Host
// ---------------------------------------------------------------------------

export const MAX_P2P_GUEST_SLOTS = 16;

const GUEST_SLOT_RE = /^guest-([1-9]|1[0-6])$/;
const P2P_ROOM_CODE_RE = /^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const GUEST_GET_DECK_PATH_RE = /^\/api\/decks\/[A-Za-z0-9_-]{3,64}\/?$/;
const ENCODED_TRAVERSAL_RE = /%2f|%5c|%2e|%00/i;

const ALLOWED_OS_ENV_KEYS = [
  'PATH',
  'HOME',
  'USERPROFILE',
  'SYSTEMROOT',
  'COMSPEC',
  'TMPDIR',
  'TEMP',
  'TMP',
  'LANG',
  'LC_ALL',
  'TZ',
];

const GUEST_ALLOWED_REQUEST_HEADERS = new Set(['content-type', 'accept']);
const HOST_ALLOWED_REQUEST_HEADERS = new Set([
  'content-type',
  'accept',
  'authorization',
  'if-none-match',
]);
const HOST_ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);

const MAX_GUEST_REST_BODY_BYTES = 16 * 1024;
const MAX_HOST_REST_BODY_BYTES = 64 * 1024;
const MAX_LOCAL_REST_RESPONSE_BYTES = 256 * 1024;
export const LOCAL_REST_TIMEOUT_MS = 15_000;

export const FORBIDDEN_GUEST_REST_RESPONSE = Object.freeze({
  status: 403,
  headers: Object.freeze({ 'content-type': 'application/json' }),
  body: JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Host-only endpoint.' } }),
});

export function isValidPeerSlot(peerSlot) {
  return peerSlot === 'host' || (typeof peerSlot === 'string' && GUEST_SLOT_RE.test(peerSlot));
}

export function syntheticIpForPeerSlot(peerSlot) {
  if (peerSlot === 'host') return '127.0.0.1';
  if (typeof peerSlot !== 'string') return null;
  const match = GUEST_SLOT_RE.exec(peerSlot);
  if (!match) return null;
  return `198.18.0.${match[1]}`;
}

export function buildHostProcessEnv(userDataDir, sourceEnv = process.env) {
  const env = {};
  for (const key of ALLOWED_OS_ENV_KEYS) {
    const value = sourceEnv[key];
    if (typeof value === 'string') {
      env[key] = value;
    }
  }
  env.HOST = '127.0.0.1';
  env.PORT = '0';
  env.TRUST_PROXY = '1';
  env.DECKS_DB_PATH = path.join(userDataDir, 'host-decks.sqlite');
  env.MONKEYS_LAW_CREDENTIAL_BACKEND = 'memory';
  env.COMPILE_WORKER_COUNT = '1';
  env.WS_MAX_CONNECTIONS_PER_IP = '32';
  return env;
}

function sanitizeHeaders(peerSlot, rawHeaders) {
  const allowlist =
    peerSlot === 'host' ? HOST_ALLOWED_REQUEST_HEADERS : GUEST_ALLOWED_REQUEST_HEADERS;
  const headers = {};
  if (!rawHeaders || typeof rawHeaders !== 'object') {
    return headers;
  }
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (typeof value !== 'string') continue;
    const normalized = key.trim().toLowerCase();
    if (!allowlist.has(normalized)) continue;
    if (/[\r\n\0]/.test(value)) continue;
    headers[normalized] = value;
  }
  return headers;
}

export function evaluateLocalRestAccess(peerSlot, req) {
  if (!isValidPeerSlot(peerSlot) || !req || typeof req !== 'object') {
    return { allowed: false, response: FORBIDDEN_GUEST_REST_RESPONSE };
  }
  const method = typeof req.method === 'string' ? req.method.trim().toUpperCase() : '';
  const rawPath = typeof req.path === 'string' ? req.path : '';
  if (
    !rawPath.startsWith('/') ||
    rawPath.startsWith('//') ||
    /[\\\0\r\n]/.test(rawPath) ||
    ENCODED_TRAVERSAL_RE.test(rawPath)
  ) {
    return { allowed: false, response: FORBIDDEN_GUEST_REST_RESPONSE };
  }
  let parsed;
  try {
    parsed = new URL(rawPath, 'http://127.0.0.1');
  } catch {
    return { allowed: false, response: FORBIDDEN_GUEST_REST_RESPONSE };
  }
  const segments = rawPath.split('?')[0].split('/');
  if (
    parsed.origin !== 'http://127.0.0.1' ||
    segments.includes('..') ||
    !parsed.pathname.startsWith('/api/')
  ) {
    return { allowed: false, response: FORBIDDEN_GUEST_REST_RESPONSE };
  }

  if (peerSlot !== 'host') {
    const isGuestDeckGet =
      method === 'GET' && GUEST_GET_DECK_PATH_RE.test(parsed.pathname) && parsed.search === '';
    const isGuestDeckPost =
      method === 'POST' && parsed.pathname === '/api/decks' && parsed.search === '';
    if (!isGuestDeckGet && !isGuestDeckPost) {
      return { allowed: false, response: FORBIDDEN_GUEST_REST_RESPONSE };
    }
  } else if (!HOST_ALLOWED_METHODS.has(method)) {
    return {
      allowed: false,
      response: {
        status: 405,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Method denied.' } }),
      },
    };
  }

  return {
    allowed: true,
    method,
    pathWithSearch: `${parsed.pathname}${parsed.search}`,
    headers: sanitizeHeaders(peerSlot, req.headers),
  };
}

export async function executeLocalRestRequest({ baseUrl, peerSlot, req, fetchImpl = fetch }) {
  const access = evaluateLocalRestAccess(peerSlot, req);
  if (!access.allowed) {
    return {
      status: access.response.status,
      headers: { ...access.response.headers },
      body: access.response.body,
    };
  }
  if (!baseUrl) {
    return {
      status: 503,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        error: { code: 'HOST_UNAVAILABLE', message: 'Host server is not running.' },
      }),
    };
  }

  const maxBodyBytes = peerSlot === 'host' ? MAX_HOST_REST_BODY_BYTES : MAX_GUEST_REST_BODY_BYTES;
  const hasBody =
    typeof req.body === 'string' && access.method !== 'GET' && access.method !== 'HEAD';
  if (hasBody && Buffer.byteLength(req.body, 'utf8') > maxBodyBytes) {
    return {
      status: 413,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds local limit.' },
      }),
    };
  }

  const syntheticIp = syntheticIpForPeerSlot(peerSlot);
  if (!syntheticIp) {
    return {
      status: FORBIDDEN_GUEST_REST_RESPONSE.status,
      headers: { ...FORBIDDEN_GUEST_REST_RESPONSE.headers },
      body: FORBIDDEN_GUEST_REST_RESPONSE.body,
    };
  }

  const targetUrl = new URL(access.pathWithSearch, baseUrl);
  let response;
  let body;
  try {
    response = await fetchImpl(targetUrl, {
      method: access.method,
      headers: {
        ...access.headers,
        'x-forwarded-for': syntheticIp,
        'x-forwarded-proto': 'https',
      },
      ...(hasBody ? { body: req.body } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(LOCAL_REST_TIMEOUT_MS),
    });
    body = await response.text();
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        error: isTimeout
          ? { code: 'TIMEOUT', message: 'Local host request timed out.' }
          : { code: 'HOST_UNAVAILABLE', message: 'Local host server request failed.' },
      }),
    };
  }
  if (Buffer.byteLength(body, 'utf8') > MAX_LOCAL_REST_RESPONSE_BYTES) {
    return {
      status: 502,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        error: { code: 'RESPONSE_TOO_LARGE', message: 'Local host response exceeded limit.' },
      }),
    };
  }

  const headers = {};
  for (const [key, value] of response.headers.entries()) {
    headers[key.toLowerCase()] = value;
  }
  return { status: response.status, headers, body };
}

function normalizeIceServers(raw) {
  if (!Array.isArray(raw)) return [];
  const servers = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const urls = item.urls;
    const validUrls =
      typeof urls === 'string'
        ? urls.length > 0
        : Array.isArray(urls) &&
          urls.length > 0 &&
          urls.every((entry) => typeof entry === 'string' && entry.length > 0);
    if (!validUrls) continue;
    const entry = { urls: Array.isArray(urls) ? [...urls] : urls };
    if (typeof item.username === 'string') entry.username = item.username;
    if (typeof item.credential === 'string') entry.credential = item.credential;
    servers.push(entry);
  }
  return servers;
}

function validateSignalingWsUrl(rawWsUrl, signalingOrigin) {
  if (typeof rawWsUrl !== 'string' || !rawWsUrl.trim()) {
    throw new Error('Signaling response missing wsUrl.');
  }
  const expectedWsOrigin = signalingOrigin.replace(/^http/, 'ws');
  const resolved = new URL(rawWsUrl, expectedWsOrigin);
  if (resolved.origin !== expectedWsOrigin) {
    throw new Error('Signaling wsUrl origin mismatch.');
  }
  if (resolved.protocol !== 'wss:' && resolved.protocol !== 'ws:') {
    throw new Error('Invalid signaling WebSocket protocol.');
  }
  return resolved.toString();
}

export async function registerP2pSignalingRoom({ signalingOrigins, fetchImpl = fetch }) {
  const errors = [];
  for (const origin of signalingOrigins) {
    try {
      const response = await fetchImpl(`${origin}/api/p2p/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: '{}',
        credentials: 'omit',
        redirect: 'error',
        bypassCustomProtocolHandlers: true,
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        errors.push(`${origin} returned HTTP ${response.status}`);
        continue;
      }
      const payload = await response.json();
      const roomCode = typeof payload?.roomCode === 'string' ? payload.roomCode.trim() : '';
      const hostToken = typeof payload?.hostToken === 'string' ? payload.hostToken : '';
      if (!P2P_ROOM_CODE_RE.test(roomCode)) {
        errors.push(`${origin} returned invalid roomCode`);
        continue;
      }
      if (!hostToken || hostToken.length > 512) {
        errors.push(`${origin} returned invalid hostToken`);
        continue;
      }
      const signalingWsUrl = validateSignalingWsUrl(
        payload.signalingWsUrl ?? payload.wsUrl,
        origin,
      );
      return {
        roomCode,
        hostToken,
        signalingWsUrl,
        iceServers: normalizeIceServers(payload.iceServers),
      };
    } catch (error) {
      errors.push(`${origin}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(
    `P2P_SIGNALING_FAILED: ${errors.join('; ') || 'No signaling origins configured.'}`,
  );
}
