# WebRTC P2P Signaling Worker

The standalone Worker `monkeys-law-p2p-signaling` coordinates WebRTC SDP/ICE handshakes for built-in Desktop Listen Server rooms (`P2P-XXXXXX`) using one SQLite-backed Durable Object (`SignalingRoomDO`) per room code and WebSocket Hibernation. Once a peer pair completes ICE negotiation (~0.5s), all `30Hz` gameplay traffic flows directly over encrypted WebRTC `RTCDataChannel` links (or an optional pure-IP `coturn` TURN relay for symmetric NAT4 peers) without traversing this Worker.

## Endpoints

| Route                            | Method            | Behavior                                                                                                                                                       |
| -------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/p2p/rooms`                 | `POST`            | Allocates a unique `P2P-XXXXXX` room code via `SIGNALING_ROOMS.getByName(roomCode)` and returns `201` `{ roomCode, hostToken, wsUrl, iceServers, expiresAt }`. |
| `/api/p2p/rooms/:code/ice`       | `GET`             | Returns `200` `{ roomCode, online, iceServers, expiresAt }` (`iceServers` stays empty while the host is offline; returns `404` for unknown/expired rooms).     |
| `/ws/p2p/:code?role=host\|guest` | `GET` (WebSocket) | Upgrades into the room's hibernating Durable Object. Hosts authenticate via `HOST_AUTH` (SHA-256 + `crypto.subtle.timingSafeEqual`).                           |
| `/room/:code`                    | `GET`             | Validates `P2P-XXXXXX` and redirects (`302`) to `monkeyslaw://game/room/:code`, preserving `?spectate=1`.                                                      |
| `/healthz`                       | `GET`             | Lightweight health probe (`200` `{ ok: true }`).                                                                                                               |

## Security & Isolation Invariants

- **Hashed host tokens:** `hostToken` is never stored in plaintext in SQLite; `SignalingRoomDO` persists only its SHA-256 digest and verifies `HOST_AUTH` via `crypto.subtle.timingSafeEqual`.
- **Guest-to-host-only relay:** Guests can never broadcast offers, ICE candidates, or presence to other guests. Every guest signaling message is stamped with its server-assigned `peerId` and relayed exclusively to the single authenticated host socket.
- **Bounded resources:** Enforces `<= 16` concurrent guest sockets per room, `<= 16 KiB` WebSocket message bytes, `<= 12 KiB` SDP payloads, `<= 1 KiB` ICE candidate strings, per-socket rate limits, a 6-hour room TTL, and a 90-second host signaling reconnect grace period cleaned up by `setAlarm()`.

## Provision and deploy

1. Copy the redacted template into the gitignored `tmp/` workspace and replace `YOUR_CLOUDFLARE_ACCOUNT_ID`, `YOUR_CLOUDFLARE_ZONE_ID`, and the signaling hostname route:

```sh
mkdir -p tmp/p2p-signaling
cp -n ops/p2p-signaling/wrangler.example.jsonc tmp/p2p-signaling/wrangler.jsonc
wrangler deploy --dry-run --config tmp/p2p-signaling/wrangler.jsonc --outdir tmp/p2p-signaling/bundle
```

2. Deploy the Worker and its initial SQLite Durable Object migration (`new_sqlite_classes: ["SignalingRoomDO"]`):

```sh
wrangler deploy --config tmp/p2p-signaling/wrangler.jsonc
```

## Optional pure-IP `coturn` TURN fallback

For symmetric NAT4 peers (~15-20% of residential/campus/mobile networks), provision a `coturn` server with `use-auth-secret` and `static-auth-secret=<secret>`, then configure pure-IP URLs so gameplay relays avoid domain SNI inspection:

1. Set `TURN_URLS` in `tmp/p2p-signaling/wrangler.jsonc`, for example:

```jsonc
"TURN_URLS": "[\"turn:203.0.113.10:3478?transport=udp\",\"turn:203.0.113.10:3478?transport=tcp\"]"
```

2. Upload the matching shared secret as a Wrangler secret (never commit it):

```sh
wrangler secret put TURN_SHARED_SECRET --config tmp/p2p-signaling/wrangler.jsonc
```

`turnCredentials.mjs` signs ephemeral RFC 8489 / `coturn` credentials (`username: "<expiry>:<peerId>"`, `credential: base64(HMAC-SHA1(secret, username))`) using Web Crypto and emits them only for active rooms with an online host.

## Local tests

```sh
node --test ops/p2p-signaling/*.test.mjs
```
