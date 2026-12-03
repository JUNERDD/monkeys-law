# Monkey's Law Deployment Guide

The multiplayer service runs on Node.js `>=24`. Its responsibilities include

- The `30Hz` authoritative game loop & WebSocket endpoint (`/ws`)
- REST endpoints (`/api/health`, `/api/rooms`, `/api/decks`, `/api/rooms/:code/llm-config`)
- Desktop invitations for room codes and shared decks
- The bilingual official homepage at `/` and its static assets at `/site/`. Desktop installers are served by the download mirror.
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
pnpm exec turbo run build --filter=@monkeys-law/server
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
  proxy_set_header Host $http_host;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_read_timeout 300s;
}
```

---

## 5. Desktop distribution

Players can download the macOS, Windows and Debian/Ubuntu installers without signing in. Each installer includes the renderer, fonts, art, music and offline simulation. The public download page links to the latest installer for each platform and its SHA-256 checksum. The private GitHub repository holds the original releases. [Public downloads](https://downloads.monkeyslaw.cc/) · [GitHub Releases](https://github.com/JUNERDD/monkeys-law/releases/latest)

To ship a new version, update `version` in `apps/desktop/package.json` through a PR. After the change reaches `main` and all three packaged clients pass their launch checks, CI publishes those exact Actions artifacts as installers under the tag `v<version>`. A later build with the same version preserves the published files. If an upload is interrupted, rerun the failed release job on its original workflow run. Versions with a prerelease suffix are marked as prereleases.

### Public download mirror

After a stable release is published, **Mirror desktop downloads** copies the three installers into the dedicated `monkeys-law-releases` R2 Standard bucket. It verifies the versioned files against GitHub's SHA-256 digests before updating the fixed links under `/latest/` and the public manifest at `/latest.json`. To reconcile an interrupted upload, open **Actions → Mirror desktop downloads → Run workflow** and select `main`. The run uses the latest published stable GitHub release.

From 0.8.0, the protected release job signs each verified installer’s version, platform, byte length and SHA-256 with the game’s Ed25519 key. It attaches the three signatures as `desktop-update-signatures.json` on the private GitHub release. The mirror verifies them against `apps/desktop/update-public-key.pem` and includes them in `latest.json`. The release job takes the matching PKCS#8 PEM from the GitHub Actions secret `DESKTOP_UPDATE_PRIVATE_KEY`. Installed copies trust the public key they shipped with, so a future rotation needs a release that the prior key can authorize. [Back up and restore the signing key on a Mac (中文)](DESKTOP_SIGNING_RECOVERY.md) · [Sparkle update signing](https://sparkle-project.org/documentation/publishing/)

The desktop main process downloads the signed version’s immutable installer into the player’s private update cache and checks its length and SHA-256. A normal quit keeps the download for later. After the player confirms **Restart and install**, the app rechecks the file. On macOS, the helper validates the new bundle and its code signature, then waits for the old process to exit, swaps the app and relaunches it. Launch an installed writable copy to apply an update. On Windows the NSIS updater replaces the current installation and relaunches the game. Debian/Ubuntu uses PolicyKit and APT, checks the installed package version, and relaunches under the player’s account.

Store the account ID, bucket-scoped access key ID and secret access key as the repository Actions secrets `R2_DOWNLOAD_ACCOUNT_ID`, `R2_DOWNLOAD_ACCESS_KEY_ID` and `R2_DOWNLOAD_SECRET_ACCESS_KEY`. The R2 token grants object read/write access only to the download bucket. A URL Rewrite Rule serves `/index.html` at the root of `downloads.monkeyslaw.cc`. A Cache Rule on this host respects the origin's edge and browser cache headers. The versioned installers use immutable caching for one year. The fixed links, download page and manifest use a 60-second cache. The bucket's lifecycle discards unfinished multipart uploads after one day. [Cloudflare public bucket configuration](https://developers.cloudflare.com/r2/buckets/public-buckets/)

The mirror rejects installers larger than 512 MiB and keeps the current and one previous set of versioned installers alongside the three fixed download copies. At the size of v0.7.0, the first published version and its fixed copies occupy about 0.76 GB. Older versions remain available in GitHub Releases. R2 direct downloads have free internet egress. Storage and requests share the account's free allowance across buckets and can incur charges above it. The retention policy limits stored files, while the monthly bill also depends on request volume and the account's other usage. [R2 pricing and free tier](https://developers.cloudflare.com/r2/pricing/) · [R2 caching limits](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/)

A scheduled Worker can pause the public download hostname and mirror uploads when account-wide R2 usage reaches 900,000 Class A operations, 9 million Class B operations or 9 GB of current storage. It also checks the next ten minutes of operations at the recent rate. The bucket retains the files, GitHub Releases stays available to repository readers and Render continues serving multiplayer. An operator can reopen downloads after verifying fresh account headroom. [Budget guard deployment and recovery](../ops/download-budget/README.md)

### Local packaging and multiplayer

For a local build, run `pnpm desktop:package` on the target platform. The installer appears in `apps/desktop/dist/`. The multiplayer service deploys independently. When changing the shared protocol, keep deployed clients compatible or coordinate the releases.

Configure the client's default multiplayer service with `MONKEYS_LAW_SERVER_URL` at launch. Use HTTPS for remote services or a loopback HTTP origin during development. Room and deck links redirect to the registered desktop URL scheme and carry the original service address. Forward the public Host header through a reverse proxy so invitations route guests to that same service. Guests can accept a self-hosted invitation from the standard client.

The v0.7.0 macOS package uses an ad hoc signature and ships without Apple notarization. The Windows installer is unsigned. For a Developer ID release on macOS, provide the keychain identity through `CSC_NAME` or import a certificate with `CSC_LINK` and `CSC_KEY_PASSWORD`, then notarize with Apple Developer credentials. Record the signing status in the release notes.

---

## 6. WebRTC P2P Signaling Worker & Optional Pure-IP `coturn` TURN

Desktop built-in Listen Server rooms (`P2P-XXXXXX`) run gameplay directly over encrypted WebRTC `RTCDataChannel` links once peers finish a lightweight ~0.5s SDP/ICE handshake coordinated by the standalone Cloudflare Worker in `ops/p2p-signaling/` (one SQLite-backed `SignalingRoomDO` Durable Object per room code with WebSocket Hibernation).

### Deploy `ops/p2p-signaling` on Cloudflare Workers

1. Copy the redacted Wrangler template into the gitignored `tmp/` directory and fill in `account_id`, `zone_id`, and your signaling hostname route (for example `signal.monkeyslaw.cc/*`):

```bash
mkdir -p tmp/p2p-signaling
cp -n ops/p2p-signaling/wrangler.example.jsonc tmp/p2p-signaling/wrangler.jsonc
```

2. Validate the bundle and deploy the Worker with its initial SQLite Durable Object migration (`new_sqlite_classes: ["SignalingRoomDO"]`):

```bash
wrangler deploy --dry-run --config tmp/p2p-signaling/wrangler.jsonc --outdir tmp/p2p-signaling/bundle
wrangler deploy --config tmp/p2p-signaling/wrangler.jsonc
```

3. Verify the signaling worker unit tests locally and probe `/healthz`:

```bash
node --test ops/p2p-signaling/*.test.mjs
curl https://signal.YOUR_DOMAIN.example/healthz
```

Clients default to `https://signal.monkeyslaw.cc` and support an ordered comma-separated fallback list via `MONKEYS_LAW_SIGNALING_URLS` (desktop main process) or `VITE_SIGNALING_URLS` (web renderer).

### Optional pure-IP `coturn` TURN fallback

Most residential connections complete direct UDP/DTLS hole-punching using the configured `STUN_URLS`. For strict symmetric NAT4 peers (~15–20% of campus or mobile networks), deploy a `coturn` instance with `use-auth-secret` and `static-auth-secret`, then bind pure-IP TURN URLs in `tmp/p2p-signaling/wrangler.jsonc`:

```jsonc
"TURN_URLS": "[\"turn:203.0.113.10:3478?transport=udp\",\"turn:203.0.113.10:3478?transport=tcp\"]"
```

Store the matching shared secret as a Wrangler secret (never commit it to Git):

```bash
wrangler secret put TURN_SHARED_SECRET --config tmp/p2p-signaling/wrangler.jsonc
```

`ops/p2p-signaling/turnCredentials.mjs` issues ephemeral RFC 8489 HMAC-SHA1 credentials (`username: "<expiry>:<peerId>"`) strictly for active rooms with an online host. See [ops/p2p-signaling/README.md](../ops/p2p-signaling/README.md) for endpoint details.

---

## 7. Security & Operational Checklist

- Keep `ALLOW_LOCAL_OLLAMA=false` and `ALLOW_CUSTOM_LLM_BASE_URL=false` in public deployments.
- Mount `/app/data` on persistent local disk (avoid network filesystems for SQLite WAL).
- Never expose `LLM_API_KEY` with a `VITE_` prefix; host BYOK keys live solely in volatile room RAM (`RoomLlmKeyVault`) and are immediately aborted and wiped on revoke, rotation, host migration, 60s idle eviction, or server shutdown (`SIGINT`/`SIGTERM`).
