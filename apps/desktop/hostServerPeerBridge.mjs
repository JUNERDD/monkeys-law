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

/**
 * Maintains at most one loopback WebSocket per validated peerSlot (`'host'` or
 * `'guest-1'..'guest-16'`), forwarding text and Uint8Array binary frames.
 */
export function createPeerSocketBridge({ getWsUrl, emitEvent }) {
  const peerSockets = new Map();

  function closeAll(code = 1000, reason = 'host_closed') {
    for (const entry of peerSockets.values()) {
      safeCloseSocket(entry.ws, code, reason);
    }
    peerSockets.clear();
  }

  function openPeerSocket(peerSlot) {
    if (!isValidPeerSlot(peerSlot)) {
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
      safeCloseSocket(existing.ws, 1000, 'reopen_slot');
    }

    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    const entry = { ws, syntheticIp: syntheticIpForPeerSlot(peerSlot), superseded: false };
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
    if (!isValidPeerSlot(peerSlot)) return;
    const entry = peerSockets.get(peerSlot);
    if (!entry || entry.ws.readyState !== WebSocket.OPEN) return;
    if (typeof frame === 'string') {
      entry.ws.send(frame);
    } else if (frame instanceof Uint8Array) {
      entry.ws.send(frame);
    } else if (ArrayBuffer.isView(frame)) {
      entry.ws.send(new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength));
    } else if (frame instanceof ArrayBuffer) {
      entry.ws.send(new Uint8Array(frame));
    }
  }

  function closePeerSocket(peerSlot, code, reason) {
    if (!isValidPeerSlot(peerSlot)) return;
    const entry = peerSockets.get(peerSlot);
    if (!entry) return;
    peerSockets.delete(peerSlot);
    safeCloseSocket(entry.ws, code, reason);
  }

  return {
    openPeerSocket,
    sendPeerFrame,
    closePeerSocket,
    closeAll,
    getActiveSlotCount: () => peerSockets.size,
  };
}
