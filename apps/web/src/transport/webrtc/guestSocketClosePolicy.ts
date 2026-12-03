import { BIN_V1_OP_INPUT, BIN_V1_OP_PING } from '@monkeys-law/shared';
import type { P2pSignalingErrorCode } from '@monkeys-law/shared';
import { ApiClientError } from '../httpJson.js';
import * as Ws from '../wsTypes.js';
import * as Codec from './dualChannelCodec.js';

// Pure Close-Code Classification & Dual-Channel Framing Helpers for Guest WebRTC Socket

export interface GuestSocketCloseDecision {
  readonly code: number;
  readonly reason: string;
}

export interface EncodedGuestOutboundFrame {
  readonly preferUnreliable: boolean;
  readonly framed: Uint8Array;
}

export interface GuestReliableFrameHandlers {
  readonly tracker: Codec.GuestDualChannelTracker;
  readonly onMessage: (data: string | Uint8Array) => void;
  readonly onUnreliable: (epoch: number, seq: number, payload: Uint8Array) => void;
  readonly onRestRpcResponse: (response: Codec.P2pRestRpcResponse) => void;
}

/** Sends bytes over a WebRTC DataChannel when open, swallowing transport errors cleanly. */
export function trySendOnDataChannel(ch: Ws.RtcDataChannelLike | null, bytes: Uint8Array): boolean {
  if (!ch || ch.readyState !== 'open') return false;
  try {
    Ws.sendDataChannelBytes(ch, bytes);
    return true;
  } catch {
    return false;
  }
}

/** Dispatches a decoded `ml-reliable` guest inbound frame to its matching handler. */
export function dispatchGuestReliableFrame(
  raw: unknown,
  handlers: GuestReliableFrameHandlers,
): void {
  const frame = Codec.decodeP2pFrame(raw);
  if (!frame) return;
  if (frame.kind === 'json_ws') handlers.onMessage(frame.json);
  else if (frame.kind === 'reliable_bin') {
    handlers.tracker.acceptReliable(frame.baselineEpoch, frame.wireSeq);
    handlers.onMessage(frame.payload);
  } else if (frame.kind === 'unreliable_bin') {
    handlers.onUnreliable(frame.baselineEpoch, frame.seq, frame.payload);
  } else if (frame.kind === 'rest_rpc_res') {
    handlers.onRestRpcResponse(frame.response);
  }
}

/** Encodes a guest-to-host WebSocket payload into its dual-channel P2P wire frame. */
export function encodeGuestOutboundFrame(
  data: string | Uint8Array | ArrayBuffer,
  nextInputSeq: () => number,
): EncodedGuestOutboundFrame | null {
  if (typeof data === 'string') {
    return { preferUnreliable: false, framed: Codec.encodeP2pJsonWsFrame(data) };
  }
  const bytes = Codec.toUint8Array(data);
  if (!bytes || bytes.byteLength === 0) return null;
  if (bytes[0] === BIN_V1_OP_INPUT || bytes[0] === BIN_V1_OP_PING) {
    const seq = bytes[0] === BIN_V1_OP_INPUT ? nextInputSeq() : 0;
    return { preferUnreliable: true, framed: Codec.encodeP2pUnreliableBinFrame(0, seq, bytes) };
  }
  return { preferUnreliable: false, framed: Codec.encodeP2pReliableBinFrame(0, 0, bytes) };
}

const ALWAYS_TERMINAL_SIGNALING_CODES: ReadonlySet<P2pSignalingErrorCode> = new Set([
  'ROOM_NOT_FOUND',
  'HOST_CLOSED',
]);

const INITIAL_JOIN_TERMINAL_SIGNALING_CODES: ReadonlySet<P2pSignalingErrorCode> = new Set([
  'P2P_ROOM_OFFLINE',
  'ROOM_NOT_FOUND',
  'HOST_CLOSED',
  'ROOM_FULL',
]);

/**
 * Classifies an error from `fetchGuestIceConfig` into a close `(code, reason)` pair.
 * Authoritative `404` room-deleted errors stay terminal (`4004`) even during reconnect,
 * whereas transient host-reconnecting (`200 { online: false }`) and signaling outages
 * downgrade to retryable `1006` when `isReconnect` is true so `reconnectToken` survives.
 */
export function resolveIceFetchCloseDecision(
  err: unknown,
  isReconnect: boolean,
): GuestSocketCloseDecision {
  if (err instanceof ApiClientError) {
    if (err.status === 404 && (err.code === 'P2P_ROOM_OFFLINE' || err.code === 'ROOM_NOT_FOUND')) {
      return { code: 4004, reason: 'P2P_ROOM_OFFLINE' };
    }
    if (err.code === 'BAD_REQUEST') {
      return { code: 4004, reason: 'BAD_REQUEST' };
    }
    if (err.code === 'P2P_HOST_RECONNECTING') {
      return isReconnect
        ? { code: 1006, reason: 'P2P_HOST_RECONNECTING' }
        : { code: 4004, reason: 'P2P_ROOM_OFFLINE' };
    }
    if (isReconnect) {
      return { code: 1006, reason: err.code || 'P2P_SIGNALING_FAILED' };
    }
    return { code: 4004, reason: err.code || 'P2P_SIGNALING_FAILED' };
  }
  return { code: isReconnect ? 1006 : 4004, reason: 'P2P_SIGNALING_FAILED' };
}

/**
 * Classifies a pre-open `SIGNALING_ERROR` message into a close `(code, reason)` pair.
 * `ROOM_NOT_FOUND` and `HOST_CLOSED` are always terminal (`4004`).
 * `P2P_ROOM_OFFLINE` (host temporarily reconnecting within DO grace) and `ROOM_FULL`
 * (transient full-slot overlap during host 6s ICE grace) retry via `1006` on reconnect
 * while terminating immediately (`4004`) on initial joins.
 */
export function resolveSignalingErrorCloseDecision(
  code: P2pSignalingErrorCode,
  isReconnect: boolean,
): GuestSocketCloseDecision {
  if (ALWAYS_TERMINAL_SIGNALING_CODES.has(code)) {
    return { code: 4004, reason: code };
  }
  if (isReconnect) {
    const reason =
      code === 'P2P_ROOM_OFFLINE' || code === 'ROOM_FULL' ? code : 'P2P_SIGNALING_FAILED';
    return { code: 1006, reason };
  }
  return {
    code: 4004,
    reason: INITIAL_JOIN_TERMINAL_SIGNALING_CODES.has(code) ? code : 'P2P_SIGNALING_FAILED',
  };
}

/** Classifies pre-open handshake timeout / ICE failure / DataChannel close for initial vs reconnect. */
export function resolvePreOpenFailureCode(opened: boolean, isReconnect: boolean): number {
  return opened || isReconnect ? 1006 : 4004;
}

/** Returns true when `ROOM_CLOSED` is signaling-only expiry on an already-open WebRTC link. */
export function shouldPreserveLivePeerOnRoomClosed(
  opened: boolean,
  code?: P2pSignalingErrorCode,
): boolean {
  return opened && code === 'P2P_ROOM_OFFLINE';
}

/** Returns true when ICE has not recovered to `connected` or `completed` after an ICE restart. */
export function isIceRestartUnrecovered(state?: RTCIceConnectionState): boolean {
  return state !== 'connected' && state !== 'completed';
}
