import { P2P_ROOM_CODE_RE, SignalingRoomDO } from './roomDo.mjs';
import { buildIceServers } from './turnCredentials.mjs';

// ---------------------------------------------------------------------------
// Cloudflare Worker Entrypoint for WebRTC P2P Signaling & Deep-Link Redirects
// Pure ESM, zero npm dependencies — exports SignalingRoomDO for Wrangler.
// ---------------------------------------------------------------------------

export { SignalingRoomDO };

const ROOM_PREFIX = 'P2P-';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_SUFFIX_LENGTH = 6;
const MAX_ROOM_CODE_ATTEMPTS = 8;

const ICE_ROUTE_RE = /^\/api\/p2p\/rooms\/([^/]+)\/ice$/;
const WS_ROUTE_RE = /^\/ws\/p2p\/([^/]+)$/;
const ROOM_LINK_ROUTE_RE = /^\/room\/([^/]+)\/?$/;

function generateRandomRoomCode() {
  const bytes = new Uint8Array(ROOM_SUFFIX_LENGTH);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < ROOM_SUFFIX_LENGTH; i++) {
    // 32-char alphabet divides 256 evenly: zero modulo bias.
    suffix += ROOM_ALPHABET[bytes[i] & 31];
  }
  return ROOM_PREFIX + suffix;
}

function normalizeRoomCodeParam(rawParam) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawParam);
  } catch {
    return null;
  }
  const normalized = decoded.trim().toUpperCase();
  return P2P_ROOM_CODE_RE.test(normalized) ? normalized : null;
}

function parseAllowedOrigins(raw) {
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((v) => typeof v === 'string')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((v) => typeof v === 'string')
          .map((v) => v.trim())
          .filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return trimmed
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function resolveCorsOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return { allowed: true, headerValue: null };
  const allowedOrigins = parseAllowedOrigins(env?.SIGNALING_ALLOWED_ORIGINS);
  if (allowedOrigins.length === 0) {
    return { allowed: true, headerValue: null };
  }
  if (allowedOrigins.includes('*')) {
    return { allowed: true, headerValue: '*' };
  }
  if (allowedOrigins.includes(origin)) {
    return { allowed: true, headerValue: origin };
  }
  return { allowed: false, headerValue: null };
}

function withHttpHeaders(response, corsHeaderValue) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (corsHeaderValue) {
    headers.set('Access-Control-Allow-Origin', corsHeaderValue);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
    if (corsHeaderValue !== '*') {
      headers.append('Vary', 'Origin');
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonResponse(body, status, corsHeaderValue) {
  return withHttpHeaders(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }),
    corsHeaderValue,
  );
}

function errorResponse(status, code, message, corsHeaderValue) {
  return jsonResponse({ error: { code, message } }, status, corsHeaderValue);
}

async function handleCreateRoom(request, env, url, corsHeaderValue) {
  const wsProto = url.protocol === 'http:' ? 'ws:' : 'wss:';
  for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt++) {
    const roomCode = generateRandomRoomCode();
    const stub = env.SIGNALING_ROOMS.getByName(roomCode);
    const created = await stub.fetch('https://signaling.internal/internal/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode }),
    });
    if (created.status === 409) continue;
    if (!created.ok) {
      return withHttpHeaders(created, corsHeaderValue);
    }
    const payload = await created.json();
    const nowMs = typeof env?.nowMs === 'function' ? env.nowMs() : Date.now();
    const iceServers = await buildIceServers(env, { peerId: 'host', nowMs });
    const wsUrl = `${wsProto}//${url.host}/ws/p2p/${payload.roomCode}?role=host`;
    return jsonResponse(
      {
        roomCode: payload.roomCode,
        hostToken: payload.hostToken,
        wsUrl,
        iceServers,
        expiresAt: payload.expiresAt,
      },
      201,
      corsHeaderValue,
    );
  }
  return errorResponse(
    503,
    'ROOM_LIMIT_REACHED',
    'Could not allocate a unique P2P room code.',
    corsHeaderValue,
  );
}

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  const cors = resolveCorsOrigin(request, env);

  if (request.method === 'OPTIONS') {
    if (!cors.allowed) {
      return errorResponse(403, 'FORBIDDEN', 'Origin not allowed.', null);
    }
    const headers = new Headers({
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
    });
    if (cors.headerValue) {
      headers.set('Access-Control-Allow-Origin', cors.headerValue);
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Content-Type');
      if (cors.headerValue !== '*') headers.append('Vary', 'Origin');
    }
    return new Response(null, { status: 204, headers });
  }

  if (request.method === 'GET' && url.pathname === '/healthz') {
    return jsonResponse({ ok: true, service: 'monkeys-law-p2p-signaling' }, 200, cors.headerValue);
  }

  const roomLinkMatch = ROOM_LINK_ROUTE_RE.exec(url.pathname);
  if (roomLinkMatch) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Expected GET.', cors.headerValue);
    }
    const roomCode = normalizeRoomCodeParam(roomLinkMatch[1]);
    if (!roomCode) {
      return errorResponse(404, 'ROOM_NOT_FOUND', 'Invalid P2P room code.', cors.headerValue);
    }
    const spectate = url.searchParams.get('spectate') === '1' ? '?spectate=1' : '';
    return new Response(null, {
      status: 302,
      headers: {
        Location: `monkeyslaw://game/room/${roomCode}${spectate}`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (url.pathname === '/api/p2p/rooms') {
    if (request.method !== 'POST') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Expected POST.', cors.headerValue);
    }
    if (!cors.allowed) {
      return errorResponse(403, 'FORBIDDEN', 'Origin not allowed.', null);
    }
    return handleCreateRoom(request, env, url, cors.headerValue);
  }

  const iceMatch = ICE_ROUTE_RE.exec(url.pathname);
  if (iceMatch) {
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Expected GET.', cors.headerValue);
    }
    if (!cors.allowed) {
      return errorResponse(403, 'FORBIDDEN', 'Origin not allowed.', null);
    }
    const roomCode = normalizeRoomCodeParam(iceMatch[1]);
    if (!roomCode) {
      return errorResponse(400, 'BAD_REQUEST', 'Invalid P2P room code.', cors.headerValue);
    }
    const stub = env.SIGNALING_ROOMS.getByName(roomCode);
    const res = await stub.fetch('https://signaling.internal/internal/ice', { method: 'GET' });
    return withHttpHeaders(res, cors.headerValue);
  }

  const wsMatch = WS_ROUTE_RE.exec(url.pathname);
  if (wsMatch) {
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Expected GET.', cors.headerValue);
    }
    if (!cors.allowed) {
      return errorResponse(403, 'FORBIDDEN', 'Origin not allowed.', null);
    }
    const roomCode = normalizeRoomCodeParam(wsMatch[1]);
    if (!roomCode) {
      return errorResponse(400, 'BAD_REQUEST', 'Invalid P2P room code.', cors.headerValue);
    }
    const role = url.searchParams.get('role');
    if (role !== 'host' && role !== 'guest') {
      return errorResponse(
        400,
        'BAD_REQUEST',
        'Query parameter role must be host or guest.',
        cors.headerValue,
      );
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return errorResponse(
        426,
        'UPGRADE_REQUIRED',
        'Expected WebSocket upgrade.',
        cors.headerValue,
      );
    }
    const stub = env.SIGNALING_ROOMS.getByName(roomCode);
    return stub.fetch(`https://signaling.internal/internal/ws?role=${role}`, {
      method: 'GET',
      headers: request.headers,
    });
  }

  return errorResponse(404, 'NOT_FOUND', 'Route not found.', cors.headerValue);
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
