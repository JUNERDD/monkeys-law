# Contributing to Monkey's Law

Thank you for contributing to **Monkey's Law**! Please read [AGENTS.md](./AGENTS.md) for the complete architectural and security invariants before making changes.

## Branch & Pull Request Workflow

- **Do not push directly to `main`.** All changes must be proposed via a Pull Request from a topic branch (`feat/...`, `fix/...`, `refactor/...`, `perf/...`, `docs/...`, `chore/...`).
- Write commit messages following [Conventional Commits](https://www.conventionalcommits.org/).
- Keep pull requests focused and verifiable; attach screenshots or short clips for UI or rendering changes.

## Local Development Setup

Prerequisites:

- **Node.js `>= 24.0.0`** (uses built-in `node:sqlite`)
- **pnpm `>= 12.0.0`** (`pnpm@12.21.0` pinned in `package.json`)

```bash
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev
```

- Web client (Vite): `http://127.0.0.1:5173`
- Authoritative server (HTTP + `/ws`): `http://127.0.0.1:3001`

You can play immediately without an API key (the server runs in zero-cost `fallback_only` mode with pre-verified Monkey's Paw cards), or configure an LLM provider in `.env` or via the in-app **AI Providers / BYOK** modals.

## Code Quality & Verification

Every PR must pass the full check suite cleanly:

```bash
pnpm format        # Format code with oxfmt
pnpm check         # Runs lint (oxlint), format:check, typecheck, and all Vitest suites
pnpm build         # Builds all 6 workspace packages and the web SPA
```

Key repo rules enforced automatically:

- **350-line file cap** on non-test source files (`eslint/max-lines`).
- **Acyclic workspace boundaries** (`apps/web` depends only on `@monkeys-law/shared`; `packages/engine` has zero QuickJS/network/DOM imports).
- **Full bilingual parity (`en` / `zh-CN`)** across UI copy, catalogs, and localized server messages.
