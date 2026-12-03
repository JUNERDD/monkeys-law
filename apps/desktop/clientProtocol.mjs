import path from 'node:path';

const roomPath = /^\/room\/[A-Za-z0-9_-]{1,16}\/?$/;
const deckId = /^[A-Za-z0-9_-]{3,64}$/;
const assetPath = /^\/(?:assets|art|audio)\//;
const signalingApiPath = /^\/api\/p2p\/rooms(?:\/[A-Za-z0-9_-]{1,16}\/ice)?\/?$/;

export const DEFAULT_SIGNALING_ORIGIN = 'https://signal.monkeyslaw.cc';

function validateOrigin(value, envName) {
  const url = new URL(value);
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error(`${envName} must be an HTTPS origin or a loopback HTTP origin.`);
  }
  return url.origin;
}

export function serverOrigin(value = 'https://monkeyslaw.cc') {
  return validateOrigin(value, 'MONKEYS_LAW_SERVER_URL');
}

export function signalingOrigins(value = DEFAULT_SIGNALING_ORIGIN) {
  const raw = typeof value === 'string' && value.trim() ? value : DEFAULT_SIGNALING_ORIGIN;
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) return [DEFAULT_SIGNALING_ORIGIN];
  const unique = [];
  for (const entry of entries) {
    const origin = validateOrigin(entry, 'MONKEYS_LAW_SIGNALING_URLS');
    if (!unique.includes(origin)) unique.push(origin);
  }
  return unique;
}

export function parseInvitation(value) {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'monkeyslaw:' || url.host !== 'game' || url.username || url.password)
    return null;
  const id = url.searchParams.get('deck');
  let route = null;
  if (roomPath.test(url.pathname)) {
    const spectateValues = url.searchParams.getAll('spectate');
    if (spectateValues.length > 1) return null;
    const spectate = spectateValues[0] ?? null;
    if (spectate !== null && spectate !== '1') return null;
    route = spectate === '1' ? `${url.pathname}?spectate=1` : url.pathname;
  } else if (url.pathname === '/' && id && deckId.test(id)) {
    route = '/?deck=' + id;
  }
  if (!route) return null;
  if (!url.searchParams.has('server')) return { route };
  try {
    return { route, origin: serverOrigin(url.searchParams.get('server')) };
  } catch {
    return null;
  }
}

export function isGameDocument(url, origin) {
  return url.origin === origin && (url.pathname === '/' || roomPath.test(url.pathname));
}

// The renderer sees one origin for sharing, REST and WebSocket. All game files
// at that origin are resolved from the installed bundle, without a listener.
export function createClientHandler({
  origin,
  assetRoot,
  readFile,
  requestApi,
  signalingOrigins: extraSignalingOrigins = [DEFAULT_SIGNALING_ORIGIN],
}) {
  const validatedSignaling = Array.isArray(extraSignalingOrigins)
    ? extraSignalingOrigins.map((entry) => validateOrigin(entry, 'MONKEYS_LAW_SIGNALING_URLS'))
    : signalingOrigins(extraSignalingOrigins);
  const allowedSignalingOrigins = new Set(validatedSignaling);
  const connectSources = ["'self'", origin.replace(/^http/, 'ws')];
  for (const sigOrigin of allowedSignalingOrigins) {
    for (const candidate of [sigOrigin, sigOrigin.replace(/^http/, 'ws')]) {
      if (!connectSources.includes(candidate)) connectSources.push(candidate);
    }
  }
  const csp = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    'connect-src ' + connectSources.join(' '),
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
  ].join('; ');
  return async (request) => {
    const url = new URL(request.url);
    if (url.origin !== origin) {
      const method = request.method.toUpperCase();
      if (
        allowedSignalingOrigins.has(url.origin) &&
        signalingApiPath.test(url.pathname) &&
        (method === 'GET' || method === 'POST') &&
        (!request.destination || request.destination === 'empty')
      ) {
        return requestApi(request);
      }
      return new Response(null, { status: 403 });
    }
    if (url.pathname.startsWith('/api/')) {
      // Main documents and scripts can only originate in the installed game.
      if (request.destination && request.destination !== 'empty')
        return new Response(null, { status: 403 });
      return requestApi(request);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, { status: 405 });
    const document = isGameDocument(url, origin);
    if (!document && !assetPath.test(url.pathname) && url.pathname !== '/manifest.webmanifest') {
      return new Response(null, { status: 404 });
    }
    let name;
    try {
      name = document ? '/index.html' : decodeURIComponent(url.pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (name.includes('\\') || name.includes('\0') || name.split('/').includes('..')) {
      return new Response(null, { status: 400 });
    }
    const filePath = path.join(assetRoot, name);
    try {
      const asset = await readFile(filePath, request);
      if (!asset.ok) return asset;
      const headers = new Headers(asset.headers);
      headers.set('X-Content-Type-Options', 'nosniff');
      if (document) headers.set('Content-Security-Policy', csp);
      return new Response(request.method === 'HEAD' ? null : asset.body, {
        status: asset.status,
        headers,
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
}
