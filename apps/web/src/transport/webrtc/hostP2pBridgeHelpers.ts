import { BIN_V1_OP_INPUT, BIN_V1_OP_PING } from '@monkeys-law/shared';
import type { P2pIceCandidatePayload } from '@monkeys-law/shared';
import { sendDataChannelBytes } from '../wsTypes.js';
import type { P2pPathType, RtcDataChannelLike, RtcPeerConnectionLike } from '../wsTypes.js';
import {
  HostDualChannelTracker,
  decodeP2pFrame,
  encodeP2pJsonWsFrame,
} from './dualChannelCodec.js';
import type { P2pRestRpcRequest } from './dualChannelCodec.js';

// Pure Host P2P Bridge Slot Allocation, Framing, Backpressure & Stats Helpers

export type DesktopHostPeerSlot = 'host' | `guest-${number}`;

export interface HostGuestPeer {
  readonly peerId: string;
  readonly slot: DesktopHostPeerSlot;
  readonly pc: RtcPeerConnectionLike;
  readonly reliableCh: RtcDataChannelLike;
  readonly unreliableCh: RtcDataChannelLike;
  readonly tracker: HostDualChannelTracker;
  connected: boolean;
  localRequested: boolean;
  localOpen: boolean;
  remoteDescSet: boolean;
  pathType: P2pPathType;
  lastInputSeq: number;
  inflightRpcs: number;
  iceGraceTimer: ReturnType<typeof setTimeout> | null;
  readonly pendingIce: P2pIceCandidatePayload[];
  readonly pendingLocal: Array<string | Uint8Array>;
}

export function createHostGuestPeerRecord(
  peerId: string,
  slot: DesktopHostPeerSlot,
  pc: RtcPeerConnectionLike,
  reliableCh: RtcDataChannelLike,
  unreliableCh: RtcDataChannelLike,
  earlyIce: readonly P2pIceCandidatePayload[],
): HostGuestPeer {
  return {
    peerId,
    slot,
    pc,
    reliableCh,
    unreliableCh,
    tracker: new HostDualChannelTracker(),
    connected: false,
    localRequested: false,
    localOpen: false,
    remoteDescSet: false,
    pathType: 'unknown',
    lastInputSeq: 0,
    inflightRpcs: 0,
    iceGraceTimer: null,
    pendingIce: [...earlyIce],
    pendingLocal: [],
  };
}

export interface HostP2pBridgeStats {
  readonly connectedGuests: number;
  readonly directCount: number;
  readonly relayCount: number;
  readonly signalingConnected: boolean;
  readonly signalingExpired?: boolean;
}

export function sameHostBridgeStats(a: HostP2pBridgeStats, b: HostP2pBridgeStats): boolean {
  return (
    a.connectedGuests === b.connectedGuests &&
    a.directCount === b.directCount &&
    a.relayCount === b.relayCount &&
    a.signalingConnected === b.signalingConnected &&
    Boolean(a.signalingExpired) === Boolean(b.signalingExpired)
  );
}

export function allocateGuestSlot(
  occupied: ReadonlyMap<DesktopHostPeerSlot, unknown>,
  maxPeers: number,
): DesktopHostPeerSlot | null {
  for (let i = 1; i <= maxPeers; i++) {
    const slot: DesktopHostPeerSlot = `guest-${i}`;
    if (!occupied.has(slot)) return slot;
  }
  return null;
}

export function computeHostBridgeStats(
  peers: Iterable<{ readonly connected: boolean; readonly pathType: string }>,
  signalingConnected: boolean,
  signalingExpired = false,
): HostP2pBridgeStats {
  let connectedGuests = 0;
  let directCount = 0;
  let relayCount = 0;
  for (const p of peers) {
    if (!p.connected) continue;
    connectedGuests += 1;
    if (p.pathType === 'direct') directCount += 1;
    else if (p.pathType === 'relay') relayCount += 1;
  }
  return { connectedGuests, directCount, relayCount, signalingConnected, signalingExpired };
}

export type HostChannelSendResult = 'ok' | 'skip' | 'backpressure' | 'error';

export function sendChannelBytesGuarded(
  channels: { readonly reliableCh: RtcDataChannelLike; readonly unreliableCh: RtcDataChannelLike },
  target: RtcDataChannelLike,
  maxBufferedBytes: number,
  framed: Uint8Array,
): HostChannelSendResult {
  const over = (): boolean =>
    channels.reliableCh.bufferedAmount > maxBufferedBytes ||
    channels.unreliableCh.bufferedAmount > maxBufferedBytes;
  if (over()) return 'backpressure';
  if (target.readyState !== 'open') return 'skip';
  try {
    sendDataChannelBytes(target, framed);
  } catch {
    return 'error';
  }
  return over() ? 'backpressure' : 'ok';
}

export type GuestInboundAction =
  | { readonly kind: 'local_frame'; readonly data: string | Uint8Array }
  | { readonly kind: 'rest_rpc'; readonly request: P2pRestRpcRequest }
  | { readonly kind: 'reject'; readonly reason: string }
  | null;

function validateGuestJsonWsFrame(json: string, expectedRoomCode?: string): GuestInboundAction {
  if (expectedRoomCode === undefined) return { kind: 'local_frame', data: json };
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rec = parsed as Record<string, unknown>;
  if (rec.type === 'JOIN_ROOM') {
    const expected = expectedRoomCode.trim().toUpperCase();
    const actual = typeof rec.roomCode === 'string' ? rec.roomCode.trim().toUpperCase() : '';
    if (!expected || actual !== expected)
      return { kind: 'reject', reason: 'invalid_join_room_code' };
  }
  return { kind: 'local_frame', data: json };
}

/** Decodes an inbound guest DataChannel frame, enforcing `JOIN_ROOM.roomCode` and input ordering. */
export function classifyGuestInboundFrame(
  data: unknown,
  reliableChannel: boolean,
  inputTracker: { lastInputSeq: number },
  expectedRoomCode?: string,
): GuestInboundAction {
  const frame = decodeP2pFrame(data);
  if (!frame || (!reliableChannel && frame.kind !== 'unreliable_bin')) return null;
  if (frame.kind === 'json_ws') return validateGuestJsonWsFrame(frame.json, expectedRoomCode);
  if (frame.kind === 'reliable_bin') return { kind: 'local_frame', data: frame.payload };
  if (frame.kind === 'rest_rpc_req') return { kind: 'rest_rpc', request: frame.request };
  if (frame.kind === 'unreliable_bin') {
    const op = frame.payload[0];
    if (op === BIN_V1_OP_INPUT) {
      if (frame.seq > 0 && frame.seq <= inputTracker.lastInputSeq) return null;
      if (frame.seq > 0) inputTracker.lastInputSeq = frame.seq;
      return { kind: 'local_frame', data: frame.payload };
    }
    if (op === BIN_V1_OP_PING) return { kind: 'local_frame', data: frame.payload };
  }
  return null;
}

/** Routes outbound host-server frames across guest DataChannels with backpressure protection. */
export function sendHostOutboundToGuest(
  channels: { readonly reliableCh: RtcDataChannelLike; readonly unreliableCh: RtcDataChannelLike },
  tracker: HostDualChannelTracker,
  maxBufferedBytes: number,
  data: string | Uint8Array,
): HostChannelSendResult {
  let target = channels.reliableCh;
  let framed: Uint8Array;
  if (typeof data === 'string') {
    framed = encodeP2pJsonWsFrame(data);
  } else {
    const routed = tracker.encodeServerBinaryFrame(data);
    if (!routed) return 'skip';
    framed = routed.framed;
    if (routed.channel === 'unreliable' && channels.unreliableCh.readyState === 'open') {
      target = channels.unreliableCh;
    }
  }
  return sendChannelBytesGuarded(channels, target, maxBufferedBytes, framed);
}
