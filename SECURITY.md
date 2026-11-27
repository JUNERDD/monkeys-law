# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Monkey's Law**—especially involving QuickJS sandbox isolation, SSRF protections, credential handling, WebSocket DoS, or rule deck serialization—please **do not** open a public issue.

Instead, report it privately via GitHub Security Advisories on this repository (or contact the repository maintainer directly) with:

1. A clear description of the issue and potential impact.
2. Minimal reproduction steps or proof-of-concept payload.
3. Any affected environment variables or deployment configurations.

## Security Architecture Summary

Monkey's Law executes AI-generated rule scripts from untrusted player wishes, so defense-in-depth is enforced at every boundary:

- **Server-side WASM sandbox (`@monkeys-law/sandbox`)**: Each active rule runs in its own `quickjs-emscripten` WASM runtime with strict CPU (`<= 2.0 ms/tick` per mod, `<= 6.0 ms/tick` per room), heap (`8 MB`), stack (`512 KB`), command batch (`<= 64` cmds / `32 KB`), and `store` (`64 KB`) limits, plus prototype/constructor hardening and engine-side circuit breakers. The browser client never executes AI-generated code.
- **Zero-key compile worker isolation (`apps/server`)**: Static AST gating (`acorn`) and 20-tick headless dry-run verification execute in `worker_threads` spawned with `{ env: {} }` and receive only untrusted `{ code, meta }`—never LLM API keys.
- **Volatile Host BYOK storage**: Room host API keys live strictly in process RAM (`RoomLlmKeyVault`), never touch disk/SQLite/logs/WebSocket broadcasts, and are immediately aborted and wiped on revoke, rotation, host migration, idle GC, or process shutdown.
- **SSRF & network hardening**: Outbound LLM requests enforce provider allowlists, `redirect: 'error'`, streaming `64 KB` response caps, IP-literal rejection, and `undici` connection-time global-unicast DNS validation when custom endpoints are explicitly enabled. Keep `ALLOW_LOCAL_OLLAMA=false`, `ALLOW_LOCAL_LLM_PROVIDERS=false`, and `ALLOW_CUSTOM_LLM_BASE_URL=false` in public deployments.
- **Server-owned Rule Decks**: `POST /api/decks` only snapshots server-verified `activeRules` by `{ roomId, matchId }` and rejects any client-uploaded code.

See [docs/DEPLOY.md](./docs/DEPLOY.md) for production proxy (`TRUST_PROXY`) and operational security guidance.
