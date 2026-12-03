# Technical Design: Built-In WebRTC P2P Host Room (Listen Server)

## Architecture Overview

Built-in `p2p_host` mode turns the room host's Electron desktop app into a zero-configuration authoritative Listen Server (`30Hz` deterministic simulation + QuickJS WASM sandbox + local SQLite decks), while guests (Desktop or Web browser) connect directly over encrypted WebRTC `RTCDataChannel` P2P links.

```mermaid
flowchart LR
  hostUi["Host Renderer (Electron defaultOrigin)"]
  hostBridge["HostP2pBridgeController (Chromium RTCPeerConnection)"]
  electronMain["Electron Main (hostServerIpc + powerSaveBlocker)"]
  hostProc["utilityProcess: hostServer.mjs (127.0.0.1:0, Node 24 + SQLite + QuickJS)"]
  cfWorker["Cloudflare Worker + SignalingRoomDO (ops/p2p-signaling)"]
  stunTurn["Public STUN + Pluggable Pure-IP coturn TURN (turn:IP:3478)"]
  guestClient["Guest Client (Desktop or Web Browser)"]

  hostUi -->|"0ms loopback IPC bridge"| electronMain
  electronMain -->|"stdio control + local WS/HTTP"| hostProc
  hostUi -->|"manages peer offers"| hostBridge
  hostBridge -->|"guest frames & safe REST"| electronMain
  hostBridge -->|"0.5s SDP/ICE handshake (WSS)"| cfWorker
  guestClient -->|"0.5s SDP/ICE handshake (WSS)"| cfWorker
  guestClient <-->|"~85% Direct Domestic UDP/DTLS Dual DataChannels"| hostBridge
  guestClient -.->|"~15% Symmetric NAT4 Fallback"| stunTurn
  stunTurn -.->|"Pure-IP UDP/TCP Relay"| hostBridge
```

### Key Architectural Properties

1. **Zero VPN & Zero ICP Filing for Mainland China Gameplay**: Signaling runs on Cloudflare Workers (`ops/p2p-signaling/`) solely during the ~0.5s connection handshake. Once ICE completes, ~80–85% of domestic matches run entirely across domestic ISP networks (`5–35ms` RTT, zero cross-border gateway hops, zero domain SNI).
2. **Host `0ms` Local Loopback**: The host's own `GameTransport` talks directly to `127.0.0.1:<ephemeralPort>` through Electron's IPC bridge—never hairpinning through WebRTC or the internet.
3. **Single-Origin Session Preservation**: Both host and guest renderers remain on `defaultOrigin`, preserving `localStorage`, nicknames, audio/display preferences, and campaign saves (`SYNC_CAMPAIGN_PROGRESS`) with zero extra Chromium partitions.
4. **Native Runtime & Zero Platform Secrets**: Uses Electron's built-in Chromium `RTCPeerConnection` and Node 24 `utilityProcess` with zero external native binaries and zero platform `LLM_API_KEY` values inside desktop bundles.

## Contracts And Data Flow

### 1. Connection & Frame Lifecycle

```mermaid
sequenceDiagram
  participant H as Host Renderer
  participant M as Electron Main & hostServer.mjs
  participant S as Cloudflare SignalingRoomDO
  participant G as Guest Client

  H->>M: desktopHost.startHostSession(roomConfig)
  M->>M: Acquire powerSaveBlocker & lazy-fork utilityProcess (127.0.0.1:0)
  M->>S: POST /api/p2p/rooms
  S-->>M: 201 { roomCode: "P2P-8F3K9A", hostToken, wsUrl, iceServers }
  M->>M: createRoom({ requestedRoomCode: "P2P-8F3K9A", ... })
  M-->>H: { roomCode, roomId, signalingWsUrl, hostToken, iceServers }
  H->>S: WSS /ws/p2p/P2P-8F3K9A?role=host (auth: hostToken)
  H->>M: Connect host GameTransport (0ms loopback)

  G->>S: GET /api/p2p/rooms/P2P-8F3K9A/ice
  S-->>G: 200 { online: true, iceServers }
  G->>S: WSS /ws/p2p/P2P-8F3K9A?role=guest
  G->>S: GUEST_OFFER { peerId, sdp }
  S->>H: GUEST_OFFER { peerId, sdp }
  H->>S: HOST_ANSWER { peerId, sdp }
  S->>G: HOST_ANSWER { peerId, sdp }
  G-->>H: Trickle ICE_CANDIDATE via S (direct UDP or pure-IP TURN)

  Note over G,H: Pre-negotiated DataChannels open: ml-reliable (id=0) & ml-unreliable (id=1)
  G->>H: [ml-reliable] JOIN_ROOM { roomCode: "P2P-8F3K9A", wireEncoding: "bin_v1" }
  H->>G: [ml-reliable] WELCOME + ROOM_STATE + Keyframe 0x93 (baselineEpoch=1)
  H->>G: [ml-unreliable] 30Hz dynamic 0x93 ticks (baselineEpoch=1, wireSeq=N)
  G->>H: [ml-unreliable] 30Hz INPUT (0x01) / PING (0x02)
```

### 2. Shared P2P Contracts (`packages/shared/src/p2p/`)

- **`addressing.ts`**:
  - `P2P_ROOM_PREFIX = 'P2P-'`
  - `P2P_ROOM_CODE_RE = /^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/`
  - `isP2pRoomCode(code: string | null | undefined): boolean`
  - `normalizeP2pRoomCode(raw: string): string | null`
- **`signaling.ts`**:
  - Zod schemas for REST (`CreateP2pRoomResponseSchema`, `GetP2pIceResponseSchema`, `IceServerConfigSchema`) and signaling WS envelopes (`SignalingClientMessageSchema`, `SignalingServerMessageSchema`: `HOST_AUTH`, `HOST_READY`, `GUEST_JOIN`, `GUEST_OFFER`, `HOST_ANSWER`, `ICE_CANDIDATE`, `PEER_LEFT`, `ROOM_CLOSED`, `SIGNALING_ERROR`).
  - Strict payload caps: SDP `<= 12 KiB`, ICE candidate `<= 1 KiB`, WS frame `<= 16 KiB`.
- **`deltaFrameInspect.ts`**:
  - `inspectBinaryServerFrameForP2p(bytes: Uint8Array): { readonly kind: 'pong' | 'reliable_snapshot' | 'unreliable_delta' | 'invalid'; readonly wireSeq: number }`
  - Parses `0x91` (always `reliable_snapshot`), `0x92` (`pong`), and `0x93` (`SNAPSHOT_DELTA` header + platforms/props/players/events counts) using the exact constants from `packages/shared/src/protocol/binary/snapshotDeltaTypes.ts`.
  - Classifies a `0x93` frame as `reliable_snapshot` if **any** of the following holds: `isKeyframe`, `platformsFull`, `changedPlatforms > 0`, `propsFull`, `changedProps > 0`, `hasArenaEvents`, `pveStateMode === DELTA_PVE_UPDATED`, `pveStateMode === DELTA_PVE_NONE` (when transitioning from active PvE), any player record carries `PLAYER_TAG_DEFINE`, or `events.length > 0`. Otherwise classifies as `unreliable_delta`.

### 3. Cloudflare Signaling Worker & SQLite Durable Object (`ops/p2p-signaling/`)

- **Configuration (`wrangler.example.jsonc`)**:
  - `compatibility_date: "2026-12-03"`
  - `observability: { enabled: true, traces: { enabled: true } }`
  - `durable_objects.bindings`: `[{ name: "SIGNALING_ROOMS", class_name: "SignalingRoomDO" }]`
  - `migrations`: `[{ tag: "v1", new_sqlite_classes: ["SignalingRoomDO"] }]`
  - `vars`: `STUN_URLS` (JSON array of domestic-reachable STUN servers), `TURN_URLS` (optional JSON array of pure-IP `turn:<IP>:3478` URLs), `SIGNALING_ALLOWED_ORIGINS`.
  - `secrets.required` (optional): `TURN_SHARED_SECRET` (HMAC-SHA1 key matching `coturn`'s `use-auth-secret` / `static-auth-secret`).
- **Per-Room Durable Object (`SignalingRoomDO`)**:
  - Addressed deterministically via `env.SIGNALING_ROOMS.getByName(roomCode)`.
  - Persists room metadata (`room_code`, `host_token_hash`, `created_at`, `expires_at`) in `this.ctx.storage.sql` inside `blockConcurrencyWhile` schema init only.
  - Uses WebSocket Hibernation (`this.ctx.acceptWebSocket(server, [role, peerId])` + `server.serializeAttachment({ role, peerId, roomCode })`) so idle rooms incur minimal billable duration while keeping the host online for late joiners.
  - Validates `hostToken` with Web Crypto SHA-256 + constant-time comparison (`crypto.subtle.timingSafeEqual`).
  - Schedules `this.ctx.storage.setAlarm(expiresAt)` (default 6-hour hard TTL, refreshed while host is connected; 90-second grace if host signaling socket briefly reconnects).
  - Enforces per-room guest signaling cap (`<= 16` simultaneous peers) and per-socket message rate limiting.
  - `GET /room/:code`: If `P2P_ROOM_CODE_RE.test(code)`, returns `302 Location: monkeyslaw://game/room/<code>` (preserving `?spectate=1`), enabling clickable browser share links.

### 4. Dual-DataChannel Framing (`apps/web/src/transport/webrtc/dualChannelCodec.ts`)

Both Host and Guest create identical pre-negotiated `RTCDataChannel`s on every `RTCPeerConnection`:

| Channel Label | `id` | Options | Tag & Binary Header | Carried Payloads |
| :--- | :---: | :--- | :--- | :--- |
| `ml-reliable` | `0` | `{ ordered: true, negotiated: true }` | `0x01` + UTF-8 JSON; `0x02` + `u16 baselineEpoch` + `u32 wireSeq` + raw bytes; `0x10`/`0x11` JSON-RPC | All JSON WS messages (`JOIN_ROOM`, `WELCOME`, `ROOM_STATE`, `WISH_*`, `RULE_*`), reliable snapshots/keyframes/events, guest REST RPC (`GET /api/decks/:id`, `POST /api/decks`) |
| `ml-unreliable` | `1` | `{ ordered: false, maxRetransmits: 0, negotiated: true }` | `0x03` + `u16 baselineEpoch` + `u32 seq` + raw bytes | Host->Guest pure-dynamic `0x93` combat ticks & `0x92` `PONG`; Guest->Host `0x01` `INPUT` & `0x02` `PING` |

- **Monotonic `baselineEpoch` Guard**:
  - Host maintains per-peer `baselineEpoch` (`0..65535` wrapping `u16`). Every `reliable_snapshot` increments `baselineEpoch` and is sent on `ml-reliable`. Every `unreliable_delta` carries the current `baselineEpoch` on `ml-unreliable`.
  - Guest maintains `ackedBaselineEpoch` and `maxUnreliableWireSeq`. Receiving a reliable snapshot updates `ackedBaselineEpoch = frameEpoch` and sets `maxUnreliableWireSeq = wireSeq`. Receiving an unreliable delta drops the frame silently whenever `frameEpoch !== ackedBaselineEpoch` or `wireSeq <= maxUnreliableWireSeq`—guaranteeing zero `BinarySnapshotDecoder` desynchronization and zero backward interpolation jumps.
  - If `ml-unreliable.readyState !== 'open'`, both sides transparently fall back to `ml-reliable`.

### 5. Embedded Desktop Host Server (`apps/desktop/`)

- **3-File Staging Pipeline (`apps/desktop/scripts/stageHostServer.mjs`)**:
  - Uses `esbuild` (`platform: 'node'`, `target: 'node24'`, `format: 'esm'`, `external: ['node:*']`) to emit:
    1. `hostServer.mjs` (entrypoint importing `createMonkeysLawServer` from `apps/server/dist/index.js`).
    2. `compileWorker.mjs` (bundled `apps/server/dist/api/compileWorker.js`).
    3. Copies the QuickJS `.wasm` binary next to `hostServer.mjs` and configures `compileQueue` / sandbox loader path resolution relative to `import.meta.url`.
  - Output goes to `apps/desktop/node_modules/.cache/monkeys-law-host-server/` and is mapped into `extraResources` (`to: 'host-server'`) in `apps/desktop/electron-builder.config.cjs`.
- **Electron Main Lifecycle (`apps/desktop/hostServerIpc.mjs`)**:
  - Spawns `hostServer.mjs` lazily via `utilityProcess.fork()` with a sanitized environment (`HOST=127.0.0.1`, `PORT=0`, `TRUST_PROXY=0`, `DECKS_DB_PATH=<userData>/host-decks.sqlite`, `MONKEYS_LAW_CREDENTIAL_BACKEND=memory`, `COMPILE_WORKER_COUNT=1`, `WS_MAX_CONNECTIONS_PER_IP=32`, and **no** `LLM_API_KEY` or `PROVIDER_ADMIN_TOKEN`).
  - Activates `powerSaveBlocker.start('prevent-app-suspension')` while hosting; releases on stop/quit.
  - Exposes `window.desktopHost` via `apps/desktop/preload.cjs` (gated by `fromGame(event)` sender verification):
    - `startHostSession(roomInit)` / `stopHostSession()`
    - `openLocalPeerSocket(peerId)` / `sendLocalPeerFrame(peerId, payload)` / `closeLocalPeerSocket(peerId)` (for both `'host'` `0ms` loopback and numbered guest slots `'guest-1'..'guest-16'`, assigning synthetic non-loopback `198.18.0.<slot>` IP buckets on guest slots).
    - `requestLocalRest(peerId, req)` with strict route allowlisting: guest slots may call **only** `GET /api/decks/:id` and `POST /api/decks`; `/api/rooms/:code/llm-config*` and `/api/providers/*` are permitted **only** when `peerId === 'host'` (returning `403 FORBIDDEN` otherwise).

### 6. Effective Frame/Packet Loss Accounting (`packetLossMonitor.ts`)

Extend `PacketLossMonitor.recordSnapshotTick(tick, wireMeta?, phase?, receivedAtMs?)` (passed `host.nowMs()` from `apps/web/src/transport/transportSessionLifecycle.ts:118-120` while the tab is visible) so the HUD loss badge (`fpsBadgeDraw.ts`) reflects both true UDP drops and TCP retransmission stall bursts:

1. **In-Flight UDP + Server Backpressure Drops (`wireMeta` path)**:
   - Compute `wireSeqGap = lastWireSeq !== null ? Math.max(0, seq - lastWireSeq - 1) : 0`.
   - Because `BinarySnapshotEncoder` increments `wireSeq` only on frames actually emitted (never on Tier-3 `serverDropped` ticks), `directLost = clamp(serverDropped + wireSeqGap, 0, MAX_TICK_GAP_PER_SAMPLE)` is exact with zero double-counting.
2. **TCP Head-of-Line Coalesced Burst Expiration (Foreground Full-Rate Phases)**:
   - During visible full-rate combat phases (`LOBBY_WARMUP`, `ROUND_INTRO`, `ROUND_ACTIVE`, `WAVE_CLEAR`, `PVE_TOWN`; cleared on modal phases, `resetWindow()`, or `hidden` transitions), track `lastReceivedAtMs` and `coalescedBurstBudget`.
   - When `receivedAtMs` is finite and `interArrivalMs >= TCP_STALL_THRESHOLD_MS` (`140ms`, safely above `10Hz` `100ms` smooth pacing) with `directLost === 0`, set `coalescedBurstBudget = Math.min(MAX_TICK_GAP_PER_SAMPLE, Math.floor(interArrivalMs / TICK_MS) - 1)`.
   - Immediately subsequent frames arriving within `COALESCED_BURST_MAX_GAP_MS` (`<= 8ms`) while `coalescedBurstBudget > 0` decrement `coalescedBurstBudget` and record `(expected: 1, lost: 1)` as superseded frames trapped behind the TCP stall; any inter-arrival `> 8ms` clears `coalescedBurstBudget = 0`.
   - Synchronous unit tests (no preceding `>= 140ms` stall), `15Hz`/`10Hz` smooth pacing, and `5Hz` modal phases remain `0.0%`.

## Migration And Compatibility

- **Zero Regression on Existing Modes**:
  - `DEFAULT_PLAY_NETWORK_MODE` remains `'local_solo'`, keeping `apps/desktop/tests/smokeInstalled.mjs` (`aria-pressed="true"` on `[data-testid="network-mode-local-solo"]`) green on all three OS runners.
  - `online` mode continues using the central Render server (`POST /api/rooms` + `/ws`) with zero wire changes.
  - `@monkeys-law/arena-cli` (`ml-arena`, `ml-arena-mcp`) remains untouched and compatible.
- **Progressive Web/Desktop Rollout**:
  - On Desktop (`Boolean(window.desktopHost?.isAvailable)`), `StartNetworkModeSwitch` exposes three modes: `online`, `p2p_host`, `local_solo`.
  - On pure Web browsers, `p2p_host` is hidden (stored `'p2p_host'` gracefully normalizes to `'online'`), while joining any `P2P-XXXXXX` code as a guest or spectator works seamlessly using native browser `RTCPeerConnection`.
- **Zero-Cost Dev Verification -> Production Switch**:
  - Local dev tests run against a mock in-memory signaling server and loopback `RTCPeerConnection` (or local `wrangler dev`). Production switches by configuring `MONKEYS_LAW_SIGNALING_URLS` (e.g., `https://signal.monkeyslaw.cc`) and optional `TURN_URLS` + `TURN_SHARED_SECRET`.

## Failure Modes And Safeguards

| Failure Mode | Trigger | Safeguard |
| :--- | :--- | :--- |
| **Unreliable delta desync** | Packet loss on `ml-unreliable` right after platform/player/PvE change | `inspectBinaryServerFrameForP2p` routes baseline/event frames to `ml-reliable` and increments `baselineEpoch`; Guest drops any unreliable frame with mismatched `baselineEpoch` or stale `wireSeq` |
| **Stalled guest memory exhaustion** | Weak-network guest stops reading `30Hz` snapshots | Host `HostP2pBridgeController` caps `maxPeers <= 16` and closes any guest DataChannel when `bufferedAmount > 512 * 1024` bytes |
| **Guest privilege escalation to loopback BYOK** | Malicious guest sends `/api/rooms/:code/llm-config` over DataChannel RPC | `hostServerIpc.mjs` enforces strict guest REST allowlist (`GET /api/decks/:id`, `POST /api/decks` only) and returns `403 FORBIDDEN` for all BYOK/provider endpoints on non-host slots |
| **Signaling outage mid-match** | Cloudflare WS drops while match is in progress | Established `RTCPeerConnection`s stay alive independently; signaling client reconnects with exponential backoff only for new joiners/ICE restarts |
| **Symmetric NAT4 (campus/mobile CGNAT)** | Direct STUN hole-punching fails (~15–20%) | ICE automatically escalates to pure-IP `coturn` (`turn:<IP>:3478`) provided in `iceServers`; if no TURN is configured and ICE fails, surface localized `P2P_ICE_FAILED` guidance |
| **Host OS background throttling (App Nap)** | Host alt-tabs or plays on gamepad without mouse/keyboard | Electron Main holds `powerSaveBlocker.start('prevent-app-suspension')` for the entire hosted room lifetime |
| **Accidental host window close** | Host clicks close button while guests are connected | Main process checks active guest count, prompts bilingual confirmation dialog, and broadcasts clean `HOST_CLOSED` close frame before tearing down `utilityProcess` |
| **Mainland DNS hijack on signaling domain** | Regional ISP poisons `.cc` DNS lookup | Support ordered `MONKEYS_LAW_SIGNALING_URLS` fallback list (enabling a clean `.com` signaling hostname without client code changes) |
| **Silent `0.0%` HUD loss during stalls or UDP drops** | TCP kernel `SO_SNDBUF` absorbs short stalls (`serverDropped === 0`) or WebRTC UDP skips `wireSeq` | `PacketLossMonitor` counts both `serverDropped + wireSeqGap` and post-stall (`>= 140ms`) coalesced-burst (`<= 8ms`) expired frames during visible full-rate combat |
