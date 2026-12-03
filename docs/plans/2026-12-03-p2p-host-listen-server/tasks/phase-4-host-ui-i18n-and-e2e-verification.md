# Task Shard: Host Room UI, Bilingual i18n, Security Gates & E2E Suite

Shard: phase-4-host-ui-i18n-and-e2e-verification

## Objective And Scope

Pre-split near-350-line web UI files, expose the desktop-only `p2p_host` Listen Server mode on the start screen and lobby HUD (preserving `local_solo` default for CI smoke tests and full `en`/`zh-CN` i18n parity), document the updated desktop host boundary and Cloudflare/TURN deployment workflow in `AGENTS.md` and `docs/DEPLOY.md`, and complete full verification including live rendered screenshots.

## Target Files And Contracts

- `apps/web/src/ui/playNetworkMode.ts` - Extend `PLAY_NETWORK_MODES` to `['online', 'p2p_host', 'local_solo']`, keep `DEFAULT_PLAY_NETWORK_MODE = 'local_solo'`, and normalize `'p2p_host'` to `'online'` when `desktopHostAvailable` is false
- `apps/web/src/ui/start/StartNetworkModeSwitch.tsx` & `apps/web/src/ui/start/StartP2pHostControls.tsx` & `apps/web/src/ui/start/StartMenuColumn.tsx` - Pre-split `StartMenuColumn.tsx` (`336L` -> `< 330L`), render the desktop-only `p2p_host` pill when `window.desktopHost?.isAvailable`, display clear `fallback_only` + optional BYOK host hint, and preserve `[data-testid="network-mode-local-solo"]` default active state
- `apps/web/src/ui/app/useP2pRoomActions.ts` & `apps/web/src/ui/app/useRoomActions.ts` & `apps/web/src/transport/createArenaTransport.ts` & `apps/web/src/ui/app/useArenaSessionState.ts` - Pre-split `useRoomActions.ts` (`332L`) and `useArenaSessionState.ts` (`328L`), orchestrate `startHostSession` -> `HostP2pBridgeController` -> `transport.connectHostP2p` -> `stopHostSession` teardown on leave/unmount
- `apps/web/src/ui/lobby/useLobbyController.ts` & lobby view components - Show compact P2P host status badge (`P2P 直连` / `TURN 中继` / connected guest count), copy shareable `P2P-XXXXXX` code and invite URL, and keep existing Host BYOK modal working against the host's local server
- `apps/web/src/i18n/types/p2pHost.ts`, `apps/web/src/i18n/locales/en/p2pHost.ts`, `apps/web/src/i18n/locales/zh-CN/p2pHost.ts`, `apps/web/src/i18n/{types,locales/en,locales/zh-CN}.ts` - Standalone `p2pHost` bilingual i18n namespace (keeping `types/core.ts` under `350L`) with full `en` / `zh-CN` parity
- `AGENTS.md` & `docs/DEPLOY.md` - Update Section 2 `@monkeys-law/desktop` role to document the zero-secret embedded `host-server` `extraResources` bundle, and add `ops/p2p-signaling` Cloudflare Worker + optional pure-IP `coturn` deployment instructions
- `apps/web/src/__tests__/p2pHostUi.test.tsx` & `apps/web/src/__tests__/i18n.test.ts` - UI state, desktop-vs-web visibility, invite URL formatting, and bilingual parity tests

## Task Todos

- [ ] Pre-split `apps/web/src/ui/start/StartMenuColumn.tsx`, `apps/web/src/ui/app/useRoomActions.ts`, and `apps/web/src/ui/app/useArenaSessionState.ts` by extracting `StartP2pHostControls.tsx`, `useP2pRoomActions.ts`, and `createArenaTransport.ts`, keeping every non-test source file strictly `<= 350` lines.
- [ ] Add dedicated bilingual `p2pHost` i18n slice (`types/p2pHost.ts`, `locales/en/p2pHost.ts`, `locales/zh-CN/p2pHost.ts`) covering mode switch labels, `fallback_only` + BYOK host guidance, P2P Direct/TURN status badges, and host close confirmation copy.
- [ ] Extend `playNetworkMode.ts`, `StartNetworkModeSwitch.tsx`, and lobby HUD to support desktop-only `p2p_host` room hosting, automatic `P2P-XXXXXX` guest/spectator joining from both Desktop and Web, and clean host teardown on leave.
- [ ] Update `AGENTS.md` (Section 2 `@monkeys-law/desktop` row & security invariants) and `docs/DEPLOY.md` (`ops/p2p-signaling` Wrangler deployment + optional pure-IP `coturn` HMAC-SHA1 configuration).
- [ ] Add UI/i18n tests in `apps/web/src/__tests__/p2pHostUi.test.tsx`, run full monorepo verification (`pnpm check`, `pnpm build`, `pnpm --filter @monkeys-law/desktop test`, `node --test ops/p2p-signaling/*.test.mjs`), and capture live rendered screenshots of the start-screen mode switch and P2P lobby HUD to verify cel-vector UI cohesion.

## Verification

- `pnpm --filter @monkeys-law/web test -- p2pHostUi`
- `pnpm --filter @monkeys-law/web test -- i18n`
- `pnpm --filter @monkeys-law/desktop test`
- `node --test scripts/downloads/*.test.mjs ops/download-budget/*.test.mjs ops/p2p-signaling/*.test.mjs`
- `pnpm check && pnpm build`
- Visual parity check: live rendered screenshots of start screen (`p2p_host` toggle visible on desktop, `local_solo` default active) and lobby P2P status badge in both `en` and `zh-CN`
