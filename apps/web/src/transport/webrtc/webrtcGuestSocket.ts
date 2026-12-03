import { BIN_V1_OP_INPUT, BIN_V1_OP_PING, BIN_V1_OP_PONG } from '@monkeys-law/shared';
import type { P2pIceCandidatePayload, SignalingServerMessage } from '@monkeys-law/shared';
import { ApiClientError, type FetchLike } from '../httpJson.js';
import * as Ws from '../wsTypes.js';
import * as Codec from './dualChannelCodec.js';
import { SignalingWsClient, fetchGuestIceConfig } from './signalingClient.js';
import { GuestRestRpcClient, type GuestRestRpcTransport } from './webrtcGuestFetch.js';

// Guest WebRTC Dual-DataChannel WebSocketLike + REST RPC Adapter

const WS_CONNECTING = 0;
const WS_OPEN = 1;
const WS_CLOSED = 3;
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;
const DEFAULT_ICE_RESTART_TIMEOUT_MS = 10_000;
const MAX_BUFFERED_ICE = 64;
const MAX_ICE_RESTARTS = 2;
const TERMINAL_SIGNALING_CODES = new Set([
  'P2P_ROOM_OFFLINE',
  'ROOM_NOT_FOUND',
  'HOST_CLOSED',
  'ROOM_FULL',
]);

export interface WebRtcGuestSocketOptions {
  readonly roomCode: string;
  readonly signalingUrls?: readonly string[] | string;
  readonly fetchImpl?: FetchLike;
  readonly createWebSocket?: Ws.WebSocketFactory;
  readonly createPeerConnection?: Ws.PeerConnectionFactory;
  readonly onPathTypeChange?: (pathType: Ws.P2pPathType) => void;
  readonly handshakeTimeoutMs?: number;
  readonly rpcTimeoutMs?: number;
}

export interface WebRtcGuestSocket extends Ws.WebSocketLike, GuestRestRpcTransport {
  getPathType(): Ws.P2pPathType;
  getDroppedUnreliableCount(): number;
  triggerIceRestart(): boolean;
}

export function createWebRtcGuestSocket(options: WebRtcGuestSocketOptions): WebRtcGuestSocket {
  const createPc = options.createPeerConnection ?? Ws.createDefaultPeerConnection;
  const tracker = new Codec.GuestDualChannelTracker();

  let readyState = WS_CONNECTING;
  let binaryType = 'arraybuffer';
  let opened = false;
  let closed = false;
  let pathType: Ws.P2pPathType = 'unknown';

  let pc: Ws.RtcPeerConnectionLike | null = null;
  let reliableCh: Ws.RtcDataChannelLike | null = null;
  let unreliableCh: Ws.RtcDataChannelLike | null = null;
  let signaling: SignalingWsClient | null = null;
  let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  let iceRestartTimer: ReturnType<typeof setTimeout> | null = null;
  let initialOfferSent = false;
  let boundPeerId: string | null = null;
  let currentPeerId: string | null = null;
  let iceRestartAttempts = 0;
  let remoteDescriptionSet = false;
  let outboundInputSeq = 0;
  const pendingLocalIce: P2pIceCandidatePayload[] = [];
  const pendingRemoteIce: P2pIceCandidatePayload[] = [];

  const canInPlaceIceRestart = (): boolean =>
    Boolean(signaling?.isConnected() && boundPeerId !== null && currentPeerId === boundPeerId);

  const sendOnChannel = (ch: Ws.RtcDataChannelLike | null, bytes: Uint8Array): boolean => {
    if (closed || !ch || ch.readyState !== 'open') return false;
    try {
      Ws.sendDataChannelBytes(ch, bytes);
      return true;
    } catch {
      return false;
    }
  };

  const rpcClient = new GuestRestRpcClient(
    (bytes) => sendOnChannel(reliableCh, bytes),
    options.rpcTimeoutMs !== undefined ? { timeoutMs: options.rpcTimeoutMs } : {},
  );

  const refreshPathType = (): void => {
    const activePc = pc;
    if (!activePc || closed) return;
    void Ws.detectIcePathType(activePc).then((detected) => {
      if (!closed && pc === activePc && detected !== 'unknown' && pathType !== detected) {
        pathType = detected;
        options.onPathTypeChange?.(detected);
      }
    });
  };

  const teardown = (code: number, reason: string, notifySignalingLeave: boolean): void => {
    if (closed) return;
    closed = true;
    readyState = WS_CLOSED;
    if (handshakeTimer !== null) clearTimeout(handshakeTimer);
    if (iceRestartTimer !== null) clearTimeout(iceRestartTimer);
    handshakeTimer = iceRestartTimer = null;
    rpcClient.abortAll(reason || 'P2P connection closed.');
    signaling?.close(notifySignalingLeave ? { type: 'PEER_LEAVE' } : undefined);
    signaling = null;
    Ws.closePeerConnectionResources(pc, [reliableCh, unreliableCh]);
    pc = reliableCh = unreliableCh = null;
    socket.onclose?.({ code, reason });
  };

  const failIce = (): void =>
    teardown(opened ? 1006 : 4004, opened ? 'ice_reconnect_required' : 'P2P_ICE_FAILED', opened);

  const sendOffer = async (iceRestart: boolean): Promise<void> => {
    const activePc = pc;
    const activeSig = signaling;
    if (closed || !activePc || !activeSig) return;
    try {
      if (iceRestart) activePc.restartIce?.();
      const offer = await activePc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (closed || pc !== activePc || !offer.sdp) return;
      await activePc.setLocalDescription(offer);
      if (closed || pc !== activePc) return;
      activeSig.send({ type: 'GUEST_OFFER', sdp: offer.sdp });
      while (pendingLocalIce.length > 0) {
        activeSig.send({ type: 'ICE_CANDIDATE', candidate: pendingLocalIce.shift()! });
      }
    } catch {
      failIce();
    }
  };

  const deliverUnreliable = (epoch: number, seq: number, payload: Uint8Array): void => {
    if (!closed && (payload[0] === BIN_V1_OP_PONG || tracker.acceptUnreliable(epoch, seq))) {
      socket.onmessage?.({ data: payload });
    }
  };

  const handleSignalingMessage = (msg: SignalingServerMessage): void => {
    if (closed) return;
    if (msg.type === 'GUEST_JOINED') {
      currentPeerId = msg.peerId;
      if (!initialOfferSent) {
        boundPeerId = msg.peerId;
        initialOfferSent = true;
        void sendOffer(false);
      } else if (iceRestartTimer !== null || pc?.iceConnectionState === 'failed') {
        if (boundPeerId !== null && msg.peerId === boundPeerId) void sendOffer(true);
        else teardown(1006, 'ice_reconnect_required', false);
      }
    } else if (msg.type === 'HOST_ANSWER' && pc) {
      const activePc = pc;
      void activePc
        .setRemoteDescription({ type: 'answer', sdp: msg.sdp })
        .then(() => {
          if (closed || pc !== activePc) return;
          remoteDescriptionSet = true;
          while (pendingRemoteIce.length > 0) {
            void activePc.addIceCandidate(pendingRemoteIce.shift()!).catch(() => {});
          }
        })
        .catch(failIce);
    } else if (msg.type === 'ICE_CANDIDATE' && pc) {
      if (remoteDescriptionSet) void pc.addIceCandidate(msg.candidate).catch(() => {});
      else if (pendingRemoteIce.length < MAX_BUFFERED_ICE) pendingRemoteIce.push(msg.candidate);
    } else if (msg.type === 'ROOM_CLOSED') {
      teardown(4004, msg.code ?? 'HOST_CLOSED', false);
    } else if (msg.type === 'SIGNALING_ERROR' && !opened) {
      teardown(
        4004,
        TERMINAL_SIGNALING_CODES.has(msg.code) ? msg.code : 'P2P_SIGNALING_FAILED',
        false,
      );
    }
  };

  const triggerIceRestart = (): boolean => {
    if (closed || !opened || !pc || iceRestartAttempts >= MAX_ICE_RESTARTS) return false;
    if (!canInPlaceIceRestart()) {
      teardown(1006, 'ice_reconnect_required', false);
      return false;
    }
    iceRestartAttempts += 1;
    if (iceRestartTimer !== null) clearTimeout(iceRestartTimer);
    iceRestartTimer = setTimeout(() => {
      iceRestartTimer = null;
      if (!closed && pc?.iceConnectionState === 'failed') {
        teardown(1006, 'ice_reconnect_required', true);
      }
    }, DEFAULT_ICE_RESTART_TIMEOUT_MS);
    void sendOffer(true);
    return true;
  };

  const startHandshake = async (): Promise<void> => {
    if (closed) return;
    const ms = Math.max(
      1_000,
      Math.trunc(options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS),
    );
    handshakeTimer = setTimeout(() => {
      handshakeTimer = null;
      if (!opened && !closed) {
        teardown(4004, initialOfferSent ? 'P2P_ICE_FAILED' : 'P2P_SIGNALING_FAILED', false);
      }
    }, ms);

    let iceConfig;
    try {
      iceConfig = await fetchGuestIceConfig(options.roomCode, {
        ...(options.signalingUrls !== undefined ? { signalingUrls: options.signalingUrls } : {}),
        ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}),
      });
    } catch (err) {
      if (closed) return;
      socket.onerror?.(err);
      const offline =
        err instanceof ApiClientError &&
        (err.status === 404 || err.code === 'P2P_ROOM_OFFLINE' || err.code === 'ROOM_NOT_FOUND');
      const reason = offline
        ? 'P2P_ROOM_OFFLINE'
        : err instanceof ApiClientError && err.code
          ? err.code
          : 'P2P_SIGNALING_FAILED';
      teardown(4004, reason, false);
      return;
    }
    if (closed) return;

    pc = createPc({ iceServers: iceConfig.iceServers.map((s) => ({ ...s })) });
    ({ reliableCh, unreliableCh } = Codec.createDualDataChannels(pc));

    reliableCh.onopen = () => {
      if (closed || opened) return;
      opened = true;
      readyState = WS_OPEN;
      if (handshakeTimer !== null) clearTimeout(handshakeTimer);
      handshakeTimer = null;
      refreshPathType();
      socket.onopen?.({});
    };
    reliableCh.onmessage = (ev) => {
      const frame = closed ? null : Codec.decodeP2pFrame(ev.data);
      if (!frame) return;
      if (frame.kind === 'json_ws') socket.onmessage?.({ data: frame.json });
      else if (frame.kind === 'reliable_bin') {
        tracker.acceptReliable(frame.baselineEpoch, frame.wireSeq);
        socket.onmessage?.({ data: frame.payload });
      } else if (frame.kind === 'unreliable_bin') {
        deliverUnreliable(frame.baselineEpoch, frame.seq, frame.payload);
      } else if (frame.kind === 'rest_rpc_res') rpcClient.handleResponse(frame.response);
    };
    reliableCh.onclose = () =>
      teardown(opened ? 1006 : 4004, opened ? 'datachannel_closed' : 'P2P_ICE_FAILED', false);
    reliableCh.onerror = (ev) => {
      if (!closed) socket.onerror?.(ev);
    };
    unreliableCh.onmessage = (ev) => {
      const frame = closed ? null : Codec.decodeP2pFrame(ev.data);
      if (frame?.kind === 'unreliable_bin')
        deliverUnreliable(frame.baselineEpoch, frame.seq, frame.payload);
    };
    pc.onicecandidate = (ev) => {
      const cand = closed ? null : Ws.normalizeIceCandidate(ev.candidate);
      if (!cand || (boundPeerId !== null && currentPeerId !== boundPeerId)) return;
      if (
        !signaling?.isConnected() ||
        !signaling.send({ type: 'ICE_CANDIDATE', candidate: cand })
      ) {
        if (pendingLocalIce.length < MAX_BUFFERED_ICE) pendingLocalIce.push(cand);
      }
    };
    pc.oniceconnectionstatechange = () => {
      const state = pc?.iceConnectionState;
      if (closed || !state) return;
      if (state === 'connected' || state === 'completed') {
        iceRestartAttempts = 0;
        if (iceRestartTimer !== null) clearTimeout(iceRestartTimer);
        iceRestartTimer = null;
        refreshPathType();
      } else if (state === 'failed') {
        if (!opened || !triggerIceRestart()) failIce();
      }
    };

    signaling = new SignalingWsClient({
      role: 'guest',
      roomCode: iceConfig.roomCode,
      wsUrl: iceConfig.signalingWsUrl,
      ...(options.createWebSocket !== undefined
        ? { createWebSocket: options.createWebSocket }
        : {}),
      autoReconnect: true,
      onMessage: handleSignalingMessage,
      onConnectionChange: (connected) => {
        if (!connected) currentPeerId = null;
      },
    });
    signaling.start();
  };

  const socket: WebRtcGuestSocket = {
    get readyState() {
      return readyState;
    },
    get binaryType() {
      return binaryType;
    },
    set binaryType(val: string) {
      binaryType = val;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    getPathType: () => pathType,
    getDroppedUnreliableCount: () => tracker.getDroppedUnreliableCount(),
    triggerIceRestart,
    sendRestRpcRequest: (req: Codec.P2pRestRpcRequest): Promise<Codec.P2pRestRpcResponse> =>
      rpcClient.sendRestRpcRequest(req),
    send(data: string | Uint8Array | ArrayBuffer) {
      if (closed || readyState !== WS_OPEN || !reliableCh) return;
      if (typeof data === 'string') {
        sendOnChannel(reliableCh, Codec.encodeP2pJsonWsFrame(data));
        return;
      }
      const bytes = Codec.toUint8Array(data);
      if (!bytes || bytes.byteLength === 0) return;
      if (bytes[0] === BIN_V1_OP_INPUT || bytes[0] === BIN_V1_OP_PING) {
        const seq =
          bytes[0] === BIN_V1_OP_INPUT ? (outboundInputSeq = (outboundInputSeq + 1) >>> 0) : 0;
        const framed = Codec.encodeP2pUnreliableBinFrame(0, seq, bytes);
        if (!sendOnChannel(unreliableCh, framed)) sendOnChannel(reliableCh, framed);
        return;
      }
      sendOnChannel(reliableCh, Codec.encodeP2pReliableBinFrame(0, 0, bytes));
    },
    close(code?: number, reason?: string) {
      teardown(code ?? 1000, reason ?? 'client_close', true);
    },
  };

  queueMicrotask(() => void startHandshake());
  return socket;
}
