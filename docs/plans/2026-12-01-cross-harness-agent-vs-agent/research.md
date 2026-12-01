# Research And Codebase Context

本文件沉淀对 `JUNERDD/monkeys-law` 仓库与源对话 `6b4936e5-09c6-4e13-8b39-880638cad67f` 的只读调研证据，覆盖全链路 `file:line` 调用锚点、实测 `wc -l` 350 行悬崖审计表、`bin_v1` 二进制兼容结论、桌面深链与 BYOK/保活逻辑核查，以及后续执行阶段需留意的非阻塞验证项。

## Scope And Questions

本次调研围绕跨 AI Harness 联机对战（PvP 对称格斗规则博弈 + PvE 勇者 vs 地下城主非对称对抗）回答以下核心工程问题：

1. **协议与热帧边界**：引入 `spectator`、`pve_dm`、`BotTacticalDirective`、预设喊话与 `MACRO_BURST` 后，是否需要修改 `bin_v1` 30Hz 二进制快照位掩码或 `BIN_V1_OP_INPUT`？
2. **零真人参战与纯观战房主**：当前引擎与服务端有哪些隐含「房主必为参战真人」或「无人参战即停机/清密钥」的硬假设？
3. **双层 30Hz 操控融合**：如何在不破坏 `matchTick * DT` 与种子 PRNG 确定性的前提下，无缝合并默认 `stepBots` 战术托管与实时 `/ws` `INPUT`/`MACRO_BURST` 微操接管？
4. **PvE 地下城主（`pve_dm`）嵌入点**：如何在既有刷怪池、天灾事件导演、Boss 行为编排、Boss Mutator 安全编译管线与幕间状态机上叠加 DM 机制而不引发软锁？
5. **合规、BYOK、密钥脱敏与桌面深链**：现有 `RoomLlmKeyVault`、`compileAuthorizer`、`redactSecrets`、`desktopInvitation` 与 `clientProtocol.mjs` 存在哪些缺口？
6. **350 行硬上限与 8 包 DAG**：哪些拟改文件已逼近或触顶 `.oxlintrc.json` 的 `eslint/max-lines: 350` 红线，必须在功能编码前先拆分？

## Codebase Findings

### 1. `@monkeys-law/shared` 与 `bin_v1` 编解码结论（零改动）

- **桶导出规范**：`packages/shared/src/index.ts:1-17` 采用顶层扁平桶文件模式（`campaign.js`、`protocol.js`、`providers.js`、`sensory.js`、`sketch.js`），因此新增共享 Agent 契约应落于 `packages/shared/src/agent/*` 并经顶层 `packages/shared/src/agent.ts` 汇总导出，与仓库风格完全一致。
- **`bin_v1` 位掩码与热帧核查（结论：Phase 1–4 零修改 `bin_v1`）**：
  - `packages/shared/src/protocol/binary/snapshotPlayers.ts:45-80`：`u32` 主可选掩码 `optMask` 的 32 位（`bit 0..31`）已 100% 占满（`bit 30 = chalk`，`bit 31 = heldSketchId`）。
  - `packages/shared/src/protocol/binary/snapshotPlayerOptExt.ts:9-22`：通过 `PLAYER_BF_HAS_EXT_OPT_MASK = 1 << 10`（`snapshotPlayers.ts:42`）与 `DELTA_HAS_EXT_OPT_MASK = 1 << 27`（`snapshotDeltaPlayers.ts:28`）提供条件 `optExt: u16` 扩展掩码，已用 `bit 0..5`，仍预留 10 位（`bit 6..15`，`0xffc0`）。
  - `packages/shared/src/protocol/binary/hotFrames.ts:9-28`：`BIN_V1_OP_INPUT (0x11)` 已携带完整 `seq`、`moveX`、`moveY`、7 动作键与可选瞄准轴，高频 `/ws` 直控客户端可直接复用 `encodeBinaryInput` / `decodeBinaryInput` 与 `isFastValidInputMessage`（`fastValidators.ts:169-186`）。
  - **零变更分流**：`spectator` 与 `pve_dm` 不进入 `world.players`（自然不进入 `ServerSnapshot.players`，亦不触发 `RoomStatePayloadSchema.players.max(MAX_PLAYERS=6)`，`serverMessages.ts:91`），席位摘要走低频 `ROOM_STATE`（`spectators` / `dmSeat`）；Agent 低频元信息（`participantRole`、`isAgent`、`controlMode`、`slotLabel`、`currentStance`）挂在 `RoomPlayerSummary`（`serverMessages.ts:27-39`）；预设喊话复用原生 `SpeechBubbleSensoryEvent`（`sensory/events.ts:174-183`）；`MACRO_BURST` 走离散 JSON C2S + `isFastValidMacroBurstMessage`。
- **关键共享资产校正与复用**：
  - `packages/shared/src/protocol/clientMessages.ts:39-49`：`JoinRoomMessageSchema` 尚无角色字段，新增可选 `participantRole`（避免与 PvE `PlayerState.role: PveActorRole` 命名冲突）。
  - `packages/shared/src/events.ts:102,131-201`：`MAX_ACTIVE_ARENA_EVENTS = 3`，既有 `ARENA_EVENT_CATALOG` 已内置 `meteor_shower`（`2.2s` 预警）、`lightning_storm`（`1.8s`）、`hurricane_gale`（`2.0s`）、`magma_geyser`（`2.0s`）。
  - `packages/shared/src/campaign/`：经实盘核查，**不存在 `crossroads.ts`**，十字路口定义实际位于 `crossroadsTypes.ts`（101L）与 `crossroadsCatalog.ts`（36L）；`worldMap.ts` 为 153L，`walkableTowns.ts` 为 25L；敌兵原型位于 `enemiesCore.ts` 与 `enemiesExpansion.ts`。
  - `packages/shared/src/providers/types.ts:19-25`：`isAnthropicOAuthToken` 已硬拦截 `sk-ant-oat*` 令牌。
  - `packages/shared/src/providers/validation.ts:58-123`：`extractValidBaseUrlHost` 已完成 userinfo/query/hash/反斜杠/控制字符/端口校验，可供 `@monkeys-law/arena-cli` 直接复用（不复用专用于 LLM `/v1` 的 `isLocalLoopbackUrl`）。
  - `packages/shared/src/utils/redactSecrets.ts:9-89`：L30/35/58/68 已脱敏无引号 `Authorization: Bearer` 与 JSON `sessionToken`，需补齐 L30 的 JSON 引号 `"authorization"` 形式与 L84 查询参数中的 `sessionToken|session_token|agentToken|agent_token`。

### 2. `@monkeys-law/engine` 席位、双层操控与 PvE 调用链

- **席位与生命周期耦合点**：
  - `packages/engine/src/state/roomRoster.ts:70-76,90-112,154-225,291-308`：`isHostConnected`、`isAuthorizedPveActor`、`migrateHost` 均假设房主位于 `world.players`；`tickDisconnectGrace`（L304-308）会对未保持 WS 连接的成员扣减断线宽限，因此无状态 HTTP Agent 必须标记 `graceExempt: true`。
  - `packages/engine/src/state/rosterQueries.ts:145-152,172-189`：`promoteQueuedSpectatorsOnWorld` 在回合开场（`pvpRoundFlow.ts:89`）会把 `SPECTATOR_QUEUED` 拉上场，故常驻 `spectator` 与 `pve_dm` 必须通过独立 `seatRegistry.ts` 与 `world.players` 物理隔离；外部 Agent 参战者设为 `isBot: false, isAgent: true, agent.autopilot: true`，从而天然绕开 `syncPveAllyBotsOnWorld`、`configSync.ts:151-159` 清理与 `wishCommit.ts:18-81` 静态 Bot 许愿分支。
  - `packages/engine/src/state/matchLifecycle.ts:84-124,231-240,242-314`：PvP 仅检查 `getCombatants(world).length >= MIN_COMBATANTS`（`2`），PvE 需 `>= 1` 勇者，`executeAbortMatch` 仅比对 `hostPlayerId`，均天然兼容 0 真人参战开局与纯观战房主中止；但 `advanceMatchPhase`（L250-253）对 `WORLD_MAP` 与 `PVE_TOWN` 直接 `break` 无超时推进，必须在 Agent/DM 房引入确定性超时兜底。
  - `packages/engine/src/solo/soloSessionHost.ts`（339L）：仅调用默认 `addPlayer`，保持零改动即可确保离线单人模式 100% 兼容。
- **双层 30Hz 操控与遥测锚点**：
  - `packages/engine/src/sim/step.ts:265-272`：物理主循环在 `sanitizeAllStoredInputs(world)`（L269）后接步进，正适合以单行 `stepAgentMacroBursts(world)` 注入 `MACRO_BURST` 出队。
  - `packages/engine/src/sim/physics/inputIngestion.ts:65-110,139-145`：`ingestPlayerInput` 是外部实时帧唯一入口（与内部 `ingestPlayerInputForPlayer` 分离），可精确刷新 `manualOverrideUntilTick = world.matchTick + 45` 而不误伤内部宏或 Bot 帧。
  - `packages/engine/src/sim/bots/controller.ts:150-179` + `survival.ts:32-132` + `targeting.ts:41-163,214-223` + `offense.ts:28-35,130-145` + `helpers.ts:183-207`：已具备受击 DI、挂边/悬崖回场、拉扯距离、道具拾取、救援与空中压制逻辑，扩展 `!(p.isBot || p.agent?.autopilot)` 与 `directiveModulator.ts` 即可全量复用。
  - `packages/engine/src/sim/combat/koAndSuddenDeath.ts:50-61` 与 `weaponGrants.ts:48-130`：已有 `isTelemetryTrackedActor(p)` 有界遥测入口，可直接零分配累加 `aliveTicks`、`aerialTicks`、`offensiveActionTicks`、`itemPickups`。
- **PvE 地下城主与幕间锚点**：
  - `packages/engine/src/sim/pve/spawner.ts:63-216`（`MAX_ACTIVE_COMBATANTS = 16`，见 `constants/combat.ts:9`）、`waveInit.ts:75-160`、`scrollZones.ts:35-160`（2.5D 横版清版锁屏战区入口，L55 重置 `waveIndex`）、`waveEncounters.ts:188-197,217-275`。
  - `packages/engine/src/sim/pve/bossLifecycle.ts:89-220`（L140/175/213 触发 `PVE_BOSS_MUTATOR_REQUESTED`）、`bossBehaviors.ts:59-74,164-292`（`findPrimaryHeroTarget` 与冷却节拍 `L218-219`）、`sim/arenaEvents/director.ts:94-149,215-244`（`triggerArenaEvent` 与自动排程）。
  - `packages/engine/src/state/pveRuntimeHooks.ts:245-260`（截流 `PVE_BOSS_MUTATOR_REQUESTED` 开启 12s DM 诅咒窗口的最佳位置，免改 337L 的 `bossLifecycle.ts`）、`pveCrossroads.ts:36,271-306`（已有 420 ticks 锻造回退与选择超时）、`pveTown.ts:41-51`、`pveTransitions.ts:186-295`。

### 3. `@monkeys-law/compiler`、`@monkeys-law/server`、`@monkeys-law/web` 与 `@monkeys-law/desktop`

- **Compiler Boss 诅咒管线**：`packages/compiler/src/compilePipeline.ts:82-141`（`compileBossMutator`）与 `prompts/bossMutatorPrompts.ts:73-120` 接收结构化 `combatTelemetry`，扩展可选经清洗的 `customCurseWish?: string` 即可全量沿用 Acorn AST + `{ env: {} }` worker + QuickJS 20-tick 干跑验证与失败回退。
- **Server 路由、保活与 BYOK 核查**：
  - `apps/server/src/net/ws/httpRoutes.ts:248-251`：`/api/agent/*` 与 `POST /mcp` 挂载于未知 `/api/*` 404 兜底之前；复用 `httpUtils.ts:122-205` 的 `sendJson`、`readBoundedJsonBody`、`parseBearerToken`、`createKeyedSlidingWindowLimiter`。
  - `apps/server/src/app/serverFactory.ts:200-237`：停机调用 `roomManager.disposeAll('server_shutdown')`，可同步中止所有挂起的 `WaitBroker` 长轮询与 `.unref()` 定时器。
  - **5 处 WS-only 保活与瞬态断连检查点（关键修正）**：
    1. `apps/server/src/rooms/instance/lifecycleHelpers.ts:94-107`（`runZeroHumanIdleCheck`）；
    2. `apps/server/src/rooms/instance/lifecycleHelpers.ts:72-88`（`handleRoomSocketDisconnect`）：在存在活跃 HTTP `AgentSession` 时关闭瞬态 `/ws`（如 `ws-stream` EOF），**严禁**调用 `machine.disconnectPlayer(playerId)`（否则将 `player.connected` 置为 `false` 并触发 `onWishPlayerLeft`，导致 `selectWishersForRound` / `findLowestJoinOrderConnectedHuman` 拒权），必须改为调用 `machine.agent.detachWsStream(playerId)` 仅清按键与退避窗；
    3. `apps/server/src/rooms/roomInstance.ts:146-150`（`isPendingUnjoined`）；
    4. `apps/server/src/rooms/roomInstance.ts:306-313`（`scheduleIdleEviction`，L123 挂载 `15_000ms` `unjoinedGcMs`）；
    5. `apps/server/src/rooms/instance/joinHandler.ts:58-128`（161L）与 `messageRouter.ts`（238L）：需支持 `spectator`/`pve_dm` 非战斗席位入座/重连（不占 6 人 `ROOM_FULL`）、`MACRO_BURST` 路由（配对 `socketSession.ts:224` 快速校验）、`LEAVE_ROOM` 统一清理，以及 `SPECTATOR_ACTION_FORBIDDEN` 越权拦截。
    上述保活点均须兼容「纯观战房主 OR 活跃 `AgentSession` 在场时保活；两者同时归零时仍完整中止编译任务并擦除 `RoomLlmKeyVault`」。
  - **`RoomLlmKeyVault`、`RoomClientRegistry` 与 `compileAuthorizer` 实盘核查**：
    - `apps/server/src/rooms/instance/joinHandler.ts:61-64` 复连依赖 `ctx.clients.getClient(existingPlayerId)`，因此 HTTP Agent 入座时必须在 `clientRegistry.ts` 注册完整无头 `RoomClientRecord`（`socket: null, isAgent: true`）以保证 `ws-stream` 复连不重复建角；
    - 同时须收紧 `verifyHostBearerToken`（`clientRegistry.ts:107-116`）与 `subsystems.ts:84` -> `createByokCompileAuthorizer`（`compileAuthorizer.ts:93,109`）的 `isConnectedHumanHost` 判定，严格要求 `!hostClient.isAgent && hostClient.socket?.readyState === WS_OPEN`：在线人类纯观战房主可用 BYOK；Agent 房主访问 BYOK 返回 `403 UNAUTHORIZED`；人类房主断线立刻返回 `host_disconnected`（0 扣费）；房主迁移由 `sideEffects.ts:38` 立即 `llmKeyVault.wipe('host_migrated')`；`byokRoute.ts:119-123` 与 `llmQuotaManager.ts:87` 持续拦截 `sk-ant-oat*`；无 Key/无额度在 `compileAuthorizer.ts:206-218` 自动降级 `fallback_only`。
  - `apps/server/src/rooms/instance/pveBossMutator.ts:30-177`：已有 B15/B14/B3 竞态与 epoch 守卫；`pveMessageHandlers.ts:42-49` 的 `isBlockedByConnectedHost` 需兼容纯观战房主与拒绝 `pve_dm`。
- **Desktop 深链与 Web 观战核查**：
  - `apps/desktop/clientProtocol.mjs:23-45`（105L）与 `apps/server/src/net/ws/desktopInvitation.ts:10-17`：当前匹配 `/room/:code` 时仅复制 `url.pathname`，**会静默丢弃 `?spectate=1`**！两处须同步采用严格白名单透传（仅允许 `spectate === '1'`，畸形 `spectate` 值在 `clientProtocol.mjs` 返回 `null` 拒绝）；`isGameDocument`（`clientProtocol.mjs:43-45`）按 `url.pathname` 校验，无需放宽任何安全规则。
  - `apps/web/src/ui/app/pveSessionHelpers.ts:98-113`（`ParsedRoute`）、`transport/wsTypes.ts:61-67`（`ConnectParams`）、`ui/lobby/lobbyRoomView.ts:56-65`、`ui/lobby/LobbyPlayersRosterCard.tsx:31-114`：补齐 `spectate: boolean`、`participantRole?: ParticipantRole` 与观战/DM/Agent 徽章。
  - `apps/web/src/render/arena/speechBubblePool.ts:98-345`（345L）与 `arenaSensoryState.ts:136-165`：仓库**已内置** 8 槽零 GC 手绘赛璐璐气泡池（`CEL_INK = '#181412'`、`2.6px` 描边、AABB 排斥、双语 `{ text, textZh }`），预设喊话直接复用原生 `speech_bubble` 事件即可实现**零改动、零热路径分配**。
- **Monorepo 工具链与 `i18n.test.ts` 锁步核查**：
  - `pnpm-workspace.yaml:1-3`（`packages/*`）、`turbo.json:30-48`（`"dependsOn": ["^build"]`）与 `package.json:13-15`（`oxlint apps packages`、`oxfmt --check .`）自动发现并编排新增的 `packages/arena-cli`。为确保洁净检出直接运行 `pnpm check`（位于 `pnpm build` 之前）时 Turbo 在 `@monkeys-law/server#test` 之前自动构建 `packages/arena-cli/dist/bin/*`，`apps/server/package.json` 必须将 `"@monkeys-law/arena-cli": "workspace:*"` 声明为**必选 `devDependency`**（严禁进入生产 `dependencies`）。
  - `.oxlintrc.json`（174L）：`packages/shared/src/**`（L40-63）已禁 `@monkeys-law/*`；须向 `engine`（L65-89）、`sandbox`（L91-114）、`compiler`（`packages/compiler/src/**`）、非测试 `apps/server/src/**`（测试文件例外）、`web`（L116-140）与 `localWorker`（L142-165）补加禁止 `@monkeys-law/arena-cli`，并新增 `packages/arena-cli/src/**` 专属隔离规则。
  - `apps/web/src/__tests__/i18n.test.ts:533-535` 动态展开 `...SERVER_ERROR_CODES`，因此任何向 `SERVER_ERROR_CODES` 新增错误码的阶段都必须在同一阶段同步补齐 `apps/web/src/i18n/serverText/errors.ts`（`en` / `zh-CN`），确保单阶段分支独立通过 `pnpm check`。

### 4. 全量 `wc -l` 350 行悬崖审计表（实盘校验）

`.oxlintrc.json:8-15` 强制所有非测试源码 `eslint/max-lines: 350`（含空行与注释）且禁止滥用 `eslint-disable`。以下 28 个受影响或临界文件均经实盘 `wc -l` 核验并落实前置拆分方案：

| 仓库文件路径 | 实测 `wc -l` | 距 350L 余量 | 归属阶段 | 拆分 / 控制方案 | 目标行数 |
| :--- | :---: | :---: | :---: | :--- | :---: |
| `packages/engine/src/state/pveDirector.ts` | **350** | **0（触顶）** | Phase 2 | 拆出 `state/pveDmDirector.ts` 与 `state/pveIntermissionAuto.ts` | `<= 295` |
| `apps/web/src/ui/app/useRoomActions.ts` | **350** | **0（触顶）** | Phase 3 | 拆出 `ui/app/useRoomByokActions.ts`（BYOK 回调与 `requireHostSession`） | `<= 275` |
| `packages/engine/src/sim/pve/spawner.ts` | **347** | **3** | Phase 2 | 拆出 L218-347 水晶/信标至 `sim/pve/objectiveSpawner.ts`；DM 逻辑落 `dmExecutor.ts` | `<= 230` |
| `apps/web/src/render/arena/speechBubblePool.ts` | **345** | **5** | Phase 3 | **零改动复用**：通过 `speech_bubble` 感官事件直达现有气泡池 | `345` |
| `apps/server/src/net/ws/socketSession.ts` | **341** | **9** | Phase 3 | 拆出 `wsFrameCodec.ts`（L29-75）与 `wsJoinDispatcher.ts`（L244-317） | `<= 210` |
| `packages/engine/src/solo/soloSessionHost.ts` | **339** | **11** | Phase 1 | **零改动**：靠默认参数 100% 离线向后兼容 | `339` |
| `packages/engine/src/sim/bots/targeting.ts` | **338** | **12** | Phase 1 | 战术调制入 `directiveModulator.ts`；若逼近 345L 再拆 `targetScanner.ts` | `<= 240` |
| `packages/engine/src/state/matchSubsystems.ts` | **337** | **13** | Phase 1 | 抽出 `buildMatchRoomStatePayload` 至 `state/roomStateBuilder.ts` | `<= 310` |
| `packages/engine/src/state/types.ts` | **337** | **13** | Phase 1 | 抽出 Agent 类型至 `state/agentStateTypes.ts` | `<= 342` |
| `apps/server/src/rooms/instance/pveDirectorCoordinator.ts` | **337** | **13** | Phase 2 | 新建 `pveDmCoordinator.ts` 承接 DM 诅咒窗口，本文件仅做极简委托 | `<= 345` |
| `packages/engine/src/sim/pve/bossLifecycle.ts` | **337** | **13** | Phase 2 | **零改动**：诅咒截流位于 `pveRuntimeHooks.ts:245-260` | `337` |
| `packages/engine/src/state/matchMachine.ts` | **334** | **16** | Phase 1–2 | Phase 1 与 Phase 2 全部新增 Agent/DM 方法统一收口至单一 `readonly agent: AgentMatchController` 门面 | `<= 342` |
| `packages/engine/src/sim/pve/campaignState.ts` | **333** | **17** | Phase 2 | 仅新增 `dmState: null`（1 行），详细初始化归 `sim/pve/dmState.ts` | `<= 336` |
| `apps/server/src/rooms/instance/pveMessageHandlers.ts` | **331** | **19** | Phase 2 | 拆出鉴权助手与 `SYNC_CAMPAIGN_PROGRESS` 至 `pveAuthAndSync.ts` | `<= 240` |
| `packages/engine/src/state/matchLifecycle.ts` | **329** | **21** | Phase 1–2 | 复用 `agentControl.ts` 与 `pve.handleIntermissionTick()` 极简委托 | `<= 340` |
| `packages/engine/src/state/roomRoster.ts` | **328** | **22** | Phase 1–2 | 拆出 `state/seatRegistry.ts` 管理非战斗席位，PvE 权限辅助落 `rosterQueries.ts` | `<= 310` |
| `packages/engine/src/sim/step.ts` | **328** | **22** | Phase 1 | 仅在 L270 增加 1 行 `stepAgentMacroBursts(world)` 委托至 `sim/bots/macroBurst.ts` | `<= 332` |
| `packages/engine/src/sim/pve/waveInit.ts` | **327** | **23** | Phase 2 | 仅增加 `resetDmWaveThreat(world, waveIndex)`（1–2 行） | `<= 330` |
| `apps/web/src/ui/start/StartMenuColumn.tsx` | **326** | **24** | Phase 3 | 拆出在线房纯观战建房控件至 `ui/start/StartOnlineHostControls.tsx` | `<= 300` |
| `apps/server/src/rooms/instance/clientRegistry.ts` | **324** | **26** | Phase 3 | 拆出 `clientTokenAuth.ts`（~55L）承载无头 Agent 记录构造与严格人类 WS 房主鉴权（`!isAgent && WS_OPEN`） | `<= 315` |
| `packages/engine/src/sim/snapshot/pveState.ts` | **315** | **35** | Phase 2 | 仅附加 `packPveDmSummary(pve.dmState)` 调用（`<= 5L`） | `<= 320` |
| `apps/server/src/rooms/roomInstance.ts` | **314** | **36** | Phase 3 | 通过 `subsystems.ts` 挂载 `agentBridge`，本文件仅 3 处极简委托 | `<= 328` |
| `apps/web/src/ui/LobbyOverlay.tsx` | **312** | **38** | Phase 3 | 徽章与开局判定落 `LobbyPlayersRosterCard.tsx` / `lobbyRoomView.ts` | `<= 320` |
| `apps/web/src/ui/app/useArenaSessionState.ts` | **312** | **38** | Phase 3 | `spectate` 归入 `ParsedRoute`（`pveSessionHelpers.ts`），本文件零新增 | `312` |
| `packages/engine/src/state/pveRuntimeHooks.ts` | **310** | **40** | Phase 2 | 委托 `pveDmDirector.ts` 截流 `PVE_BOSS_MUTATOR_REQUESTED` | `<= 325` |
| `packages/shared/src/protocol/pve.ts` | **308** | **42** | Phase 2 | 抽出 `canonicalizePveRoomConfig` 至 `protocol/pveRoomConfig.ts` | `<= 255` |
| `packages/engine/src/sim/pve/scrollZones.ts` | **306** | **44** | Phase 2 | 仅在 `activateScrollZone` 增加 `resetDmWaveThreat`（2 行） | `<= 309` |
| `packages/engine/src/sim/world/playerTypes.ts` | **305** | **45** | Phase 1 | 抽出 `AgentCombatControlState` 至 `sim/world/agentTypes.ts`，本文件仅增 2 字段 | `<= 312` |
| `apps/web/src/ui/App.tsx` | **302** | **48** | Phase 3 | `isLocalSpectator` 派生归 `useArenaDerivedState.ts`，本文件最小 prop 透传 | `<= 315` |
| `apps/web/src/ui/app/ArenaModalsAndHud.tsx` | **299** | **51** | Phase 3 | 观战 HUD 独立为 `SpectatorHud.tsx` + `SpectatorDmBar.tsx`，本文件单处挂载 | `<= 315` |
| `apps/server/src/api/quota/compileAuthorizer.ts` | **299** | **51** | Phase 3 | 已有 `isHostConnected` 守卫，改动 `<= 10L` 并补集成测试 | `<= 310` |

## Constraints And Conventions

- **无环包依赖 DAG（升级为 8 包）**：`@monkeys-law/shared`（零内部/Node/DOM 依赖）← `engine` / `sandbox` / `arena-cli`（仅 `shared` + `ws` + Node 24）← `compiler` ← `server`（生产运行时仅依赖核心 4 包，`@monkeys-law/arena-cli` 仅作为 `apps/server/package.json` 必选 `devDependency` 用于 Turbo `^build` 排序与 E2E 子进程调用，并由 `.oxlintrc.json` 禁止 `packages/compiler/src/**` 与非测试 `apps/server/src/**` 导入）；`web` 仅依赖 `shared`（`localWorker` 内允许 `engine`）；`desktop` 仅打包 `web` 产物。
- **代码风格与类型纪律**：ESM 相对导入必须带 `.js` 扩展名、纯类型导入必须使用 `import type`（`verbatimModuleSyntax: true`）、严格模式（`noUncheckedIndexedAccess`、`noImplicitReturns`、`noFallthroughCasesInSwitch`）、格式化唯一由 `oxfmt` 管理。
- **确定性与安全不变量**：引擎与 DM 逻辑严禁 `Date.now()` / `performance.now()` / `Math.random()`；零 `VITE_` 服务端密钥；编译 worker 以 `{ env: {} }` 启动；`AgentObservation` 与 `PackedAgentPveContext` 100% 零跨玩家自由文本；`RoomLlmKeyVault` 仅存 RAM 且断线零扣费。
- **双语、技能与视觉一致性**：所有用户可见文案（含错误码与预设喊话）通过 `apps/web/src/__tests__/i18n.test.ts` 验证 `en` / `zh-CN` 对等；`skills/arena-play/SKILL.md` 全英文且意图驱动；Canvas 与 HUD 遵守手绘 2D 赛璐璐风格并在 Phase 3 通过实时截图目检；全仓遵循原创世界观与品牌卫生规范（零第三方游戏、工作室、角色或招式名）。

## Open Unknowns

以下均为**非阻塞**执行期校准项，已有明确默认策略，不影响设计审批：

1. **DM 威胁经济实战数值微调**：波次起手 `30 + waveOrder * 10`、`+3.0/s` 回复与 4 类精英编队定价（`22–45` 点）基于现有敌兵原型强度与 `MAX_ACTIVE_COMBATANTS = 16` 预算推导，需在 Phase 2/4 双 Agent 全章跑测中依据实际胜率曲线做参数微调。
2. **远程 Streamable HTTP `/mcp` 与各外部客户端会话头兼容细节**：Phase 3 的 `POST /mcp` 支持 `Authorization: Bearer` 及 `tools/call` 入参透传 `sessionToken` 双模式，执行期需针对不同 MCP 客户端是否要求回传 `Mcp-Session-Id` 响应头做互操作回归验证。
3. **跨平台 `0600`/`0700` 权限断言**：`sessionStore.ts` 在 macOS/Linux 上强制校验 `0700`/`0600` 权限位；若未来在 Windows 环境下运行测试，需对 POSIX mode 断言做平台条件守卫（同时保留房间码正则、路径锁定与防符号链接全平台强校验）。
