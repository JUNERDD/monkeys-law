# Monkey's Law Deployment Guide

Monkey's Law runs as a single Node.js `>=24` server (`@monkeys-law/server`) serving:
- The `30Hz` authoritative game loop & WebSocket endpoint (`/ws`)
- REST endpoints (`/api/health`, `/api/rooms`, `/api/decks`, `/api/rooms/:code/llm-config`)
- Static SPA assets built by `@monkeys-law/web` (`apps/web/dist`)
- Native `node:sqlite` (WAL mode) persistence for playable rule decks and UTC daily platform quotas

Single-process MVP capacity is intentionally capped at **`<= 10` concurrent active rooms** per vCPU.

---

## 1. Quick Start with Docker

Build the single-container image from the repository root:

```bash
docker build -t monkeys-law:latest .
```

Run with persistent SQLite volume (works out-of-the-box in `fallback_only` mode if `LLM_API_KEY` is omitted, or in `platform_free` mode when `LLM_API_KEY` is set):

```bash
docker run -d \
  --name monkeys-law \
  -p 3001:3001 \
  -v monkeys_law_data:/app/data \
  -e HOST=0.0.0.0 \
  -e PORT=3001 \
  -e LLM_PROVIDER=gemini \
  -e LLM_MODEL=gemini-4-hydrogen \
  -e LLM_API_KEY="your-platform-key-here" \
  -e TRUST_PROXY=1 \
  monkeys-law:latest
```

Verify health:

```bash
curl http://127.0.0.1:3001/api/health
```

---

## 2. Bare-Metal / Local Production Run

Requires **Node.js `>=24.0.0`** and **pnpm `>=12.0.0`**:

```bash
pnpm install --frozen-lockfile
pnpm build
cp .env.example .env
# Edit .env as needed (never prefix secrets with VITE_)
pnpm --filter @monkeys-law/server start
```

---

## 3. Environment Variables Reference

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `127.0.0.1` (`0.0.0.0` in Docker) | Network interface to bind. |
| `PORT` | `3001` | HTTP + WebSocket listening port. |
| `LLM_PROVIDER` | `gemini` | Platform free pool provider: `gemini` or `openai_compat`. |
| `LLM_MODEL` | `gemini-4-hydrogen` / `gpt-4.1-mini` | Model ID matching `/^[a-zA-Z0-9._-]{1,64}$/`. |
| `LLM_BASE_URL` | *(unset)* | Optional endpoint for `openai_compat` only (forbidden when `LLM_PROVIDER=gemini`). |
| `LLM_API_KEY` | *(empty)* | Platform free pool API key. Lives **only** in the server main thread (isolated `compileWorker` threads spawn with `{ env: {} }`). Omit to run in zero-cost `fallback_only` mode. |
| `PLATFORM_DAILY_COMPILES_PER_IP` | `24` | Max platform-pool LLM attempts per UTC day per verified room host IP (`BEGIN IMMEDIATE` atomic quota). |
| `PLATFORM_DAILY_COMPILE_CAP` | `500` | Global platform-pool LLM attempts per UTC day across all rooms. |
| `BYOK_MATCH_COMPILE_CAP` | `12` | Max locked-wish compiles per match in Host BYOK rooms (clamped to `1..20`; hourly guardrail fixed at `<= 60/room/hr`). |
| `TRUST_PROXY` | `0` | Trusted reverse-proxy hop count (`0`/`false` = direct connection; `true` = `1`; positive integer `N >= 1` = `N` hops). See Section 4. |
| `ALLOW_LOCAL_OLLAMA` | `false` | When `true`, allows exact `http://127.0.0.1:11434/v1/chat/completions` or `http://localhost:11434/v1/chat/completions` (blocks `/api/pull`, `/api/delete`, etc.). Keep `false` in public production. |
| `ALLOW_CUSTOM_LLM_BASE_URL` | `false` | When `false` (recommended), `openai_compat` only allows the 6 built-in HTTPS providers (`api.openai.com`, `generativelanguage.googleapis.com`, `api.deepseek.com`, `api.groq.com`, `openrouter.ai`, `api.siliconflow.cn`). When `true`, allows custom HTTPS `:443` hostnames protected by pre-fetch IP-literal blocking and connection-time `undici` global-unicast DNS SSRF enforcement. |
| `DECKS_DB_PATH` | `apps/server/data/decks.sqlite` (`/app/data/decks.sqlite` in Docker) | Path to shared `node:sqlite` WAL database storing playable rule decks (max 5,000 LRU) and UTC daily quotas. |
| `STATIC_WEB_DIR` | `apps/web/dist` | Directory containing built `@monkeys-law/web` static SPA files. |
| `STATIC_CORS_ORIGIN` | *(unset)* | Optional `Access-Control-Allow-Origin` value for read-only static asset paths (`/assets/*`, `/art/*`, `/audio/*`) when pairing with `VITE_ASSET_BASE_URL` / CDN delivery. Always emits `Vary: Origin` and supports `OPTIONS` preflight; never applied to SPA HTML, `/manifest.webmanifest`, `/ws`, or `/api/*`. |
| `MONKEYS_LAW_CREDENTIAL_BACKEND` | `auto` | Credential storage backend (`auto`, `keyring`, `encrypted-file`, or `memory`). |
| `COMPILE_WORKER_COUNT` | `1` | Number of isolated `worker_threads` verification workers (`1` or `2`). |
| `WS_MAX_CONNECTIONS` | `128` | Global concurrent `/ws` connection cap (rejects excess upgrades with HTTP `503`). |
| `WS_MAX_CONNECTIONS_PER_IP` | `16` | Concurrent `/ws` connection cap per verified client IP (rejects excess upgrades with HTTP `429`). |
| `WS_UNJOINED_TIMEOUT_MS` | `15000` | Max time a `/ws` socket may remain open without joining a room before closing with `1008` (`join_timeout`). Set `0` to disable. |
| `WS_HEARTBEAT_INTERVAL_MS` | `15000` | Server WebSocket `ping`/`pong` sweep interval to keep mobile/proxy connections alive and terminate dead TCP peers. Set `0` to disable. |

---

## 4. Reverse Proxy & `TRUST_PROXY` Security Rules

Host BYOK endpoints (`POST`/`DELETE /api/rooms/:code/llm-config`) and per-IP platform quotas depend on exact `TRUST_PROXY` configuration:

- **Direct localhost development (`TRUST_PROXY=0` or `false`)**:
  - Client IP is always `req.socket.remoteAddress`; `X-Forwarded-For` and `X-Forwarded-Proto` are **ignored**.
  - BYOK endpoints allow direct loopback (`127.0.0.1` / `::1`) or TLS sockets.
- **Behind `N` trusted reverse proxies (e.g. Nginx/Caddy -> `TRUST_PROXY=1`; CDN + Nginx -> `TRUST_PROXY=2`)**:
  - Client IP is extracted strictly from `X-Forwarded-For[length - N]` (never `X-Forwarded-For[0]`). If the header is missing or has fewer than `N` entries, the IP is treated as unverified (`null`) and never falls back to `127.0.0.1`.
  - BYOK endpoints require `X-Forwarded-Proto: https` (or an encrypted socket) with **zero loopback exemption**.
  - Configure your reverse proxy to forward WebSocket upgrades on `/ws` (`Upgrade` + `Connection: upgrade`) and append client IPs to `X-Forwarded-For` and `X-Forwarded-Proto`.

Example Nginx location block (`TRUST_PROXY=1`):

```nginx
location / {
  proxy_pass http://127.0.0.1:3001;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_read_timeout 300s;
}
```

---

## 5. Optional CDN Assets (`VITE_ASSET_BASE_URL`), `STATIC_CORS_ORIGIN` & `og:image`

- **External CDN for static media (`VITE_ASSET_BASE_URL`)**:
  - By default `VITE_ASSET_BASE_URL` is unset (same-origin `/art/*` and `/audio/*`). To serve static art and audio from a CDN, set `VITE_ASSET_BASE_URL=https://cdn.example.com` at `@monkeys-law/web` build time (`pnpm --filter @monkeys-law/web build`).
  - Keep Vite `base: '/'` unchanged so module Web Workers (`soloEngine.worker.ts`) remain same-origin and never trigger cross-origin `SecurityError`.
- **Cross-origin headers (`STATIC_CORS_ORIGIN` & `Vary: Origin`)**:
  - Because Canvas/WebGL2 image bitmaps and Web Audio `fetch()` use `crossOrigin = 'anonymous'` when loading cross-origin media, configure `STATIC_CORS_ORIGIN` (on the origin server or CDN edge) to your web origin (or `*` for public read-only assets).
  - The server always pairs `STATIC_CORS_ORIGIN` with `Vary: Origin` and `OPTIONS` preflight support on `/assets/*`, `/art/*`, and `/audio/*`, while keeping CORS headers strictly off SPA HTML fallbacks, `/manifest.webmanifest`, `/ws`, and `/api/*`.
- **Absolute `og:image` URL for social & messenger link previews**:
  - Social crawlers and in-app browsers (WeChat, iMessage, Slack, X) expect an **absolute HTTPS URL** in `<meta property="og:image" content="https://your-domain.example/art/brand/og-cover.png">`.
  - When deploying publicly, rewrite or configure the `og:image` meta tag to your canonical public origin (e.g. via build-time HTML replacement or reverse-proxy `sub_filter`) pointing to `/art/brand/og-cover.png`.

---

## 6. Security & Operational Checklist

- Keep `ALLOW_LOCAL_OLLAMA=false` and `ALLOW_CUSTOM_LLM_BASE_URL=false` in public deployments.
- Mount `/app/data` on persistent local disk (avoid network filesystems for SQLite WAL).
- Never expose `LLM_API_KEY` with a `VITE_` prefix; host BYOK keys live solely in volatile room RAM (`RoomLlmKeyVault`) and are immediately aborted and wiped on revoke, rotation, host migration, 60s idle eviction, or server shutdown (`SIGINT`/`SIGTERM`).
