# Codebase & Network Research: Built-In WebRTC P2P Host Room (Listen Server)

## Scope And Questions

This research audits all repository subsystems required to ship one-click built-in Listen Server hosting (`p2p_host`) over WebRTC `RTCDataChannel` P2P with Cloudflare Worker + SQLite Durable Object signaling and pluggable pure-IP TURN fallback, while keeping mainland China players playable without VPN or ICP filing.

Key technical questions verified directly against the repository and runtime:

1. Can `@monkeys-law/desktop` (`electron@45.5.0`) execute `@monkeys-law/server` (including `node:sqlite`, `worker_threads`, and `quickjs-emscripten` WASM) without native C++ addons or requiring users to install Node.js?
2. How does `GameTransport` (`apps/web/src/transport/GameTransport.ts`) integrate custom `WebSocketLike` and `FetchLike` transports without breaking `online` or `local_solo` modes?
3. Can `0x93` (`SNAPSHOT_DELTA`) frames safely traverse an unreliable, unordered `RTCDataChannel`?
4. What desktop security, CSP, storage partition, CI smoke-test, and 350-line lint constraints bound the implementation?
5. What existing repository conventions govern Cloudflare Workers (`ops/*`) and room-code formats?

## Codebase Findings

### 1. Electron 45 Runtime & Packaging Capabilities (Empirically Verified)

- **Empirical Runtime Probe**: Running `ELECTRON_RUN_AS_NODE=1 ./apps/desktop/node_modules/.bin/electron` confirmed the installed Electron `45.5.0` binary bundles **Node `24.22.3`**, **Chrome `156`**, and **SQLite `3.54.1`** with `import('node:sqlite').DatabaseSync` natively available.
- **ASAR & Filesystem Constraints**:
  - `apps/server/src/api/compileQueue.ts:33-36` spawns `./compileWorker.js` via `worker_threads` with `{ env: {} }` (`AGENTS.md` Security Invariant #1).
  - `packages/sandbox/package.json` depends on `quickjs-emscripten` (`^0.32.0`), which loads a `.wasm` binary from disk.
  - `apps/server/src/api/sqliteDb.ts:37-53` opens WAL-mode SQLite (`DECKS_DB_PATH`, defaulting to read-only package path `apps/server/data/decks.sqlite`).
  - Therefore, embedded host server assets **cannot** live inside read-only `app.asar`; they must be staged into `extraResources` (`to: 'host-server'`) in `apps/desktop/electron-builder.config.cjs:22-29` and launched with `DECKS_DB_PATH = path.join(app.getPath('userData'), 'host-decks.sqlite')`, `HOST = '127.0.0.1'`, `PORT = 0`.
  - Root `pnpm-workspace.yaml:10` already enables `allowBuilds: { esbuild: true }`, enabling a deterministic `esbuild` bundler script (`apps/desktop/scripts/stageHostServer.mjs`) that outputs 3 flat files (`hostServer.mjs`, `compileWorker.mjs`, and the QuickJS `.wasm` binary) instead of copying symlinked `pnpm` `node_modules`.

### 2. Desktop Window Sessions, Preload, CSP & CI Smoke Tests

- **Session Partitioning & Trust Dialogs**:
  - `apps/desktop/gameSession.mjs:10-30` isolates non-default origins into permanent disk partitions (`persist:service-<sha256(origin)>`) and serves static web assets locally from `resources/game`, proxying only `/api/*` and `/ws`.
  - `apps/desktop/main.mjs:62-81` displays a native confirmation dialog for any unfamiliar remote `origin`.
  - Keeping both Host and Guest renderers on `defaultOrigin` (routing P2P traffic inside `GameTransport` rather than changing window `origin`) preserves `localStorage` (nicknames, audio/display settings, keybinds, and campaign progress) and avoids disk partition sprawl.
- **Preload Availability**:
  - `apps/desktop/main.mjs:35-37` currently attaches `updatesPreload.cjs` only when `updateTarget` is truthy (`app.isPackaged`). Because `p2p_host` must work in both `pnpm desktop` (dev) and packaged installers, a unified `preload.cjs` must always load (exposing `window.desktopHost` unconditionally to validated game documents and `window.desktopUpdates` when `updateTarget` is active).
  - `apps/desktop/updateIpc.mjs:10-21` provides the exact `fromGame(event)` sender validation pattern (`senderFrame === sender.mainFrame && isGameDocument(...)`) to reuse for `hostServerIpc.mjs`.
- **Content Security Policy (`apps/desktop/clientProtocol.mjs:56-70`)**:
  - `connect-src 'self' ${wsOrigin}` restricts `fetch` and `WebSocket` targets. WebRTC ICE (STUN/TURN) uses Chromium's native ICE engine outside `connect-src`, but the Signaling Worker HTTPS/WSS origin must be explicitly included in `connect-src` when configured.
- **Cross-OS CI Installer Smoke Gate (`apps/desktop/tests/smokeInstalled.mjs:103-109`)**:
  - `.github/workflows/ci.yml` runs `smokeInstalled.mjs` on macOS, Windows, and Ubuntu with `MONKEYS_LAW_SERVER_URL=https://offline-test.invalid` and asserts `[data-testid="network-mode-local-solo"]` has `aria-pressed === 'true'` on boot.
  - Therefore `DEFAULT_PLAY_NETWORK_MODE` in `apps/web/src/ui/playNetworkMode.ts:6` **must remain `'local_solo'`**, and the embedded host server `utilityProcess` **must spawn lazily** only when hosting starts (zero boot overhead or offline failure).

### 3. Transport Abstraction & `bin_v1` Stateful Delta Invariants

- **Existing Extension Points**:
  - `apps/web/src/transport/GameTransport.ts:90-98,269-276` already accepts `WebSocketFactory` (`WebSocketLike`) and `FetchLike` (`apps/web/src/transport/httpJson.ts:15-28`).
  - `apps/web/src/transport/localWorker/localSoloSocket.ts:105-150` demonstrates adapting a non-network message channel into `WebSocketLike` so `WsHeartbeatController`, `PacketLossMonitor`, and `BinarySnapshotDecoder` work identically.
  - `apps/web/src/ui/app/useArenaSessionState.ts:62` instantiates `new GameTransport()` once per app session; endpoint switching must therefore happen per-connection inside `GameTransport` (via a `transportEndpointResolver`), not only at constructor time.
- **Critical `0x93` (`SNAPSHOT_DELTA`) Baseline Invariant**:
  - `packages/shared/src/protocol/binary/snapshotDeltaEncoder.ts:50-90` and `snapshotDeltaDecoder.ts:40-203` prove that `BinarySnapshotDecoder` tolerates gaps in `wireSeq` (already tracked by `PacketLossMonitor`), **but** commits stateful per-connection baselines (`baselineMapId`, `baselinePlatforms`, `baselineProps`, `baselinePveJson`, `playerStaticSlots[0..63]`) and transports one-tick sensory `snapshot.events` (hit SFX, KO, parry, pickup).
  - Sending baseline-mutating or event-bearing `0x93` frames over an unordered/unreliable DataChannel would corrupt future delta decodes (returning `null` -> `PROTOCOL_ERROR`) or drop KO audio/visual events.
  - Solution: Inspect each outgoing binary frame with a shared helper (`inspectBinaryServerFrameForP2p` in `@monkeys-law/shared`) and route baseline-mutating / event-bearing / keyframe packets over reliable `ml-reliable` (incrementing `u16 baselineEpoch`) while routing pure dynamic combat ticks over unreliable `ml-unreliable` tagged with `(baselineEpoch, wireSeq)`.
- **Verified `丢包 0.0%` HUD Blind Spot (`packetLossMonitor.ts` vs `clientStreamPacer.ts`)**:
  - `apps/web/src/transport/packetLossMonitor.ts:86-108` (`176L`, ample headroom under `350L`) currently computes `bin_v1` loss strictly from `wireMeta.serverDropped`, ignoring both `wireSeq` gaps and arrival timing.
  - On the server (`apps/server/src/rooms/instance/clientStreamPacer.ts:21-260`), `serverDropped` only increments when Node userspace `socket.bufferedAmount >= 64 KB` (`SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES`)—which only fills **after** Linux kernel `SO_SNDBUF` (`64–512 KB`) saturates. At `~200 B/tick` (`~6 KB/s`), even a 5-second total network stall queues only `~30 KB` inside the kernel buffer, keeping `serverDropped === 0` while the player experiences severe freezes and snap-teleports (`apps/web/src/render/arena/fpsBadgeDraw.ts:83-84` still renders `丢包 0.0%`).
  - Furthermore, over WebRTC `ml-unreliable`, true UDP in-flight drops skip `wireSeq` while `serverDropped` remains `0`; because `PacketLossMonitor` ignores `seq - lastWireSeq - 1`, UDP drops would also under-report as `0.0%`.
  - Regression constraints from `apps/web/src/__tests__/gameTransport.test.ts:850-959`: synchronous test bursts with no preceding stall, healthy `15Hz` (`66.7ms`) / `10Hz` (`100ms`) pacing, and `5Hz` modal phases must all continue reporting `0.0%`.

### 4. Room Code Schema & Security Boundaries

- **Room Code Format**:
  - `packages/shared/src/protocol/{clientMessages,serverMessages,rest}.ts` allow `z.string().min(1).max(16)`.
  - `apps/desktop/clientProtocol.mjs:3` (`/^\/room\/[A-Za-z0-9_-]{1,16}\/?$/`), `apps/server/src/net/ws/desktopInvitation.ts:11`, and `apps/web/src/ui/start/StartJoinRoomPanel.tsx:105` (`maxLength={16}`, uppercased) all accept `P2P-XXXXXX` (`10` characters using `ROOM_CODE_ALPHABET`).
  - `apps/server/src/rooms/manager/types.ts:29-37` & `roomManager.ts`: Adding an internal server-only `requestedRoomCode?: string` (excluded from public HTTP `CreateRoomRequestSchema`) lets the embedded host bind its local `RoomInstance` directly to the signaling-issued `P2P-XXXXXX` code.
- **Host Loopback vs Guest Security Isolation**:
  - `apps/server/src/config/networkContext.ts:165-172` treats `127.0.0.1` as `isSecureTransport: true` when `TRUST_PROXY=0`.
  - To uphold `AGENTS.md` Security Invariant #2 (Host BYOK isolation), the Host's P2P guest bridge **must strictly allowlist** only guest-safe REST endpoints (`GET /api/decks/:id`, `POST /api/decks`) and reject `/api/rooms/:code/llm-config*` and `/api/providers/*` with `403 FORBIDDEN` for all remote guest slots. Each guest WS proxy connection must be assigned a distinct synthetic non-loopback IP bucket (`198.18.0.<slot>`) so `WsConnectionGuard` isolates per-peer limits cleanly.

### 5. Existing Cloudflare Worker Convention (`ops/download-budget/`)

- `ops/download-budget/` establishes the repository's exact pattern for standalone Cloudflare Workers:
  - Pure ESM `.mjs` files outside `pnpm-workspace.yaml` (preserving the 8-package workspace DAG).
  - Unit tests executed in `.github/workflows/ci.yml` via `node --test scripts/downloads/*.test.mjs ops/download-budget/*.test.mjs`.
  - Redacted `wrangler.example.jsonc` committed in `ops/`, with real account/secret configs placed in gitignored `tmp/`.
  - Must comply with `cloudflare` Workers rules: current `compatibility_date` (`2026-12-03`), `observability.enabled: true` + `observability.traces.enabled: true`, SQLite Durable Object migration (`new_sqlite_classes: ["SignalingRoomDO"]`), deterministic `env.SIGNALING_ROOMS.getByName(roomCode)`, WebSocket Hibernation (`this.ctx.acceptWebSocket`), and constant-time Web Crypto token comparison.

## Constraints And Conventions

### 350-Line File Limit Audit (`.oxlintrc.json` `eslint/max-lines: 350`)

Files near the hard `350`-line limit (counting blanks and comments) that must be pre-split or kept slim before adding P2P wiring:

| File | Current Lines | Headroom | Required Mitigation |
| :--- | ---: | ---: | :--- |
| `apps/web/src/ui/start/StartMenuColumn.tsx` | 336 | 14 | Extract P2P host UI into sibling `StartP2pHostControls.tsx` |
| `apps/web/src/ui/app/useRoomActions.ts` | 332 | 18 | Extract P2P host/guest connect flows into `useP2pRoomActions.ts` |
| `apps/web/src/ui/app/useArenaSessionState.ts` | 328 | 22 | Move transport creation & dynamic endpoint hooks into `createArenaTransport.ts` |
| `apps/web/src/transport/wsProtocol.ts` | 315 | 35 | Do not expand; place WebRTC framing in `apps/web/src/transport/webrtc/` |
| `apps/web/src/i18n/types/core.ts` | 307 | 43 | Add dedicated `p2pHost` i18n slice (`types/p2pHost.ts`, `en/p2pHost.ts`, `zh-CN/p2pHost.ts`) |
| `apps/server/src/rooms/roomManager.ts` | 305 | 45 | Keep `requestedRoomCode` helper in `manager/types.ts` (68L) |
| `apps/web/src/transport/GameTransport.ts` | 300 | 50 | Delegate socket/fetch resolution to `webrtc/transportEndpointResolver.ts` |

### Acyclic 8-Package DAG & i18n Parity Rules

- `.oxlintrc.json` enforces strict package boundaries (`@monkeys-law/shared` zero internal/Node/DOM deps; `@monkeys-law/web` zero `@monkeys-law/server` or `node:*` imports).
- Any new `SERVER_ERROR_CODES` or user-facing P2P labels must maintain full `en` and `zh-CN` parity (`apps/web/src/__tests__/i18n.test.ts` + `apps/web/src/i18n/serverText/errors.ts`).
- `apps/desktop/tests/` and `ops/p2p-signaling/*.test.mjs` run with Node's native `node --test`.

## Open Unknowns

- **No blocking architectural unknowns remain** (`Ready to build: Yes`).
- **Operational rollout note (post-MVP)**: Before public release to large symmetric NAT4 audiences (campus networks / strict mobile CGNAT), provision at least one pure-IP `coturn` instance (`turn:<IP>:3478`) and configure `TURN_URLS` + `TURN_SHARED_SECRET` as Wrangler secrets on `ops/p2p-signaling`. All code paths and HMAC-SHA1 credential signing are built and tested in Phase 1 regardless of whether TURN secrets are populated in dev.
