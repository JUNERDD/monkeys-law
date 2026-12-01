# Phase 3: Server Agent Gateway, Streamable HTTP /mcp & Spectator Web/Desktop UI

Shard: phase-3-server-gateway-spectator-ui

## Objective And Scope

Phase 3 在 Phase 1（共享 Agent 契约、常驻观战席与 30Hz 双层战斗操控）和 Phase 2（PvE 勇者 vs 地下城主对抗机制）之上，落地服务端 **Authoritative Agent Gateway**、零依赖 **Streamable HTTP `/mcp` 端点**、**房间保活 / BYOK / 密钥脱敏安全加固**，以及 **Web 与 Desktop 端的纯观战与观战 HUD 体验**。

本阶段完成后，跨 Harness 对战具备完整服务端与观战闭环：
- 任意支持远程 Streamable HTTP MCP 的客户端可直接连接 `POST /mcp`，无需安装本地守护进程；无状态短进程 CLI（Phase 4）可通过 `/api/agent/*` 完成建房、加入、阻塞等事件、战术指令、许愿与 PvE/DM 行动。
- 人类用户可通过大厅**纯观战房主**入口或 `/room/:code?spectate=1`（以及桌面端 `monkeyslaw://game/room/:code?spectate=1&server=...` 深链）无冲突进入房间观战，以 `60fps` 观看实时姿态意图、猴爪规则翻牌、PvE 地下城主威胁条与预设气泡喊话，绝不抢占参战席位。
- 严格守住 5 条合规与安全红线：零宿主凭证触碰、`AgentObservation` / `PackedAgentPveContext` 100% 零跨玩家自由文本（彻底阻断提示词注入）、`maxAgentTurnsPerMatch = 45` 有界回合防账单失控、断线房主 BYOK 零扣费且持续拦截 `sk-ant-oat*`、所有非测试源码单文件严格 `<= 350` 行。

关联计划文档：[plan.md](../plan.md)、[design.md](../design.md)、[decisions.md](../decisions.md)。

---

## Target Files And Contracts

### 1. 服务端 Agent Gateway 与内建 `/mcp` 模块拆分（`apps/server/src/agent/*`，单文件严格 `<= 350` 行）

所有模块遵循 `@monkeys-law/server` 单向依赖边界，复用 `packages/shared/src/agent/*` 的统一 Zod Schema 与常量，并挂载至 `apps/server/src/net/ws/httpRoutes.ts`（位于现有 `/api/rooms/:code/llm-config` 路由之后、`httpRoutes.ts:248-251` 未知 `/api/*` 404 兜底之前）。

```mermaid
flowchart LR
  McpClient["Remote MCP Client"] -->|"POST /mcp (JSON-RPC 2.0)"| McpHandler["mcpHttpHandler.ts"]
  CliClient["HTTP CLI Client"] -->|"POST/GET /api/agent/*"| AgentRoutes["agentRoutes.ts"]
  McpHandler -->|"Shared Zod Dispatch"| AgentRoutes
  AgentRoutes --> SessionStore["agentSessionStore.ts"]
  AgentRoutes --> WaitBroker["waitBroker.ts"]
  AgentRoutes --> ObsBuilder["observationBuilder.ts"]
  AgentRoutes --> RoomBridge["roomAgentBridge.ts"]
  RoomBridge --> RoomInst["RoomInstance (30Hz)"]
  RoomInst -->|"Tick & SideEffect Hooks"| WaitBroker
  RoomInst -->|"SNAPSHOT + speech_bubble"| WebDesktop["Web & Desktop Spectator (?spectate=1)"]
```

#### 1.1 `apps/server/src/agent/agentSessionStore.ts`（目标 `<= 240` 行）

负责单个房间内 HTTP/MCP `AgentSession` 的生命周期、令牌对齐、步数预算与限流：
- **令牌统一对齐 `reconnectToken` 与无头 `RoomClientRecord`（`isAgent: true`）**：新加入的 Agent 签发 `24B` `base64url` `sessionToken`，同时向 `RoomClientRegistry` 注册完整的无头记录（`registerHeadlessAgentClient(playerId, sessionToken, clientIp, isHost)` -> 写入 `clients` 与 `tokenToPlayerId`，`socket: null` 且 `isAgent: true`，不置位 `hasEverHadHuman`）并绑定 `MatchMachine` 槽位。校验严格复用 `timingSafeTokenEqual`（`apps/server/src/rooms/instance/types.ts:90-95`）。由此，当高频脚本后续通过 `/ws` 携带该 `sessionToken`（`JOIN_ROOM.reconnectToken`）接入 `ws-stream` 时，`joinHandler.ts:61-64` 的 `ctx.clients.getClient(existingPlayerId)` 命中现有记录并执行 `rebindReconnectedClient`，**绝不会回落到 `addPlayer` 产生重复角色**；同时 `isAgent: true` 标记确保该记录永远无法通过人类房主 BYOK 鉴权。
- **有界回合防失控**：默认 `maxAgentTurnsPerMatch = 45`（单局新开/重开时重置）；仅在 `POST /api/agent/rooms/:code/wait` 触发真实决策唤醒（非 `timeout` 且非终局重复读取）时扣减 `turnsRemaining`，`GET /status` 永不扣减；当 `turnsRemaining === 0` 时返回 `matchEnded` 状态与明确提示，禁止无限空转。
- **单会话限流与空闲超时**：复用 `createKeyedSlidingWindowLimiter`（`apps/server/src/net/ws/httpUtils.ts:177-205`）按 `sessionToken` 维度限制写操作频率（如 `act` ≤ `20 req/min`、`wish` / `pve` ≤ `15 req/min`，`wait` 同会话单并发防并发长轮询挤爆连接）；记录 `lastSeenAtMs`，若无活跃 `wait` 且超过空闲阈值（默认 `90s`）则标记会话失活并触发房间空闲检查。
- **房间销毁全量清理**：暴露 `disposeAll(reason)`，由 `RoomInstance.dispose()`（`apps/server/src/rooms/roomInstance.ts:229-241`）同步调用，清空所有会话状态、限流桶与索引。

#### 1.2 `apps/server/src/agent/waitBroker.ts`（目标 `<= 250` 行）

负责阻塞式事件唤醒长轮询，彻底消除高频轮询与僵尸连接：
- **超时边界**：单次 `wait` 默认 `timeoutMs = 15_000`，硬上限 `<= 20_000ms`（服务端强制 Clamp 至 `1_000..20_000ms`），定时器全部调用 `.unref()`，绝不阻塞进程退出。
- **11 类标准唤醒原因（`wakeReason`）**：
  - `phase_changed`：阶段切换（如 `LOBBY_WARMUP -> ROUND_INTRO -> ROUND_ACTIVE`）；
  - `tactical_checkpoint`：`ROUND_ACTIVE` 下基于确定性虚拟时间 `matchTick * DT` 每 `4–5s`（`120..150 ticks` @ `30Hz`）触发一次战术检查点；
  - `stock_lost`：己方或敌方掉命；
  - `ultimate_ready`：己方终极大招就绪；
  - `high_tier_item_spawned`：场上刷出高阶武器或关键道具；
  - `wish_phase_open`：进入 `WISH_PHASE` 且当前槽位具备许愿或驱逐投票权限；
  - `pve_intermission`：进入 `WORLD_MAP` / `PVE_TOWN` / `PVE_CROSSROADS` / `RELIC_DRAFT` 等 PvE 休整决策节点；
  - `dm_curse_window`：触发 `PVE_BOSS_MUTATOR_REQUESTED` 并为 `pve_dm` 开启 `12s` Boss 诅咒窗口；
  - `dm_threat_ready`：`pve_dm` 威胁点数跨过可执行技能阈值且冷却就绪；
  - `match_ended`：进入 `MATCH_AWARDS` / `CHAPTER_COMPLETE` / `CAMPAIGN_VICTORY` / `CAMPAIGN_DEFEAT` 或房间关闭；
  - `timeout`：达到本次长轮询上限仍无上述关键事件，返回最新观测并保持 `turnsRemaining` 不额外虚耗。
- **即时排空与无泄漏取消**：
  - 每会话最多保留 1 个待决 waiter；若同会话并发发起第二个 `wait`，立即以 `409 CONFLICT` 拒绝或取消前序挂起请求（确保无堆积）。
  - 绑定 `req.on('close')` / `req.on('aborted')`、房间 `RoomInstance.dispose()` 及服务停机 `serverFactory.ts:200-237`（`roomManager.disposeAll('server_shutdown')`）三路取消信号，保证所有挂起 HTTP 响应与 `setTimeout` 在毫秒内清零。
  - 若在两次 `wait` 间隔期间已发生高优先级事件（如 `wish_phase_open` / `dm_curse_window` / `match_ended`），采用按会话记录的 `pendingWakeReason` 边缘锁存机制，下一次 `wait` 立即同步返回，不丢事件。

#### 1.3 `apps/server/src/agent/observationBuilder.ts`（目标 `<= 280` 行）

构建 **100% 零跨玩家自由文本** 的 `AgentObservation` 与 `PackedAgentPveContext`，从数据结构源头免疫跨玩家提示词注入：
- **严格禁入字段清单**：绝不读取或回显任何玩家的 `player.name`（原始昵称）、`rule.wishText`、`rule.monkeyPawNote`、`rule.title`（用户驱动生成文本）、`rule.authorName`、自定义聊天/弹幕文本、或任何未经过白名单枚举映射的字符串。
- **结构化安全字段映射**：
  - 房间与回合元信息：`roomCode`、`matchMode`、`phase`、`round`、`totalRounds`、`tick`、`phaseTimeLeftSec`、`mySlot`（`P1..P6` 或 `DM`）、`myRole`（`ParticipantRole`）、`wakeReason`、`matchEnded`、`turnsRemaining`；
  - 场地物理与机制（`arenaMechanics`）：`mapId`、`gravityX`、`gravityY`、`frictionMult`、`bumpBorder`、`suddenDeath`、`activeEvents`（`ArenaEventKind[]`）、`activeZoneKinds`（`ZoneVisualKind[]`）；
  - 已生效规则（`activeRules`）：仅暴露 `{ ruleId, ownerSlot, hookNames, modifiedKeys }`（`ownerSlot` 归一化为 `'P1'..'P6' | 'BOSS' | 'SYSTEM'`，`modifiedKeys` 为 `PlayerModKey[]` 枚举）；
  - 参战实体（`combatants`）：仅暴露 `{ slot, team, fighterId, stocks, damagePct, hpRatio?, x, y, grounded, ultimateReady, heldItem, currentStance?, styleTelemetry? }`，其中 `slot` 固定为 `'P1'..'P6' | 'BOSS_1' | 'ELITE_N'`，`styleTelemetry` 为纯数值 `{ aerialRate, aggressionScore, itemPickups, kosDealt }`；
  - 合法动作提示（`availableActions`）：按当前 `phase` 与 `myRole` 生成受控枚举字符串列表；
  - PvE 上下文（`pveContext?: PackedAgentPveContext`）：仅包含结构化 ID 与数值（当前章节 ID、波次序号、可选地图节点 ID、遗物 ID、商店条目 ID/价格、可分配属性点、城镇服务枚举、以及 `dmState` 的威胁值/冷却/可召唤编队 ID/Boss 诅咒窗口剩余秒数与勇者战斗习惯纯数值统计），绝不回显任何自由文本剧情或玩家名称。

#### 1.4 `apps/server/src/agent/agentRoutes.ts`（目标 `<= 320` 行）与 `apps/server/src/agent/roomAgentBridge.ts`（目标 `<= 220` 行）

统一承载 HTTP Agent Gateway 路由与房间协调逻辑：

| HTTP 路由 | 鉴权方式 | 请求体上限与校验 | 核心行为与不变量 |
| :--- | :--- | :--- | :--- |
| `POST /api/agent/rooms` | 无（受 `RoomManager` 代理 IP 与建房限流保护） | `<= 16KB` (`DEFAULT_JSON_MAX_BODY_BYTES`)，Zod 校验 | 复用 `RoomManager.createRoom`（`apps/server/src/rooms/roomManager.ts:149-268`），可选同时为调用方自动入座（或以纯建房返回 `roomCode`），返回 `roomCode`、`roomId`、`sessionToken?`、`slot?`、`role?` 与双端 `spectatorUrl`（`web` + `desktop`）。 |
| `POST /api/agent/rooms/:code/join` | 无（按 IP 限流） | `<= 16KB`，`AgentJoinRequestSchema` | 支持 `side: 'auto' \| 'fighter' \| 'hero' \| 'pve_dm' \| 'spectator'`、`fighterId`、`controlMode: 'hybrid' \| 'autopilot' \| 'manual_ws'`。自动席位规则：PvP 依次分配 `P1..P6` 并在达到目标席位且 `>= 2` 名参战者时启动 `3s` 自动开局倒计时（`autoStart` 仅在 `LOBBY_WARMUP` 生效且支持房主提前开局）；PvE 第 1 位自动分配 `hero`、第 2 位自动分配 `pve_dm`（显式 `--side hero` 时允许双勇者合作）。返回 `sessionToken`、`playerId`、`slot`、`role`、`spectatorUrl` 及初始 `observation`。 |
| `POST /api/agent/rooms/:code/wait` | `Authorization: Bearer <sessionToken>` | `<= 4KB`，`AgentWaitRequestSchema` | 经 `parseBearerToken`（`apps/server/src/net/ws/httpUtils.ts:160-167`）鉴权，挂起于 `WaitBroker`（`<= 20s`），唤醒后返回零自由文本 `AgentObservation`。 |
| `POST /api/agent/rooms/:code/act` | `Authorization: Bearer <sessionToken>` | `<= 16KB`，`AgentActRequestSchema` | 更新 `BotTacticalDirective`、触发一次性 `AGENT_MANEUVERS`、提交 `sketch_brawl` 预设/笔触（复用 `sketchMessageHandler.ts:54-74` 限流与引擎提交逻辑），或发送白名单 `CalloutPresetId` + `SafeEmoji`（服务端映射双语文本推入 `pendingExtraSensoryEvents` 的 `speech_bubble` + 可选 `fx/emoji` 事件，绝不接受任意文本）。 |
| `POST /api/agent/rooms/:code/wish` | `Authorization: Bearer <sessionToken>` | `<= 8KB`，`AgentWishRequestSchema` | 仅在 `WISH_PHASE` 允许提交自然语言 `wishText`（经 `machine.submitWish` -> `WishCompileCoordinator` 走现有 Acorn AST + QuickJS 20-tick 干跑校验，严禁上传裸 JS）与可选 `voteEvictRuleId`（遵守 `VOTE_EVICT_COOLDOWN_MS`）。 |
| `POST /api/agent/rooms/:code/pve` | `Authorization: Bearer <sessionToken>` | `<= 8KB`，`AgentPveActionRequestSchema` | 按角色分流：`hero` 执行大地图选节点、城镇料理/悬赏/奇物/离城、遗物选择、商店购买、加点与十字路口契约；`pve_dm` 执行 `spawn_pack`、`trigger_event`、`boss_directive` 及 `12s` 窗口内 `submit_curse_wish`（接入 `pveBossMutator.ts` 安全编译管线）。 |
| `GET /api/agent/rooms/:code/status` | `Authorization: Bearer <sessionToken>` | 无请求体 | 非阻塞返回当前脱敏 `AgentObservation`、比分摘要与剩余 `turnsRemaining`，不扣减回合预算。 |

- **`spectatorUrl` 生成契约**：由请求 `Host` 与 `extractClientNetworkContext(req, deps.config.trustProxyHops)`（同 `apps/server/src/net/ws/desktopInvitation.ts:18-34` 的严格 Host 正则与 TLS 判定）构造：
  - `web`: `<origin>/room/<roomCode>?spectate=1`
  - `desktop`: `monkeyslaw://game/room/<roomCode>?spectate=1&server=<encodeURIComponent(origin)>`
- **所有响应头**：敏感会话接口统一附带 `cache-control: no-store` 与 `x-content-type-options: nosniff`（复用 `sendJson` / `sendApiError`，`httpUtils.ts:122-158`）。

#### 1.5 `apps/server/src/agent/mcpHttpHandler.ts`（目标 `<= 280` 行）

零外部依赖的 Streamable HTTP JSON-RPC 2.0 端点 `POST /mcp`：
- **协议方法**：支持 `initialize`（返回 `protocolVersion`、`capabilities: { tools: {} }` 与 `serverInfo: { name: 'monkeys-law-arena', version }`）、`notifications/initialized`（返回 `202 Accepted`）、`ping`、`tools/list`、`tools/call`；拒绝非 `POST` 请求（`405 Method Not Allowed`）或不支持的 `Content-Type`（`415 Unsupported Media Type`）。
- **6 个统一 MCP Tools**：
  1. `arena_join` -> 映射 `POST /api/agent/rooms`（未提供 `roomCode` 时建房）或 `POST /api/agent/rooms/:code/join`；
  2. `arena_wait` -> 映射 `POST /api/agent/rooms/:code/wait`；
  3. `arena_act` -> 映射 `POST /api/agent/rooms/:code/act`；
  4. `arena_wish` -> 映射 `POST /api/agent/rooms/:code/wish`；
  5. `arena_pve` -> 映射 `POST /api/agent/rooms/:code/pve`；
  6. `arena_status` -> 映射 `GET /api/agent/rooms/:code/status`。
- **鉴权与安全边界**：
  - 支持从 HTTP `Authorization: Bearer <sessionToken>` 读取令牌，同时允许在 `tools/call` 参数对象中传入 `sessionToken`（供不支持动态刷新 Header 的远端 MCP 客户端使用），执行后对日志与错误响应做 `redactSecrets` 脱敏。
  - 强制复用 `readBoundedJsonBody(req, DEFAULT_JSON_MAX_BODY_BYTES, false)`（`16KB` 流式硬上限）、同源/Origin 校验（拒绝跨站浏览器 CSRF 滥用，不开放宽松通配 `Access-Control-Allow-Origin: *` 携带凭据）、`TRUST_PROXY` 真实客户端 IP 提取，以及按 IP 维度的 JSON-RPC 速率限制。
  - 内部直接调用 `agentRoutes.ts` 导出的纯业务执行器（零本机回环 HTTP 自调用，彻底规避 SSRF 与端口绑定假设）。

---

### 2. 服务端生命周期、BYOK 权限与密钥脱敏加固

#### 2.1 房间保活、瞬态 `/ws` 断连隔离与空闲回收（`lifecycleHelpers.ts` + `roomInstance.ts`）

经核查现有源码存在 5 处强依赖 WS 真人连接数的保活与断连判定点，必须在 Phase 3 同步扩展以支持**纯观战房主**、**无头 Agent 对战房**以及 **HTTP + 短时 `/ws`（`ws-stream`）混用会话**：
1. `apps/server/src/rooms/instance/lifecycleHelpers.ts:94-107`（`runZeroHumanIdleCheck`）：当前仅判断 `host.machine.getHumanCount() !== 0`。修改为：当 `host.machine.getHumanCount() > 0`（含纯 `spectator` 房主）**或** `host.getActiveAgentSessionCount() > 0` 时保持房间与 30Hz 仿真循环存活；当**真人（含观战者）与活跃 Agent 会话同时归零**时，仍严格执行 `compileQueue.abortRoomJobs`、`pveDirector.abortJobs`、`pveDirector.rotateHostSession`、`llmKeyVault.wipe('zero_humans')`、`clients.setHostIp(null)`、`stopLoop()` 与 `scheduleIdleEviction(...)`。
2. `apps/server/src/rooms/instance/lifecycleHelpers.ts:72-88`（`handleRoomSocketDisconnect`）——**瞬态 `/ws` EOF 断连隔离不变量**：
   - 第 77 行调用 `host.subsystems.clients.disconnectSocket(socket)` 拿到 `playerId` 后，**必须先检查 `host.subsystems.agentBridge.hasActiveSession(playerId)`**：
     - **若该 `playerId` 仍持有活跃 HTTP `AgentSession`**（例如 `ml-arena ws-stream` 在对局中途 EOF 关闭 `/ws`）：**绝不调用 `host.machine.disconnectPlayer(playerId)`**（否则会将 `player.connected` 置为 `false` 并在 `WISH_PHASE` 触发 `onWishPlayerLeft`，导致 `selectWishersForRound` 返回 `NOT_A_WISHER` 或 PvE 休整返回 `UNAUTHORIZED`）；改为仅调用 `host.machine.agent.detachWsStream(playerId)` 清除按住的 `/ws` 输入、清空 `macroBurstQueue` 并归零 `manualOverrideUntilTick`，立即无损交回 30Hz 战术托管，保持 `player.connected = true` 与 `graceExempt = true`，直到该 `AgentSession` 自身显式离房或空闲过期才由 `agentBridge` 触发 `disconnectPlayer` / `removePlayer`。
     - **若无活跃 HTTP `AgentSession`**（常规真人 WS 客户端）：执行既有 `host.machine.disconnectPlayer(playerId)` 流程，且第 84 行仅在 `host.machine.getConnectedHumanCount() === 0 && host.getActiveAgentSessionCount() === 0` 时启动 `scheduleIdleEviction(host.idleGcMs)`。
3. `apps/server/src/rooms/roomInstance.ts:146-150`（`isPendingUnjoined`）：当前检查 `!hasHadHuman() && getHumanCount() === 0`。当 Agent 通过 HTTP 加入房间时标记已加入（扩展为 `&& !this.subsystems.agentBridge.hasEverHadAgent()`），避免 Agent 建房并入座后仍占用创建者 IP 的 `maxPendingUnjoinedRoomsPerIp` 额度。
4. `apps/server/src/rooms/roomInstance.ts:306-313`（`scheduleIdleEviction`）：第 308 行回调当前检查 `this.machine.getConnectedHumanCount() === 0` 即执行 `dispose('idle_evicted')`。修改为 `this.machine.getConnectedHumanCount() === 0 && this.subsystems.agentBridge.getActiveSessionCount() === 0`，防止纯 Agent 房间在 `DEFAULT_UNJOINED_GC_MS`（`15_000ms`）到期时被误回收。
5. `apps/server/src/rooms/instance/lifecycleHelpers.ts:31-65`（`executeRoomTick`）：在单 tick 末尾派发 `sideEffects` 与快照后，通知 `agentBridge.onRoomTick(snapshot, tickResult)` 以驱动 `WaitBroker` 的 `tactical_checkpoint`、`stock_lost`、`ultimate_ready`、`dm_threat_ready` 与 `phase_changed` 唤醒，以及满员 `3s` 自动开局倒计时。

#### 2.2 BYOK 计费隔离与 `sk-ant-oat*` 强拦截（`compileAuthorizer.ts` + `roomLlmKeyVault.ts` + `byokRoute.ts` + `clientRegistry.ts`）

经逐行核查 `apps/server/src/api/quota/compileAuthorizer.ts:74-178`、`apps/server/src/api/quota/roomLlmKeyVault.ts:41-153`、`apps/server/src/net/ws/byokRoute.ts:32-162` 与 `apps/server/src/rooms/instance/clientRegistry.ts:107-116`：
- **纯观战房主（WS 在线）**：当人类以 `spectator` 身份建房成为房主，其 `RoomClientRecord.isAgent` 为 `false`、WS 处于 `WS_OPEN` 且 `hostPlayerId` 指向该观战者；其 `reconnectToken` 通过 `room.verifyHostBearerToken`（`byokRoute.ts:76` -> `clientRegistry.ts:107-116`）可正常配置/撤销 RAM-only `RoomLlmKeyVault`，房间内 Agent 提交的愿望与 Boss 诅咒自动使用该房主 BYOK（受 `byokMatchCap` / `byokRoomHourlyCap` 约束）。
- **严格隔离 Agent 房主与断线房主（双重零越权/零扣费不变量）**：
  - `RoomClientRegistry.verifyHostBearerToken(hostId, bearerToken)`（`clientRegistry.ts:107-116`）增加前置强校验：`if (hostClient.isAgent || !hostClient.socket || hostClient.socket.readyState !== WS_OPEN) return false`，保证由 HTTP/MCP Agent 自建且担任 `hostPlayerId` 的房间，任何 Agent 携带 `sessionToken` 请求 `POST / DELETE /api/rooms/:code/llm-config` 均被强制拒绝（`403 UNAUTHORIZED`），绝不因注册了无头 `RoomClientRecord` 而获得 BYOK 写入权限。
  - `subsystems.ts:84` 传入 `WishCompileCoordinator` / `PveDirectorCoordinator` -> `createByokCompileAuthorizer`（`compileAuthorizer.ts:93,109`）的 `isHostConnected()` 升级为 `input.machine.isHostConnected() && clients.isConnectedHumanHost(input.machine.getHostPlayerId())`（校验 `!hostClient.isAgent && hostClient.socket?.readyState === WS_OPEN`）：一旦人类观战房主断开 WS（或房主为非人类 Agent），授权入口与每次重试 `beforeAttempt` 立即返回 `host_disconnected`，**绝不对断线房主的 BYOK Key 扣费**（即使场上 Agent 仍在激战）；房主迁移或离房触发 `HOST_MIGRATED` 时，`sideEffects.ts:38` 立即执行 `llmKeyVault.wipe('host_migrated')` 中止在途请求并清零内存密钥。
- **严禁订阅令牌**：`packages/shared/src/providers/types.ts:19-25`（`isAnthropicOAuthToken`）与 `byokRoute.ts:119-123`、`llmQuotaManager.ts:87` 持续拒绝任何 `sk-ant-oat*` 令牌，Agent 路由绝不新增任何 BYOK 写入入口（BYOK 仅由在线合法人类 WS 房主通过 `POST /api/rooms/:code/llm-config` 配置）。
- **无 Key / 无额度优雅降级**：Agent 自建且无人类 BYOK 的房间，在 `RoomInstance` 绑定 HTTP 创建者经 `extractClientNetworkContext` 校验后的 `hostIp`（保留 `TRUST_PROXY >= 1` 失败关闭语义），按 `LlmQuotaManager.resolveTier`（`llmQuotaManager.ts:181-192`）优先走 `platform_free`，若未配置平台池、额度耗尽或无验证 IP，则在 `compileAuthorizer.ts:206-218` 自动降级为确定性 `fallback_only` 规则卡库，确保对局零中断。

#### 2.3 WebSocket 非战斗席位入座、`MACRO_BURST` 路由与 `SPECTATOR_ACTION_FORBIDDEN` 拦截

补齐 `/ws` 入口与房间消息路由的全部 Phase 1/2/3 契约接线：
1. **快速验证与 `/ws` `MACRO_BURST` 分发**：
   - `apps/server/src/net/ws/socketSession.ts:224`（拆分至 `wsFrameCodec.ts` 后）在快速验证分支并列加入 `isFastValidMacroBurstMessage(parsedJson)`（与 `isFastValidInputMessage`、`isFastValidClientVisibilityMessage` 同级，强校验 `<= 30 ticks`）。
   - `apps/server/src/rooms/instance/messageRouter.ts`（`238L`）新增 `case 'MACRO_BURST':` 分支，校验发送者为合法 `combatant` 后路由至 `ctx.machine.agent.enqueueMacroBurst(playerId, msg)`。
2. **非战斗席位入座与重连（`apps/server/src/rooms/instance/joinHandler.ts`，`161L`）**：
   - **重连分支（`joinHandler.ts:58-110`）**：同时支持恢复 `world.players` 战斗成员与 `NonCombatantSeat`（`spectator` / `pve_dm`），并在恢复无头 Agent 的 `RoomClientRecord`（`isAgent: true`）时仅绑定 WS 通道、不置位 `hasEverHadHuman`，避免产生重复战斗实体。
   - **新入座分支（`joinHandler.ts:112-128`）**：根据 `params.participantRole ?? 'combatant'` 分流：
     - `'combatant'`：走现有 `ctx.machine.addPlayer(...)`（受 `MAX_PLAYERS = 6` 限制，满员返回 `ROOM_FULL`）；
     - `'spectator'`：调用 Phase 1 `ctx.machine.agent.addSeat({ id, name, reconnectToken, participantRole: 'spectator', isAgent: false })`，**绝不进入 `world.players`、不因 6 名战斗者满员而报 `ROOM_FULL`**（仅受 `MAX_SPECTATOR_SEATS` 上限约束），且支持作为纯观战房主持有 `hostPlayerId`；
     - `'pve_dm'`：校验当前为 PvE 模式（否则返回 `INVALID_ROLE_FOR_MODE`）且 `dmSeat` 未被占用（否则返回 `DM_SEAT_TAKEN`），调用 `ctx.machine.agent.addSeat({ ..., participantRole: 'pve_dm' })`。
   - **离房清理（`messageRouter.ts:223-236`，`case 'LEAVE_ROOM'`）**：战斗席调用 `ctx.machine.removePlayer(playerId, 'left')`、非战斗席位（`spectator` / `pve_dm`）调用 `ctx.machine.agent.removeSeat(playerId, 'left')`，并同步调用 `ctx.agentBridge?.removeSession(playerId, 'left')`。
3. **`SPECTATOR_ACTION_FORBIDDEN` 权威执行（`apps/server/src/rooms/instance/messageRouter.ts`）**：
   - 在 `routeRoomClientMessage` 中提取参与者角色守卫：对所有战斗与英雄玩法变更消息（`INPUT`、`MACRO_BURST`、`SELECT_FIGHTER`、`COMMIT_SKETCH`、`SUBMIT_WISH`、`VOTE_EVICT` 以及 PvE 英雄操作 `SELECT_MAP_NODE`、`ENTER_MAP_NODE`、`PICK_RELIC`、`NEXT_CHAPTER`、`RETRY_CHAPTER`、`ALLOCATE_STAT_POINT`、`EQUIP_PVE_LOADOUT`、`BUY_SHOP_ITEM`、`SUBMIT_CROSSROADS_BARGAIN`、`TOWN_*`、`INTERACT_TOWN_PROP`、`TOWN_MOVE_INTENT`），若调用者为 `spectator`（或 `pve_dm` 尝试执行英雄专属动作），立即返回 `ctx.clients.sendError(socket, 'SPECTATOR_ACTION_FORBIDDEN', ...)`；同时允许纯观战房主继续使用房主管理消息（`START_MATCH`、`UPDATE_ROOM_CONFIG`、`PLAY_AGAIN`、`ABORT_MATCH`）及通用连接消息（`PING`、`CLIENT_VISIBILITY`、`LEAVE_ROOM`）。

#### 2.4 密钥脱敏加固（`packages/shared/src/utils/redactSecrets.ts`）

经核查 `packages/shared/src/utils/redactSecrets.ts:1-89`：
- 现有逻辑已覆盖无引号 `Authorization: Bearer ...`（第 30、35 行）、JSON/键值形式 `sessionToken` / `session_token`（第 58、68 行）与 `/room/<CODE>`（第 50 行）。
- 本阶段补齐两处边角缺口：
  1. 第 30 行正则扩展支持 JSON 引号键值形式的 `"authorization": "<value>"`（含未带 `Bearer` 前缀的异常头值）；
  2. 第 84 行查询参数正则追加 `sessionToken|session_token|agentToken|agent_token`，防止误传 URL 查询参数时泄露至日志或诊断报告；
  3. 补充单元测试覆盖 `Authorization: Bearer <sessionToken>`、JSON 载荷内 `sessionToken`、MCP 错误消息与 `monkeyslaw://` 房间链接脱敏。

#### 2.5 服务端桌面邀请链接转发（`apps/server/src/net/ws/desktopInvitation.ts`）

经核查 `apps/server/src/net/ws/desktopInvitation.ts:10-17`：当前匹配 `/room/:code` 时仅复制 `url.pathname`，会丢弃 `?spectate=1`。
- 精确改动：在 `desktopInvitation.ts:11-13` 内增加白名单透传：仅当 `url.searchParams.get('spectate') === '1'` 时执行 `invitation.searchParams.set('spectate', '1')`，其他任意查询参数一律忽略，保持严格最小攻击面。

---

### 3. Web 与 Desktop 观战 UI、预设喊话气泡与 i18n

#### 3.1 纯观战建房与 `/room/:code?spectate=1` 自动入座（`@monkeys-law/web`）

- **路由解析扩展**：更新 `apps/web/src/ui/app/pveSessionHelpers.ts:98-113` 的 `ParsedRoute`，新增 `readonly spectate: boolean`（仅 `url.searchParams.get('spectate') === '1'` 时为 `true`）。
- **连接契约透传**：
  - `apps/web/src/transport/wsTypes.ts:61-67` 的 `ConnectParams` 新增可选 `participantRole?: ParticipantRole`（经 `GameTransport.ts` / `wsProtocol.ts` 在 `JOIN_ROOM` 发送至服务端，`apps/server/src/net/ws/socketSession.ts:289-295` 透传至 `apps/server/src/rooms/instance/joinHandler.ts:114-120`，与 Phase 1 `JoinRoomMessageSchema` 对齐并避免与 PvE `PlayerState.role` 冲突）。
  - `useRoomActions.ts:78-96` 自动入房逻辑在 `initialRoute.spectate === true` 时携带 `participantRole: 'spectator'`，确保浏览器访问 `/room/K9X2?spectate=1` 时以纯观战者加入，**绝不抢占参战者槽位**。
  - **纯观战房主建房入口**：在在线模式（`playNetworkMode === 'online'`）下的开局面板（`StartMenuColumn.tsx` 拆出的 `StartOnlineHostControls.tsx`）或大厅设置中提供「以纯观战房主创建房间（Host as Spectator）」开关，开启后建房并以 `participantRole: 'spectator'` 连入，同时一键复制面向 Harness 的房间码与面向观众的 `?spectate=1` 观战链接。
- **大厅开局判定与花名册展示**：
  - `apps/web/src/ui/lobby/lobbyRoomView.ts:56-65`（`canStartLobbyMatch`）：同步引擎 Phase 1 规则，按 `participantRole === 'combatant'`（对齐 `RoomPlayerSummarySchema`，且非战斗席位位于 `roomState.spectators` / `roomState.dmSeat`）统计有效参战者（PvP 需 `>= MIN_COMBATANTS` 名参战者或开启 `autoFillBots`；PvE 需 `>= 1` 名 `hero` 参战者），允许纯观战房主在 0 真人参战者、仅 Agent 参战者就绪时直接点击开局。
  - `apps/web/src/ui/lobby/LobbyPlayersRosterCard.tsx:31-114`：新增 `spectator`（观战）、`pve_dm`（地下城主）与 Agent 托管标识徽章，保持与现有暖墨描边（`border-[#181412]`）及阴影一致的视觉风格。

#### 3.2 观战视角 HUD 与预设喊话气泡（`@monkeys-law/web`）

- **新增 `apps/web/src/ui/spectator/SpectatorHud.tsx`（目标 `<= 220` 行）**：
  - 当 `useArenaDerivedState.ts` 判定 `isLocalSpectator === true` 时，通过 `ArenaModalsAndHud.tsx` 渲染轻量观战 HUD，并抑制触控格斗操作叠层（`ArenaTouchOverlayBridge`）与本地角色键盘格斗输入（保留相机模式切换 `global` / `auto`、静音、打开菜单与观战房主 BYOK 配置）。
  - 展示内容：
    1. 顶部/边角紧凑「观战模式」徽章与一键复制观战链接；
    2. 场上参战者实时姿态条（展示每个槽位 `P1..P6` 的 `fighterId`、当前 `TACTICAL_STANCES` 枚举标签、以及 `AUTOPILOT` / `WS MANUAL` 操控状态指示）；
    3. 复用现有 `TopRuleBar.tsx` 展示猴爪规则卡与翻牌动效；
    4. PvE 对抗模式中检测到 `pve_dm` 时，渲染紧凑「地下城主威胁值（Threat `0..100`）」与当前 Boss 诅咒倒计时/技能冷却状态条（`apps/web/src/ui/spectator/SpectatorDmBar.tsx`，目标 `<= 140` 行）。
- **零新造轮子的赛璐璐气泡喊话（`CalloutPresetId` + `SafeEmoji`）**：
  - 直接复用仓库现有的 8 槽零 GC 手绘气泡池 `apps/web/src/render/arena/speechBubblePool.ts:98-345`（已内置 `CEL_INK = '#181412'` `2.6px` 暖墨描边、双色羊皮纸填充、AABB 排斥防重叠与双语 `{ text, textZh }` 渲染）和事件接入点 `apps/web/src/render/arena/arenaSensoryState.ts:136-165`。
  - 服务端校验 `CalloutPresetId` 与 `SafeEmoji` 白名单后，直接注入标准 `speech_bubble`（按角色选 `tone: 'taunt' | 'hero' | 'boss'`）及可选 `fx/emoji` 粒子事件，零热路径分配且 100% 符合 `AGENTS.md` 赛璐璐视觉规范。

#### 3.3 双语国际化全覆盖与错误码同阶段锁定规则（`en` / `zh-CN`）

- **每阶段 `SERVER_ERROR_CODES` 同步锁定规则**：鉴于 `apps/web/src/__tests__/i18n.test.ts:533-535` 动态遍历 `...SERVER_ERROR_CODES`，任何向 `packages/shared/src/protocol/serverMessages.ts` 新增错误码的阶段都必须在同一阶段同步补齐 `apps/web/src/i18n/`（`en` 与 `zh-CN`）翻译，确保每个阶段分支独立通过 `pnpm check`。具体分工：
  - Phase 1 同步落地 `DM_SEAT_TAKEN`、`INVALID_ROLE_FOR_MODE` 及其 `en` / `zh-CN` 翻译；
  - Phase 3 同步落地 Phase 3 新增的 `AGENT_TURN_LIMIT_REACHED`、`WAIT_CONFLICT`、`SPECTATOR_ACTION_FORBIDDEN` 错误码及其 `en` / `zh-CN` 翻译。
- 扩展 `apps/web/src/i18n/types/`（新增 `apps/web/src/i18n/types/agentSpectator.ts` 并汇入 `apps/web/src/i18n/types.ts`）与 `apps/web/src/i18n/locales/en/`、`apps/web/src/i18n/locales/zh-CN/`：
  - 完整覆盖所有 `PARTICIPANT_ROLES`、`TACTICAL_STANCES`、`AGENT_CONTROL_MODES`、`CalloutPresetId`、观战建房开关、观战 HUD 徽章、PvE 地下城主威胁条文案，以及全部 `ServerErrorCode`（核验涵盖 Phase 1 的 `DM_SEAT_TAKEN`、`INVALID_ROLE_FOR_MODE` 与 Phase 3 的 `AGENT_TURN_LIMIT_REACHED`、`WAIT_CONFLICT`、`SPECTATOR_ACTION_FORBIDDEN`）服务端错误本地化映射。
- 扩展 `apps/web/src/__tests__/i18n.test.ts`，断言上述全部新增目录与错误码在 `en` / `zh-CN` 下非空且无遗漏键，保持浏览器自动语言检测与 `?lang=` / `?locale=` 行为不变。

#### 3.4 Desktop 深链白名单更新（`apps/desktop/clientProtocol.mjs`）

经核查 `apps/desktop/clientProtocol.mjs:23-45`（当前 `105` 行）：
- **现状缺陷**：第 29–34 行在 `roomPath.test(url.pathname)` 命中时，仅返回 `route = url.pathname`，导致 `monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2F...` 丢失 `?spectate=1`。
- **精确最小改动（不放宽任何 URL 校验）**：
  1. 在 `parseInvitation(value)`（`clientProtocol.mjs:23-41`）中，命中 `roomPath.test(url.pathname)` 时读取 `const rawSpectate = url.searchParams.get('spectate')`；
  2. 仅允许 `rawSpectate === null` 或 `rawSpectate === '1'`：若存在 `spectate` 参数但其值不为 `'1'`（例如畸形/注入字符串），直接返回 `null` 拒绝；若 `rawSpectate === '1'`，生成 `route = `${url.pathname}?spectate=1``；
  3. 保持 `url.protocol === 'monkeyslaw:'`、`url.host === 'game'`、禁 `username/password`、`roomPath` 正则、`deckId` 正则及 `serverOrigin()` 的 HTTPS / loopback 校验 100% 不放松；
  4. `isGameDocument(url, origin)`（`clientProtocol.mjs:43-45`）基于 `url.pathname` 判定，天然兼容 `/room/K9X2?spectate=1` 而无需放宽文档匹配规则。
- 在 `apps/desktop/tests/clientProtocol.test.mjs`（当前 `80` 行）新增用例，验证合法 `?spectate=1` 与 `?spectate=1&server=...` 透传，以及非法 `?spectate=true` / `?spectate=1&server=http://evil.invalid` / 非法路径被拒绝。

---

### 4. 350 行硬上限拆分计划（基于实测 `wc -l`）

仓库 `.oxlintrc.json` 强制所有非测试源文件 `eslint/max-lines: 350`（含空行与注释）。以下是本阶段涉及的全部近阈值现有文件实测行数与具体拆分方案：

| 现有文件 | 实测 `wc -l` | 风险级别 | 具体拆分 / 控制策略 | 拆分后预期行数 |
| :--- | :---: | :---: | :--- | :---: |
| `apps/web/src/ui/app/useRoomActions.ts` | **350** | **触顶（0 余裕）** | 抽出 BYOK 四个回调与 `requireHostSession` 至新建 `apps/web/src/ui/app/useRoomByokActions.ts`（~85 行），再在 `useRoomActions.ts` 接入 `initialRoute.spectate` 与纯观战建房选项。 | `useRoomActions.ts` ~275 行；新文件 ~85 行 |
| `apps/web/src/render/arena/speechBubblePool.ts` | **345** | 极近阈值 | **零改动复用**：服务端直接下发既有 `IncomingSpeechBubbleEvent`（`speech_bubble`），不修改此文件；如确需扩展，独立建 `calloutBubbleAdapter.ts`。 | 保持 345 行 |
| `apps/server/src/net/ws/socketSession.ts` | **341** | **高风险（仅 9 行余裕）** | 将第 29–75 行帧编解码助手抽出为 `apps/server/src/net/ws/wsFrameCodec.ts`（~60 行），将第 244–317 行 `JOIN_ROOM` 异步分发（含 `participantRole` 参数透传）抽出为 `apps/server/src/net/ws/wsJoinDispatcher.ts`（~95 行）。 | `socketSession.ts` ~210 行 |
| `apps/web/src/ui/start/StartMenuColumn.tsx` | **326** | 中高风险 | 新增纯观战建房开关不直接堆入本文件，而是抽离在线房建房控件至 `apps/web/src/ui/start/StartOnlineHostControls.tsx`（~80 行）。 | `StartMenuColumn.tsx` ~300 行 |
| `apps/server/src/rooms/instance/clientRegistry.ts` | **324** | 中高风险 | 抽出令牌鉴权与无头 Agent 记录构造至 `apps/server/src/rooms/instance/clientTokenAuth.ts`（~55 行）；在 `RoomClientRecord`（`types.ts:53-73`）增 `isAgent?: boolean`，支持 `registerHeadlessAgentClient` 写入完整 `clients` + `tokenToPlayerId`（保证 `ws-stream` 走 `joinHandler` 重连而非重复建角），并在 `verifyHostBearerToken` 与 `isConnectedHumanHost` 中严格拒绝 `isAgent === true` 或非 `WS_OPEN` 记录。 | `clientRegistry.ts` <= 315 行；新文件 ~55 行 |
| `apps/server/src/rooms/roomInstance.ts` | **314** | 中高风险 | 通过 `RoomSubsystems`（`apps/server/src/rooms/instance/subsystems.ts`，189 行）注入 `agentBridge: RoomAgentBridge`，`RoomInstance` 仅暴露 `getAgentBridge()` 并在 `dispose()` / `isPendingUnjoined()` / `scheduleIdleEviction()` 接入 3 处极简委托调用。 | `roomInstance.ts` <= 328 行 |
| `apps/web/src/ui/LobbyOverlay.tsx` | **312** | 中高风险 | 观战/Agent/DM 标识放在 `LobbyPlayersRosterCard.tsx`（117 行），开局判定放在 `lobbyRoomView.ts`（107 行），`LobbyOverlay.tsx` 仅做最小 props 透传（或零增量）。 | `LobbyOverlay.tsx` <= 320 行 |
| `apps/web/src/ui/app/useArenaSessionState.ts` | **312** | 中高风险 | `spectate` 字段归入 `ParsedRoute`（`pveSessionHelpers.ts`，195 行），`useArenaSessionState.ts` 无需新增 state 行。 | `useArenaSessionState.ts` 保持 312 行 |
| `apps/web/src/ui/App.tsx` | **302** | 中风险 | `isLocalSpectator` 派生逻辑放进 `useArenaDerivedState.ts`（84 行），经 `arenaRoomHudTypes.ts`（75 行）传入 `ArenaModalsAndHud.tsx`；纯观战建房开关以最小 prop 透传。 | `App.tsx` <= 315 行 |
| `apps/web/src/ui/app/ArenaModalsAndHud.tsx` | **299** | 中风险 | 观战 HUD 全部封装于新建 `apps/web/src/ui/spectator/SpectatorHud.tsx` 与 `SpectatorDmBar.tsx`，本文件仅新增 1 处条件挂载。 | `ArenaModalsAndHud.tsx` <= 315 行 |
| `apps/server/src/api/quota/compileAuthorizer.ts` | **299** | 低风险 | 经核查第 93、109 行已具备 `isHostConnected` 断线保护，主要补充集成测试覆盖纯观战房主在线/断线路径，代码变动 `<= 10` 行。 | `compileAuthorizer.ts` <= 310 行 |
| `apps/server/src/net/ws/httpRoutes.ts` | **268** | 低风险 | 通过单行委托 `handleAgentGatewayRoute(...)` 与 `handleMcpHttpRequest(...)` 挂载 `/api/agent/*` 和 `POST /mcp`。 | `httpRoutes.ts` <= 285 行 |

---

## Task Todos

- [ ] 拆分 `apps/server/src/net/ws/socketSession.ts`（341 行）为 `wsFrameCodec.ts`（含 `isFastValidMacroBurstMessage` 快速验证）与 `wsJoinDispatcher.ts`（透传 `participantRole`），更新 `apps/server/src/rooms/instance/joinHandler.ts`（支持 `spectator` / `pve_dm` 非战斗席位入座与重连、不触发 6 人 `ROOM_FULL`）及 `apps/server/src/rooms/instance/messageRouter.ts`（分发 `MACRO_BURST`、在 `LEAVE_ROOM` 清理非战斗席位与 Agent 会话、对越权观战/非英雄玩法操作返回 `SPECTATOR_ACTION_FORBIDDEN`），同时保持单文件 `<= 350` 行。
- [ ] 拆分 `apps/server/src/rooms/instance/clientRegistry.ts`（324 行）抽出 `clientTokenAuth.ts`，在 `types.ts` 的 `RoomClientRecord` 新增 `isAgent?: boolean` 与 `registerHeadlessAgentClient`（使 `ws-stream` 复连 `joinHandler.ts:61-64` 命中现有记录不重复建角，同时 `verifyHostBearerToken` 与 `isConnectedHumanHost` 严格拒绝 Agent 房主或断线房主写入/计费 BYOK）；实现 `apps/server/src/agent/agentSessionStore.ts`（`sessionToken` 对齐 `reconnectToken`、`maxAgentTurnsPerMatch = 45`、单会话限流、空闲过期与房间销毁清理）与 `apps/server/src/agent/waitBroker.ts`（`<= 20s` 阻塞长轮询、11 类 `wakeReason`、事件边缘锁存及请求中止/房间关闭/服务停机全链路释放）。
- [ ] 实现 `apps/server/src/agent/observationBuilder.ts`（100% 零跨玩家自由文本 `AgentObservation` 与 `PackedAgentPveContext` 构建器，仅输出槽位/枚举/数值/`hookNames`/`modifiedKeys`/`styleTelemetry`/`availableActions`）并编写提示词注入防泄漏单元测试。
- [ ] 实现 `apps/server/src/agent/roomAgentBridge.ts` 与 `apps/server/src/agent/agentRoutes.ts`，落地 `POST /api/agent/rooms`、`POST /api/agent/rooms/:code/{join,wait,act,wish,pve}`、`GET /api/agent/rooms/:code/status`、PvP 3s 满员自动开局、PvE `hero`/`pve_dm` 自动分配、白名单预设喊话气泡事件派发及双端 `spectatorUrl` 生成。
- [ ] 实现零依赖 Streamable HTTP JSON-RPC 2.0 端点 `apps/server/src/agent/mcpHttpHandler.ts`（`POST /mcp`，提供 `initialize`、`tools/list`、`tools/call` 与 6 个 `arena_*` 工具），并在 `apps/server/src/net/ws/httpRoutes.ts` 挂载 `/api/agent/*` 与 `/mcp` 路由，保留 `16KB` 流式体上限、Origin 校验与 `TRUST_PROXY` 限流。
- [ ] 更新房间保活、瞬态 `/ws` 断连隔离与安全加固路径：修改 `apps/server/src/rooms/instance/lifecycleHelpers.ts`（`handleRoomSocketDisconnect` 在活跃 HTTP `AgentSession` 下仅调用 `machine.agent.detachWsStream` 而不置 `connected = false`；`runZeroHumanIdleCheck` 兼容纯观战房主与活跃 Agent；`executeRoomTick` 通知 `agentBridge.onRoomTick`）与 `apps/server/src/rooms/roomInstance.ts`（`isPendingUnjoined`、`scheduleIdleEviction`、`dispose`），确保纯观战房主或活跃 Agent 在场时房间保活、两者归零时完整中止编译并擦除 `RoomLlmKeyVault`；验证 `compileAuthorizer.ts` 与 `byokRoute.ts` 对在线纯观战房主、断线房主零扣费、Agent 房主拒绝 BYOK、`sk-ant-oat*` 拦截与 `fallback_only` 降级的全路径；补强 `packages/shared/src/utils/redactSecrets.ts` 对 `sessionToken` 查询参数与 JSON 引号 `authorization` 头的脱敏覆盖。
- [ ] 更新 `apps/server/src/net/ws/desktopInvitation.ts` 与 `apps/desktop/clientProtocol.mjs`，严格按白名单透传 `spectate=1`（拒绝畸形 `spectate` 值，不放宽 `roomPath` 与 `serverOrigin` 校验），并在 `apps/desktop/tests/clientProtocol.test.mjs` 补齐测试。
- [ ] 拆分 `apps/web/src/ui/app/useRoomActions.ts`（350 行）抽出 `useRoomByokActions.ts`，扩展 `pveSessionHelpers.ts`（`ParsedRoute.spectate`）与 `wsTypes.ts`（`ConnectParams.participantRole`），在 Web 端实现 `/room/:code?spectate=1` 自动以 `participantRole: 'spectator'` 入座及在线模式「纯观战房主」建房开关（`StartOnlineHostControls.tsx`），并更新 `lobbyRoomView.ts` 与 `LobbyPlayersRosterCard.tsx`。
- [ ] 实现观战视角 HUD（`apps/web/src/ui/spectator/SpectatorHud.tsx`、`SpectatorDmBar.tsx`），挂载于 `ArenaModalsAndHud.tsx` 并抑制观战者本地格斗输入/触控叠层，验证预设喊话气泡通过现有 `SpeechBubblePool` 渲染且无新增热路径分配；与 Phase 3 新增 `SERVER_ERROR_CODES`（`AGENT_TURN_LIMIT_REACHED`、`WAIT_CONFLICT`、`SPECTATOR_ACTION_FORBIDDEN`）同阶段锁定补齐 `en` / `zh-CN` 全量 i18n 文案与 `apps/web/src/__tests__/i18n.test.ts` 校验。
- [ ] 编写服务端 Agent Gateway / `/mcp` / 瞬态 `/ws` EOF 断连恢复 / `ws-stream` 复连去重 / `SPECTATOR_ACTION_FORBIDDEN` / BYOK 断线与 Agent 房主隔离 / 保活回收集成测试与 Web 观战 UI 单元测试，并执行实时渲染截图目检以验证赛璐璐视觉一致性。

---

## Verification

按仓库 `AGENTS.md` 标准执行定向测试、全量校验与视觉一致性验证：

1. **定向单元测试与集成测试**：
   ```bash
   pnpm --filter @monkeys-law/shared test
   pnpm --filter @monkeys-law/server test
   pnpm --filter @monkeys-law/web test
   pnpm --filter @monkeys-law/web test -- src/__tests__/i18n.test.ts
   node --test apps/desktop/tests/clientProtocol.test.mjs
   ```
   重点断言覆盖：
   - **零提示词注入断言**：对手使用含注入文本的昵称与愿望提交后，`AgentObservation` 与 `PackedAgentPveContext` 经递归遍历所有字符串叶子节点，确认 0 处包含原始昵称或原始愿望文本。
   - **长轮询无泄漏断言**：客户端中止 HTTP 请求、房间主动 `dispose`、服务 `close()` 三种场景下，`WaitBroker` 挂起请求计数归零且无残留活动句柄。
   - **BYOK 与合规断言**：纯观战房主在线时 BYOK 编译生效；观战房主断线瞬间 BYOK 返回 `host_disconnected`（0 扣费）；Agent 房主持 `sessionToken` 访问 `/api/rooms/:code/llm-config` 返回 `403 UNAUTHORIZED`；`sk-ant-oat*` 恒返回 `400 ANTHROPIC_OAUTH_TOKEN_FORBIDDEN`；无 Key/无额度房间自动降级 `fallback_only` 完成对局。
   - **瞬态 `/ws` 与非战斗席位断言**：HTTP Agent 开启 `ws-stream` 复连不产生重复角色、发送 `MACRO_BURST` 正常执行、`/ws` EOF 关闭后仍保持 `connected = true` 可正常参与 `WISH_PHASE` 许愿与 PvE 休整；6 名战斗者满员房间仍允许 `?spectate=1` 加入观战且观战者发送 `INPUT`/`MACRO_BURST`/`SUBMIT_WISH` 返回 `SPECTATOR_ACTION_FORBIDDEN`。
   - **房间保活断言**：纯 Agent 对战房超过 `unjoinedGcMs` 不被误回收；最后一位观战者与最后一位 Agent 均退出后触发 `zero_humans` 停机并擦除 `RoomLlmKeyVault`。
   - **Desktop 深链安全断言**：`monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2Fplay.example.org` 解析为 `{ route: '/room/K9X2?spectate=1', origin: 'https://play.example.org' }`；`spectate=true`、`spectate=1&server=http://evil.invalid` 均返回 `null`。

2. **350 行上限与全量工程门禁**：
   ```bash
   pnpm check   # pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
   pnpm build   # 全工作区与生产桌面渲染包构建
   ```

3. **实时画面视觉一致性验证（依据 `AGENTS.md` Visual Direction 要求）**：
   - 启动本地服务并分别打开 `/room/:code?spectate=1`（PvP 双 Agent 与 PvE 勇者 vs 地下城主场景），截取 `en` 与 `zh-CN` 双语实时渲染画面，核验：
     - 观战 HUD（姿态标签、规则卡槽、DM 威胁条）与手绘 2D 赛璐璐舞台风格协调、不遮挡战斗焦点区域；
     - 预设喊话气泡通过 `SpeechBubblePool` 呈现暖墨描边与羊皮纸质感，多角色同时喊话触发 AABB 排斥无重叠、无截断乱码；
     - 观战模式下触控摇杆与本地玩家提示完全隐藏。
