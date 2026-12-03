# AGENTS.md — Monkey's Law Engineering & Agent Guide

This document defines mandatory repository workflows, architectural boundaries, security invariants, and verification standards for AI coding agents and contributors working in `JUNERDD/monkeys-law`.

---

## 1. Git Workflow & `main` Branch Protection Policy

- **Direct pushes to `main` are generally prohibited.** Do **not** run `git push origin main` or commit directly to `main` during normal development.
- **All changes must go through a Pull Request.** Create a descriptive branch from `main` (for example: `feat/<topic>`, `fix/<topic>`, `refactor/<topic>`, `perf/<topic>`, `docs/<topic>`, `chore/<topic>`), push that branch to `origin`, open a PR targeting `main`, and merge only after local verification and CI checks pass.
- **Exceptions require explicit owner authorization.** Only push directly to `main` if the repository owner explicitly instructs you to do so for a specific emergency or release task. Never force-push (`--force` / `--force-with-lease`) to `main`.
- **Use Conventional Commits** (`feat(...)`, `fix(...)`, `refactor(...)`, `perf(...)`, `docs(...)`, `test(...)`, `chore(...)`, `ci(...)`, `build(...)`).
- **Keep working trees clean of local/untracked artifacts.** Never commit `.env`, SQLite files (`apps/server/data/`), `tmp/`, or local media folders (such as `trailer/`).

---

## 2. Monorepo Structure & Acyclic Package DAG

Monkey's Law is an 8-package `pnpm` + `turbo` TypeScript monorepo (`Node >= 24`, `pnpm >= 12`, ESM `"type": "module"`). Respect the strict acyclic dependency graph:

| Workspace                                       | Role                                                                                                                                                                                               | Allowed Internal Dependencies                                                                                                                                                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@monkeys-law/shared` (`packages/shared`)       | Wire protocol, Zod schemas, fast validators, fighters, stages, weapons, arena events, campaign catalog, provider catalog, Mod API contracts, seeded PRNG                                           | **None** (zero internal workspace deps, zero Node/DOM imports)                                                                                                                                                                                                |
| `@monkeys-law/engine` (`packages/engine`)       | Deterministic `30Hz` headless platform-fighter & PvE simulation, bot AI, resource quotas, circuit breaker, match state machine                                                                     | `@monkeys-law/shared` only (zero QuickJS, network, or DOM imports)                                                                                                                                                                                            |
| `@monkeys-law/sandbox` (`packages/sandbox`)     | QuickJS WASM runtime isolation (`quickjs-emscripten`), hardened guest bootstrap, bounded command envelope parsing                                                                                  | `@monkeys-law/shared` only                                                                                                                                                                                                                                    |
| `@monkeys-law/compiler` (`packages/compiler`)   | Monkey's Paw AI Referee prompts, Story Director, multi-provider LLM adapters with SSRF/response-size hardening, Acorn static AST gate, 20-tick headless dry-run verifier, fallback rule decks      | `@monkeys-law/shared`, `@monkeys-law/engine`, `@monkeys-law/sandbox`                                                                                                                                                                                          |
| `@monkeys-law/arena-cli` (`packages/arena-cli`) | Daemonless `ml-arena` HTTP CLI + `/ws` `ws-stream` pipe, zero-SDK `ml-arena-mcp` local stdio JSON-RPC 2.0 adapter, `0600` atomic `~/.monkeys-law/sessions/` store                                  | `@monkeys-law/shared` only (plus `ws` and Node 24 built-in APIs; zero engine, sandbox, compiler, server, web, or DOM imports)                                                                                                                                 |
| `@monkeys-law/server` (`apps/server`)           | Authoritative HTTP + WebSocket (`/ws`) server, room lifecycle, SQLite WAL deck/quota storage, `worker_threads` verification pool, provider admin & RAM-only Host BYOK vault, room/deck invitations | All 4 core `packages/*` workspaces (`shared`, `engine`, `sandbox`, `compiler`) at runtime; `@monkeys-law/arena-cli` permitted strictly as a `devDependency` for E2E tests (enforced by `.oxlintrc.json`)                                                      |
| `@monkeys-law/web` (`apps/web`)                 | React 19 + Vite 8 + Tailwind 4 + `60fps` Canvas 2D renderer, Web Audio SFX/VO/BGM engine, auto-detecting bilingual i18n (`en` / `zh-CN`), UI modals & HUD                                          | `@monkeys-law/shared`; `@monkeys-law/engine` permitted strictly inside `apps/web/src/transport/localWorker/**` for offline Web Worker simulation (zero server, sandbox, or untrusted JS execution)                                                            |
| `@monkeys-law/desktop` (`apps/desktop`)         | Sandboxed Electron desktop host and installers. Reads presentation assets from the installed bundle and lazily runs the embedded local P2P Listen Server.                                          | Packages the build output of `apps/web` plus a zero-secret 3-file embedded `host-server` bundle (`hostServer.mjs`, `compileWorker.mjs`, QuickJS `.wasm`) in `extraResources` for local P2P Listen Server hosting (never platform API keys or server secrets). |

---

## 3. Coding Standards & Hard Constraints

- **350-line file limit:** `.oxlintrc.json` enforces `eslint/max-lines: 350` (including blanks and comments) on all non-test source files. Split cohesive modules instead of disabling lint rules.
- **No abusive lint suppression:** `unicorn/no-abusive-eslint-disable` is an error; fix root causes rather than adding `eslint-disable` comments.
- **ESM relative imports:** `tsconfig.base.json` uses `"module": "NodeNext"` and `"verbatimModuleSyntax": true`. Always use `.js` extensions in relative TypeScript imports and explicit `import type` for type-only imports.
- **Strict TypeScript:** `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, and `noFallthroughCasesInSwitch` are all enabled.
- **Formatting:** Managed exclusively by `oxfmt` (`.oxfmtrc.json`: `printWidth: 100`, single quotes, semicolons, trailing commas).
- **Internationalization (`en` / `zh-CN`):**
  - The desktop renderer must preserve automatic language detection (`navigator.languages` / `navigator.language`, live `languagechange` updates when no manual override is saved, and `?lang=` / `?locale=` URL query overrides), with English (`en`) as fallback.
  - Any user-facing UI string, fighter/map/weapon/event/campaign entry, server error code, or AI rule card field must maintain full `en` and `zh-CN` parity (enforced by `apps/web/src/__tests__/i18n.test.ts`).

### Original IP & Brand Hygiene

- **Original lore or neutral genre terms only:** All code identifiers, filenames, comments, CSS classes, `data-testid` attributes, test fixtures, LLM system prompts, UI copy / i18n, documentation, and generated art/audio assets must stay strictly within _Monkey's Law_ original lore or neutral generic industry/genre terms.
- **No third-party references or comparative framing:** Never reference third-party games, studios, artists, characters, signature moves, items, stages, or external reference screenshot filenames anywhere in code, comments, prompts, tests, or docs, and never write `"<OtherGame>-style"` or `"<OtherGame>-inspired"` phrasing.
- **Technical & genre vocabulary:** Describe art direction, camera behavior, and gameplay using neutral technical/genre terms (for example: `2D side-view platform fighter`, `hand-inked 2D cel-vector`, `2.5D belt-scroll beat-'em-up`, `dynamic multi-target camera`, `floating spirit companion`).
- **Asset & generative prompt hygiene:** Never commit copyrighted third-party screenshots, sprites, or audio. Generative art and audio prompts must exclude third-party works, characters, and creator names, and generated outputs must be verified free of unintended text, watermarks, or high-similarity silhouettes.

### Visual Direction & Art Consistency

- **Unified in-game Canvas medium (hand-inked 2D cel-vector):** All real-time gameplay Canvas elements—fighters, enemies, bosses, weapons, props, hazards, destructibles, 2.5D belt-scroll terrain/panoramas, platforms, and combat VFX—must share the single procedural hand-inked 2D cel-vector language defined in `apps/web/src/render/mascot/celArtStyle.ts` and `apps/web/src/render/arenaTheme.ts`. Do **not** mix independently generated AI raster sprites, isometric prop atlases, or tiled road/ledge bitmaps into gameplay rendering (do not reintroduce raster sprite, strip, prop-atlas, VFX-atlas, or road/ledge tile loaders into `apps/web/src/render/arenaAssets.ts`).
- **Scoped use of generated raster artwork:** Static raster illustrations (from offline generation pipelines) are restricted to non-canvas editorial/chrome slots (start-screen key art, overworld map canvas, story/portrait cards, card backs, emblems, and PvP distant backdrop art). Foreground cutouts/portraits must be true 8-bit RGBA with clean alpha transparency—never opaque rectangular cards.
- **Core cel-vector invariants:** Use canonical warm-ink rounded contours (`CEL_INK = '#181412'`, ~`2.6–3.6px` outer outline), flat 2-tone cel shading, strict orthographic 2D side-view geometry (no mixed 3D isometric projections), soft dark oval ground contact shadows (no harsh neon ground rings or debug text boxes), and clear value/saturation separation (low-saturation matte backgrounds supporting high-contrast vivid actors and VFX).
- **60fps rendering budget:** Pre-bake multi-layer static backdrops, belt-scroll road chunks, and static platforms into `OffscreenCanvas` caches with zero hot-path per-frame allocations.
- **Visual parity verification:** Changes touching Canvas rendering, stage art, props, VFX, or in-match HUD must be verified with live rendered screenshots for cross-layer style cohesion in addition to `pnpm check` and `pnpm build`.
- **Asset lifecycle hygiene (no orphaned static files):** Whenever a static asset under `apps/web/public/` (`art/` or `audio/`) is replaced, renamed, or retired, delete the superseded files along with their dead loader paths, preloads, and obsolete tests in the same change so unused binaries never accumulate in `dist/` or mislead future contributors (enforced by `apps/web/tests/publicAssets.test.ts`).

---

## 4. Security & Determinism Invariants

1. **Zero secrets in client bundles, desktop host bundles, or compile workers:** Never prefix server secrets with `VITE_`. `compileWorker` threads must spawn with `{ env: {} }` and receive only untrusted `{ code, meta }`—never API keys. The desktop embedded `host-server` runs strictly with zero platform API keys (`fallback_only` by default; optional volatile Host BYOK in room RAM).
2. **RAM-only Host BYOK credentials & P2P guest isolation:** Room BYOK keys live solely in volatile `RoomLlmKeyVault` memory, are never persisted or broadcast, and must be aborted and wiped on revoke, key rotation, host migration, idle GC, or shutdown. Desktop P2P host IPC enforces a strict guest REST allowlist (`GET /api/decks/:id` and `POST /api/decks` only), rejecting BYOK and provider endpoints with `403 FORBIDDEN` for non-host peer slots.
3. **Server-authoritative mod execution:** Untrusted AI-generated JS runs exclusively inside server-side QuickJS WASM runtimes after passing Zod schema validation, Acorn static AST gating, and 20-tick headless dry-run verification.
4. **Deterministic simulation:** Engine physics, token buckets, and circuit-breaker windows must use monotonic virtual time (`matchTick * DT`) and the seeded PRNG—never `Date.now()`, `performance.now()`, or `Math.random()`.
5. **Server-only Rule Deck snapshots:** `POST /api/decks` only snapshots server-owned `activeRules` via `{ roomId, matchId }` and never accepts raw client-uploaded JS.
6. **SSRF & transport guards:** Keep `ALLOW_LOCAL_OLLAMA=false`, `ALLOW_LOCAL_LLM_PROVIDERS=false`, and `ALLOW_CUSTOM_LLM_BASE_URL=false` by default in production; preserve `TRUST_PROXY` hop extraction and `undici` global-unicast DNS enforcement.

---

## 5. Verification Before Opening or Updating a PR

Run the full verification suite locally before pushing a PR branch:

```bash
pnpm check   # pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
pnpm build   # Full workspace and production desktop renderer
```

For targeted iteration, run workspace-scoped commands such as:

```bash
pnpm --filter @monkeys-law/web test
pnpm --filter @monkeys-law/server test
pnpm format
```
