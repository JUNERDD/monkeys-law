import { isValidPeerSlot, syntheticIpForPeerSlot } from './hostServerPolicy.mjs';

const PEER_OPEN_TIMEOUT_MS = 10_000;

function normalizeCloseCode(code) {
  if (typeof code !== 'number' || !Number.isInteger(code)) return 1000;
  return code === 1000 || (code >= 3000 && code <= 4999) ? code : 1000;
}

function normalizeCloseReason(reason) {
  if (typeof reason !== 'string' || !reason) return '';
  let truncated = reason;
  while (Buffer.byteLength(truncated, 'utf8') > 123) {
    truncated = truncated.slice(0, -1);
  }
  return truncated;
}

function safeCloseSocket(ws, code, reason) {
  try {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(normalizeCloseCode(code), normalizeCloseReason(reason));
    }
  } catch {
    // Ignore close errors on already-closing sockets.
  }
}

function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

function isAllowedGuestTextFrame(frame, activeRoomCode) {
  let parsed;
  try {
    parsed = JSON.parse(frame);
  } catch {
    return false;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return false;
  }
  const type = typeof parsed.type === 'string' ? parsed.type.trim().toUpperCase() : '';
  if (type !== 'JOIN_ROOM') {
    return true;
  }
  const expected = normalizeRoomCode(activeRoomCode);
  const requested = normalizeRoomCode(parsed.roomCode);
  return expected !== null && requested !== null && requested === expected;
}

/**
 * Maintains at most one loopback WebSocket per validated peerSlot (`'host'` or
 * `'guest-1'..'guest-16'`), injecting per-slot forwarded headers, blocking
 * unauthorized guest `JOIN_ROOM` frames, and forwarding text/binary payloads.
 */
export function createPeerSocketBridge({ getWsUrl, getActiveRoomCode, emitEvent }) {
  const peerSockets = new Map();

  function closeAll(code = 1000, reason = 'host_closed') {
    const closeCode = normalizeCloseCode(code);
    const closeReason = normalizeCloseReason(reason);
    const entries = Array.from(peerSockets.entries());
    peerSockets.clear();
    for (const [peerSlot, entry] of entries) {
      entry.superseded = true;
      entry.abortOpen?.(closeCode, closeReason);
      safeCloseSocket(entry.ws, closeCode, closeReason);
      emitEvent({ peerSlot, kind: 'close', code: closeCode, reason: closeReason });
    }
  }

  function openPeerSocket(peerSlot) {
    if (!isValidPeerSlot(peerSlot)) {
      return Promise.reject(new Error('FORBIDDEN'));
    }
    const syntheticIp = syntheticIpForPeerSlot(peerSlot);
    if (!syntheticIp) {
      return Promise.reject(new Error('FORBIDDEN'));
    }
    const wsUrl = getWsUrl();
    if (!wsUrl) {
      return Promise.reject(new Error('HOST_UNAVAILABLE'));
    }

    const existing = peerSockets.get(peerSlot);
    if (existing) {
      existing.superseded = true;
      peerSockets.delete(peerSlot);
      existing.abortOpen?.(1000, 'reopen_slot');
      safeCloseSocket(existing.ws, 1000, 'reopen_slot');
    }

    const ws = new WebSocket(wsUrl, {
      headers: {
        'x-forwarded-for': syntheticIp,
        'x-forwarded-proto': 'https',
      },
    });
    ws.binaryType = 'arraybuffer';
    const entry = { ws, syntheticIp, superseded: false, abortOpen: null };
    peerSockets.set(peerSlot, entry);

    return new Promise((resolve, reject) => {
      let opened = false;
      const openTimer = setTimeout(() => {
        if (!opened) {
          opened = true;
          safeCloseSocket(ws, 1001, 'open_timeout');
          reject(new Error('Local host socket timed out while opening.'));
        }
      }, PEER_OPEN_TIMEOUT_MS);

      entry.abortOpen = (closeCode, closeReason) => {
        if (!opened) {
          opened = true;
          clearTimeout(openTimer);
          reject(
            new Error(
              `Local host socket closed before opening (${closeCode}${closeReason ? `: ${closeReason}` : ''}).`,
            ),
          );
        }
      };

      ws.addEventListener('open', () => {
        if (entry.superseded) {
          clearTimeout(openTimer);
          safeCloseSocket(ws, 1000, 'superseded');
          if (!opened) {
            opened = true;
            reject(new Error('Local host socket was superseded.'));
          }
          return;
        }
        if (!opened) {
          opened = true;
          clearTimeout(openTimer);
          emitEvent({ peerSlot, kind: 'open' });
          resolve();
        }
      });

      ws.addEventListener('message', (msgEvent) => {
        if (entry.superseded) return;
        const raw = msgEvent.data;
        if (typeof raw === 'string') {
          emitEvent({ peerSlot, kind: 'message', data: raw });
        } else if (raw instanceof ArrayBuffer) {
          emitEvent({ peerSlot, kind: 'message', data: new Uint8Array(raw) });
        } else if (ArrayBuffer.isView(raw)) {
          emitEvent({
            peerSlot,
            kind: 'message',
            data: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength),
          });
        }
      });

      ws.addEventListener('error', () => {
        if (!entry.superseded) {
          emitEvent({ peerSlot, kind: 'error', reason: 'Local host socket error.' });
        }
        if (!opened) {
          opened = true;
          clearTimeout(openTimer);
          reject(new Error('Local host socket failed to connect.'));
        }
      });

      ws.addEventListener('close', (closeEvent) => {
        if (peerSockets.get(peerSlot) === entry) {
          peerSockets.delete(peerSlot);
        }
        if (!opened) {
          opened = true;
          clearTimeout(openTimer);
          reject(new Error(`Local host socket closed before opening (${closeEvent.code}).`));
        }
        if (!entry.superseded) {
          emitEvent({
            peerSlot,
            kind: 'close',
            code: closeEvent.code,
            reason: closeEvent.reason,
          });
        }
      });
    });
  }

  function sendPeerFrame(peerSlot, frame) {
    if (!isValidPeerSlot(peerSlot)) return false;
    const entry = peerSockets.get(peerSlot);
    if (!entry || entry.ws.readyState !== WebSocket.OPEN) return false;
    if (typeof frame === 'string') {
      if (peerSlot !== 'host') {
        const activeRoomCode = typeof getActiveRoomCode === 'function' ? getActiveRoomCode() : null;
        if (!isAllowedGuestTextFrame(frame, activeRoomCode)) {
          return false;
        }
      }
      entry.ws.send(frame);
      return true;
    }
    if (frame instanceof Uint8Array) {
      entry.ws.send(frame);
      return true;
    }
    if (ArrayBuffer.isView(frame)) {
      entry.ws.send(new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength));
      return true;
    }
    if (frame instanceof ArrayBuffer) {
      entry.ws.send(new Uint8Array(frame));
      return true;
    }
    return false;
  }

  function closePeerSocket(peerSlot, code, reason) {
    if (!isValidPeerSlot(peerSlot)) return;
    const entry = peerSockets.get(peerSlot);
    if (!entry) return;
    entry.superseded = true;
    peerSockets.delete(peerSlot);
    entry.abortOpen?.(normalizeCloseCode(code), normalizeCloseReason(reason));
    safeCloseSocket(entry.ws, code, reason);
  }

  return {
    openPeerSocket,
    sendPeerFrame,
    closePeerSocket,
    closeAll,
    hasPeerSocket: (peerSlot) => peerSockets.has(peerSlot),
    getActiveSlotCount: () => peerSockets.size,
  };
}
