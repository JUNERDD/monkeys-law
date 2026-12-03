import * as S from './turnCredentials.mjs';

// Per-Room SQLite Durable Object (`SignalingRoomDO`) with WebSocket Hibernation.
const { DurableObject } = await import('cloudflare:workers').catch(() => ({
  DurableObject: class DurableObject {
    constructor(ctx, env) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

export { MAX_ICE_CANDIDATE_CHARS, MAX_PAYLOAD_BYTES, MAX_SDP_CHARS } from './turnCredentials.mjs';
export const P2P_ROOM_CODE_RE = /^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
export const P2P_PEER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_GUESTS_PER_ROOM = 16;
export const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
export const HOST_RECONNECT_GRACE_MS = 90 * 1000;
const RATE_WINDOW_MS = 10_000;
const GUEST_RATE_LIMIT = 120;
const HOST_RATE_LIMIT = 600;
const textEncoder = new TextEncoder();

const jsonRes = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
const errRes = (status, code, message) => jsonRes({ error: { code, message } }, status);
const wsUpgradeRes = (client) => {
  try {
    return new Response(null, { status: 101, webSocket: client });
  } catch {
    return { status: 101, ok: false, webSocket: client, headers: new Headers() };
  }
};
const sha256Bytes = async (text) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', textEncoder.encode(text)));

function constantTimeEqual(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function revokeSocketAuth(ws) {
  const att = ws.deserializeAttachment?.();
  if (!att?.authed || !S.isSocketOpen(ws)) return;
  try {
    ws.serializeAttachment?.({ ...att, authed: false });
  } catch {
    // Ignore closing sockets that reject attachment writes.
  }
}

const CREATE_SQL =
  'CREATE TABLE IF NOT EXISTS room_meta (id INTEGER PRIMARY KEY CHECK (id = 1), room_code TEXT NOT NULL, host_token_hash TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, host_connected INTEGER NOT NULL DEFAULT 0, host_disconnected_at INTEGER)';
const SELECT_SQL =
  'SELECT room_code, host_token_hash, created_at, expires_at, host_connected, host_disconnected_at FROM room_meta WHERE id = 1';
const UPSERT_SQL =
  'INSERT OR REPLACE INTO room_meta (id, room_code, host_token_hash, created_at, expires_at, host_connected, host_disconnected_at) VALUES (1, ?, ?, ?, ?, 0, NULL)';

export class SignalingRoomDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rateWindows = new WeakMap();
    ctx.blockConcurrencyWhile(async () => this.ctx.storage.sql.exec(CREATE_SQL));
  }

  now() {
    return typeof this.env?.nowMs === 'function' ? this.env.nowMs() : Date.now();
  }

  loadMeta() {
    return this.ctx.storage.sql.exec(SELECT_SQL).toArray()[0] ?? null;
  }

  loadActiveMeta(now) {
    const meta = this.loadMeta();
    return meta && meta.expires_at > now ? meta : null;
  }

  findSocket(tag, match, excludeWs = null) {
    for (const ws of this.ctx.getWebSockets(tag)) {
      if (ws === excludeWs || !S.isSocketOpen(ws)) continue;
      const att = ws.deserializeAttachment?.();
      if (att && match(att)) return ws;
    }
    return null;
  }

  getHostSocket(excludeWs = null) {
    return this.findSocket('host', (a) => a.role === 'host' && a.authed === true, excludeWs);
  }

  getGuestSocket(peerId) {
    return this.findSocket(peerId, (a) => a.role === 'guest' && a.peerId === peerId);
  }

  consumeRateLimit(ws, role, now) {
    const limit = role === 'host' ? HOST_RATE_LIMIT : GUEST_RATE_LIMIT;
    const entry = this.rateWindows.get(ws);
    if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
      this.rateWindows.set(ws, { windowStart: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/internal/create') {
      return this.handleCreate(request);
    }
    if (request.method === 'GET' && url.pathname === '/internal/ice') return this.handleIce();
    if (request.method === 'GET' && url.pathname === '/internal/ws') {
      return this.handleWebSocketUpgrade(request, url);
    }
    return errRes(404, 'NOT_FOUND', 'Unknown Durable Object endpoint.');
  }

  async handleCreate(request) {
    let body;
    try {
      body = await request.json();
    } catch {
      return errRes(400, 'INVALID_JSON', 'Expected JSON body.');
    }
    const roomCode = typeof body?.roomCode === 'string' ? body.roomCode : '';
    if (!P2P_ROOM_CODE_RE.test(roomCode)) return errRes(400, 'BAD_REQUEST', 'Invalid room code.');
    const now = this.now();
    if (this.loadActiveMeta(now)) return errRes(409, 'ROOM_CODE_CONFLICT', 'Room code active.');
    const hostToken = S.randomBase64Url(32);
    const expiresAt = now + ROOM_TTL_MS;
    this.ctx.storage.sql.exec(
      UPSERT_SQL,
      roomCode,
      S.bytesToHex(await sha256Bytes(hostToken)),
      now,
      expiresAt,
    );
    await this.ctx.storage.setAlarm(Math.min(expiresAt, now + HOST_RECONNECT_GRACE_MS));
    return jsonRes({ roomCode, hostToken, expiresAt }, 201);
  }

  async handleIce() {
    const now = this.now();
    const meta = this.loadActiveMeta(now);
    if (!meta) return errRes(404, 'P2P_ROOM_OFFLINE', 'P2P room is offline or expired.');
    const online = this.getHostSocket() !== null;
    const iceServers = online
      ? await S.buildIceServers(this.env, { peerId: `guest_${S.randomHex(4)}`, nowMs: now })
      : [];
    return jsonRes({ roomCode: meta.room_code, online, iceServers, expiresAt: meta.expires_at });
  }

  handleWebSocketUpgrade(request, url) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return errRes(426, 'UPGRADE_REQUIRED', 'Expected WebSocket upgrade.');
    }
    const meta = this.loadActiveMeta(this.now());
    if (!meta) return errRes(404, 'P2P_ROOM_OFFLINE', 'P2P room is offline or expired.');
    const role = url.searchParams.get('role');
    if (role !== 'host' && role !== 'guest') return errRes(400, 'BAD_REQUEST', 'Invalid role.');
    if (role === 'guest') {
      if (!this.getHostSocket()) return errRes(404, 'P2P_ROOM_OFFLINE', 'Room host is offline.');
      if (this.ctx.getWebSockets('guest').filter(S.isSocketOpen).length >= MAX_GUESTS_PER_ROOM) {
        return errRes(409, 'ROOM_FULL', 'Maximum guest signaling capacity reached.');
      }
    }
    const [client, server] = Object.values(new WebSocketPair());
    const peerId = role === 'host' ? 'host' : `guest_${S.randomHex(8)}`;
    this.ctx.acceptWebSocket(server, role === 'host' ? ['host'] : ['guest', peerId]);
    server.serializeAttachment({
      role,
      peerId,
      roomCode: meta.room_code,
      authed: role === 'guest',
      ...(role === 'guest' ? { joined: false } : {}),
    });
    return wsUpgradeRes(client);
  }

  async webSocketMessage(ws, message) {
    const att = ws.deserializeAttachment?.();
    if (!att || (att.role !== 'host' && att.role !== 'guest')) return S.safeCloseWs(ws, 1008);
    const now = this.now();
    const meta = this.loadActiveMeta(now);
    if (!meta) {
      S.sendWsJson(ws, {
        type: 'ROOM_CLOSED',
        roomCode: att.roomCode,
        code: 'P2P_ROOM_OFFLINE',
        reason: 'expired',
      });
      return S.safeCloseWs(ws, 1000, 'room_expired');
    }
    const parsed = S.parseSignalingJson(message);
    if (!parsed.ok) return S.sendWsError(ws, parsed.code, parsed.message);
    if (!this.consumeRateLimit(ws, att.role, now)) {
      return S.sendWsError(ws, 'RATE_LIMITED', 'Too many signaling messages.');
    }
    if (att.role === 'host') await this.handleHostMessage(ws, att, meta, parsed.msg, now);
    else this.handleGuestMessage(ws, att, meta, parsed.msg);
  }

  async handleHostMessage(ws, att, meta, msg, now) {
    if (msg.type === 'HOST_AUTH') {
      const okShape =
        msg.roomCode === meta.room_code &&
        typeof msg.hostToken === 'string' &&
        msg.hostToken.length >= 16 &&
        msg.hostToken.length <= 256;
      const verified =
        okShape &&
        constantTimeEqual(await sha256Bytes(msg.hostToken), S.hexToBytes(meta.host_token_hash));
      if (!verified) {
        S.sendWsError(ws, 'UNAUTHORIZED', 'Invalid host credentials.');
        return S.safeCloseWs(ws, 1008, 'unauthorized');
      }
      ws.serializeAttachment({ ...att, authed: true });
      for (const prev of this.ctx.getWebSockets('host')) {
        if (prev === ws) continue;
        revokeSocketAuth(prev);
        S.safeCloseWs(prev, 1000, 'replaced_by_host_reconnect');
      }
      const expiresAt = now + ROOM_TTL_MS;
      this.ctx.storage.sql.exec(
        'UPDATE room_meta SET expires_at = ?, host_connected = 1, host_disconnected_at = NULL WHERE id = 1',
        expiresAt,
      );
      await this.ctx.storage.setAlarm(expiresAt);
      return S.sendWsJson(ws, { type: 'HOST_READY', roomCode: meta.room_code, expiresAt });
    }
    if (!att.authed) {
      S.sendWsError(ws, 'UNAUTHORIZED', 'Host must authenticate with HOST_AUTH first.');
      return S.safeCloseWs(ws, 1008, 'unauthenticated');
    }
    if (msg.type === 'HOST_ANSWER' || msg.type === 'ICE_CANDIDATE') {
      const relay = S.buildHostRelayPayload(msg, P2P_PEER_ID_RE);
      if (!relay.ok) return S.sendWsError(ws, 'INVALID_MESSAGE', relay.message);
      const guest = this.getGuestSocket(relay.peerId);
      return guest
        ? S.sendWsJson(guest, relay.payload)
        : S.sendWsError(ws, 'PEER_NOT_FOUND', 'Guest not connected.');
    }
    if (
      msg.type === 'PEER_LEAVE' &&
      typeof msg.peerId === 'string' &&
      P2P_PEER_ID_RE.test(msg.peerId)
    ) {
      const guest = this.getGuestSocket(msg.peerId);
      if (guest) {
        S.sendWsJson(guest, {
          type: 'PEER_LEFT',
          peerId: msg.peerId,
          reason: 'host_disconnected_peer',
        });
        S.safeCloseWs(guest, 1000, 'host_disconnected_peer');
      }
      return;
    }
    if (msg.type === 'HOST_CLOSE') {
      const reason =
        typeof msg.reason === 'string' && msg.reason.length > 0 && msg.reason.length <= 128
          ? msg.reason
          : 'host_closed';
      return this.closeRoom(meta.room_code, 'HOST_CLOSED', reason);
    }
    S.sendWsError(ws, 'INVALID_MESSAGE', 'Unsupported host signaling message type.');
  }

  handleGuestMessage(ws, att, meta, msg) {
    // Strict guest<->host isolation: guest messages NEVER relay to other guests.
    const relay = S.buildGuestRelayPayload(msg, att.peerId, meta.room_code);
    if (!relay.ok) return S.sendWsError(ws, relay.code, relay.message);
    const hostWs = this.getHostSocket();
    if (!hostWs) return S.sendWsError(ws, 'P2P_ROOM_OFFLINE', 'Room host is offline.');
    if (relay.action === 'join') {
      ws.serializeAttachment({ ...att, joined: true });
      S.sendWsJson(ws, relay.payload);
      return S.sendWsJson(hostWs, relay.payload);
    }
    S.sendWsJson(hostWs, relay.payload);
    if (relay.action === 'leave') S.safeCloseWs(ws, 1000, 'peer_leave');
  }

  async webSocketClose(ws) {
    const att = ws.deserializeAttachment?.();
    if (!att) return;
    if (att.role === 'guest') {
      const hostWs = this.getHostSocket();
      if (hostWs)
        S.sendWsJson(hostWs, { type: 'PEER_LEFT', peerId: att.peerId, reason: 'disconnected' });
      return;
    }
    if (att.role === 'host' && att.authed && !this.getHostSocket(ws)) {
      const meta = this.loadMeta();
      if (!meta) return;
      const now = this.now();
      this.ctx.storage.sql.exec(
        'UPDATE room_meta SET host_connected = 0, host_disconnected_at = ? WHERE id = 1',
        now,
      );
      await this.ctx.storage.setAlarm(Math.min(meta.expires_at, now + HOST_RECONNECT_GRACE_MS));
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
    revokeSocketAuth(ws);
    S.safeCloseWs(ws, 1011, 'socket_error');
  }

  async closeRoom(roomCode, code, reason) {
    const notice = { type: 'ROOM_CLOSED', roomCode, code, reason };
    for (const sock of this.ctx.getWebSockets()) {
      S.sendWsJson(sock, notice);
      S.safeCloseWs(sock, 1000, reason);
    }
    this.ctx.storage.sql.exec('DELETE FROM room_meta');
    if (typeof this.ctx.storage.deleteAlarm === 'function') await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    const meta = this.loadMeta();
    if (!meta) return;
    const now = this.now();
    const hostOnline = this.getHostSocket() !== null;
    const ttlExpired = meta.expires_at <= now;
    const graceEnd = (meta.host_disconnected_at ?? meta.created_at) + HOST_RECONNECT_GRACE_MS;
    if (ttlExpired || (!hostOnline && graceEnd <= now)) {
      return this.closeRoom(
        meta.room_code,
        'P2P_ROOM_OFFLINE',
        ttlExpired ? 'ttl_expired' : 'host_timeout',
      );
    }
    await this.ctx.storage.setAlarm(
      hostOnline ? meta.expires_at : Math.min(meta.expires_at, graceEnd),
    );
  }
}
