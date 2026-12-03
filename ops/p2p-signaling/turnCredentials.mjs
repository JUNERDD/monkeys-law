// ---------------------------------------------------------------------------
// Pure Web Crypto Ephemeral TURN Credentials & WebRTC Signaling Validation
// Zero npm dependencies — runs in Cloudflare Workers and Node 24+.
// ---------------------------------------------------------------------------

export const DEFAULT_STUN_URLS = Object.freeze([
  'stun:stun.miwifi.com:3478',
  'stun:stun.qq.com:3478',
  'stun:stun.cloudflare.com:3478',
]);

export const DEFAULT_TURN_TTL_SEC = 6 * 60 * 60; // 6 hours
export const MAX_SDP_CHARS = 12_288;
export const MAX_ICE_CANDIDATE_CHARS = 1_024;
export const MAX_PAYLOAD_BYTES = 16_384;
export const MAX_WS_CLOSE_REASON_BYTES = 123;

const STUN_URL_RE = /^stuns?:[^\s]+$/i;
const TURN_URL_RE = /^turns?:[^\s]+$/i;
const ANY_ICE_URL_RE = /^(?:stuns?|turns?):[^\s]+$/i;
const MAX_URLS_PER_ENTRY = 8;

const textEncoder = new TextEncoder();

export const utf8ByteLength = (str) => textEncoder.encode(str).byteLength;

export const bytesToHex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const val = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(val)) return null;
    out[i] = val;
  }
  return out;
}

export const randomHex = (byteCount) =>
  bytesToHex(crypto.getRandomValues(new Uint8Array(byteCount)));

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export const randomBase64Url = (byteCount) =>
  bytesToBase64(crypto.getRandomValues(new Uint8Array(byteCount)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const isValidSdp = (sdp) =>
  typeof sdp === 'string' &&
  sdp.length > 0 &&
  sdp.length <= MAX_SDP_CHARS &&
  utf8ByteLength(sdp) <= MAX_SDP_CHARS;

const isOptNullableStr = (v, max) =>
  v === undefined || v === null || (typeof v === 'string' && v.length <= max);

export function sanitizeIceCandidate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (
    typeof raw.candidate !== 'string' ||
    raw.candidate.length > MAX_ICE_CANDIDATE_CHARS ||
    utf8ByteLength(raw.candidate) > MAX_ICE_CANDIDATE_CHARS
  ) {
    return null;
  }
  if (!isOptNullableStr(raw.sdpMid, 64) || !isOptNullableStr(raw.usernameFragment, 128)) {
    return null;
  }
  const idx = raw.sdpMLineIndex;
  if (idx !== undefined && idx !== null && (!Number.isInteger(idx) || idx < 0 || idx > 64)) {
    return null;
  }
  const out = { candidate: raw.candidate };
  if (raw.sdpMid !== undefined) out.sdpMid = raw.sdpMid;
  if (idx !== undefined) out.sdpMLineIndex = idx;
  if (raw.usernameFragment !== undefined) out.usernameFragment = raw.usernameFragment;
  return out;
}

export function parseSignalingJson(message) {
  if (typeof message !== 'string') {
    return { ok: false, code: 'INVALID_MESSAGE', message: 'Expected JSON text.' };
  }
  if (utf8ByteLength(message) > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: `Payload exceeds ${MAX_PAYLOAD_BYTES} bytes.`,
    };
  }
  let msg;
  try {
    msg = JSON.parse(message);
  } catch {
    return { ok: false, code: 'INVALID_MESSAGE', message: 'Malformed JSON payload.' };
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.type !== 'string') {
    return { ok: false, code: 'INVALID_MESSAGE', message: 'Invalid signaling message envelope.' };
  }
  return { ok: true, msg };
}

export function buildHostRelayPayload(msg, peerIdRe) {
  if (typeof msg.peerId !== 'string' || !peerIdRe.test(msg.peerId)) {
    return { ok: false, message: `Invalid ${msg.type} peerId.` };
  }
  if (msg.type === 'HOST_ANSWER') {
    return isValidSdp(msg.sdp)
      ? {
          ok: true,
          peerId: msg.peerId,
          payload: { type: 'HOST_ANSWER', peerId: msg.peerId, sdp: msg.sdp },
        }
      : { ok: false, message: 'Invalid HOST_ANSWER payload.' };
  }
  const candidate = sanitizeIceCandidate(msg.candidate);
  return candidate
    ? {
        ok: true,
        peerId: msg.peerId,
        payload: { type: 'ICE_CANDIDATE', peerId: msg.peerId, candidate },
      }
    : { ok: false, message: 'Invalid ICE_CANDIDATE payload.' };
}

export function sendWsJson(ws, payload) {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore sends to already-closing sockets.
  }
}

export const sendWsError = (ws, code, message) =>
  sendWsJson(ws, { type: 'SIGNALING_ERROR', code, message });

export const isSocketOpen = (ws) => Boolean(ws) && (ws.readyState ?? 1) === 1;

export function truncateWsCloseReason(reason, maxBytes = MAX_WS_CLOSE_REASON_BYTES) {
  if (typeof reason !== 'string' || reason.length === 0) return '';
  const wellFormed = typeof reason.toWellFormed === 'function' ? reason.toWellFormed() : reason;
  if (utf8ByteLength(wellFormed) <= maxBytes) return wellFormed;
  const parts = [];
  let used = 0;
  for (const ch of wellFormed) {
    const bytes = utf8ByteLength(ch);
    if (used + bytes > maxBytes) break;
    parts.push(ch);
    used += bytes;
  }
  return parts.join('');
}

export function safeCloseWs(ws, code = 1000, reason = 'closed') {
  const truncated = truncateWsCloseReason(typeof reason === 'string' ? reason : 'closed');
  try {
    ws.close(code, truncated);
  } catch {
    try {
      ws.close(code);
    } catch {
      // Socket already closed.
    }
  }
}

export function buildGuestRelayPayload(msg, peerId, roomCode) {
  if (msg.type === 'HOST_AUTH' || msg.type === 'HOST_ANSWER' || msg.type === 'HOST_CLOSE') {
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Guest sockets cannot issue host control messages.',
    };
  }
  if (msg.type === 'GUEST_JOIN') {
    if (msg.roomCode !== roomCode) {
      return { ok: false, code: 'INVALID_MESSAGE', message: 'Room mismatch.' };
    }
    return {
      ok: true,
      action: 'join',
      payload: { type: 'GUEST_JOINED', roomCode, peerId },
    };
  }
  if (msg.type === 'GUEST_OFFER') {
    return isValidSdp(msg.sdp)
      ? { ok: true, action: 'host', payload: { type: 'GUEST_OFFER', peerId, sdp: msg.sdp } }
      : { ok: false, code: 'INVALID_MESSAGE', message: 'Invalid GUEST_OFFER SDP.' };
  }
  if (msg.type === 'ICE_CANDIDATE') {
    const candidate = sanitizeIceCandidate(msg.candidate);
    return candidate
      ? { ok: true, action: 'host', payload: { type: 'ICE_CANDIDATE', peerId, candidate } }
      : { ok: false, code: 'INVALID_MESSAGE', message: 'Invalid ICE_CANDIDATE payload.' };
  }
  if (msg.type === 'PEER_LEAVE') {
    return {
      ok: true,
      action: 'leave',
      payload: { type: 'PEER_LEFT', peerId, reason: 'peer_leave' },
    };
  }
  return { ok: false, code: 'INVALID_MESSAGE', message: 'Unsupported guest signaling message.' };
}

/**
 * Parses a JSON array string, comma-separated string, or string array into
 * validated STUN/TURN URLs (capped at 8 URLs per ICE server entry).
 */
export function parseIceUrlList(raw, allowedRe = ANY_ICE_URL_RE) {
  if (raw == null) return [];
  let candidates;
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        candidates = Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    } else {
      candidates = trimmed.split(',');
    }
  } else {
    return [];
  }

  const out = [];
  const seen = new Set();
  for (const item of candidates) {
    if (typeof item !== 'string') continue;
    const url = item.trim();
    if (url.length < 5 || url.length > 256 || !allowedRe.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_URLS_PER_ENTRY) break;
  }
  return out;
}

/**
 * Generates an RFC 8489 / `coturn` `use-auth-secret` ephemeral TURN credential:
 * `username = "<unixExpirySec>:<sanitizedPeerId>"`
 * `credential = base64(HMAC-SHA1(sharedSecret, username))`
 */
export async function generateTurnCredential({
  secret,
  peerId = 'peer',
  nowMs = Date.now(),
  ttlSec = DEFAULT_TURN_TTL_SEC,
}) {
  if (typeof secret !== 'string' || secret.trim().length === 0) {
    throw new Error('TURN_SHARED_SECRET must be a non-empty string.');
  }
  const safeTtl = Number.isFinite(ttlSec) && ttlSec > 0 ? Math.floor(ttlSec) : DEFAULT_TURN_TTL_SEC;
  const safePeer =
    String(peerId)
      .replace(/[^A-Za-z0-9_-]/g, '')
      .slice(0, 48) || 'peer';
  const expiresAtSec = Math.floor(nowMs / 1000) + safeTtl;
  const username = `${expiresAtSec}:${safePeer}`;

  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(username));
  const credential = bytesToBase64(new Uint8Array(signature));
  return { username, credential, expiresAtSec };
}

/**
 * Builds the `iceServers` array for a signaling host or guest response.
 * Supports pure-IP `turn:<IP>:3478` (UDP/TCP) when `TURN_URLS` + `TURN_SHARED_SECRET`
 * are configured; omits TURN cleanly when the shared secret is absent.
 */
export async function buildIceServers(
  env = {},
  { peerId = 'peer', nowMs = Date.now(), ttlSec = DEFAULT_TURN_TTL_SEC } = {},
) {
  const hasExplicitStun =
    env?.STUN_URLS !== undefined && env?.STUN_URLS !== null && String(env.STUN_URLS).trim() !== '';
  const stunUrls = hasExplicitStun
    ? parseIceUrlList(env.STUN_URLS, STUN_URL_RE)
    : [...DEFAULT_STUN_URLS];

  const iceServers = [];
  if (stunUrls.length > 0) {
    iceServers.push({ urls: stunUrls });
  }

  const turnUrls = parseIceUrlList(env?.TURN_URLS, TURN_URL_RE);
  const secret = typeof env?.TURN_SHARED_SECRET === 'string' ? env.TURN_SHARED_SECRET.trim() : '';
  if (turnUrls.length > 0 && secret.length > 0) {
    const { username, credential } = await generateTurnCredential({
      secret,
      peerId,
      nowMs,
      ttlSec,
    });
    iceServers.push({ urls: turnUrls, username, credential });
  }

  return iceServers;
}
