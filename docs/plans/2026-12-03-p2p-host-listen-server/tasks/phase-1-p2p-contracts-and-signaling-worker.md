# Task Shard: P2P Addressing Contracts & Cloudflare DO Signaling Worker

Shard: phase-1-p2p-contracts-and-signaling-worker

## Objective And Scope

Deliver the shared `@monkeys-law/shared` P2P addressing, signaling, and binary-delta inspection contracts alongside the standalone Cloudflare Worker + SQLite Durable Object signaling service (`ops/p2p-signaling/`). Keep the 8-package workspace DAG intact (zero new workspace packages or runtime dependencies in `packages/shared`) and lockstep any newly introduced server/P2P error codes with `apps/web/src/i18n/serverText/errors.ts`.

## Target Files And Contracts

- `packages/shared/src/p2p/addressing.ts` - `P2P_ROOM_PREFIX`, `P2P_ROOM_CODE_RE`, `isP2pRoomCode`, `normalizeP2pRoomCode` (zero Node/DOM imports; `<= 16` chars compatible with `clientProtocol.mjs` and `StartJoinRoomPanel.tsx`)
- `packages/shared/src/p2p/signaling.ts` - Zod schemas for `POST /api/p2p/rooms`, `GET /api/p2p/rooms/:code/ice`, `IceServerConfig`, and bounded (`<= 16 KiB`) signaling WS messages (`HOST_AUTH`, `HOST_READY`, `GUEST_OFFER`, `HOST_ANSWER`, `ICE_CANDIDATE`, `PEER_LEFT`, `ROOM_CLOSED`, `SIGNALING_ERROR`)
- `packages/shared/src/p2p/deltaFrameInspect.ts` - `inspectBinaryServerFrameForP2p(bytes)` reusing `packages/shared/src/protocol/binary/snapshotDeltaTypes.ts` and `io.ts` to classify `0x91`/`0x92`/`0x93` frames into `pong`, `reliable_snapshot`, `unreliable_delta`, or `invalid`
- `packages/shared/src/p2p.ts` & `packages/shared/src/index.ts` - Barrel re-exports (`.js` ESM extensions + `import type`)
- `packages/shared/src/protocol/serverMessages.ts` & `apps/web/src/i18n/serverText/errors.ts` - Lockstep bilingual error codes (`P2P_ROOM_OFFLINE`, `P2P_SIGNALING_FAILED`, `P2P_ICE_FAILED`, `HOST_CLOSED`)
- `packages/shared/src/__tests__/p2pContracts.test.ts` - Unit tests for room-code matching, signaling payload caps, and binary delta baseline/event classification
- `ops/p2p-signaling/worker.mjs` - Worker fetch entrypoint routing `/api/p2p/rooms`, `/api/p2p/rooms/:code/ice`, `/ws/p2p/:code`, and `GET /room/:code` desktop deep-link `302` redirect
- `ops/p2p-signaling/roomDo.mjs` - `SignalingRoomDO` extending `DurableObject`, SQLite metadata storage, `getByName(roomCode)`, WebSocket Hibernation (`acceptWebSocket` + `serializeAttachment`), constant-time token verification, `<= 16` guest cap, and `setAlarm()` TTL cleanup
- `ops/p2p-signaling/turnCredentials.mjs` - Pure Web Crypto HMAC-SHA1 ephemeral TURN REST credential generator (`RFC 8489` / `coturn` `use-auth-secret` format) supporting pure-IP `turn:<IP>:3478` URLs
- `ops/p2p-signaling/worker.test.mjs` - Zero-dependency `node --test` suite mocking DO SQLite/WebSocket Hibernation, auth checks, guest isolation, TTL expiry, and TURN HMAC output
- `ops/p2p-signaling/wrangler.example.jsonc` & `ops/p2p-signaling/README.md` - Redacted config (`compatibility_date: "2026-12-03"`, `observability.enabled: true`, `observability.traces.enabled: true`, `new_sqlite_classes: ["SignalingRoomDO"]`) and operator setup guide
- `.github/workflows/ci.yml` - Add `ops/p2p-signaling/*.test.mjs` to the existing `node --test` verification step

## Task Todos

- [ ] Implement `packages/shared/src/p2p/{addressing,signaling,deltaFrameInspect}.ts` and re-export from `packages/shared/src/index.ts`, reusing `packages/shared/src/protocol/binary/{io,snapshotDeltaTypes}.ts` without duplicating binary opcodes or breaking `bin_v1` wire compatibility.
- [ ] Register lockstep P2P error codes (`P2P_ROOM_OFFLINE`, `P2P_SIGNALING_FAILED`, `P2P_ICE_FAILED`, `HOST_CLOSED`) in `packages/shared` and `apps/web/src/i18n/serverText/errors.ts` with full `en` and `zh-CN` parity.
- [ ] Add `packages/shared/src/__tests__/p2pContracts.test.ts` verifying `P2P-XXXXXX` regex bounds, signaling schema size caps, and `inspectBinaryServerFrameForP2p` classification across `0x91` full snapshots, `0x92` pongs, pure-dynamic `0x93` deltas, and baseline/event-mutating `0x93` deltas.
- [ ] Implement standalone `ops/p2p-signaling/{worker,roomDo,turnCredentials}.mjs`, `wrangler.example.jsonc`, and `README.md` following `ops/download-budget/` conventions (zero npm runtime deps, strict guest-to-host-only relay isolation, WebSocket Hibernation, SQLite DO storage, and Web Crypto HMAC-SHA1 TURN credentials).
- [ ] Add `ops/p2p-signaling/worker.test.mjs` and wire it into `.github/workflows/ci.yml` alongside `ops/download-budget/*.test.mjs`.

## Verification

- `pnpm --filter @monkeys-law/shared test`
- `pnpm --filter @monkeys-law/web test -- i18n`
- `node --test ops/p2p-signaling/*.test.mjs`
- `pnpm check`
