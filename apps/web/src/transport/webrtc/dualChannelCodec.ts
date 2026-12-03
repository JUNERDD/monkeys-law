import {
  BIN_V1_OP_SNAPSHOT,
  BIN_V1_OP_SNAPSHOT_DELTA,
  MAX_BINARY_SNAPSHOT_BYTES,
  decodeBinarySnapshot,
  inspectBinaryServerFrameForP2p,
  isPlainRecord,
} from '@monkeys-law/shared';
import type { RtcDataChannelLike, RtcPeerConnectionLike } from '../wsTypes.js';

export type {
  P2pPathType,
  PeerConnectionFactory,
  RtcDataChannelLike,
  RtcPeerConnectionLike,
} from '../wsTypes.js';
export { detectIcePathType, sendDataChannelBytes } from '../wsTypes.js';

// ---------------------------------------------------------------------------
// Pre-Negotiated Dual-DataChannel Framing & Monotonic Baseline Epoch Guard
// ---------------------------------------------------------------------------

export const ML_RELIABLE_LABEL = 'ml-reliable' as const;
export const ML_RELIABLE_ID = 0 as const;
export const ML_RELIABLE_CHANNEL_INIT: Readonly<RTCDataChannelInit> = Object.freeze({
  ordered: true,
  negotiated: true,
  id: ML_RELIABLE_ID,
});

export const ML_UNRELIABLE_LABEL = 'ml-unreliable' as const;
export const ML_UNRELIABLE_ID = 1 as const;
export const ML_UNRELIABLE_CHANNEL_INIT: Readonly<RTCDataChannelInit> = Object.freeze({
  ordered: false,
  maxRetransmits: 0,
  negotiated: true,
  id: ML_UNRELIABLE_ID,
});

export const P2P_TAG_JSON_WS = 0x01 as const;
export const P2P_TAG_RELIABLE_BIN = 0x02 as const;
export const P2P_TAG_UNRELIABLE_BIN = 0x03 as const;
export const P2P_TAG_REST_RPC_REQ = 0x10 as const;
export const P2P_TAG_REST_RPC_RES = 0x11 as const;

export const P2P_BIN_HEADER_BYTES = 7;
export const P2P_MAX_JSON_WS_BYTES = 256 * 1024;
export const P2P_MAX_BIN_PAYLOAD_BYTES = MAX_BINARY_SNAPSHOT_BYTES;
export const P2P_MAX_REST_RPC_REQ_BYTES = 24 * 1024;
export const P2P_MAX_REST_RPC_RES_BYTES = 300 * 1024;

export interface P2pRestRpcRequest {
  readonly id: string;
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface P2pRestRpcResponse {
  readonly id: string;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export type DecodedP2pFrame =
  | { readonly kind: 'json_ws'; readonly json: string }
  | {
      readonly kind: 'reliable_bin';
      readonly baselineEpoch: number;
      readonly wireSeq: number;
      readonly payload: Uint8Array;
    }
  | {
      readonly kind: 'unreliable_bin';
      readonly baselineEpoch: number;
      readonly seq: number;
      readonly payload: Uint8Array;
    }
  | { readonly kind: 'rest_rpc_req'; readonly request: P2pRestRpcRequest }
  | { readonly kind: 'rest_rpc_res'; readonly response: P2pRestRpcResponse };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export const nextBaselineEpoch = (current: number): number => (Math.trunc(current) + 1) & 0xffff;

export function createDualDataChannels(pc: RtcPeerConnectionLike): {
  readonly reliableCh: RtcDataChannelLike;
  readonly unreliableCh: RtcDataChannelLike;
} {
  const reliableCh = pc.createDataChannel(ML_RELIABLE_LABEL, ML_RELIABLE_CHANNEL_INIT);
  const unreliableCh = pc.createDataChannel(ML_UNRELIABLE_LABEL, ML_UNRELIABLE_CHANNEL_INIT);
  reliableCh.binaryType = 'arraybuffer';
  unreliableCh.binaryType = 'arraybuffer';
  return { reliableCh, unreliableCh };
}

export function toUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}

function encodeTaggedUtf8(tag: number, text: string, maxBytes: number): Uint8Array {
  const encoded = textEncoder.encode(text);
  if (encoded.byteLength > maxBytes) {
    throw new RangeError(`P2P frame (0x${tag.toString(16)}) exceeds ${maxBytes} bytes.`);
  }
  const out = new Uint8Array(1 + encoded.byteLength);
  out[0] = tag;
  out.set(encoded, 1);
  return out;
}

function encodeTaggedBin(
  tag: number,
  baselineEpoch: number,
  seq: number,
  payload: Uint8Array,
): Uint8Array {
  if (payload.byteLength === 0 || payload.byteLength > P2P_MAX_BIN_PAYLOAD_BYTES) {
    throw new RangeError(`P2P binary payload size ${payload.byteLength} out of bounds.`);
  }
  const out = new Uint8Array(P2P_BIN_HEADER_BYTES + payload.byteLength);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  out[0] = tag;
  view.setUint16(1, baselineEpoch & 0xffff, true);
  view.setUint32(3, seq >>> 0, true);
  out.set(payload, P2P_BIN_HEADER_BYTES);
  return out;
}

export const encodeP2pJsonWsFrame = (jsonText: string): Uint8Array =>
  encodeTaggedUtf8(P2P_TAG_JSON_WS, jsonText, P2P_MAX_JSON_WS_BYTES);

export const encodeP2pReliableBinFrame = (
  baselineEpoch: number,
  wireSeq: number,
  payload: Uint8Array,
): Uint8Array => encodeTaggedBin(P2P_TAG_RELIABLE_BIN, baselineEpoch, wireSeq, payload);

export const encodeP2pUnreliableBinFrame = (
  baselineEpoch: number,
  seq: number,
  payload: Uint8Array,
): Uint8Array => encodeTaggedBin(P2P_TAG_UNRELIABLE_BIN, baselineEpoch, seq, payload);

export const encodeP2pRestRpcRequest = (req: P2pRestRpcRequest): Uint8Array =>
  encodeTaggedUtf8(P2P_TAG_REST_RPC_REQ, JSON.stringify(req), P2P_MAX_REST_RPC_REQ_BYTES);

export const encodeP2pRestRpcResponse = (res: P2pRestRpcResponse): Uint8Array =>
  encodeTaggedUtf8(P2P_TAG_REST_RPC_RES, JSON.stringify(res), P2P_MAX_REST_RPC_RES_BYTES);

function parseStringRecord(raw: unknown): Record<string, string> | null {
  if (!isPlainRecord(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string') return null;
    out[k] = v;
  }
  return out;
}

function decodeUtf8Text(bytes: Uint8Array, maxBytes: number): string | null {
  const len = bytes.byteLength - 1;
  if (len <= 0 || len > maxBytes) return null;
  try {
    return textDecoder.decode(bytes.subarray(1));
  } catch {
    return null;
  }
}

export function decodeP2pFrame(raw: unknown): DecodedP2pFrame | null {
  const bytes = toUint8Array(raw);
  if (!bytes || bytes.byteLength < 2) return null;
  const tag = bytes[0];
  if (tag === P2P_TAG_JSON_WS) {
    const json = decodeUtf8Text(bytes, P2P_MAX_JSON_WS_BYTES);
    return json !== null ? { kind: 'json_ws', json } : null;
  }
  if (tag === P2P_TAG_RELIABLE_BIN || tag === P2P_TAG_UNRELIABLE_BIN) {
    const payloadLen = bytes.byteLength - P2P_BIN_HEADER_BYTES;
    if (payloadLen <= 0 || payloadLen > P2P_MAX_BIN_PAYLOAD_BYTES) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const baselineEpoch = view.getUint16(1, true);
    const seq = view.getUint32(3, true);
    const payload = bytes.subarray(P2P_BIN_HEADER_BYTES);
    return tag === P2P_TAG_RELIABLE_BIN
      ? { kind: 'reliable_bin', baselineEpoch, wireSeq: seq, payload }
      : { kind: 'unreliable_bin', baselineEpoch, seq, payload };
  }
  if (tag !== P2P_TAG_REST_RPC_REQ && tag !== P2P_TAG_REST_RPC_RES) return null;
  const maxBytes =
    tag === P2P_TAG_REST_RPC_REQ ? P2P_MAX_REST_RPC_REQ_BYTES : P2P_MAX_REST_RPC_RES_BYTES;
  const text = decodeUtf8Text(bytes, maxBytes);
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;
  const { id, headers, body } = parsed;
  if (typeof id !== 'string' || !id || id.length > 64) return null;

  if (tag === P2P_TAG_REST_RPC_REQ) {
    const { method, path } = parsed;
    const cleanHeaders = headers === undefined ? undefined : parseStringRecord(headers);
    if (
      (method !== 'GET' && method !== 'POST') ||
      typeof path !== 'string' ||
      !path ||
      path.length > 256 ||
      (body !== undefined && typeof body !== 'string') ||
      (headers !== undefined && !cleanHeaders)
    ) {
      return null;
    }
    return {
      kind: 'rest_rpc_req',
      request: {
        id,
        method,
        path,
        ...(cleanHeaders ? { headers: cleanHeaders } : {}),
        ...(body !== undefined ? { body } : {}),
      },
    };
  }
  const { status } = parsed;
  const cleanHeaders = parseStringRecord(headers);
  if (
    typeof status !== 'number' ||
    !Number.isInteger(status) ||
    status < 100 ||
    status > 599 ||
    typeof body !== 'string' ||
    !cleanHeaders
  ) {
    return null;
  }
  return { kind: 'rest_rpc_res', response: { id, status, headers: cleanHeaders, body } };
}

function skipVaruint(bytes: Uint8Array, start: number): number {
  let offset = start;
  for (let i = 0; i < 8; i++) {
    if (offset >= bytes.byteLength) return -1;
    if ((bytes[offset++]! & 0x80) === 0) return offset;
  }
  return -1;
}

/** Extracts `pveStateMode` (`0=NONE`, `1=UNCHANGED`, `2=UPDATED`) from a `0x93` header. */
export function readDeltaPveStateMode(bytes: Uint8Array): number | null {
  if (bytes.byteLength < 4 || bytes[0] !== BIN_V1_OP_SNAPSHOT_DELTA) return null;
  const afterSeq = skipVaruint(bytes, 1);
  if (afterSeq < 0) return null;
  const afterDropped = skipVaruint(bytes, afterSeq);
  if (afterDropped < 0 || afterDropped >= bytes.byteLength) return null;
  return (bytes[afterDropped]! >> 4) & 0x03;
}

/** Guest-side monotonic epoch + wireSeq guard preventing delta desync or interpolation rewind. */
export class GuestDualChannelTracker {
  private ackedBaselineEpoch: number | null = null;
  private maxUnreliableWireSeq = 0;
  private droppedUnreliableCount = 0;

  reset(): void {
    this.ackedBaselineEpoch = null;
    this.maxUnreliableWireSeq = 0;
    this.droppedUnreliableCount = 0;
  }
  getAckedBaselineEpoch = (): number | null => this.ackedBaselineEpoch;
  getMaxUnreliableWireSeq = (): number => this.maxUnreliableWireSeq;
  getDroppedUnreliableCount = (): number => this.droppedUnreliableCount;

  acceptReliable(baselineEpoch: number, wireSeq: number): void {
    this.ackedBaselineEpoch = baselineEpoch & 0xffff;
    this.maxUnreliableWireSeq = wireSeq >>> 0;
  }

  acceptUnreliable(frameEpoch: number, seq: number): boolean {
    const normEpoch = frameEpoch & 0xffff;
    const normSeq = seq >>> 0;
    if (
      this.ackedBaselineEpoch === null ||
      normEpoch !== this.ackedBaselineEpoch ||
      normSeq <= this.maxUnreliableWireSeq
    ) {
      this.droppedUnreliableCount += 1;
      return false;
    }
    this.maxUnreliableWireSeq = normSeq;
    return true;
  }
}

/** Host-side per-peer binary frame classifier managing `baselineEpoch` and PvE->PvP transitions. */
export class HostDualChannelTracker {
  private baselineEpoch = 0;
  private hadPveState = false;

  getBaselineEpoch = (): number => this.baselineEpoch;

  encodeServerBinaryFrame(
    bytes: Uint8Array,
  ): { readonly channel: 'reliable' | 'unreliable'; readonly framed: Uint8Array } | null {
    const inspected = inspectBinaryServerFrameForP2p(bytes);
    if (inspected.kind === 'invalid') return null;
    if (inspected.kind === 'pong') {
      return {
        channel: 'unreliable',
        framed: encodeP2pUnreliableBinFrame(this.baselineEpoch, 0, bytes),
      };
    }

    let pveMode: number | null = null;
    if (bytes[0] === BIN_V1_OP_SNAPSHOT_DELTA) pveMode = readDeltaPveStateMode(bytes);
    else if (bytes[0] === BIN_V1_OP_SNAPSHOT) {
      pveMode = decodeBinarySnapshot(bytes)?.snapshot.pveState !== undefined ? 2 : 0;
    }
    const pveCleared = this.hadPveState && pveMode === 0;
    if (pveMode === 2) this.hadPveState = true;
    else if (pveMode === 0) this.hadPveState = false;

    if (inspected.kind === 'reliable_snapshot' || pveCleared) {
      this.baselineEpoch = nextBaselineEpoch(this.baselineEpoch);
      return {
        channel: 'reliable',
        framed: encodeP2pReliableBinFrame(this.baselineEpoch, inspected.wireSeq, bytes),
      };
    }
    return {
      channel: 'unreliable',
      framed: encodeP2pUnreliableBinFrame(this.baselineEpoch, inspected.wireSeq, bytes),
    };
  }
}
