# Phase 1: Shared Agent Contracts, Spectator Seat & Dual-Layer 30Hz Autopilot

Shard: phase-1-engine-roster-autopilot

## Objective And Scope

本阶段落地跨 Harness 联机对战（详见 [plan.md](../plan.md)、[design.md](../design.md) 与 [decisions.md](../decisions.md)）的底层共享契约与引擎底座，主覆盖 `@monkeys-law/shared` 与 `@monkeys-law/engine` 两个包（严守无环包依赖 DAG：零 Node/DOM/QuickJS/网络依赖，且所有非测试源码单文件严格 `<= 350` 行），并同步补齐 `@monkeys-law/web` 最小 `SERVER_ERROR_CODES` 双语错误表以保证本阶段独立通过全仓 `pnpm check`：

1. **共享 Agent 协议与脱敏契约（`@monkeys-law/shared`）**：新建 `packages/shared/src/agent/*` 模块，定义参与者席位角色（`combatant` / `spectator` / `pve_dm`）、战术指令槽（`BotTacticalDirective`）、一次性即时动作（`AgentManeuver`）、安全双语预置喊话表（`CalloutPresetId` + `SafeEmoji`，严格 `en` / `zh-CN` 对等、零跨玩家自由文本）、帧级连招宏（`MACRO_BURST <= 30 ticks`）与脱敏观测结构（`AgentObservation`）及其 Zod / Fast 校验器。
2. **`bin_v1` 二进制热帧与快照零破坏兼容**：将常驻观战席、DM 席位与 Agent 战术元信息全部留在低频 `ROOM_STATE` 与既有 `SpeechBubbleSensoryEvent` 通道中，保持 30Hz `PackedPlayer` 二进制快照与 `BIN_V1_OP_INPUT` 热帧字节布局零变更。
3. **常驻观战席、DM 席位隔离与零真人参战开局（`@monkeys-law/engine`）**：解除“房主必为参战真人”与“观战者会被晋升入场”的耦合，支持纯观战房主建房控场、单房唯一 `pve_dm` 席位注册、外部 Agent 参战者不误受内置填充 Bot 清理或随机许愿逻辑影响，以及 0 真人参战（纯 Agent 对战或 Agent 勇者 + DM）合法开局。
4. **双层 30Hz 战斗操控与风格遥测（`@monkeys-law/engine`）**：同时开放默认 **30Hz 战术反射托管（Autopilot）** 与高频 **`/ws` `INPUT` / `MACRO_BURST` 微操接管**，采用确定性虚拟帧（`world.matchTick + 45`，即 `1.5s`）退避窗口、场外坠落危急自动救场兜底，并追踪 `styleTelemetry` 供对手在回合间进行针对性许愿克制。

**不包含在本阶段范围内**：PvE 地下城主威胁点数经济、4 类精英编队召唤、天灾机关触发与 `12s` Boss 诅咒窗口归属 Phase 2（[phase-2-pve-hero-vs-dm.md](./phase-2-pve-hero-vs-dm.md)）；服务端 `/api/agent/*`、`WaitBroker`、`POST /mcp` 与前端观战 UI 归属 Phase 3（[phase-3-server-gateway-spectator-ui.md](./phase-3-server-gateway-spectator-ui.md)）；独立 CLI / `stdio` MCP 包与 `SKILL.md` 归属 Phase 4（[phase-4-arena-cli-and-skill.md](./phase-4-arena-cli-and-skill.md)）。

## Target Files And Contracts

### 1. `@monkeys-law/shared` 新增与修改契约

所有新增文件位于 `packages/shared/src/agent/`，严格禁止导入 Node 内置模块或 DOM API，并通过新增桶文件 `packages/shared/src/agent.ts` 在 `packages/shared/src/index.ts:1-17`（当前 `17L`）统一 re-export。

| 目标文件 | 预估行数 | 核心导出符号与契约 |
| :--- | :--- | :--- |
| `packages/shared/src/agent/roles.ts`（新建） | `~110L` | `PARTICIPANT_ROLES = ['combatant', 'spectator', 'pve_dm'] as const`、`ParticipantRole`、`ParticipantRoleSchema`；`AGENT_JOIN_SIDES = ['auto', 'fighter', 'hero', 'pve_dm', 'spectator'] as const`、`AgentJoinSide`、`AgentJoinSideSchema`；`AGENT_CONTROL_MODES = ['hybrid', 'autopilot', 'manual_ws'] as const`、`AgentControlMode`、`AgentControlModeSchema`；`MAX_SPECTATOR_SEATS = 12`、`MAX_PVE_DM_SEATS = 1`；`RoomSeatSummarySchema` / `RoomSeatSummary`（`id`, `name`, `participantRole`, `isHost`, `isAgent`, `connected`, `slotLabel`）。 |
| `packages/shared/src/agent/directives.ts`（新建） | `~140L` | `TACTICAL_STANCES = ['balanced', 'rushdown', 'keepaway', 'edgeguard', 'item_control', 'protect_ally', 'objective_focus'] as const`、`TacticalStance`、`TacticalStanceSchema`；`BotTacticalDirectiveSchema` / `BotTacticalDirective`（`stance`, `focusTargetSlot: string \| null`, `preferredRangePx: 60..360`, `aggression: 0..1`, `reserveUltimate: boolean`, `updatedAtTick: int >= 0`）；`AGENT_MANEUVERS = ['trigger_ultimate', 'throw_held_item', 'heavy_smash_punish', 'disengage_to_center', 'revive_ally_now'] as const`、`AgentManeuver`、`AgentManeuverSchema`；常量 `MANUAL_OVERRIDE_BACKOFF_TICKS = 45`、`MACRO_BURST_MAX_TICKS = 30`、`MANEUVER_TTL_TICKS = 30`、`EMERGENCY_RECOVERY_IDLE_TICKS = 6`；工厂 `createDefaultBotTacticalDirective(updatedAtTick = 0)`。 |
| `packages/shared/src/agent/callouts.ts`（新建） | `~150L` | `CALLOUT_PRESET_IDS`（14 条安全预置枚举：`gl_hf`、`rush_in`、`hold_distance`、`edge_pressure`、`item_contest`、`ult_ready`、`nice_clash`、`need_revive`、`focus_objective`、`wish_counter`、`gg_well_played`、`dm_wave_incoming`、`dm_hazard_warning`、`dm_boss_curse`）、`CalloutPresetId`、`CalloutPresetIdSchema`、`CalloutPresetEntry`（含 `id`, `en`, `zhCN`, `tone: SpeechBubbleTone`, `emoji: SafeEmoji`）、`CALLOUT_PRESET_CATALOG` 及查询函数 `getCalloutPreset(id)`。每条复用 `SafeEmojiSchema`（`packages/shared/src/rules.ts:59-61`）与 `SpeechBubbleTone`（`packages/shared/src/sensory/events.ts:72-74`），强制 `en` 与 `zhCN` 全覆盖。 |
| `packages/shared/src/agent/protocol.ts`（新建） | `~240L` | `MacroBurstStepSchema`（同 `InputFrameMessage` 按键与轴向校验，不含 `type`/`seq`，附可选 `holdTicks: 1..15`，默认 `1`）与 `MacroBurstMessageSchema`（`type: 'MACRO_BURST'`, `seq: int >= 0`, `frames: array(MacroBurstStepSchema).min(1).max(30)`，经 `.superRefine` 校验展开总 tick 数 `<= MACRO_BURST_MAX_TICKS`）；`AGENT_WAKE_REASONS`、`AgentWakeReason`、`AgentWakeReasonSchema`；`CombatantStyleTelemetrySchema` / `CombatantStyleTelemetry`（`aerialRate: 0..1`, `aggressionScore: 0..1`, `itemPickups: int >= 0`, `kosDealt: int >= 0`）；`AgentRuleMechanicSummarySchema`（仅 `ruleId`, `ownerSlot`, `hookNames`, `modifiedKeys`，绝不回显自由文本）；`AgentCombatantViewSchema`、`AgentArenaMechanicsSchema`、`AgentObservationSchema` / `AgentObservation`（`.strict()` 零跨玩家自由文本）；基础请求 Schema `AgentDirectiveUpdateSchema`、`AgentCalloutRequestSchema`（供 Phase 3 网关直接复用）。 |
| `packages/shared/src/agent.ts`（新建） | `~10L` | Barrel 导出 `./agent/roles.js`、`./agent/directives.js`、`./agent/callouts.js`、`./agent/protocol.js`。 |
| `packages/shared/src/index.ts:1-17`（修改） | `17L -> 18L` | 追加 `export * from './agent.js';`。 |
| `packages/shared/src/protocol/clientMessages.ts:39-195`（修改） | `211L -> ~222L` | 在 `JoinRoomMessageSchema`（`39-49`）新增可选 `participantRole: ParticipantRoleSchema.optional()`；将 `MacroBurstMessageSchema` 并入 `ClientMessageSchema` 联合类型（`159-195`）并导出 `MacroBurstMessage`。 |
| `packages/shared/src/protocol/serverMessages.ts:27-125`（修改） | `247L -> ~265L` | 在 `RoomPlayerSummarySchema`（`27-39`）新增可选 `participantRole?: ParticipantRole`、`controlMode?: AgentControlMode`、`isAgent?: boolean`、`slotLabel?: string`、`currentStance?: TacticalStance`；在 `RoomStatePayloadSchema`（`76-101`）新增可选 `spectators?: RoomSeatSummary[]`（`.max(MAX_SPECTATOR_SEATS)`）与 `dmSeat?: RoomSeatSummary \| null`（避免非战斗席位挤爆 `players.max(MAX_PLAYERS)` 校验）；在 `SERVER_ERROR_CODES`（`109-121`）新增 `'DM_SEAT_TAKEN'`、`'INVALID_ROLE_FOR_MODE'`。 |
| `apps/web/src/i18n/serverText/errors.ts:12-104`（锁步修改） | `209L -> ~215L` | 与 `SERVER_ERROR_CODES` 新增项严格锁步：在 `EN_ERROR_BY_CODE`（`12-59`）与 `ZH_ERROR_BY_CODE`（`61-104`）同步补齐 `DM_SEAT_TAKEN` 与 `INVALID_ROLE_FOR_MODE` 的 `en` / `zh-CN` 文案，保证 `apps/web/src/__tests__/i18n.test.ts:533-535`（动态展开 `...SERVER_ERROR_CODES`）在本阶段独立运行 `pnpm check` 时 100% 通过。 |
| `packages/shared/src/protocol/fastValidators.ts:1-199`（修改） | `199L -> ~255L` | 新增 `isFastValidMacroBurstMessage(raw): raw is MacroBurstMessage`，与 `MacroBurstMessageSchema.strict()` 保持未知键、有限数范围、`holdTicks` 及展开总长 `<= 30` 的 100% 校验对等，并从 `packages/shared/src/protocol.ts:8-13` 导出。 |

### 2. `bin_v1` 二进制快照与热帧兼容性分析（结论：零改动）

逐行核查二进制编解码与快速校验器后，确认 **Phase 1 不需要对 `bin_v1` 二进制线缆协议做任何字段新增或版本升级**：

- **`PackedPlayer` 位掩码现状**：
  - `packages/shared/src/protocol/binary/snapshotPlayers.ts:45-80` 中 `u32` 主可选掩码 `optMask` 的全部 32 位（`bit 0..31`）均已分配完毕（`bit 30 = chalk`，`bit 31 = heldSketchId`）。
  - `packages/shared/src/protocol/binary/snapshotPlayerOptExt.ts:9-22` 通过 `PLAYER_BF_HAS_EXT_OPT_MASK = 1 << 10`（全量快照 `snapshotPlayers.ts:42`）与 `DELTA_HAS_EXT_OPT_MASK = 1 << 27`（增量快照 `packages/shared/src/protocol/binary/snapshotDeltaPlayers.ts:28`）提供条件 `optExt: u16` 扩展掩码，当前占用 `bit 0..5`（`awakenedTier`..`sealAuraMask`），仍预留 10 个空位（`bit 6..15`，`PLAYER_OPT_EXT_RESERVED_MASK = 0xffc0`）。
- **C2S 热帧现状**：
  - `packages/shared/src/protocol/binary/hotFrames.ts:9-28` 仅编码 30Hz 高频 `BIN_V1_OP_INPUT (0x11)` 与 `BIN_V1_OP_PING (0x12)`，`INPUT` 帧已完整包含 `seq`、`moveX`、`moveY`、7 个动作键及可选 `aimX`/`aimY`。高频脚本 Harness 通过 `/ws` 直控时可直接复用 `encodeBinaryInput` / `decodeBinaryInput` 与 `isFastValidInputMessage`（`packages/shared/src/protocol/fastValidators.ts:169-186`），零额外开销。
- **不进入 `bin_v1` 的分流边界**：
  1. `spectator` 与 `pve_dm` 不生成 `world.players` 实体，绝不会出现在 `ServerSnapshot.players` 中，其席位状态通过低频 `ROOM_STATE`（`spectators` / `dmSeat`）同步；
  2. Agent 参战者的低频元信息（`isAgent`、`controlMode`、`slotLabel`、`currentStance`）每数秒或阶段切换才变动一次，挂在 `RoomPlayerSummary` 随 `ROOM_STATE` 推送，不污染 30Hz 快照与 `isValidFastPlayer`（`packages/shared/src/protocol/fastPlayerValidator.ts:86-178`）；
  3. 预设喊话（`CalloutPresetId`）在引擎内查表生成标准 `SpeechBubbleSensoryEvent`（`packages/shared/src/sensory/events.ts:174-183`，`k: 'speech_bubble'`），`bin_v1` 快照事件段（`snapshotSections.ts`）与 `fastEventValidators.ts` 已原生支持，无需新增事件类型；
  4. `MACRO_BURST` 为离散短连招指令（非逐帧固定格式），走 JSON 帧通道 + `isFastValidMacroBurstMessage` 快速校验即可。
- **验证保障**：`packages/shared/src/__tests__/binaryCodec.test.ts` 与 `snapshotDeltaCodec.test.ts`、`fastValidators.test.ts` 保持全绿且 `PackedPlayerSchema` 字节兼容不受任何影响。

### 3. `@monkeys-law/engine` 席位管理与生命周期不变量

基于对 `packages/engine/src/state/roomRoster.ts`（`328L`）、`rosterQueries.ts`（`189L`）、`matchLifecycle.ts`（`329L`）、`pvpRoundFlow.ts`（`220L`）、`wishCommit.ts`（`171L`）与 `configSync.ts`（`213L`）的核查，确立以下 6 条强不变量：

1. **非战斗席位与 `world.players` 物理隔离**：
   - 新建 `packages/engine/src/state/seatRegistry.ts`（`~155L`）管理 `NonCombatantSeat`（`id`, `name`, `role: 'spectator' | 'pve_dm'`, `isHost`, `isAgent`, `connected`, `joinedOrder`, `disconnectGraceTicks`, `reconnectToken`, `graceExempt`）。
   - `spectator` 与 `pve_dm` 席位**永不进入 `world.players`**，因此天然满足：不生成舞台实体、不占 `MAX_PLAYERS = 6` 参战上限、不被 `promoteQueuedSpectatorsOnWorld`（`rosterQueries.ts:172-189`）在 `enterPvpRoundIntro`（`pvpRoundFlow.ts:89`）晋升上场、不被 `selectWishersForRound`（`wishCommit.ts:18-81`）选为 PvP 许愿者、不向 `world.telemetry.byPlayer` 写入无效键。
   - `pve_dm` 席位强制校验：仅当 `isPveMatchMode(config.matchMode)` 时允许加入（否则返回 `INVALID_ROLE_FOR_MODE`），且全房上限严格为 `1`（冲突返回 `DM_SEAT_TAKEN`）。
2. **外部 Agent 参战者与内置填充 Bot 语义分离**：
   - `AddPlayerOptions`（`packages/engine/src/state/types.ts:86-93`）新增可选 `isAgent?: boolean`、`agentControlMode?: AgentControlMode`、`graceExempt?: boolean`；外部 Agent 参战者入场时 `isBot: false`、`isAgent: true`，同时 `player.agent.autopilot = (controlMode !== 'manual_ws')`。
   - 此设计保证既有引擎逻辑无缝兼容：`selectWishersForRound`（`wishCommit.ts:23-24`）自动将外部 Agent 识别为独立许愿席位而非静态 `Chaos Bot`；`addPlayer`（`roomRoster.ts:163-174`）不会把外部 Agent 当作填充 Bot 挤出；`syncPveAllyBotsOnWorld`（`rosterQueries.ts:145-152`）与 `syncWorldToConfig`（`configSync.ts:151-159`）不会在 `autoFillBots: false` 时误删外部 Agent 英雄。
   - 在 `RoomRosterManager` 补充清晰分层的计数查询：`getConnectedCombatantHumanCount()`（在线真人参战者）、`getConnectedSpectatorCount()`（在线纯观战者）、`getConnectedAgentCount()`（在线外部 Agent 参战者 + DM）、`getActiveParticipantCount()`（非填充 Bot 的全部在线真人与活跃 Agent 席位总和），供 Phase 3 `lifecycleHelpers.ts` 精确保活；保留 `getConnectedHumanCount()` / `getHumanCount()` 既有签名并明确涵盖纯观战房主，避免断连误停机。
3. **纯观战房主（Pure Spectator Host）全链路安全与 `pve_dm` 越权阻断**：
   - `addSeat` 在 `hostPlayerId === null` 且仅当 `role === 'spectator'` 时可将首个纯观战席设为 `hostPlayerId`（`seat.isHost = true`）；**绝不**将 `pve_dm` 席位设为 `hostPlayerId`。
   - `isHostConnected()`（`roomRoster.ts:70-76`）同时检查 `findPlayer(world, hostPlayerId)` 与 `seatRegistry.get(hostPlayerId)`。
   - `migrateHost(previousHostId)`（`roomRoster.ts:291-302`）确定性降级序严格限定为：**最早加入的在线非 Bot 参战者 → 最早加入的在线 `spectator` 席位 → `null`**（**严禁降级到 `pve_dm`**，避免敌对地下城主继承房间主机权或 PvE 小队操作权），并同步刷新 `PlayerState.isHost` 与 `NonCombatantSeat.isHost`。
   - `isAuthorizedPveActor(playerId)`（`roomRoster.ts:90-112`）**首位强校验勇者身份门禁**：
     - 第一步先查 `const actor = findPlayer(this.bridge.world, playerId)`；若 `!actor || actor.isBot || !actor.connected || actor.team !== 'heroes'`，**直接返回 `false`**。由于 `spectator` 与 `pve_dm` 仅存于 `seatRegistry`（不在 `world.players`），无论 `hostPlayerId` 指向何人，**`pve_dm` 与 `spectator` 永不可能通过 `isAuthorizedPveActor` 执行勇者小队选路、遗物、商店或章节推进**；
     - 通过勇者门禁后：若 `this.hostPlayerId === null || this.hostPlayerId === playerId` 返回 `true`；否则仅在 PvE 幕间阶段（`WORLD_MAP` / `PVE_TOWN` / `PVE_CROSSROADS` / `STORY_BRIEFING` / `CHAPTER_COMPLETE` / `CAMPAIGN_DEFEAT` / `CAMPAIGN_VICTORY`），当 `currentHost = findPlayer(world, hostPlayerId)` 不存在（即 `hostPlayerId` 为纯观战房主）或 `!currentHost.connected`（房主断线宽限）时，委托给 `findLowestJoinOrderConnectedHuman(getRoomMembers(world))`（严格从 `world.players` 在线非 Bot 英雄中择优，含在线 Agent 勇者）。
   - `executeAbortMatch`（`matchLifecycle.ts:231-240`）仅比对 `ctx.roster.getHostPlayerId() !== playerId`，天然支持纯观战房主中止对局。
4. **0 真人参战开局就绪**：
   - PvP（`matchLifecycle.ts:108-124`）：仅检验 `getCombatants(world).length >= MIN_COMBATANTS`（`2`）。当房内有 `>= 2` 名外部 Agent 参战者（即使真人参战数为 `0`、房主为纯观战席或 `hostPlayerId` 为 Agent）时直接进入 `ROUND_INTRO`。
   - PvE（`matchLifecycle.ts:84-106`）：当至少存在 `1` 名参战勇者（真人或 Agent，无论是否已入座 `pve_dm`）时合法开局。
   - `resetRoomMembersForFreshMatch`（`configSync.ts:184-213`）及 `playAgain`（`matchLifecycle.ts:127-229`）保留常驻 `spectator` 与 `pve_dm` 席位不清空，仅重置参战者与游戏内瞬态状态。
5. **无状态 HTTP Agent 会话保活与瞬态 `/ws`（`ws-stream`）断开隔离**：
   - `tickDisconnectGrace`（`roomRoster.ts:304-308`）对标记 `graceExempt: true` 的外部 Agent 参战者或 `pve_dm` 席位不扣减 `disconnectGraceTicks`（其生命周期由 Phase 3 服务端 `AgentSession` 心跳/TTL 权威托管），避免只走 HTTP 长轮询未连 `/ws` 的 Agent 被引擎误移除。
   - **瞬态 `/ws` 断开不破坏活跃 HTTP 会话**：在 `MatchMachine.agent`（`packages/engine/src/state/agentControl.ts`）提供专用方法 `detachWsStream(playerId: string): boolean`（区别于真正断线的 `disconnectPlayer`）。当高频脚本的 `ml-arena ws-stream` 遇到 EOF 关闭 `/ws` 但该玩家仍持有活跃 HTTP `AgentSession` 时，Phase 3 断连钩子调用 `machine.agent.detachWsStream(playerId)` 而非 `machine.disconnectPlayer(playerId)`：
     - 仅清空 `/ws` 残留按键（`clearPlayerHeldInputs`）、清空 `agent.macroBurstQueue`、立即复位 `agent.manualOverrideUntilTick = -1` 与 `agent.idleInputTicks = 0`（立刻无缝交还 30Hz 战术托管）；
     - **严禁将 `player.connected` 置为 `false`**，也不触发 `onWishPlayerLeft` 或进入 `disconnectGraceTicks`，确保该 Agent 在随后的 `WISH_PHASE`（`wishCommit.ts:24` 校验 `p.connected`）与 PvE 幕间阶段（`rosterQueries.ts:67` 校验 `p.connected`）依然完全合法。
     - 仅当 HTTP `AgentSession` 自身过期或主动退出时，服务端才调用 `disconnectPlayer` / `removePlayer` / `removeSeat`。
6. **`SoloSessionHost` 零回归**：
   - `packages/engine/src/solo/soloSessionHost.ts`（`339L`）仅调用既有 `addPlayer({ id, name, reconnectToken, fighterId })`，默认 `isAgent: false`、`participantRole: 'combatant'`，本阶段无需修改 `soloSessionHost.ts`。

### 4. `@monkeys-law/engine` 双层 30Hz 战斗操控与 `styleTelemetry`

#### 4.1 `PlayerState` 扩展与生命周期复位

在新建 `packages/engine/src/sim/world/agentTypes.ts`（`~75L`）定义紧凑子结构，挂入 `PlayerState`（`packages/engine/src/sim/world/playerTypes.ts:304`，当前 `305L`）：

```ts
export interface PendingAgentManeuver {
  readonly maneuver: AgentManeuver;
  readonly targetSlot: string | null;
  readonly issuedAtTick: number;
  readonly expiresAtTick: number;
}

export interface AgentCombatControlState {
  controlMode: AgentControlMode;
  autopilot: boolean;
  graceExempt: boolean;
  slotLabel: string;
  directive: BotTacticalDirective;
  pendingManeuver: PendingAgentManeuver | null;
  manualOverrideUntilTick: number;
  idleInputTicks: number;
  macroBurstQueue: PlayerInput[];
}
```

- `PlayerState` 仅新增 `isAgent: boolean` 与 `agent?: AgentCombatControlState` 两个字段；
- `createPlayerState`（`packages/engine/src/sim/world/playerFactory.ts:59-239`，`248L`）初始化 `isAgent: options.isAgent ?? false`，仅在 `isAgent` 或显式传入 `agentControlMode` 时构造 `agent` 对象；
- `resetPlayerTransientCombatState`（`packages/engine/src/sim/world/playerReset.ts:80-175`，`175L`）在回合切换/重生时清空 `pendingManeuver = null`、`macroBurstQueue.length = 0`、`manualOverrideUntilTick = -1`、`idleInputTicks = 0`，但**保留 `directive` 战术偏好**避免每条命重生丢失 Agent 既定阵型。

#### 4.2 确定性双层操控执行顺序（每 30Hz tick）

在 `stepSimulationCore`（`packages/engine/src/sim/step.ts:265-272`，`328L`）中按如下严格顺序执行（全部基于 `world.matchTick` 与 `world.botRng`，绝不使用 `Date.now()`、`performance.now()` 或 `Math.random()`）：

1. **`sanitizeAllStoredInputs(world)`**（既有 `step.ts:269`）。
2. **`stepAgentMacroBursts(world)`**（新增模块 `packages/engine/src/sim/bots/macroBurst.ts`，`~95L`）：
   - 仅在 `LOBBY_WARMUP` / `ROUND_ACTIVE` 阶段对 `lifecycle === 'ALIVE'` 且 `agent.macroBurstQueue.length > 0` 的玩家执行；
   - 每 tick `shift()` 取出 1 帧，改写 `seq = p.lastAckSeq + 1` 后经 `ingestPlayerInputForPlayer(world, p, frame)` 注入，完整复用 `inputIngestion.ts:65-110` 的上升沿边沿检测与多帧 `actionBuffers`；
   - 同步刷新 `p.agent.idleInputTicks = 0`。
3. **`/ws` 实时 `INPUT` 接管逻辑（`packages/engine/src/sim/physics/inputIngestion.ts:139-145`，`176L`）**：
   - `ingestPlayerInput(world, playerId, raw)` 作为外部实时输入唯一入口（区别于 Bot/宏内部调用的 `ingestPlayerInputForPlayer`）：
     - 若 `player.agent?.controlMode === 'autopilot'`，直接返回 `false` 拒绝外部帧覆盖；
     - 成功接纳外部 `INPUT` 且 `player.agent` 存在时：设置 `player.agent.manualOverrideUntilTick = world.matchTick + MANUAL_OVERRIDE_BACKOFF_TICKS`（`+45` ticks = `1.5s`）、清空残留 `player.agent.macroBurstQueue.length = 0`；
     - 同步判定该帧是否为空闲输入（`Math.abs(moveX) < 0.08 && Math.abs(moveY) < 0.08 && !jump && !attack && !special && !shield && !downSkill && !ultimate && !throwItem`）：非空闲则 `idleInputTicks = 0`，否则由每 tick 计数器递增。
4. **`stepBots(world)` 双层仲裁与悬崖紧急救场（`packages/engine/src/sim/bots/controller.ts:150-179`，`179L`）**：
   - 将入口筛选从 `!p.isBot` 扩展为 `!(p.isBot || p.agent?.autopilot)`；
   - 当 `p.agent` 存在且 `world.matchTick <= p.agent.manualOverrideUntilTick` 时（处于 `/ws` 手动或 `MACRO_BURST` 接管窗口）：
     - 若本 tick 无新外部输入，则 `p.agent.idleInputTicks += 1`；
     - **场外坠落危急兜底**（仅 `controlMode === 'hybrid'` 且 `p.agent.macroBurstQueue.length === 0`）：若 `p.agent.idleInputTicks >= EMERGENCY_RECOVERY_IDLE_TICKS`（`6 ticks = 0.2s`）且 `tryLedgeRecovery` 或 `tryOffStageRecovery`（`packages/engine/src/sim/bots/survival.ts:32-132`）判定角色正处于挂边或场外坠落/近岩浆危急态，立即注入单帧紧急回场输入；否则完全尊重手动微操，直接 `continue`。
   - 当 `world.matchTick > p.agent.manualOverrideUntilTick` 时，由 `computeBotInput(world, p, world.botRng)` 按 `p.agent.directive` 与 `p.agent.pendingManeuver` 生成 30Hz 战术输入，完全复用既有 `decisionIntervalTicks` 节拍与 `HELD_BOT_INPUT` 逻辑。

#### 4.3 `BotTacticalDirective` 调制与 `PendingAgentManeuver` 执行

新建 `packages/engine/src/sim/bots/directiveModulator.ts`（`~220L`），接入 `controller.ts`、`helpers.ts`、`targeting.ts`、`offense.ts` 与 `tactics.ts`：

- **优先级链**：`trySurvivalDi` → `tryLedgeRecovery` → `trySmashChargeHold` → `tryOffStageRecovery`（生存底线不可被战术覆盖）→ **`tryExecuteAgentManeuver`**（一次性动作优先兑现，触发即消费；超过 `expiresAtTick` 自动丢弃）→ 常规避险/盾反/导航/进攻（受 `DirectiveHints` 调制）。
- **`focusTargetSlot` 解析**：在 `findNearestHostile`（`packages/engine/src/sim/bots/helpers.ts:183-207`，`224L`）新增可选 `focusTargetSlot` 参数：`'boss'` 匹配存活的 `role === 'boss' | 'miniboss'`；`'P1'..'P6'` 匹配 `other.agent?.slotLabel === focusTargetSlot` 或按 `roomMembers` 顺序位置索引定位对应存活敌对目标，找不到或不可达时回退默认最近敌对目标。
- **7 种 `TacticalStance` 确定性权重矩阵**：
  - `balanced`：`aggressionScale` 乘 `0.6 + 0.8 * directive.aggression`，`shieldChance` 乘 `1.2 - 0.5 * directive.aggression`；
  - `rushdown`：期望贴身距离 `min(preferredRangePx, 110)`、`aggressionScale * 1.35`、`comboFollowupChance * 1.25`、`smashFinishChance * 1.25`、`shieldChance * 0.65`；
  - `keepaway`：当 `nearestDist < preferredRangePx`（默认 `240..360`）且未逼近舞台边缘时主动后撤拉开身位（复现并泛化 `targeting.ts:214-223` 拉扯逻辑）、提升远程特技概率（`1.45x`）与盾防概率（`1.25x`）；
  - `edgeguard`：覆盖 `edgeguardChance = clamp(0.55 + 0.4 * directive.aggression, 0.55, 0.95)`，当对手处于场外（`targetOffStage`）时提高追击出边与空中悬崖下劈击飞（downward aerial spike，`offense.ts:130-145`）执行率；
  - `item_control`：`itemGreedRange * 1.6`、放宽 `targeting.ts:50` 的近敌抑制阈值（从 `nearestDist > 150` 降至 `> 85`）并优先争夺高稀有度武器/炸药桶；
  - `protect_ally`（PvE）：优先救援倒地队友（`downedAlly`），若无倒地队友但有高伤残血友军，则优先锁定距该友军最近的敌兵；
  - `objective_focus`（PvE）：提升腐蚀水晶、城门（`castle_gate`）与信标区（`beacon_holdout`）导航权重，无视非贴身（`nearestDist > 95`）杂兵干扰。
- **`reserveUltimate: true` 约束**：在 `packages/engine/src/sim/bots/offense.ts:28-35`（`221L`）检查 `if (bot.agent?.directive.reserveUltimate) skipAutoUltimate`，仅当收到 `pendingManeuver.maneuver === 'trigger_ultimate'` 时释放终极大招。
- **5 种 `PendingAgentManeuver` 动作语义**：
  - `trigger_ultimate`：`ultimateCharge >= ULTIMATE_CHARGE_MAX - 1e-6` 且未在硬直中时面向目标输出 `ultimate: true` 并消费；
  - `throw_held_item`：`heldItem !== null` 时面向目标输出 `throwItem: true` 并消费；
  - `heavy_smash_punish`：地面且目标在 `155px` 内时面向目标触发蓄力重击（`moveX = faceSign`, `attack: true`）并消费；
  - `disengage_to_center`：朝舞台主平台中心（`recoveryPlat.x` 或 `0`）全速脱离，若前方遇缺口或低台自动起跳，进入中心 `110px` 内或持续 `15 ticks` 后消费；
  - `revive_ally_now`：PvE 模式下锁定最近倒地队友移动至救援圈内（`REVIVE_RING_RADIUS = 96`），救援完成或无倒地队友时消费。

#### 4.4 `styleTelemetry` 确定性采集

- 扩展 `PlayerTelemetryStats`（`packages/engine/src/sim/world/worldTypes.ts:211-224`，`288L`）与 `getOrCreatePlayerTelemetry`（`packages/engine/src/sim/world/queries.ts:32-55`，`112L`），追加 4 个单调整数计数器：`aliveTicks`、`aerialTicks`、`offensiveActionTicks`、`itemPickups`。
- **采集埋点（零热路径分配、严守 `isTelemetryTrackedActor` 有界契约）**：
  - `packages/engine/src/sim/combat/koAndSuddenDeath.ts:50-61`（`291L`）：在既有 `ROUND_ACTIVE` + `ALIVE` + `isTelemetryTrackedActor(p)` 分支内同步累加 `aliveTicks += 1`、若 `!p.grounded` 则 `aerialTicks += 1`、若 `p.actionState` 为攻击/重击/特技/大招动作或 `p.dashTimer > 0` 则 `offensiveActionTicks += 1`；
  - `packages/engine/src/sim/combat/weaponGrants.ts:48-130`（`172L`）：在成功拾取道具/武器/消耗品且 `isTelemetryTrackedActor(player)` 时递增 `itemPickups += 1`；
  - `kos` 沿用 `stockLoss.ts:176` / `enemyDefeat.ts:163` 既有累加。
- 在 `packages/engine/src/sim/world/queries.ts` 新增纯函数 `computeCombatantStyleTelemetry(stats?: PlayerTelemetryStats): CombatantStyleTelemetry`，输出量化数值（`aerialRate`、`aggressionScore`、`itemPickups`、`kosDealt`），供 Phase 3 构建 `AgentObservation` 直接调用。

#### 4.5 预设喊话（`emitPresetCallout`）

- 在 `packages/engine/src/state/agentControl.ts` 实现 `executePresetCallout(world, roster, pendingSensoryEvents, actorId, presetId)`：校验调用者为合法参战者或 `pve_dm` 席位，从 `getCalloutPreset(presetId)` 查表取出官方双语文本与 `tone`，向 `pendingSensoryEvents` 推入标准 `SpeechBubbleSensoryEvent`（`k: 'speech_bubble'`, `speakerId: actorId`, `text: preset.en`, `textZh: preset.zhCN`, `tone: preset.tone`, `durationMs: 2800`），并施加确定性冷却（每名成员 `>= 60 ticks` = `2.0s` 冷却防刷屏）。

### 5. 350 行硬上限拆分计划（实测 `wc -l` 悬崖审计）

`.oxlintrc.json` 对所有非测试源码强制 `eslint/max-lines: 350`（含空行与注释）。对本阶段涉及的全部近阈值文件制定明确拆分预算：

| 现有文件 | 实测行数 | 距 350L 余量 | 本阶段拆分与控制方案 | 改后目标行数 |
| :--- | :---: | :---: | :--- | :---: |
| `packages/engine/src/state/roomRoster.ts` | `328L` | `22L` | 抽离非战斗席位管理、断线重连、`pve_dm` 唯一性校验与摘要构建到新建 `packages/engine/src/state/seatRegistry.ts`（`~155L`）；`roomRoster.ts` 仅保留协调委托与联合房主迁移。 | `<= 310L` |
| `packages/engine/src/state/matchMachine.ts` | `334L` | `16L` | 新增 Agent 引擎操作（`addSeat`、`detachWsStream`、`setTacticalDirective`、`issueAgentManeuver`、`enqueueMacroBurst`、`emitPresetCallout`、`getActiveParticipantCount`）统一收口到新建 `packages/engine/src/state/agentControl.ts`（`~180L`）；`MatchMachine` 仅暴露单一 `readonly agent: AgentMatchController` 门面属性（或委托至 `subsystems.agent`），避免平铺方法撑爆文件。 | `<= 342L` |
| `packages/engine/src/state/matchLifecycle.ts` | `329L` | `21L` | 开局就绪校验与 Agent 队列重置复用 `agentControl.ts` 辅助函数；`executeStartMatch` / `executePlayAgain` 仅做最小改动（`<= +6L`）。 | `<= 335L` |
| `packages/engine/src/state/matchSubsystems.ts` | `337L` | `13L` | 将 `buildMatchRoomStatePayload`（`166-201`）提取至新建 `packages/engine/src/state/roomStateBuilder.ts`（`~75L`），同时拼接 `spectators` 与 `dmSeat` 字段，并完成 `agentControl` 子系统接线。 | `<= 310L` |
| `packages/engine/src/state/types.ts` | `337L` | `13L` | 新建 `packages/engine/src/state/agentStateTypes.ts`（`~85L`）承载 `AddSeatOptions`、`AddSeatResult`、`NonCombatantSeat`、`AgentControlResult`；`types.ts` 仅增 `export * from './agentStateTypes.js'` 与 `AddPlayerOptions` 3 个可选字段。 | `<= 342L` |
| `packages/engine/src/sim/world/playerTypes.ts` | `305L` | `45L` | 新建 `packages/engine/src/sim/world/agentTypes.ts`（`~75L`）定义 `AgentCombatControlState` 与 `PendingAgentManeuver`；`playerTypes.ts` 仅增 2 字段与 1 条 `import type`。 | `<= 312L` |
| `packages/engine/src/sim/bots/targeting.ts` | `338L` | `12L` | 绝不在 `targeting.ts` 内堆叠姿态分支：战术权重计算与动作兑现全部放入新建 `packages/engine/src/sim/bots/directiveModulator.ts`（`~220L`）；若 `targeting.ts` 接入 `DirectiveHints` 接近 345 行，则将 `scanBotTargets`（`41-163`）拆至 `packages/engine/src/sim/bots/targetScanner.ts`（`~135L`）。 | `<= 240L` |
| `packages/engine/src/sim/step.ts` | `328L` | `22L` | 将 `MACRO_BURST` 出队执行放入新建 `packages/engine/src/sim/bots/macroBurst.ts`（`~95L`）；`step.ts` 仅增 1 条 import + 1 行 `stepAgentMacroBursts(world)` 调用。 | `<= 332L` |
| `packages/engine/src/solo/soloSessionHost.ts` | `339L` | `11L` | **零修改**，靠默认值保持 100% 离线向后兼容。 | `339L` |

## Task Todos

- [ ] **P1.1 创建 `@monkeys-law/shared` Agent 契约模块**：新建 `packages/shared/src/agent/{roles,directives,callouts,protocol}.ts` 与 `packages/shared/src/agent.ts`，在 `packages/shared/src/index.ts` 导出；确保零 Node/DOM 导入、单文件 `<= 350L`、`CalloutPresetId` 全量双语对等（`en` / `zh-CN`）且通过 `SafeEmojiSchema` 校验、`AgentObservationSchema` 严格零跨玩家自由文本。
- [ ] **P1.2 扩展消息契约、快速校验器与错误码双语锁步（零 `bin_v1` 变更）**：更新 `packages/shared/src/protocol/clientMessages.ts`（`JOIN_ROOM.participantRole` + `MACRO_BURST`）、`packages/shared/src/protocol/serverMessages.ts`（`RoomPlayerSummary` 可选字段、`RoomStatePayload.spectators` / `dmSeat`、`SERVER_ERROR_CODES`）、`packages/shared/src/protocol/fastValidators.ts`（`isFastValidMacroBurstMessage`）并同步锁步更新 `apps/web/src/i18n/serverText/errors.ts`（`DM_SEAT_TAKEN` 与 `INVALID_ROLE_FOR_MODE` 的 `en` / `zh-CN` 条目，确保 `i18n.test.ts:533-535` 全绿）；确认 `snapshotPlayers.ts` / `snapshotPlayerOptExt.ts` / `snapshotDeltaPlayers.ts` / `hotFrames.ts` / `fastPlayerValidator.ts` 零改动。
- [ ] **P1.3 实现 `@monkeys-law/engine` 非战斗席位、纯观战房主与权限门禁**：新建 `packages/engine/src/state/{seatRegistry,agentStateTypes,roomStateBuilder}.ts`，更新 `roomRoster.ts`、`rosterQueries.ts`、`matchSubsystems.ts`、`matchLifecycle.ts`、`types.ts`，落实 `spectator` / `pve_dm` 与 `world.players` 隔离、纯观战房主接管与严禁降级至 `pve_dm` 的迁移链、`isAuthorizedPveActor` 勇者门禁（`pve_dm`/`spectator` 永不通过，纯观战房主时委托在线英雄）、0 真人参战开局就绪、`graceExempt` 保护以及 `agent.detachWsStream(playerId)`（瞬态 `/ws` EOF 断开仅清输入/退避窗，不改 `player.connected` 也不跳过许愿槽）。
- [ ] **P1.4 实现双层 30Hz 操控底座与 `MACRO_BURST` 管线**：新建 `packages/engine/src/sim/world/agentTypes.ts` 与 `packages/engine/src/sim/bots/macroBurst.ts`，更新 `playerTypes.ts`、`playerFactory.ts`、`playerReset.ts`、`inputIngestion.ts`、`controller.ts` 与 `step.ts`，落地 `manualOverrideUntilTick = world.matchTick + 45` 退避窗、`MACRO_BURST` 逐帧出队与 `hybrid` 模式场外坠落危急自动回场兜底。
- [ ] **P1.5 实现 `BotTacticalDirective` 权重调制、5 类即时动作与 `styleTelemetry`**：新建 `packages/engine/src/sim/bots/directiveModulator.ts` 与 `packages/engine/src/state/agentControl.ts`（含 `detachWsStream` 及按需拆分 `targetScanner.ts`），接入 `helpers.ts`、`targeting.ts`、`offense.ts`、`tactics.ts`、`matchMachine.ts`；在 `worldTypes.ts`、`queries.ts`、`koAndSuddenDeath.ts`、`weaponGrants.ts` 实现 `styleTelemetry` 确定性统计与 `emitPresetCallout` 气泡冷却。
- [ ] **P1.6 补齐单测与确定性回归验证**：新建 `packages/shared/src/__tests__/agentContracts.test.ts`（Schema 边界、双语喊话、零自由文本拒绝、`isFastValidMacroBurstMessage` 与 Zod 对等性）与 `packages/engine/src/__tests__/agentRosterAndAutopilot.test.ts`（纯观战房主建房/迁移/中止、`pve_dm` 永不继承 `hostPlayerId` 且永不通过 `isAuthorizedPveActor`、纯观战房主时英雄通过 `isAuthorizedPveActor`、`detachWsStream` 后 `connected` 保持 `true` 且 `WISH_PHASE` 仍获许愿权、`spectator`/`pve_dm` 不进入 `world.players` 与 `promoteQueuedSpectators`、0 真人参战开局、同种子双跑 100% 确定性、`45-tick` `/ws` 退避窗与场外危急救场、`MACRO_BURST` 执行、7 种姿态/5 种动作与 `styleTelemetry` 统计）。

## Verification

完成本阶段所有任务项后，按顺序执行以下验证命令并确认全量通过（零 lint 告警、零 350 行超限、零类型错误、零回归）：

```bash
# 1. 目标包单元测试与锁步 i18n 错误码对等校验
pnpm --filter @monkeys-law/shared test
pnpm --filter @monkeys-law/engine test
pnpm --filter @monkeys-law/web test -- src/__tests__/i18n.test.ts

# 2. 全仓静态检查（含 .oxlintrc.json 的 eslint/max-lines: 350 硬门禁）、类型检查与测试
pnpm check

# 3. 验证单文件行数上限（确保所有修改/新建非测试文件 <= 350 行）
wc -l packages/shared/src/agent/*.ts \
  apps/web/src/i18n/serverText/errors.ts \
  packages/engine/src/state/{roomRoster,seatRegistry,matchMachine,matchLifecycle,matchSubsystems,roomStateBuilder,agentControl,types,agentStateTypes}.ts \
  packages/engine/src/sim/world/{playerTypes,agentTypes}.ts \
  packages/engine/src/sim/bots/{controller,directiveModulator,macroBurst,targeting}.ts \
  packages/engine/src/sim/step.ts

# 4. 构建确认无环 DAG 产物正常
pnpm build
```
