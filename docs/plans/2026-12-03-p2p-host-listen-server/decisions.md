# Architectural Decisions: Built-In WebRTC P2P Host Room (Listen Server)

## Confirmed Decisions

- **D1 — WebRTC `RTCDataChannel` P2P Primary + Pluggable Pure-IP TURN Fallback**
  - **Decision**: Build native WebRTC `RTCDataChannel` P2P directly into `@monkeys-law/web` and `@monkeys-law/desktop` as the primary transport for host-run Listen Server rooms, backed by configurable pure-IP `coturn` TURN servers (`turn:<IP>:3478` with HMAC-SHA1 ephemeral credentials) for symmetric NAT4 fallback.
  - **Rationale**: For mainland China players without VPN and without ICP filing (免备案), ~80–85% of domestic residential NATs (NAT1–NAT3) establish direct domestic ISP UDP/DTLS links (`5–35ms` RTT, zero cross-border gateway hops, zero domain SNI in gameplay traffic, zero TCP head-of-line blocking). The ~15–20% symmetric NAT4 cohort falls back seamlessly to pure-IP TURN without triggering unfiled-domain SNI blocks.

- **D2 — Standalone Cloudflare Worker + SQLite Durable Object Signaling (`ops/p2p-signaling/`)**
  - **Decision**: Confirmed by user Q1 (`ask_question`). Implement a zero-dependency Cloudflare Worker + SQLite Durable Object (`SignalingRoomDO`) under `ops/p2p-signaling/` following the exact conventions of `ops/download-budget/` (`*.mjs`, `node --test`, `wrangler.example.jsonc`, private config in ignored `tmp/p2p-signaling/wrangler.jsonc`).
  - **Rationale**: Preserves the 8-package workspace DAG in `pnpm-workspace.yaml` and `AGENTS.md`, avoids Render `plan: free` 15-minute idle sleep and 30–50s cold starts, requires zero ICP filing, and leverages WebSocket Hibernation (`this.ctx.acceptWebSocket`) so signaling only runs during the ~0.5s SDP/ICE handshake.

- **D3 — Zero-Secret Embedded Host Server (`fallback_only` Default + RAM-Only Host BYOK)**
  - **Decision**: Confirmed by user Q2 (`ask_question`). Package a zero-secret build of `@monkeys-law/server` into `@monkeys-law/desktop` `extraResources/host-server/`. Hosts without a personal API key play full PvP/PvE matches using `@monkeys-law/compiler`'s curated fallback rule decks and campaign scripts (`fallback_only` mode); hosts may enter their own RAM-only BYOK key in the lobby (`RoomLlmKeyVault`) at any time.
  - **Rationale**: Preserves `AGENTS.md` Security Invariant #1 (zero platform secrets in client bundles) and Invariant #2 (RAM-only Host BYOK), avoids coupling P2P rooms to central server LLM quotas, and keeps QuickJS WASM + `30Hz` simulation 100% local on the host PC.

- **D4 — Single-Origin Session Preservation & Deterministic `P2P-XXXXXX` Addressing**
  - **Decision**: Assign P2P rooms a `10`-character `P2P-` prefixed code (`/^P2P-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/`) issued by `SignalingRoomDO`. Keep desktop renderer windows on `defaultOrigin` while routing `GameTransport` dynamically by room code (`P2P-*` -> WebRTC guest adapter; active local host -> `0ms` loopback bridge; standard code -> central server `/ws`).
  - **Rationale**: Prevents per-room Chromium storage partition creation, preserves guest `localStorage` (nicknames, audio/display settings, keybindings, and campaign progress `SYNC_CAMPAIGN_PROGRESS`), eliminates repeated untrusted-server confirmation modals, and requires zero extra user toggles when joining by code or invite link.

- **D5 — Dual-DataChannel `baselineEpoch` Framing Over Existing `bin_v1` Codec**
  - **Decision**: Keep `@monkeys-law/shared` wire codec (`0x91`/`0x92`/`0x93`) intact without breaking central-server clients. Add a lightweight delta inspection helper in `@monkeys-law/shared` and wrap P2P frames in a two-channel transport (`ml-reliable` ordered + `ml-unreliable` unordered `maxRetransmits: 0`) coordinated by a `u16 baselineEpoch` header.
  - **Rationale**: `BinarySnapshotDecoder` mutates stateful per-connection baselines on keyframes, platform/prop updates, `pveState` updates, and `PLAYER_TAG_DEFINE`, and delivers one-tick sensory events (`snapshot.events`). Routing baseline-mutating and event-bearing frames over `ml-reliable` and pure dynamic ticks over `ml-unreliable` eliminates both TCP head-of-line blocking and baseline desynchronization.

- **D6 — Planning-Only Gate Before Code Edits**
  - **Decision**: Confirmed by user Q3 (`ask_question`). Produce and validate the complete `docs/plans/2026-12-03-p2p-host-listen-server/` workspace first and stop for user review before mutating any implementation files.

## Rejected Alternatives

- **Single Reliable-Only `RTCDataChannel` for All `30Hz` Frames**
  - **Why Rejected**: Sending high-frequency combat snapshots and inputs over a single ordered SCTP channel reintroduces head-of-line blocking during transient packet loss, causing visible stutter/fast-forward artifacts. Replaced by dual pre-negotiated channels (`ml-reliable` + `ml-unreliable`).

- **Raw `0x93` `SNAPSHOT_DELTA` Over Unreliable Channel Without `baselineEpoch` Guard**
  - **Why Rejected**: `BinarySnapshotDecoder` maintains per-connection stateful baselines (`platforms`, `props`, `pveState`, `playerStaticSlots`) and delivers one-tick sensory `snapshot.events`. Unprotected packet loss or reordering on delta mutations would trigger `PROTOCOL_ERROR` or drop KO/hit events. Replaced by `inspectBinaryServerFrameForP2p` routing + monotonic `u16 baselineEpoch` framing.

- **Hosting P2P Signaling on `render.yaml` (`plan: free`)**
  - **Why Rejected**: Render free-tier web services spin down after 15 minutes of inactivity and incur 30–50s cold-start delays on the first room creation or guest handshake. Replaced by `ops/p2p-signaling/` Cloudflare Worker + SQLite Durable Object with WebSocket Hibernation.

- **Native C++ WebRTC (`node-datachannel` / Platform C++ Socket Addons) in Node**
  - **Why Rejected**: Adds cross-platform native build/rebuild complexity across macOS (`arm64`/`x64`), Windows (`x64`), and Linux (`deb`), whereas Electron 45's Chromium Renderer natively exposes standards-compliant `RTCPeerConnection` and `RTCDataChannel` with zero native compilation.

- **Shipping Raw `node_modules` Into Desktop Installer for Embedded Server**
  - **Why Rejected**: `pnpm` symlink trees break naive directory copies and trigger Windows NSIS `MAX_PATH` issues. Bundling into 3 flat files (`hostServer.mjs`, `compileWorker.mjs`, and the QuickJS `.wasm` binary) via `esbuild` (already enabled in `pnpm-workspace.yaml`) adds `< 2.5 MB` cleanly to `extraResources/host-server/`.

## Deferred Or Scoped-Out Items

- **Mid-Match Host Migration**: If the room host closes the desktop app, loses power, or disconnects permanently, the match ends cleanly with a localized `HOST_CLOSED` terminal state rather than migrating authoritative simulation to a guest.
- **Pure Browser-Only Hosting**: Hosting requires Electron's Node 24 `utilityProcess` for authoritative `node:sqlite`, zero-env `worker_threads` verification, and QuickJS WASM sandboxing. Pure web browsers remain fully supported as P2P **guests and spectators**.
- **Official-Quota LLM Proxy for Unconfigured P2P Hosts**: Forwarding text-only wish compilation from unconfigured local hosts to the official cloud quota pool is deferred to a future iteration; MVP uses curated fallback decks plus optional RAM-only Host BYOK.
- **Managed Production `coturn` Provisioning**: Phase 1 ships full `TURN_URLS` + HMAC-SHA1 credential generation and deployment docs; provisioning the optional paid pure-IP `coturn` VPS (for ~15% symmetric NAT4 fallback) is an operator deployment step after code verification.
