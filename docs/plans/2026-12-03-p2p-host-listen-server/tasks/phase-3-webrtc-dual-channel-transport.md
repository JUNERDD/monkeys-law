# Task Shard: WebRTC Dual-DataChannel Transport & Host Bridge

Shard: phase-3-webrtc-dual-channel-transport

## Objective And Scope

Implement the browser/Electron-native WebRTC `RTCDataChannel` P2P transport layer inside `apps/web/src/transport/webrtc/` (zero C++ addons, zero `@monkeys-law/server` or `node:*` imports), wire dynamic per-connection endpoint resolution into `GameTransport`, and verify dual-channel `baselineEpoch` integrity, `512KB` backpressure protection, ICE restart reconnection, and guest REST-over-DataChannel RPC.

## Target Files And Contracts

- `apps/web/src/transport/webrtc/dualChannelCodec.ts` - Envelope encoder/decoder for `ml-reliable` (`id: 0`, tags `0x01` JSON WS, `0x02` reliable binary + `u16 baselineEpoch` + `u32 wireSeq`, `0x10`/`0x11` guest REST RPC) and `ml-unreliable` (`id: 1`, tag `0x03` + `u16 baselineEpoch` + `u32 seq`), including guest-side `ackedBaselineEpoch` and `maxUnreliableWireSeq` drop guards
- `apps/web/src/transport/webrtc/signalingClient.ts` - Signaling REST + WebSocket client with ordered `MONKEYS_LAW_SIGNALING_URLS` fallback list, exponential backoff reconnect, and independent lifetime so mid-match signaling drops never terminate active `RTCPeerConnection`s
- `apps/web/src/transport/webrtc/webrtcGuestSocket.ts` - `WebSocketLike` adapter establishing `RTCPeerConnection` + pre-negotiated `ml-reliable`/`ml-unreliable` channels via `signalingClient`, routing `INPUT`/`PING` on `ml-unreliable` when open and JSON/control frames on `ml-reliable`, exposing ICE transport diagnostics (`direct` vs `relay` TURN)
- `apps/web/src/transport/webrtc/webrtcGuestFetch.ts` - `FetchLike` adapter tunneling allowed guest REST requests (`GET /api/decks/:id`, `POST /api/decks`) over `ml-reliable` JSON-RPC with bounded timeout and response size caps
- `apps/web/src/transport/webrtc/hostP2pBridge.ts` - `HostP2pBridgeController` running in Host Renderer: accepts incoming guest offers (`<= 16` peers), creates per-guest `RTCPeerConnection` + dual DataChannels, classifies outgoing server binary frames via `inspectBinaryServerFrameForP2p` from `@monkeys-law/shared` to maintain per-peer `baselineEpoch`, enforces `bufferedAmount > 512 * 1024` disconnect safeguard, and pipes frames/allowed REST calls through `window.desktopHost` IPC
- `apps/web/src/transport/webrtc/transportEndpointResolver.ts` - Resolves per-connect `WebSocketLike` + `FetchLike` target: `isP2pRoomCode(code)` -> WebRTC guest adapter; active desktop host session -> `0ms` loopback `window.desktopHost` socket/fetch; standard code -> existing central HTTP/WS
- `apps/web/src/transport/GameTransport.ts` & `apps/web/src/transport/wsTypes.ts` - Wire `transportEndpointResolver` and add `connectHostP2p` while keeping `GameTransport.ts` strictly `< 350` lines
- `apps/web/src/transport/packetLossMonitor.ts` & `apps/web/src/transport/transportSessionLifecycle.ts` - Upgrade `recordSnapshotTick` with `wireSeq` gap accounting (`serverDropped + wireSeqGap`, zero double-counting) and foreground post-stall (`>= 140ms`) coalesced-burst (`<= 8ms`) expired-frame detection so both WebRTC UDP loss and TCP WebSocket stall bursts surface accurately on the HUD badge
- `apps/web/src/__tests__/webrtcDualChannel.test.ts` & `apps/web/src/__tests__/webrtcTransportIntegration.test.ts` & `apps/web/src/__tests__/gameTransport.test.ts` - Deterministic tests with mock `RTCPeerConnection` / `RTCDataChannel` pairs simulating packet loss, out-of-order unreliable frames, `baselineEpoch` transitions, `512KB` backpressure cutoff, signaling disconnect resilience, guest deck preview/save RPC, and `PacketLossMonitor` TCP stall-burst / UDP `wireSeq` gap accuracy

## Task Todos

- [x] Implement `apps/web/src/transport/webrtc/dualChannelCodec.ts` with `baselineEpoch` tracking, monotonic `wireSeq` drop guards, and bounded JSON-RPC framing for guest REST calls.
- [x] Implement `apps/web/src/transport/webrtc/signalingClient.ts` supporting multi-URL fallback, `GET /api/p2p/rooms/:code/ice`, trickle ICE relay, and background reconnect without tearing down live peers.
- [x] Implement `apps/web/src/transport/webrtc/{webrtcGuestSocket,webrtcGuestFetch,hostP2pBridge}.ts` reusing `inspectBinaryServerFrameForP2p` from `@monkeys-law/shared`, enforcing `maxPeers <= 16` and `512KB` `bufferedAmount` backpressure disconnect, and reporting ICE path type (`direct` vs `relay`).
- [x] Implement `apps/web/src/transport/webrtc/transportEndpointResolver.ts` and wire dynamic resolution into `apps/web/src/transport/GameTransport.ts` (`< 350L`) so `connect({ roomCode: 'P2P-XXXXXX' })` auto-routes to WebRTC while host sessions connect over `0ms` local loopback.
- [x] Upgrade `apps/web/src/transport/packetLossMonitor.ts` and `apps/web/src/transport/transportSessionLifecycle.ts` to count WebRTC `wireSeq` gaps (`serverDropped + wireSeqGap`) and visible full-rate TCP head-of-line post-stall (`>= 140ms`) coalesced-burst (`<= 8ms`) expired frames while keeping `15Hz`/`10Hz`/`5Hz` pacing and existing synchronous tests at `0.0%`.
- [x] Add deterministic unit and mock-RTC integration tests in `apps/web/src/__tests__/webrtcDualChannel.test.ts`, `apps/web/src/__tests__/webrtcTransportIntegration.test.ts`, and `apps/web/src/__tests__/gameTransport.test.ts` proving zero `PROTOCOL_ERROR`s under 25% simulated unreliable packet loss + reordering and accurate HUD loss percentages for both TCP stall bursts and UDP drops.

## Verification

- `pnpm --filter @monkeys-law/web test -- webrtc`
- `pnpm --filter @monkeys-law/web test -- gameTransport`
- `pnpm --filter @monkeys-law/web test -- binaryTransport`
- `pnpm check`
