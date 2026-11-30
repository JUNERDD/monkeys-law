<div align="center">

<img src="./apps/web/public/art/referee-forge-medallion.jpg" alt="Monkey's Law Referee Crest" width="96" />

# Monkey's Law

**Real-time AI-modding multiplayer platform fighter & co-op story brawler.**<br/>
Wish absurd rules into existence between rounds — compiled live by the **Monkey's Paw AI Referee** into isolated **QuickJS WASM** sandboxes.

**[Official website](https://monkeyslaw.cc/)** · [Download for macOS, Windows or Linux](https://downloads.monkeyslaw.cc/) · [GitHub Releases](https://github.com/JUNERDD/monkeys-law/releases/latest)

[![CI](https://github.com/JUNERDD/monkeys-law/actions/workflows/ci.yml/badge.svg)](https://github.com/JUNERDD/monkeys-law/actions/workflows/ci.yml)
[![Node.js >= 24](https://img.shields.io/badge/Node.js-%3E%3D24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![pnpm >= 12](https://img.shields.io/badge/pnpm-%3E%3D12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![QuickJS WASM](https://img.shields.io/badge/Sandbox-QuickJS%20WASM-7C3AED)](https://github.com/justjake/quickjs-emscripten)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

<br/>

<img src="./docs/assets/start-screen.jpg" alt="Monkey's Law Arcade Start Screen" width="100%" />

_Desktop start screen with the mode selector, campaign progress and fighter roster._

</div>

---

## What is Monkey's Law?

**Monkey's Law** pairs 2D platform fighting with live AI rule changes and a 20-chapter story campaign. The desktop client runs solo matches locally at `30Hz` and renders at up to `60fps`. Online rooms use an authoritative Node.js service.

- **Arena Brawl (1–6 Players PvP):** Battle across sprawling multi-tier destructible stages with auto-filled tactical bots. Between rounds, players submit natural-language wishes (`<= 160` chars) and the **Monkey's Paw AI Referee** compiles them into live JavaScript mods in seconds — twisting greedy or "cheating" wishes into slapstick balance instead of refusing them. Up to **6 active rule slots** stack simultaneously with eviction voting and shareable playable Rule Deck links (`/?deck=...`).
- **Story Campaign (_Chronicles of the Shattered Crown_).** Explore **20 main chapters** and **10 optional side quests** alone or with a party of up to six. The kingdom map connects towns, combat encounters, hidden secrets and boss fights across four difficulty tiers.
- **Automatic Bilingual Support (`en` / `zh-CN`):** Automatically detects the desktop runtime language (`navigator.languages` / `navigator.language`, live `languagechange` updates, plus `?lang=` URL overrides) with instant manual switching. Even AI-compiled rule cards, canvas labels, combat announcements, and voiceovers localize dynamically for every player in the same lobby.

---

## In-Game Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/arena-brawl.jpg" alt="Live 4-player Arena Brawl on Neon Arcade with active Monkey's Paw rule" width="100%" />
      <p align="center"><b>Live Arena Brawl (Neon Arcade)</b><br/>4-player platform combat with active Monkey's Paw rules in the top 6-slot rule bar, destructible crates, explosive barrels, and real-time combo/ultimate HUD.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/wish-phase.jpg" alt="Monkey's Paw Wish Phase modal between rounds" width="100%" />
      <p align="center"><b>Monkey's Paw Wish Phase</b><br/>Type any wild rule between rounds or shuffle inspiration prompts — compiled off-thread with static AST gating and 20-tick dry-run verification.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/coop-story.jpg" alt="The party fights Warden Crag amid erupting magma vents at Crownhold Keep" width="100%" />
      <p align="center"><b>Story campaign</b><br/>The party fights Warden Crag as magma erupts across the courtyard.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/town-trader.jpg" alt="Centered merchant window in Oakhaven with three items for sale" width="100%" />
      <p align="center"><b>Oakhaven merchant</b><br/>Browse items with the arrow keys, purchase with Enter and return to town with Esc.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/armory.jpg" alt="In-engine detail view of fighters, contact poses, loot and 18 campaign weapons" width="100%" />
      <p align="center"><b>Fighters and armory</b><br/>Detail view rendered with the same character, equipment and hit effects used in combat.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/match-setup.jpg" alt="Arena match setup and difficulty options" width="100%" />
      <p align="center"><b>Match setup</b><br/>Choose a stage and difficulty before entering the arena.</p>
    </td>
  </tr>
</table>

---

## Core Features

### Monkey's Paw AI Referee & QuickJS WASM Sandbox

- **Live Natural-Language Rule Compilation:** Compiles player wishes into synchronous CommonJS mod scripts (`onRoundStart`, `onTick`, `onPlayerCollide`, `onPlayerDash`, `onPlayerAbility`, `onPlayerOut`, `onEntityHit`) with bilingual titles and witty referee quips.
- **Comedic Anti-Cheat:** Greed or prompt-injection attempts are twisted into symmetric chaos, monkey-paw tradeoffs, or a honking **Karma Duck Squadron** instead of dull rejections.
- **Defense-in-Depth Isolation:** Every active mod runs in its own server-side `quickjs-emscripten` WASM runtime (`<= 2.0 ms/tick` CPU, `8 MB` heap, `512 KB` stack, `<= 64` cmds / `32 KB` batch, `64 KB` store) with frozen prototypes, Acorn static AST gating, 20-tick headless dry-run verification in zero-env `worker_threads`, and an automatic engine circuit breaker.
- **Zero-Cost Fallback & Playable Rule Decks:** Ships with pre-verified fallback comedy cards so matches work out-of-the-box with zero API keys, and lets rooms snapshot verified active rule sets into SQLite-backed share links (`/?deck=<id>`).

### Platform-Fighter Combat, Arsenal & Dynamic Stages

- **Expressive Combat Kit:** Hit-cancel combos, directional specials (Neutral / Up / Down), shields & parries, charged smash finishers, unique fighter Ultimates, and Personal / Global / Auto camera modes.
- **8 Stages Across 4 Size Tiers:**
  - **Standard:** _Crownhold Keep_, _Sky Citadel_, _Magma Foundry_, _Neon Arcade_
  - **Large:** _Emerald Canopy_, _Frostpeak Glacier_
  - **Grand:** _Sunken Abyss_
  - **Colossal:** _Astral Colosseum_
- **13 Stage Weapons & Pickups:** Crownfall Hammer, Blast Bomb, Healing Peach, Star Orb, Slime Blaster, Spring Mine, Storm Katana, Titan Greatsword, Plasma Railgun, Frostbite Staff, Razor Boomerang, Thunder Rod, and Overdrive Core.
- **6 Dynamic Arena Events:** Meteor Shower, Thunderstorm Strike, Supply Airlift, Hurricane Gale, Volcanic Geysers, and Overdrive Surge.

### Hybrid 3-Tier AI Provider Architecture

- **Tier 1 — Host RAM-Only BYOK:** Room hosts can attach their own API key in volatile server RAM (`RoomLlmKeyVault`) for all 2–6 players in the room — never persisted to disk, never broadcast, and wiped immediately on revoke, host migration, or room cleanup.
- **Tier 2 — Platform Free Pool:** Optional operator-configured pool protected by per-IP and global UTC daily atomic SQLite (`BEGIN IMMEDIATE`) quotas.
- **Tier 3 — Fallback Vault:** Seamless zero-cost fallback deck when no key is configured or daily quotas are reached.
- **29 Curated Provider Services:** Supports Gemini, OpenAI-compatible endpoints, Anthropic, **OpenCode Zen & OpenCode Go**, DeepSeek, Groq, OpenRouter, SiliconFlow, regional providers, and opt-in local Ollama.

---

## Fighter Roster

|                                              Portrait                                               | Fighter          | Archetype              | Signature Special     | Ultimate                 |
| :-------------------------------------------------------------------------------------------------: | ---------------- | ---------------------- | --------------------- | ------------------------ |
|      <img src="./apps/web/public/art/fighters/fighter-bramble.png" alt="Bramble" width="52" />      | **Bramble**      | Crimson Berry Knight   | Thornblade Dash Slash | Crimson Blade Tempest    |
|    <img src="./apps/web/public/art/fighters/fighter-voltbean.png" alt="Volt Bean" width="52" />     | **Volt Bean**    | Espresso Spark         | Jitter Bolt           | Hyper-Volt Thunderstorm  |
| <img src="./apps/web/public/art/fighters/fighter-aubergoliath.png" alt="Aubergoliath" width="52" /> | **Aubergoliath** | Eggplant Heavy         | Quake Slam            | Colossus Cataclysm       |
|       <img src="./apps/web/public/art/fighters/fighter-peachy.png" alt="Peachy" width="52" />       | **Peachy**       | Peach Acrobat          | Spinning Cyclone      | Grand Blossom Typhoon    |
|     <img src="./apps/web/public/art/fighters/fighter-zestlock.png" alt="Zestlock" width="52" />     | **Zestlock**     | Citrus Bomber          | Bouncy Acid Lob       | Supernova Citrus Barrage |
|       <img src="./apps/web/public/art/fighters/fighter-gilded.png" alt="Gilded" width="52" />       | **Gilded**       | Gilded Vault Trickster | Vault Reflect Burst   | Sovereign Vault Cannon   |

---

## Architecture

Monkey's Law enforces a strict **acyclic seven-package monorepo** with an authoritative `30Hz` server simulation and zero untrusted code execution on the client.

```mermaid
flowchart LR
  desktop["@monkeys-law/desktop · installed game"] --> web
  web["@monkeys-law/web<br/>React 19 · Canvas 2D / WebGL2 (60fps) · Web Audio"] -->|"WS InputFrame + REST"| server["@monkeys-law/server<br/>Node 24 HTTP + /ws (30Hz)"]
  server -->|"ServerSnapshot + SensoryEvent"| web
  server --> engine["@monkeys-law/engine<br/>Deterministic Physics · PvP/PvE · Quotas · Breaker"]
  engine -->|"Frozen WorldView + Hooks"| sandbox["@monkeys-law/sandbox<br/>QuickJS WASM Runtime Pool"]
  sandbox -->|"Bounded Commands"| engine
  server -->|"Main-Thread HTTPS Fetch (SSRF-Hardened)"| llm["LLM Providers<br/>Gemini · OpenAI-Compat · Anthropic · OpenCode"]
  server -->|"Untrusted code & meta only (empty env)"| workers["Compile Worker Pool<br/>worker_threads"]
  workers -->|"Acorn Static Gate + 20-Tick Dry-Run"| compiler["@monkeys-law/compiler<br/>Monkey's Paw Prompts · Verifier · Fallbacks"]
  server -->|"WAL Atomic Tx (node:sqlite)"| sqlite["SQLite Store<br/>Rule Decks & Daily Quotas"]
```

| Package                 | Path                | Responsibility                                                                                                                                           |
| ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@monkeys-law/shared`   | `packages/shared`   | Zero-dependency wire protocol, Zod & fast validators, fighters, stages, weapons, campaign catalog, provider catalog, Mod API types, seeded PRNG          |
| `@monkeys-law/engine`   | `packages/engine`   | Headless `30Hz` platform-fighter physics, PvE waves/bosses, tactical bots, resource quotas, circuit breaker, match state machine                         |
| `@monkeys-law/sandbox`  | `packages/sandbox`  | Per-mod `quickjs-emscripten` WASM runtimes, guest realm hardening, bounded command envelope parsing                                                      |
| `@monkeys-law/compiler` | `packages/compiler` | Monkey's Paw Referee & Story Director prompts, SSRF-hardened LLM adapters, Acorn AST gate, 20-tick dry-run verifier, fallback decks                      |
| `@monkeys-law/server`   | `apps/server`       | Authoritative HTTP/WebSocket server, WebSocket connection guard & heartbeat, compile worker pool, SQLite deck/quota store, provider admin & BYOK vault   |
| `@monkeys-law/web`      | `apps/web`          | Vite 8 + React 19 + Tailwind 4 client, hand-inked cel-vector Canvas 2D / WebGL2 renderer, procedural Web Audio SFX/VO/BGM, auto-detecting bilingual i18n |
| `@monkeys-law/desktop`  | `apps/desktop`      | Sandboxed Electron game window, bundled renderer and media, desktop invitations and installers                                                           |

---

## Quick Start

### Prerequisites

- **Node.js `>= 24.0.0`** (uses built-in `node:sqlite`)
- **pnpm `>= 12.0.0`**

### Play and package the desktop client

```bash
pnpm install --frozen-lockfile
pnpm desktop
pnpm desktop:package
```

The first command prepares the workspace. `pnpm desktop` opens the game. The packaging command creates a macOS disk image, Windows installer or Debian/Ubuntu package for the build host in `apps/desktop/dist/`. A fresh installation starts in Local Solo. Game code, art, audio and the solo simulation ship together.

Starting with 0.8.0, the installed game checks for stable updates at startup and every hour. It downloads and verifies the update in the background. You can keep playing, quit normally or reopen the game offline with the download saved. When you are ready, choose **Restart and install** on the main menu or in **Settings → Desktop updates**, then confirm. Debian/Ubuntu may ask for system authorization. Players on 0.7.x can install their first 0.8.x client from the public download page. [Desktop installers](https://downloads.monkeyslaw.cc/)

### Bring a campaign over from the browser edition

Open the original game address in its original browser profile. In the browser's developer tools, open Local Storage for that site and copy the value of `monkeys-law:campaign-progress:v3`. Older profiles may use the `v2`, `v1`, or `vibe-arena:campaign-progress:v1` key. In the desktop main menu, open **Codex → Import an older campaign save**, paste the value and preview the chapters and gold. Confirm the replacement to save it on this device.

### Host multiplayer

```bash
pnpm exec turbo run build --filter=@monkeys-law/server
pnpm --filter @monkeys-law/server start
```

The standard client connects to `https://monkeyslaw.cc` when Online Room is selected. To test a local server, launch the client with `MONKEYS_LAW_SERVER_URL=http://127.0.0.1:3001 pnpm desktop`. Room and deck invitations open the installed game and identify the hosting server. Joining a different server shows its address before connecting. Online rooms support live AI rules when a provider is configured on the server or by the room host. Solo play uses the built-in rules.

### Run with Docker

```bash
docker build -t monkeys-law:latest .
docker run -d \
  --name monkeys-law \
  -p 3001:3001 \
  -v monkeys_law_data:/app/data \
  -e HOST=0.0.0.0 \
  -e PORT=3001 \
  -e TRUST_PROXY=1 \
  monkeys-law:latest
```

For full environment variable reference, Render Blueprint (`render.yaml`), Nginx reverse-proxy setup, and `TRUST_PROXY` security rules, see [docs/DEPLOY.md](./docs/DEPLOY.md).

---

## Controls

Full **keyboard + mouse** and **gamepad** support out of the box:

| Action                         | Keyboard / Mouse                                              |
| ------------------------------ | ------------------------------------------------------------- |
| Move                           | `A` / `D` or `←` / `→`                                        |
| Drop Through Platform          | `S` or `↓`                                                    |
| Jump / Air Jump                | `W`, `↑`, or `Space`                                          |
| Attack / Smash                 | `J`, `Z`, or `Left Click`                                     |
| Signature Special / Up Special | `K`, `X`, `E`, or `Right Click` (hold `W`/`↑` for Up Special) |
| Down Skill (Counter / Trap)    | `I` or `Q`                                                    |
| Ultimate (at 100% Meter)       | `U`, `R`, or `Middle Click`                                   |
| Shield / Parry                 | `L`, `C`, or `Shift`                                          |
| Throw Held Weapon / Item       | `O` or `F`                                                    |

---

## Development Scripts

```bash
pnpm dev           # Build and open the desktop game
pnpm website       # Start the local website at http://127.0.0.1:3001
pnpm desktop:package  # Package the game for the current OS
pnpm build         # Build all 6 workspaces via Turborepo
pnpm lint          # Run oxlint (enforces 350-line cap & package boundaries)
pnpm format        # Format codebase with oxfmt
pnpm format:check  # Verify formatting without modifying files
pnpm typecheck     # Type-check all 6 packages (TypeScript 7)
pnpm test          # Run all Vitest unit & integration suites
pnpm check         # Run lint + format:check + typecheck + test
```

---

## Documentation & Contributing

- **[AGENTS.md](./AGENTS.md)** — Repository branch/PR policy (no direct pushes to `main`), package DAG rules, and security invariants for AI agents and contributors.
- **[CONTRIBUTING.md](./CONTRIBUTING.md)** — Development workflow, coding conventions, and PR checklist.
- **[docs/DEPLOY.md](./docs/DEPLOY.md)** — Docker, bare-metal, environment variables, and reverse-proxy deployment guide.
- [0.7.1 performance measurements](./docs/PERFORMANCE.md) cover the desktop client, simulation, multiplayer and rule verification, with a reproducible benchmark.
- **[SECURITY.md](./SECURITY.md)** — Vulnerability reporting and sandbox/SSRF security architecture.

---

## License

Monkey's Law is open-source software licensed under the [MIT License](./LICENSE).
