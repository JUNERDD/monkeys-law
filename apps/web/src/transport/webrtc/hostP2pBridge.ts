import { P2P_SIGNALING_MAX_GUESTS } from '@monkeys-law/shared';
import type { P2pIceCandidatePayload, SignalingServerMessage } from '@monkeys-law/shared';
import * as Ws from '../wsTypes.js';
import * as Bridge from './desktopHostBridge.js';
import { HostDualChannelTracker, createDualDataChannels } from './dualChannelCodec.js';
import type { P2pRestRpcRequest } from './dualChannelCodec.js';
import { SignalingWsClient } from './signalingClient.js';
import { encodeHostRpcError, executeHostGuestRestRpc } from './webrtcGuestFetch.js';

// Host Renderer WebRTC P2P Bridge Controller (<= 16 Guests + 512KB Backpressure)

export const HOST_P2P_MAX_PEERS = P2P_SIGNALING_MAX_GUESTS;
export const HOST_P2P_MAX_BUFFERED_BYTES = 512 * 1024;
export const HOST_ICE_DISCONNECTED_GRACE_MS = 6_000;
const MAX_PENDING = 64;
const MAX_INFLIGHT_RPCS = 8;

export type { HostP2pBridgeStats } from './desktopHostBridge.js';

export interface HostP2pBridgeOptions {
  readonly bridge: Bridge.DesktopHostBridge;
  readonly session: Bridge.DesktopHostSessionInfo;
  readonly createWebSocket?: Ws.WebSocketFactory;
  readonly createPeerConnection?: Ws.PeerConnectionFactory;
  readonly maxPeers?: number;
  readonly maxBufferedBytes?: number;
}

interface HostGuestPeer {
  readonly peerId: string;
  readonly slot: Bridge.DesktopHostPeerSlot;
  readonly pc: Ws.RtcPeerConnectionLike;
  readonly reliableCh: Ws.RtcDataChannelLike;
  readonly unreliableCh: Ws.RtcDataChannelLike;
  readonly tracker: HostDualChannelTracker;
  connected: boolean;
  localOpen: boolean;
  remoteDescSet: boolean;
  pathType: Ws.P2pPathType;
  lastInputSeq: number;
  inflightRpcs: number;
  iceGraceTimer: ReturnType<typeof setTimeout> | null;
  readonly pendingIce: P2pIceCandidatePayload[];
  readonly pendingLocal: Array<string | Uint8Array>;
}

const sameStats = (a: Bridge.HostP2pBridgeStats, b: Bridge.HostP2pBridgeStats): boolean =>
  a.connectedGuests === b.connectedGuests &&
  a.directCount === b.directCount &&
  a.relayCount === b.relayCount &&
  a.signalingConnected === b.signalingConnected;

export class HostP2pBridgeController {
  private readonly opts: HostP2pBridgeOptions;
  private readonly createPc: Ws.PeerConnectionFactory;
  private readonly maxPeers: number;
  private readonly maxBufferedBytes: number;
  private readonly peersById = new Map<string, HostGuestPeer>();
  private readonly peersBySlot = new Map<Bridge.DesktopHostPeerSlot, HostGuestPeer>();
  private readonly preOfferIce = new Map<string, P2pIceCandidatePayload[]>();
  private readonly statsListeners = new Set<(stats: Bridge.HostP2pBridgeStats) => void>();
  private signaling: SignalingWsClient | null = null;
  private unsubscribeBridge: (() => void) | null = null;
  private signalingConnected = false;
  private started = false;
  private stopped = false;
  private lastStats = Bridge.computeHostBridgeStats([], false);

  constructor(options: HostP2pBridgeOptions) {
    this.opts = options;
    this.createPc = options.createPeerConnection ?? Ws.createDefaultPeerConnection;
    const rawMax = Math.trunc(options.maxPeers ?? HOST_P2P_MAX_PEERS);
    this.maxPeers = Math.max(1, Math.min(HOST_P2P_MAX_PEERS, rawMax));
    const rawBuf = Math.trunc(options.maxBufferedBytes ?? HOST_P2P_MAX_BUFFERED_BYTES);
    this.maxBufferedBytes = Math.max(1024, rawBuf);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.stopped = false;
    this.unsubscribeBridge = this.opts.bridge.onPeerEvent((ev) => this.handleLocalEvent(ev));
    const { roomCode, signalingWsUrl, hostToken } = this.opts.session;
    this.signaling = new SignalingWsClient({
      role: 'host',
      roomCode,
      wsUrl: signalingWsUrl,
      hostToken,
      ...(this.opts.createWebSocket ? { createWebSocket: this.opts.createWebSocket } : {}),
      autoReconnect: true,
      onMessage: (msg) => this.handleSignaling(msg),
      onConnectionChange: (c) => {
        this.signalingConnected = c;
        this.syncStats();
      },
    });
    this.signaling.start();
  }

  stop(reason = 'host_closed'): void {
    if (this.stopped) return;
    this.stopped = true;
    this.signaling?.close({ type: 'HOST_CLOSE', reason });
    this.signaling = null;
    this.unsubscribeBridge?.();
    this.unsubscribeBridge = null;
    this.preOfferIce.clear();
    for (const peerId of this.peersById.keys()) this.removePeer(peerId, 1000, reason);
    this.signalingConnected = false;
    this.opts.bridge.setActiveGuestCount(0);
    this.syncStats();
  }

  getStats = (): Bridge.HostP2pBridgeStats =>
    Bridge.computeHostBridgeStats(this.peersById.values(), this.signalingConnected);

  onStatsChange(cb: (stats: Bridge.HostP2pBridgeStats) => void): () => void {
    this.statsListeners.add(cb);
    return () => this.statsListeners.delete(cb);
  }

  private isLive = (peer: HostGuestPeer): boolean =>
    !this.stopped && this.peersById.get(peer.peerId) === peer;

  private flushLocal(peer: HostGuestPeer): void {
    while (peer.pendingLocal.length > 0 && peer.localOpen) {
      this.opts.bridge.sendPeerFrame(peer.slot, peer.pendingLocal.shift()!);
    }
  }

  private handleSignaling(msg: SignalingServerMessage): void {
    if (this.stopped) return;
    if (msg.type === 'GUEST_OFFER') void this.handleGuestOffer(msg.peerId, msg.sdp);
    else if (msg.type === 'ICE_CANDIDATE') {
      const peer = this.peersById.get(msg.peerId);
      if (peer) {
        if (peer.remoteDescSet) void peer.pc.addIceCandidate(msg.candidate).catch(() => {});
        else if (peer.pendingIce.length < MAX_PENDING) peer.pendingIce.push(msg.candidate);
      } else if (this.preOfferIce.size < this.maxPeers) {
        const list = this.preOfferIce.get(msg.peerId) ?? [];
        if (list.length < MAX_PENDING) list.push(msg.candidate);
        this.preOfferIce.set(msg.peerId, list);
      }
    } else if (msg.type === 'PEER_LEFT') {
      const peer = this.peersById.get(msg.peerId);
      this.preOfferIce.delete(msg.peerId);
      // Preserve live DataChannels when guest signaling merely drops mid-match.
      if (peer && (msg.reason === 'peer_leave' || !peer.connected)) {
        this.removePeer(msg.peerId, 1000, msg.reason ?? 'peer_left');
      }
    } else if (msg.type === 'ROOM_CLOSED') this.stop(msg.reason ?? 'room_closed');
  }

  private async handleGuestOffer(peerId: string, sdp: string): Promise<void> {
    if (this.stopped) return;
    let peer = this.peersById.get(peerId);
    if (!peer) {
      const slot = Bridge.allocateGuestSlot(this.peersBySlot, this.maxPeers);
      if (!slot) {
        this.signaling?.send({ type: 'PEER_LEAVE', peerId });
        return;
      }
      peer = this.createGuestPeer(peerId, slot);
    }
    try {
      const answerSdp = await Ws.negotiateHostAnswer(
        peer.pc,
        sdp,
        peer.pendingIce,
        () => this.isLive(peer),
        () => (peer.remoteDescSet = true),
      );
      if (answerSdp) this.signaling?.send({ type: 'HOST_ANSWER', peerId, sdp: answerSdp });
    } catch {
      this.removePeer(peerId, 1011, 'sdp_negotiation_failed');
    }
  }

  private createGuestPeer(peerId: string, slot: Bridge.DesktopHostPeerSlot): HostGuestPeer {
    const pc = this.createPc({ iceServers: this.opts.session.iceServers.map((s) => ({ ...s })) });
    const { reliableCh, unreliableCh } = createDualDataChannels(pc);
    const earlyIce = this.preOfferIce.get(peerId) ?? [];
    this.preOfferIce.delete(peerId);

    const peer: HostGuestPeer = {
      peerId,
      slot,
      pc,
      reliableCh,
      unreliableCh,
      tracker: new HostDualChannelTracker(),
      connected: false,
      localOpen: false,
      remoteDescSet: false,
      pathType: 'unknown',
      lastInputSeq: 0,
      inflightRpcs: 0,
      iceGraceTimer: null,
      pendingIce: [...earlyIce],
      pendingLocal: [],
    };
    this.peersById.set(peerId, peer);
    this.peersBySlot.set(slot, peer);

    const refreshPath = (): void => {
      void Ws.detectIcePathType(pc).then((detected) => {
        if (this.isLive(peer) && detected !== 'unknown' && peer.pathType !== detected) {
          peer.pathType = detected;
          this.syncStats();
        }
      });
    };
    pc.onicecandidate = (ev) => {
      const cand = this.stopped ? null : Ws.normalizeIceCandidate(ev.candidate);
      if (cand) this.signaling?.send({ type: 'ICE_CANDIDATE', peerId, candidate: cand });
    };
    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        this.clearIceGrace(peer);
        refreshPath();
      } else if (st === 'disconnected') {
        if (peer.iceGraceTimer === null && this.isLive(peer)) {
          peer.iceGraceTimer = setTimeout(() => {
            peer.iceGraceTimer = null;
            if (this.isLive(peer) && peer.pc.iceConnectionState === 'disconnected') {
              this.removePeer(peerId, 1006, 'ice_disconnected');
            }
          }, HOST_ICE_DISCONNECTED_GRACE_MS);
        }
      } else if (st === 'failed' || st === 'closed') {
        this.removePeer(peerId, 1006, 'ice_failed');
      }
    };
    reliableCh.onopen = () => {
      if (!this.isLive(peer) || peer.connected) return;
      peer.connected = true;
      refreshPath();
      this.syncStats();
      void this.opts.bridge.openPeerSocket(slot).then(
        () => {
          if (!this.isLive(peer)) return;
          peer.localOpen = true;
          this.flushLocal(peer);
        },
        () => this.removePeer(peerId, 1011, 'local_host_socket_failed'),
      );
    };
    reliableCh.onmessage = (ev) => this.onChannelData(peer, ev.data, true);
    unreliableCh.onmessage = (ev) => this.onChannelData(peer, ev.data, false);
    reliableCh.onclose = () => this.removePeer(peerId, 1000, 'guest_closed');
    reliableCh.onerror = () => this.removePeer(peerId, 1011, 'guest_channel_error');
    return peer;
  }

  private onChannelData(peer: HostGuestPeer, data: unknown, reliable: boolean): void {
    if (!this.isLive(peer)) return;
    const act = Bridge.classifyGuestInboundFrame(data, reliable, peer, this.opts.session.roomCode);
    if (!act) return;
    if (act.kind === 'reject') this.removePeer(peer.peerId, 1008, act.reason);
    else if (act.kind === 'rest_rpc') void this.onRestRpc(peer, act.request);
    else if (peer.localOpen) this.opts.bridge.sendPeerFrame(peer.slot, act.data);
    else if (peer.pendingLocal.length < MAX_PENDING) peer.pendingLocal.push(act.data);
  }

  private handleSendResult(peer: HostGuestPeer, res: Bridge.HostChannelSendResult): void {
    if (res === 'backpressure') this.removePeer(peer.peerId, 1008, 'backpressure_overflow');
    else if (res === 'error') this.removePeer(peer.peerId, 1011, 'channel_send_failed');
  }

  private sendReliableBytes(peer: HostGuestPeer, bytes: Uint8Array): void {
    const res = Bridge.sendChannelBytesGuarded(peer, peer.reliableCh, this.maxBufferedBytes, bytes);
    this.handleSendResult(peer, res);
  }

  private async onRestRpc(peer: HostGuestPeer, req: P2pRestRpcRequest): Promise<void> {
    if (peer.inflightRpcs >= MAX_INFLIGHT_RPCS) {
      this.sendReliableBytes(
        peer,
        encodeHostRpcError(req.id, 429, 'RATE_LIMITED', 'Too many requests.'),
      );
      return;
    }
    peer.inflightRpcs += 1;
    try {
      const encoded = await executeHostGuestRestRpc(this.opts.bridge, peer.slot, req);
      if (this.isLive(peer)) this.sendReliableBytes(peer, encoded);
    } finally {
      peer.inflightRpcs = Math.max(0, peer.inflightRpcs - 1);
    }
  }

  private handleLocalEvent(ev: Bridge.DesktopHostPeerEvent): void {
    if (this.stopped || ev.peerSlot === 'host') return;
    const peer = this.peersBySlot.get(ev.peerSlot as Bridge.DesktopHostPeerSlot);
    if (!peer) return;
    if (ev.kind === 'open') {
      peer.localOpen = true;
      this.flushLocal(peer);
    } else if (ev.kind === 'close') {
      this.removePeer(peer.peerId, ev.code ?? 1000, ev.reason ?? 'local_closed');
    } else if (ev.kind === 'message') {
      const res = Bridge.sendHostOutboundToGuest(
        peer,
        peer.tracker,
        this.maxBufferedBytes,
        ev.data,
      );
      this.handleSendResult(peer, res);
    }
  }

  private clearIceGrace(peer: HostGuestPeer): void {
    if (peer.iceGraceTimer !== null) clearTimeout(peer.iceGraceTimer);
    peer.iceGraceTimer = null;
  }

  private removePeer(peerId: string, code: number, reason: string): void {
    const peer = this.peersById.get(peerId);
    if (!peer) return;
    this.clearIceGrace(peer);
    this.peersById.delete(peerId);
    this.peersBySlot.delete(peer.slot);
    peer.connected = peer.localOpen = false;
    peer.pendingLocal.length = 0;
    Ws.closePeerConnectionResources(peer.pc, [peer.reliableCh, peer.unreliableCh]);
    try {
      this.opts.bridge.closePeerSocket(peer.slot, code, reason);
    } catch {
      // Ignore IPC close errors.
    }
    this.syncStats();
  }

  private syncStats(): void {
    const next = this.getStats();
    if (next.connectedGuests !== this.lastStats.connectedGuests) {
      this.opts.bridge.setActiveGuestCount(next.connectedGuests);
    }
    if (!sameStats(next, this.lastStats)) {
      this.lastStats = next;
      for (const listener of this.statsListeners) listener(next);
    }
  }
}
