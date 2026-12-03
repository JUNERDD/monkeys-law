# Task Shard: Electron Embedded Host Server & ExtraResources Bundling

Shard: phase-2-desktop-embedded-host-server

## Objective And Scope

Package a zero-secret embedded build of `@monkeys-law/server` into `@monkeys-law/desktop` (`extraResources/host-server/` via `esbuild`, 3 flat files: `hostServer.mjs`, `compileWorker.mjs`, and QuickJS `.wasm`), add internal `requestedRoomCode` support to `RoomManager`, and build the Electron Main `utilityProcess` lifecycle (`powerSaveBlocker`, loopback-only `127.0.0.1:0`, strict guest REST allowlist blocking BYOK/provider routes, and unified `preload.cjs`). Preserve `local_solo` default boot and `smokeInstalled.mjs` compatibility across macOS, Windows, and Linux.

## Target Files And Contracts

- `apps/server/src/rooms/manager/types.ts` & `apps/server/src/rooms/roomManager.ts` - Add internal server-only `requestedRoomCode?: string` option on `CreateRoomInput` (never exposed on public `CreateRoomRequestSchema`), returning `ROOM_CODE_CONFLICT` or rejecting invalid codes cleanly while keeping `roomManager.ts` `< 350` lines
- `apps/server/src/api/compileQueue.ts` - Allow optional `compileWorkerUrl` override (or sibling `./compileWorker.mjs` resolution) so bundled `hostServer.mjs` resolves `compileWorker.mjs` reliably inside `extraResources/host-server/`
- `apps/desktop/scripts/stageHostServer.mjs` - Deterministic `esbuild` staging script emitting `hostServer.mjs`, `compileWorker.mjs`, and copying QuickJS `.wasm` into `apps/desktop/node_modules/.cache/monkeys-law-host-server/`
- `apps/desktop/hostServerEntry.mjs` - Child process entrypoint run by Electron `utilityProcess.fork()`, booting `createMonkeysLawServer` on `127.0.0.1:0` with `DECKS_DB_PATH` under `userData`, zero platform LLM keys, and JSON control channel for `create_room` / `close_room` / `shutdown`
- `apps/desktop/hostServerIpc.mjs` - Main-process IPC controller validating `fromGame(event)`, managing lazy `utilityProcess` spawn/teardown, `powerSaveBlocker.start('prevent-app-suspension')`, signaling room registration (`POST /api/p2p/rooms`), per-peer loopback WS proxy (`198.18.0.<slot>` non-loopback buckets for guests), strict guest REST allowlist (`GET /api/decks/:id`, `POST /api/decks` only; `403` for BYOK/provider routes on non-host slots), and bilingual close confirmation when guests are active
- `apps/desktop/preload.cjs` (replacing conditional-only `updatesPreload.cjs` attachment in `apps/desktop/main.mjs`) - Always exposes `window.desktopHost` in dev and packaged desktop builds, plus `window.desktopUpdates` when `updateTarget` is active
- `apps/desktop/clientProtocol.mjs` & `apps/desktop/main.mjs` & `apps/desktop/electron-builder.config.cjs` - Allow configured signaling HTTPS/WSS origin in CSP `connect-src`, register `hostServerIpc`, stage `host-server` into `extraResources`, and keep `beforePack` deterministic on all three OSes
- `package.json` - Update `desktop` and `desktop:package` scripts so `@monkeys-law/server` builds and `stageHostServer.mjs` runs before Electron launch/packaging
- `apps/desktop/tests/hostServerBundle.test.mjs` & `apps/server/src/__tests__/roomManagerRequestedCode.test.ts` - Automated verification of zero bundled secrets, guest BYOK `403` isolation, `requestedRoomCode` binding, and `clientProtocol.mjs` CSP rules

## Task Todos

- [ ] Extend `apps/server/src/rooms/manager/types.ts` and `apps/server/src/rooms/roomManager.ts` with internal `requestedRoomCode` support and `compileQueue.ts` worker-URL resolution; cover with unit tests in `apps/server/src/__tests__/roomManagerRequestedCode.test.ts`.
- [ ] Build `apps/desktop/hostServerEntry.mjs` and `apps/desktop/scripts/stageHostServer.mjs` using `esbuild` (`platform: 'node'`, `target: 'node24'`, `external: ['node:*']`) to produce the 3-file `host-server/` bundle (`hostServer.mjs`, `compileWorker.mjs`, QuickJS `.wasm`) and wire `extraResources` in `electron-builder.config.cjs` and root `package.json`.
- [ ] Implement `apps/desktop/hostServerIpc.mjs` and unified `apps/desktop/preload.cjs`, integrating lazy `utilityProcess.fork()`, `powerSaveBlocker`, `fromGame(event)` IPC guards, guest REST allowlisting (`403` on BYOK/provider endpoints), and host window close confirmation in `apps/desktop/main.mjs`.
- [ ] Update `apps/desktop/clientProtocol.mjs` CSP `connect-src` to include the validated signaling origin(s) while preserving strict HTTPS/loopback enforcement and `apps/desktop/tests/clientProtocol.test.mjs`.
- [ ] Add `apps/desktop/tests/hostServerBundle.test.mjs` asserting zero `.env`/secret leakage in staged artifacts, working `node:sqlite` + QuickJS dry-run inside the Electron runtime, guest BYOK rejection, and `smokeInstalled.mjs` boot invariant (`local_solo` default untouched).

## Verification

- `pnpm --filter @monkeys-law/server test`
- `node apps/desktop/scripts/stageHostServer.mjs`
- `pnpm --filter @monkeys-law/desktop test`
- `pnpm check && pnpm build`
