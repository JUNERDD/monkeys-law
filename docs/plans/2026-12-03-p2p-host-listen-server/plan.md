# Built-In WebRTC P2P Host Room (Listen Server) Implementation Plan

Status: Completed
Created: 2026-12-03
Approval: Completed on 2026-12-03

## Summary

本计划落地 Monkey's Law 客户端内置的**「一键房主建房（WebRTC P2P Listen Server）」**架构，使普通中国大陆玩家在**无需敲任何命令行、无需 ICP 备案、无需开启 VPN / 加速器**的前提下，即可直接在桌面端以 `0ms` 本机回环作为权威主机运行 `30Hz` 格斗/战役模拟与 QuickJS WASM 沙箱；好友（桌面端或浏览器）输入 `P2P-XXXXXX` 房间码或点击邀请链接后，经轻量 Cloudflare Worker + SQLite Durable Object 完成约 `0.5s` 握手信令，约 `80%~85%` 的国内家宽直接走境内运营商 UDP/DTLS 点对点直连（`5~35ms`，避开晚高峰跨境出口拥堵与 `.cc` 域名 SNI 阻断），约 `15%~20%` 对称型 NAT4 自动回退至可插拔的纯 IP `coturn` TURN 中继（`turn:<IP>:3478`）。

代码库实盘调研同时锁定了 6 项关键工程不变量（详见 [research.md](./research.md) 与 [design.md](./design.md)）：(1) 实测当前 `electron@45.5.0` 已内置 `Node 24.22.3` 与原生 `sqlite 3.54.1`（`node:sqlite` 零 C++ 编译可用），通过 `esbuild` 将服务端精简打包为 `extraResources/host-server/` 下的 3 个扁平文件（`hostServer.mjs`、`compileWorker.mjs`、QuickJS `.wasm`），避开 `app.asar` 只读与 Windows `MAX_PATH` 限制；(2) `0x93` 二进制增量快照会修改连接级基线状态并携带单帧感官事件，双 DataChannel 传输层必须通过 `@monkeys-law/shared` 分类器 + `u16 baselineEpoch` 护栏，将基线变更与事件帧走可靠有序通道（`ml-reliable`），纯动态帧走无序不可靠通道（`ml-unreliable`）；(3) 保持窗口停留在 `defaultOrigin` 并通过 `P2P-XXXXXX` 房间码在 `GameTransport` 内动态切换 WebRTC 适配器，完整保留玩家的本地设置、昵称与战役进度（`SYNC_CAMPAIGN_PROGRESS`），零额外 Chromium 存储分区；(4) 严格锁死房主本地服零平台密钥（`fallback_only` 默认 + 房主内存级 BYOK）与客机 REST 白名单（非房主通道调 BYOK/provider 路由直接 `403`）；(5) 保持 `DEFAULT_PLAY_NETWORK_MODE = 'local_solo'` 与懒启动机制，确保三平台 CI `smokeInstalled.mjs` 100% 兼容，并对 `StartMenuColumn.tsx`（336L）、`useRoomActions.ts`（332L）、`useArenaSessionState.ts`（328L）执行先拆分后落码以严守 `350` 行上限；(6) 同步修复 `PacketLossMonitor` 在 `bin_v1` 模式下只看 `serverDropped` 导致 TCP 重传卡顿粘包与 WebRTC UDP `wireSeq` 跳号均虚报 `丢包 0.0%` 的统计盲区。

## Plan Artifacts

- [plan.md](./plan.md) - Entrypoint plan, todos, and approval state
- [research.md](./research.md) - Verified codebase call chains, 350-line cliff audit, bin_v1 baseline invariants, Electron Node 24.22.3 + node:sqlite check, and mainland China network constraints
- [design.md](./design.md) - End-to-end WebRTC P2P + TURN fallback architecture, Mermaid diagrams, P2P-XXXXXX addressing, dual-DataChannel baselineEpoch protocol, Cloudflare DO signaling, and Electron utilityProcess packaging
- [decisions.md](./decisions.md) - Confirmed WebRTC P2P architectural decisions, transport/packaging tradeoffs, and deferred items
- [tasks/phase-1-p2p-contracts-and-signaling-worker.md](./tasks/phase-1-p2p-contracts-and-signaling-worker.md) - Execution shard: @monkeys-law/shared P2P addressing/signaling schemas + ops/p2p-signaling/ Cloudflare Worker & SQLite Durable Object
- [tasks/phase-2-desktop-embedded-host-server.md](./tasks/phase-2-desktop-embedded-host-server.md) - Execution shard: RoomManager requestedRoomCode support + esbuild 3-file host-server bundle + Electron utilityProcess, powerSaveBlocker, and IPC preload
- [tasks/phase-3-webrtc-dual-channel-transport.md](./tasks/phase-3-webrtc-dual-channel-transport.md) - Execution shard: apps/web/src/transport/webrtc/* dual-channel codec (baselineEpoch), Guest WebSocketLike/FetchLike adapters, Host RTCPeerConnection bridge, and GameTransport dynamic routing
- [tasks/phase-4-host-ui-i18n-and-e2e-verification.md](./tasks/phase-4-host-ui-i18n-and-e2e-verification.md) - Execution shard: 350-line cliff splits, desktop-only p2p_host mode switch (preserving local_solo default for CI smoke), bilingual p2pHost i18n, AGENTS.md/DEPLOY.md updates, and full E2E verification

## Clarifying Questions

- [x] **大陆免备案与免 VPN 联机传输基座** -> 采用客户端内置 WebRTC `RTCDataChannel` P2P 点对点直连为主通道（境内家宽直连零跨境绕行），辅以可插拔纯 IP `coturn` TURN 兜底对称型 NAT4。
- [x] **Q1：信令服务与 TURN 兜底落点** -> 用户确认在仓库新增独立轻量 Cloudflare Worker + SQLite Durable Object 信令模块（`ops/p2p-signaling/`，免备案、无 Render Free 休眠冷启动，预留可插拔纯 IP `TURN_URLS` + `TURN_SHARED_SECRET` 配置）。
- [x] **Q2：无个人 API Key 房主的 AI 许愿策略** -> 用户确认 MVP 默认使用内置精选规则卡组（`fallback_only` 零成本畅玩格斗与战役），房主可在房间内随时填入自己的内存级 BYOK Key 开启自定义 AI 裁决。
- [x] **Q3：本次 `/plan-mode` 交付边界** -> 用户确认先完整产出并通过校验 `docs/plans/2026-12-03-p2p-host-listen-server/` 计划目录，经用户审阅确认后再进入业务代码修改。

## File And Code References

- `packages/shared/src/protocol/binary/{snapshotDeltaEncoder,snapshotDeltaDecoder,snapshotDeltaTypes,io}.ts` - 现有 `bin_v1` 增量快照编解码器与 `0x91`/`0x92`/`0x93` 操作码定义（复用而不改动中心服线上格式）
- `packages/shared/src/protocol/{clientMessages,serverMessages,rest}.ts` - 房间码 `z.string().min(1).max(16)` 约束（天然兼容 10 字符 `P2P-XXXXXX`）
- `ops/download-budget/{guard.mjs,guard.test.mjs,wrangler.example.jsonc}` - 仓库现有独立 Cloudflare Worker 与 CI `node --test` 模板范式
- `apps/server/src/rooms/{roomManager.ts,manager/types.ts}` & `apps/server/src/api/{compileQueue.ts,sqliteDb.ts}` - 本地房主服创建房间（新增内部 `requestedRoomCode`）、`worker_threads` 校验池与 `node:sqlite` WAL 路径配置
- `apps/server/src/net/ws/{byokRoute.ts,desktopInvitation.ts}` & `apps/server/src/config/networkContext.ts` - 房主 BYOK 鉴权边界与 `127.0.0.1` 回环特权隔离依据
- `apps/desktop/{main.mjs,clientProtocol.mjs,gameSession.mjs,updateIpc.mjs,updatesPreload.cjs,electron-builder.config.cjs}` & `apps/desktop/tests/smokeInstalled.mjs` - Electron 窗口会话、CSP 白名单、`fromGame(event)` 校验、`extraResources` 打包与三平台 CI 冒烟断言
- `apps/web/src/transport/{GameTransport.ts,httpJson.ts,packetLossMonitor.ts,transportSessionLifecycle.ts,localWorker/localSoloSocket.ts}` - 现有 `WebSocketFactory`/`WebSocketLike` 与 `FetchLike` 扩展点，以及 `PacketLossMonitor` 丢包统计入口
- `apps/web/src/ui/{playNetworkMode.ts,start/StartNetworkModeSwitch.tsx,start/StartMenuColumn.tsx,start/StartJoinRoomPanel.tsx,app/useRoomActions.ts,app/useArenaSessionState.ts,lobby/useLobbyController.ts}` - 开始页网络模式切换、350 行临界拆分点与房间邀请链接生成
- `apps/web/src/i18n/{types/core.ts,serverText/errors.ts}` & `.github/workflows/ci.yml` & `AGENTS.md` & `docs/DEPLOY.md` - 双语 i18n 锁步校验、CI 测试入口与架构文档更新位置

## Plan Todos

- [x] **Phase 1 — 共享 P2P 契约与 Cloudflare DO 信令服务**（详见 [tasks/phase-1-p2p-contracts-and-signaling-worker.md](./tasks/phase-1-p2p-contracts-and-signaling-worker.md)）：在 `@monkeys-law/shared` 中**扩展**现有 `bin_v1` 二进制常量（复用 `snapshotDeltaTypes.ts`/`io.ts`，新建 `p2p/{addressing,signaling,deltaFrameInspect}.ts`）并锁步更新 `apps/web/src/i18n/serverText/errors.ts`；参照 `ops/download-budget/` 范式**新建**零依赖 Cloudflare Worker + SQLite Durable Object 信令模块 `ops/p2p-signaling/`（支持 WebSocket Hibernation、纯 IP TURN HMAC-SHA1 凭证与 `/room/P2P-XXXXXX` 唤醒跳转）并接入 `.github/workflows/ci.yml`。
- [x] **Phase 2 — Electron 内嵌房主服与三文件精简打包**（详见 [tasks/phase-2-desktop-embedded-host-server.md](./tasks/phase-2-desktop-embedded-host-server.md)）：在 `apps/server` 中**扩展** `RoomManager` 支持内部 `requestedRoomCode` 与可配置 `compileWorkerUrl`；**复用** Electron 45 内置 `Node 24.22.3 + node:sqlite` 与仓库已授权的 `esbuild`，新建 `stageHostServer.mjs` 生成 3 文件 `extraResources/host-server/`（零平台密钥），并在 `apps/desktop/` 新建 `hostServerIpc.mjs`、`hostServerEntry.mjs` 与统一 `preload.cjs`（复用 `updateIpc.mjs` 的 `fromGame` 校验模式，增加 `powerSaveBlocker` 与客机 REST 白名单 `403` 隔离）。
- [x] **Phase 3 — 双通道 WebRTC P2P 传输层、房主桥接与丢包统计修复**（详见 [tasks/phase-3-webrtc-dual-channel-transport.md](./tasks/phase-3-webrtc-dual-channel-transport.md)）：**适配** `GameTransport` 既有的 `WebSocketLike` 与 `FetchLike` 扩展点（参考 `localSoloSocket.ts` 模式，拒绝引入原生 C++ WebRTC 插件），在 `apps/web/src/transport/webrtc/` 新建 `dualChannelCodec.ts`（`baselineEpoch` + 单调 `wireSeq` 护栏）、`signalingClient.ts`、`webrtcGuestSocket.ts`、`webrtcGuestFetch.ts`、`hostP2pBridge.ts`（`<= 16` 客机上限 + `512KB` 背压断开）与 `transportEndpointResolver.ts`；同步**扩展** `packetLossMonitor.ts` 补齐 `wireSeq` 跳号与前台 TCP 卡顿粘包失效帧统计（解决云服与 P2P 虚报 `0.0%` 问题），并补齐高丢包乱序模拟集成测试。
- [x] **Phase 4 — 房主建房 UI、双语 i18n、文档同步与全链路验收**（详见 [tasks/phase-4-host-ui-i18n-and-e2e-verification.md](./tasks/phase-4-host-ui-i18n-and-e2e-verification.md)）：先拆分 `StartMenuColumn.tsx`/`useRoomActions.ts`/`useArenaSessionState.ts` 严守 `350` 行上限；**扩展** `playNetworkMode.ts` 与 `StartNetworkModeSwitch.tsx` 增加桌面端专属 `p2p_host` 模式（保持 `local_solo` 默认不破坏 `smokeInstalled.mjs`）；**新建**独立 `p2pHost` 双语 i18n 分片避免撑爆 `types/core.ts`；同步更新 `AGENTS.md` 与 `docs/DEPLOY.md`，完成全仓静态/单测/打包校验与实机渲染截图目检。

## Grill-Me Outcome

- Transcript: Not run
- Outcome: Not run
- Summary: Skipped because all material architectural, mainland network, and scope decisions were resolved via codebase audit and user Q1-Q3 confirmation.

## Build From Plan

- Ready to build: Yes
- Selected todos: All after user approval
- Execution notes: Execute Phase 1 first to lock `@monkeys-law/shared` P2P contracts and error codes. After Phase 1 completes, Phase 2 (Desktop/Server) and Phase 3 (Web WebRTC Transport) touch disjoint file subtrees and can run sequentially or in parallel, followed by Phase 4 (UI, i18n, docs, and full E2E verification).

## Validation

- `pnpm --filter @monkeys-law/shared test`
- `pnpm --filter @monkeys-law/server test`
- `pnpm --filter @monkeys-law/web test`
- `pnpm --filter @monkeys-law/desktop test`
- `node --test scripts/downloads/*.test.mjs ops/download-budget/*.test.mjs ops/p2p-signaling/*.test.mjs`
- `pnpm check` (`pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`)
- `pnpm build`
- Visual verification: live rendered screenshots of desktop start screen (`p2p_host` toggle + `local_solo` default) and lobby P2P Direct/TURN status badge in both `en` and `zh-CN`

## Risks

- **对称型 NAT4 穿透兜底依赖 TURN**：约 `15%~20%` 校园网/严格移动 CGNAT 玩家在未配置纯 IP `coturn` 时会触发 `P2P_ICE_FAILED`；Phase 1–4 完整预置了 `TURN_URLS` + HMAC-SHA1 凭证链路，上线前需按 `ops/p2p-signaling/README.md` 配入一台纯 IP `coturn` 节点。
- **大陆局部运营商信令域名劫持**：若未来 `.cc` 信令域名在个别省份受扰，可通过 `MONKEYS_LAW_SIGNALING_URLS` 有序备选列表切到干净的 `.com` 域名而无需改客户端代码。
- **房主中途关机/强退**：Listen Server 模式下无局中房主迁移，需依赖 Phase 2 的关闭确认弹窗与优雅广播 `HOST_CLOSED` 保障客机明确感知。
- **跨平台打包路径与 QuickJS WASM 解析**：`stageHostServer.mjs` 需在 macOS / Windows / Linux 三端确认 `compileWorker.mjs` 与 QuickJS `.wasm` 相对 `import.meta.url` 加载无路径转义问题（由 `hostServerBundle.test.mjs` 与 CI `desktop` job 兜底校验）。

## Approval

- Status: Completed on 2026-12-03 (implemented and verified on branch `feat/p2p-host-listen-server`)
