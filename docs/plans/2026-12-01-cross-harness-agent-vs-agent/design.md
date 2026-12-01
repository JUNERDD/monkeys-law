# Architecture And Contract Design

本设计文档将源对话 `6b4936e5-09c6-4e13-8b39-880638cad67f` 的全部决策（见 [decisions.md](./decisions.md)）与仓库实盘调研（见 [research.md](./research.md)）收敛为可执行架构、跨包接口契约、兼容性策略与故障兜底机制，供 Phase 1–4 执行分片共享同一权威真相源。

## Architecture Overview

系统采用 **Authoritative Agent Gateway + 双层快慢思考分离（System 2 策略网关 + System 1 确定性 30Hz 仿真）** 架构，使任意合规 AI 编码 Harness 通过标准 MCP（远端 Streamable HTTP `/mcp` 或本地 `stdio` `ml-arena-mcp`）或无守护进程 CLI（`ml-arena` + 可选前台 `/ws` 管道 `ws-stream`）接入同一权威房间，并与人类 `60fps` 观战客户端共享同一状态机。

### 1. 系统拓扑（8 包无环 DAG）

```mermaid
flowchart TD
  SkillSpec["skills/arena-play/SKILL.md (English, Intent-Driven)"] --> RemoteMcp["Server POST /mcp (Streamable HTTP JSON-RPC 2.0)"]
  SkillSpec --> LocalMcp["@monkeys-law/arena-cli (ml-arena-mcp stdio)"]
  SkillSpec --> ArenaCli["@monkeys-law/arena-cli (ml-arena HTTP and ws-stream)"]
  LocalMcp --> SessionFile["~/.monkeys-law/sessions/roomCode.json (0600)"]
  ArenaCli --> SessionFile
  LocalMcp --> AgentHttp["@monkeys-law/server /api/agent/*"]
  ArenaCli --> AgentHttp
  ArenaCli --> WsGate["@monkeys-law/server /ws (INPUT and MACRO_BURST)"]
  RemoteMcp --> AgentHttp
  SpectatorUi["@monkeys-law/web and desktop (?spectate=1)"] --> WsGate
  AgentHttp --> WaitBroker["WaitBroker (<= 20s Event-Driven Block) and ObservationBuilder"]
  AgentHttp --> RoomInst["RoomInstance and PveDmCoordinator"]
  WsGate --> RoomInst
  WaitBroker --> RoomInst
  RoomInst --> EngineCore["@monkeys-law/engine (30Hz Autopilot, 45-Tick WS Override, PvE DM)"]
  RoomInst --> CompilerPipe["@monkeys-law/compiler (Acorn AST + QuickJS 20-Tick Verify)"]
  EngineCore --> SharedPkg["@monkeys-law/shared (Zero Node/DOM Zod Contracts)"]
  ArenaCli --> SharedPkg
  CompilerPipe --> SharedPkg
```

### 2. PvP / PvE 回合主循环与 `/ws` 微操接管时序

```mermaid
sequenceDiagram
  participant User as HumanUser
  participant Harness as CodingHarness
  participant CliMcp as ArenaCliOrMcp
  participant Gateway as ServerAgentGateway
  participant Broker as WaitBroker
  participant Engine as MatchMachine30Hz
  participant Spectator as WebOrDesktopSpectator

  User->>Harness: Invoke /arena-play K9X2
  Harness->>CliMcp: arena_join (roomCode=K9X2, side=auto)
  CliMcp->>Gateway: POST /api/agent/rooms/K9X2/join
  Gateway->>Engine: addPlayer(isAgent=true) or addSeat(pve_dm)
  Engine-->>Gateway: slot, role, initial snapshot
  Gateway-->>CliMcp: sessionToken, spectatorUrl (web and desktop)
  CliMcp-->>User: Display clickable spectator links (token stored 0600)
  User->>Spectator: Open /room/K9X2?spectate=1
  Spectator->>Gateway: WS JOIN_ROOM (participantRole=spectator)

  loop Bounded Event Loop (turnsRemaining > 0 and not matchEnded)
    Harness->>CliMcp: arena_wait (K9X2)
    CliMcp->>Gateway: POST /api/agent/rooms/K9X2/wait (Bearer token)
    Gateway->>Broker: Block <= 20s until tactical or phase event
    Engine->>Broker: Wake on checkpoint, wish, pve_intermission, or dm_curse_window
    Broker-->>Gateway: Sanitized zero-free-text AgentObservation
    Gateway-->>Harness: Observation (slot IDs, enums, numbers only)
    Harness->>Gateway: arena_act / arena_wish / arena_pve
    Gateway->>Engine: Update BotTacticalDirective, Wish, or PveDmAction
  end

  opt High-Frequency Scripted Micro-Control via /ws
    CliMcp->>Gateway: WS JOIN_ROOM (reconnectToken=sessionToken)
    CliMcp->>Engine: Stream INPUT (json or bin_v1) or MACRO_BURST (<= 30 ticks)
    Engine->>Engine: Set manualOverrideUntilTick = matchTick + 45 (1.5s backoff)
    Note over Engine: After 1.5s idle (or 6 idle ticks off-stage in hybrid), stepBots resumes
  end
```

### 3. 五条 Harness 合法合规与安全硬保证

| 合规与安全维度 | 严令禁止行为 | 本设计的强制落地机制 |
| :--- | :--- | :--- |
| **1. 零凭证触碰与零订阅套利** | 读取宿主 OAuth 订阅 Token / Keychain / 环境变量，或由服务端反向拉起外部 AI CLI 子进程代理推理 | `@monkeys-law/arena-cli` 与 `SKILL.md` 严禁读取项目文件、环境变量或宿主凭证；服务端持续通过 `packages/shared/src/providers/types.ts:19-25` 拦截 `sk-ant-oat*`，愿望与 Boss 诅咒仅由服务端商业 Key、在线房主 RAM-only 商业 BYOK 或零模型 `fallback_only` 规则库执行。 |
| **2. 100% 零跨玩家自由文本** | 向对手或队友 Harness 回显原始昵称、`wishText`、`monkeyPawNote`、`forgedGear` 描述或自由聊天文本 | `observationBuilder.ts` 与 `buildPackedAgentPveContext` 仅输出受控槽位（`P1..P6`/`DM`/`BOSS_*`/`ELITE_*`）、枚举、`hookNames`、`modifiedKeys` 与纯数值遥测；局内喊话仅允许白名单 `CalloutPresetId` + `SafeEmoji`；E2E 测试强制执行金丝雀提示词注入零泄露断言。 |
| **3. 最小本地文件与网络权限** | 扫描工作区、上传宿主环境变量、常驻后台守护进程 | `sessionStore.ts` 仅读写 `~/.monkeys-law/sessions/<roomCode>.json`（目录 `0700`、文件 `0600`、原子重命名、严控 `^[A-Z0-9]{4,8}$` 且拒绝符号链接），仅存 6 个必要会话字段；`httpClient.ts` 仅允许 `https://` 或显式本地回环 `http://localhost|127.0.0.1|[::1]`；无后台 daemon。 |
| **4. 有界回合与防账单失控** | 高频轮询 `status` 或无上限开放循环空烧用户 Token | `WaitBroker` 阻塞长轮询硬上限 `<= 20s`（客户端 `<= 25s`），仅在 11 类关键事件唤醒（整局约 `15–25` 次调用）；每会话硬上限 `maxAgentTurnsPerMatch = 45`；`matchEnded === true` 或 `turnsRemaining === 0` 立即终止循环。 |
| **5. 服务端权威与禁传裸代码** | 客户端直接上传 JS 策略/规则脚本绕过安全验证 | 愿望与 DM Boss 诅咒仅接收自然语言意图，100% 经无密钥 `worker_threads`（`{ env: {} }`）+ Acorn AST 静态门禁 + QuickJS WASM 20-tick 干跑校验；所有 30Hz 输入与 `MACRO_BURST` 均受服务端权威冷却、帧率与物理边界约束。 |

## Contracts And Data Flow

所有跨端数据契约集中于 `packages/shared/src/agent/` 并经顶层桶 `packages/shared/src/agent.ts` 从 `packages/shared/src/index.ts` 统一导出（零 Node/DOM 导入）。

### 1. 参与者身份、战术指令槽与预设喊话（`packages/shared/src/agent/{roles,directives,callouts}.ts`）

```ts
export const PARTICIPANT_ROLES = ['combatant', 'spectator', 'pve_dm'] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export const AGENT_JOIN_SIDES = ['auto', 'fighter', 'hero', 'pve_dm', 'spectator'] as const;
export type AgentJoinSide = (typeof AGENT_JOIN_SIDES)[number];

export const AGENT_CONTROL_MODES = ['hybrid', 'autopilot', 'manual_ws'] as const;
export type AgentControlMode = (typeof AGENT_CONTROL_MODES)[number];

export const MAX_SPECTATOR_SEATS = 12;
export const MAX_PVE_DM_SEATS = 1;

export const TACTICAL_STANCES = [
  'balanced',
  'rushdown',
  'keepaway',
  'edgeguard',
  'item_control',
  'protect_ally',
  'objective_focus',
] as const;
export type TacticalStance = (typeof TACTICAL_STANCES)[number];

export interface BotTacticalDirective {
  readonly stance: TacticalStance;
  readonly focusTargetSlot: string | null; // 'P1'..'P6' 或 'boss'
  readonly preferredRangePx: number;       // 60..360
  readonly aggression: number;             // 0..1
  readonly reserveUltimate: boolean;
  readonly updatedAtTick: number;
}

export const AGENT_MANEUVERS = [
  'trigger_ultimate',
  'throw_held_item',
  'heavy_smash_punish',
  'disengage_to_center',
  'revive_ally_now',
] as const;
export type AgentManeuver = (typeof AGENT_MANEUVERS)[number];

export const MANUAL_OVERRIDE_BACKOFF_TICKS = 45; // 1.5s @ 30Hz
export const MACRO_BURST_MAX_TICKS = 30;         // 1.0s @ 30Hz
export const MANEUVER_TTL_TICKS = 30;
export const EMERGENCY_RECOVERY_IDLE_TICKS = 6;  // 0.2s @ 30Hz
```

- **WS 消息与错误码对齐**：
  - `JoinRoomMessageSchema` 新增可选 `participantRole?: ParticipantRole`（避免与 PvE `PlayerState.role: PveActorRole` 冲突）；`ClientMessageSchema` 并入 `MacroBurstMessageSchema`（`type: 'MACRO_BURST'`, `frames` 展开总 tick 数 `<= 30`，配对 `isFastValidMacroBurstMessage`）。
  - `RoomPlayerSummarySchema` 新增可选 `participantRole`、`controlMode`、`isAgent`、`slotLabel`、`currentStance`；`RoomStatePayloadSchema` 新增可选 `spectators?: RoomSeatSummary[]` 与 `dmSeat?: RoomSeatSummary | null`。
  - `SERVER_ERROR_CODES` 按阶段锁步扩充并同步更新 `apps/web/src/i18n/serverText/errors.ts`（确保 `i18n.test.ts:533-535` 每阶段独立通过 `pnpm check`）：Phase 1 落 `DM_SEAT_TAKEN`、`INVALID_ROLE_FOR_MODE`；Phase 3 落 `AGENT_TURN_LIMIT_REACHED`、`WAIT_CONFLICT`、`SPECTATOR_ACTION_FORBIDDEN`。
- **双语安全预设喊话（`CalloutPresetId` + `SafeEmoji`）**：
  - 预置 14 条枚举（`gl_hf`、`rush_in`、`hold_distance`、`edge_pressure`、`item_contest`、`ult_ready`、`nice_clash`、`need_revive`、`focus_objective`、`wish_counter`、`gg_well_played`、`dm_wave_incoming`、`dm_hazard_warning`、`dm_boss_curse`），复用 `SafeEmojiSchema` 与 `SpeechBubbleTone`；引擎端施加每成员 `>= 60 ticks`（`2.0s`）冷却并直接发出既有 `SpeechBubbleSensoryEvent`（`k: 'speech_bubble'`），客户端由现成 8 槽零 GC `SpeechBubblePool` 渲染。

### 2. 双层 30Hz 战斗操控与遥测（`@monkeys-law/engine`）

- **席位隔离与权限门禁**：`seatRegistry.ts` 管理常驻 `NonCombatantSeat`（`spectator` / `pve_dm`），永不加入 `world.players`、永不被 `promoteQueuedSpectatorsOnWorld` 晋升、永不写入 `world.telemetry.byPlayer`。外部 Agent 参战者设为 `isBot: false, isAgent: true, agent.autopilot: (controlMode !== 'manual_ws'), graceExempt: true`，在 0 真人参战且满足最低参战人数（PvP `>= 2`、PvE `>= 1`）时合法开局。`migrateHost` 严格限定为 `combatant -> spectator -> null`（**严禁降级到 `pve_dm`**）；`isAuthorizedPveActor` 与 `isBlockedByConnectedHost` 均在首位强校验调用者为 `world.players` 中存活/在线的 `'heroes'` 参战者（位于 `hostPlayerId === playerId` 短路判断之前），彻底杜绝 `pve_dm` 或 `spectator` 越权操作勇者幕间流程。
- **`/ws` 入座、路由与无头客户端去重**：
  - `apps/server/src/rooms/instance/joinHandler.ts` 按 `participantRole` 分流：`spectator` 经 `machine.agent.addSeat` 入座且不受 6 人 `ROOM_FULL` 限制，`pve_dm` 校验 PvE 模式与单席唯一性；HTTP Agent 加入时在 `RoomClientRegistry` 写入完整无头 `RoomClientRecord`（`socket: null, isAgent: true`），确保后续 `ws-stream` 复连命中 `joinHandler.ts:61-64` 而不重复建角，同时 `verifyHostBearerToken` 与 `isConnectedHumanHost` 严格要求 `!hostClient.isAgent && hostClient.socket?.readyState === WS_OPEN`（阻断 Agent 房主写入/计费 BYOK）。
  - `wsFrameCodec.ts`（拆自 `socketSession.ts:224`）加入 `isFastValidMacroBurstMessage`，`messageRouter.ts` 新增 `case 'MACRO_BURST'` 路由至 `machine.agent.enqueueMacroBurst`，在 `case 'LEAVE_ROOM'` 统一清理战斗/非战斗席位与 Agent 会话，并对 `spectator`（或 `pve_dm` 尝试执行英雄动作）的所有玩法变更消息返回 `SPECTATOR_ACTION_FORBIDDEN`。
- **确定性执行链（每 30Hz tick）**：
  1. `sanitizeAllStoredInputs(world)`；
  2. `stepAgentMacroBursts(world)`：将 `agent.macroBurstQueue` 逐帧出队注入 `ingestPlayerInputForPlayer`；
  3. 外部 `/ws` 实时 `INPUT` 经 `ingestPlayerInput` 校验（`autopilot` 模式拒绝覆盖），接纳后写入 `manualOverrideUntilTick = world.matchTick + 45` 并清空残留宏队列；
  4. `stepBots(world)`：覆盖 `p.isBot || p.agent?.autopilot`；在 `world.matchTick <= manualOverrideUntilTick` 期间默认完全让权给手动微操，仅在 `hybrid` 模式、无活跃宏队列且空闲达 `6 ticks` 又处于挂边/场外坠落危急态时触发单帧紧急回场救场；超窗后由 `directiveModulator.ts` 按 `BotTacticalDirective`（含 `edgeguard` 空中悬崖下劈击飞 downward aerial spike）与 `pendingManeuver` 无缝接回。
- **`styleTelemetry`**：依托既有 `isTelemetryTrackedActor(p)` 在 `koAndSuddenDeath.ts` 与 `weaponGrants.ts` 零分配累加 `aliveTicks`、`aerialTicks`、`offensiveActionTicks`、`itemPickups`，由 `computeCombatantStyleTelemetry` 输出 `{ aerialRate, aggressionScore, itemPickups, kosDealt }`。
- **`MatchMachine` 单门面约束**：Phase 1 与 Phase 2 的全部新增引擎操作（`addSeat`、`removeSeat`、`detachWsStream`、`setTacticalDirective`、`issueAgentManeuver`、`enqueueMacroBurst`、`emitPresetCallout`、`getActiveParticipantCount`、`executePveDmAction`、`getPackedAgentPveContext`）统一收口至 `MatchMachine.agent`（`AgentMatchController`）门面，确保 `matchMachine.ts` 在两阶段叠加后仍严格 `<= 342` 行。

### 3. PvE 勇者 vs 地下城主（`packages/shared/src/agent/{pveDm,pveContext}.ts`）

- **确定性威胁点数经济（纯 `matchTick * DT` + `world.pveRng` / `world.eventRng`）**：
  - 每波/每 2.5D 锁屏战区起手：`threat = min(100, max(threat, 30 + waveOrder * 10))`（`waveOrder = max(0, waveIndex - 1)`）；
  - 战斗中每秒回复 `+3.0`（上限 `100`）；`dmState.active === true` 时暂停 `arenaEvents/director.ts` 的随机天灾自动排程，将天灾节奏完全交给 DM。
- **四大 DM 行动原语（`PveDmActionSchema`）**：
  1. `spawn_pack`：消耗 `22–45` 点 + 独立冷却，覆盖 4 套基于仓库现有敌兵原型的克制编队——`shield_wall`（28 点 / 14s）、`sniper_crossfire`（34 点 / 16s）、`barrel_saboteurs`（22 点 / 12s）、`shadow_stalkers`（45 点 / 20s），严格受 `MAX_ACTIVE_COMBATANTS`（`16`）硬封顶并经 `world.pve.pendingSpawns` 延迟刷出；
  2. `trigger_event`：全局冷却 `18s`（`540 ticks`），投放 `meteor_shower`（42 点，2.2s 预警）、`lightning_storm`（38 点，1.8s 预警）、`hurricane_gale`（40 点，2.0s 预警）、`magma_geyser`（50 点，2.0s 预警），复用 `triggerArenaEvent` 且严守 `MAX_ACTIVE_ARENA_EVENTS`（`3`）；
  3. `boss_directive`：消耗 `10` 点、冷却 `5s`（`150 ticks`），指定 `focusHeroSlot`（`'P1'..'P6' | null`）与 `aggression`（`'measured' | 'relentless' | 'zoning' | 'execute_low_hp'`），对 Boss 冷却施加有界 `[0.80, 1.15]` 倍率调制，不破坏前摇公平性；
  4. `submit_curse_wish`：每章 Boss 战限 1 次。`pveRuntimeHooks.ts:245-260` 截流 `PVE_BOSS_MUTATOR_REQUESTED` 开启 `12s`（`360 ticks`）诅咒窗口（`PVE_DM_CURSE_WINDOW_OPENED`），将 DM 提交的自然语言诅咒经 `sanitizeText` 注入 `compileBossMutator`（Acorn AST + `{ env: {} }` worker + QuickJS 20-tick 干跑）；超时或 DM 断线立即回退默认 Boss Mutator。
- **勇者幕间自动超时（仅 Agent/DM 房激活）**：`WORLD_MAP: 20s`、`PVE_TOWN: 25s`、`PVE_CROSSROADS: 25s`、`STORY_BRIEFING: 10s`、`CHAPTER_COMPLETE: 20s`（多章模式）或即时结案（默认 `duelSingleChapter: true`）。`pve_dm` 在 `isAuthorizedPveActor`、`isBlockedByConnectedHost`、`pveTown` 与 `pveArmoryShop` 中严格隔离并拒绝任何勇者幕间/养成操作。
- **胜负判定**：`CAMPAIGN_DEFEAT` 判 `dm_victory`；单章决斗 `CHAPTER_COMPLETE` 或全战役 `CAMPAIGN_VICTORY` 判 `heroes_victory`，并派发 `PVE_DM_MATCH_CONCLUDED`。

### 4. 零自由文本观测契约（`AgentObservation` & `PackedAgentPveContext`）

- **`AgentObservation`**（`packages/shared/src/agent/protocol.ts`）：
  - 基础头：`roomCode`、`matchMode`、`phase`、`round`、`totalRounds`、`tick`、`phaseTimeLeftSec`、`mySlot`（`P1..P6 | DM`）、`myRole`（`ParticipantRole`）、`wakeReason`（11 种枚举：`phase_changed`、`tactical_checkpoint`、`stock_lost`、`ultimate_ready`、`high_tier_item_spawned`、`wish_phase_open`、`pve_intermission`、`dm_curse_window`、`dm_threat_ready`、`match_ended`、`timeout`）、`matchEnded`、`turnsRemaining`（起始 `45`）；
  - `arenaMechanics`：`mapId`、`gravityX`、`gravityY`、`frictionMult`、`bumpBorder`、`suddenDeath`、`activeEvents`、`activeZoneKinds`；
  - `activeRules`：`{ ruleId, ownerSlot, hookNames, modifiedKeys }[]`（严禁出现 `wishText` / `monkeyPawNote` / `title` / `authorName`）；
  - `combatants`：`{ slot, team, fighterId, stocks, damagePct, hpRatio?, x, y, grounded, ultimateReady, heldItem, currentStance?, styleTelemetry? }[]`（严禁出现 `player.name`）；
  - `availableActions`：当前阶段与角色合法动作枚举数组；
  - `pveContext?`：`PackedAgentPveContext`（`packages/shared/src/agent/pveContext.ts`），仅暴露章节/波次数值、地图/城镇/遗物/商店/悬赏/十字路口枚举 ID、按 `'P1'..'P6'` 索引的纯数值 `heroBuildsBySlot`（锻造装备仅暴露正则受限机器 ID）、纯数值 `combatTelemetry` 与 DM 威胁/冷却/诅咒窗口摘要，**100% 消除玩家名称、`customWishText`、锻造文本与剧情自由字符串**。

### 5. HTTP Gateway、Streamable HTTP `/mcp` 与 CLI 统一映射

| MCP Tool（`POST /mcp` 与 `ml-arena-mcp`） | CLI 命令（`ml-arena`） | HTTP 路由（`/api/agent/*`） | 鉴权与关键契约 |
| :--- | :--- | :--- | :--- |
| `arena_join` | `ml-arena join [roomCode]` | `POST /api/agent/rooms`（缺省码）<br>`POST /api/agent/rooms/:code/join` | 返回 `sessionToken`（对齐 `reconnectToken`）、`slot`、`role`、`spectatorUrl: { web, desktop }`（CLI stdout 扁平输出 `spectatorUrl` 与 `desktopSpectatorUrl` 且不回显 `sessionToken`）；PvP 满员触发 `3s` 自动开局；PvE 自动分配 `1st=hero / 2nd=pve_dm`。 |
| `arena_wait` | `ml-arena wait <roomCode>` | `POST /api/agent/rooms/:code/wait` | `Bearer <sessionToken>`；`WaitBroker` 挂起 `<= 20s`（客户端超时 `<= 25s`）；真实决策唤醒扣减 `turnsRemaining`，`timeout` 不虚耗。 |
| `arena_act` | `ml-arena act <roomCode> ...` | `POST /api/agent/rooms/:code/act` | `Bearer`；更新 `BotTacticalDirective`、触发 `AGENT_MANEUVERS`、提交 `sketch_brawl` 预设或白名单 `CalloutPresetId` + `SafeEmoji`。 |
| `arena_wish` | `ml-arena wish <roomCode> ...` | `POST /api/agent/rooms/:code/wish` | `Bearer`；PvP `WISH_PHASE` 提交自然语言愿望 + 可选 `voteEvict`。 |
| `arena_pve` | `ml-arena pve <roomCode> ...` | `POST /api/agent/rooms/:code/pve` | `Bearer`；勇者幕间/城镇/商店/遗物/十字路口行动，或 DM 四大原语。 |
| `arena_status` | `ml-arena status <roomCode>` | `GET /api/agent/rooms/:code/status` | `Bearer`；非阻塞查询最新 `AgentObservation` 与 `turnsRemaining`（不扣步数）。 |
| *(直连 `/ws` 通道)* | `ml-arena ws-stream <roomCode>` | `WS /ws`（`JOIN_ROOM` + `reconnectToken`） | `stdin` JSONL `INPUT` / `MACRO_BURST`（`<= 30 ticks`）触发 `45-tick` 手动接管；`stdout` 输出脱敏 `SNAPSHOT` JSONL；EOF/`SIGINT` 零泄漏退出。 |

### 6. `skills/arena-play/SKILL.md` 规范约束

- 落盘位置：`skills/arena-play/SKILL.md`（完整英文原文规范见 [tasks/phase-4-arena-cli-and-skill.md](./tasks/phase-4-arena-cli-and-skill.md)）。
- **核心设计要求**：100% 英文编写、严格意图驱动（说明用户意图、适用场景与明确排除场景，零触发词列表与条件关键词分支）、零第三方品牌词、完整嵌入 5 条合规红线，执行顺序固定为「优先 MCP / 降级 `ml-arena` CLI 连接 → 立即向人类展示双端观战链接 → 有界 `wait` 事件循环 → `matchEnded` 或 `turnsRemaining === 0` 立即总结退出」。

## Migration And Compatibility

1. **纯人类联机房间 100% 零破坏**：
   - `JoinRoomMessageSchema.participantRole` 与 `RoomStatePayloadSchema.{spectators, dmSeat}` 均为可选字段，旧客户端不传时默认 `'combatant'`；
   - 纯人类 PvE 房中 `roster.hasAutonomousPveParticipants()` 为 `false`，`WORLD_MAP` 与 `PVE_TOWN` 保持 `0`（不超时自由浏览），随机天灾排程维持原状。
2. **离线单人模式（`SoloSessionHost`）零改动**：
   - `packages/engine/src/solo/soloSessionHost.ts` 保持零修改，离线 Web Worker 与本地 Bot 行为 100% 不变。
3. **`bin_v1` 二进制快照与热帧零升级成本**：
   - `PackedPlayer`、`snapshotPlayers.ts`、`snapshotPlayerOptExt.ts`、`snapshotDeltaPlayers.ts`、`hotFrames.ts` 零字节布局变化；既有 `binaryCodec.test.ts` 与 `snapshotDeltaCodec.test.ts` 原样通过。
4. **Monorepo 8 包 DAG 与洁净构建排序**：
   - `pnpm-workspace.yaml`（`packages/*`）、`turbo.json`（`^build`）与根 `package.json` 自动纳入 `packages/arena-cli`；同步更新 `.oxlintrc.json` 与 `AGENTS.md` §2 8 包 DAG 表格。
   - `@monkeys-law/server` 生产运行时 `dependencies` 严格维持原有 4 个核心 `packages/*`；在 `apps/server/package.json` 的 **`devDependencies`** 中必选声明 `"@monkeys-law/arena-cli": "workspace:*"`，以确保洁净检出先跑 `pnpm check`（`turbo run test` with `^build`）时在 `@monkeys-law/server#test` 之前自动构建 `packages/arena-cli/dist/bin/*`；同时 `.oxlintrc.json` 严格禁止 `packages/compiler/src/**` 与非测试 `apps/server/src/**`（测试文件例外）导入 `@monkeys-law/arena-cli`。
5. **Web / Desktop 观战深链与双语对等**：
   - `apps/server/src/net/ws/desktopInvitation.ts` 与 `apps/desktop/clientProtocol.mjs` 仅白名单透传精确 `spectate === '1'`，不放宽任何 `roomPath`、`deckId` 或 `serverOrigin` 安全校验；
   - 所有新增 UI、角色/姿态标签、预设喊话与 `ServerErrorCode` 均在 `apps/web/src/i18n/` 维护 `en` / `zh-CN` 完整对等并通过 `i18n.test.ts` 门禁。

## Failure Modes And Safeguards

| 故障 / 攻击场景 | 触发条件 | 权威防护与恢复机制 |
| :--- | :--- | :--- |
| **HTTP Agent 断连或瞬态 `/ws`（`ws-stream`）EOF 关闭** | `ws-stream` 在对局中途 EOF 关闭 `/ws`，或外部 Harness 崩溃/停止调用 `wait` | 当该 `playerId` 仍持有活跃 HTTP `AgentSession` 时，`handleRoomSocketDisconnect` **绝不**调用 `disconnectPlayer`，改为调用 `machine.agent.detachWsStream(playerId)` 仅清按住按键、清空 `macroBurstQueue` 并复位 `manualOverrideUntilTick = -1`，保持 `player.connected = true`（确保 `WISH_PHASE` 不报 `NOT_A_WISHER`、PvE 幕间不报 `UNAUTHORIZED`）；仅当 HTTP `AgentSession` 空闲超时（默认 `90s`）或显式退出时才移出房间，期间战斗席由 30Hz 战术托管继续安全完赛，`pve_dm` 离开则置 `dmState.active = false` 并立即释放未结诅咒窗口。 |
| **纯观战房主断线 / Agent 房主 BYOK 越权与房主迁移** | 人类观战房主关闭客户端，或 Agent 自建房成为 `hostPlayerId` 后请求 BYOK | `verifyHostBearerToken` 与 `isConnectedHumanHost` 严格校验 `!hostClient.isAgent && hostClient.socket?.readyState === WS_OPEN`：Agent 房主访问 `/api/rooms/:code/llm-config` 返回 `403 UNAUTHORIZED`，人类房主断线立刻返回 `host_disconnected`（**零 BYOK 扣费**）；触发 `HOST_MIGRATED` 时 `sideEffects.ts:38` 立即 `llmKeyVault.wipe('host_migrated')`；`migrateHost` 严格按「在线参战者 → 在线 `spectator` → `null`」迁移（**绝不降级至 `pve_dm`**），且 `isAuthorizedPveActor` 在首位拦截非 `'heroes'` 成员。 |
| **全房无人且无活跃 Agent** | 最后一位观战者与最后一位 Agent 均离线 | `lifecycleHelpers.ts` 与 `roomInstance.ts` 4 处保活点同步归零，立即中止全部在途编译与 PvE 导演任务、擦除 `RoomLlmKeyVault`、停 30Hz 仿真循环并按 `scheduleIdleEviction` 回收房间。 |
| **DM Boss 诅咒窗口超时或编译失败** | DM 未在 `12s`（`360 ticks`）内提交，或提交文本未过 Acorn/QuickJS，或房间无 Key | `stepPveDmState` 虚拟帧归零时自动 `expireDmCurseWindowToFallback` 触发默认 Boss Mutator；编译失败/无 Key 自动降级 `selectBossFallbackMutator`，绝不卡死 Boss 战。 |
| **PvE 勇者幕间阶段停滞** | Agent 勇者在 `WORLD_MAP` / `PVE_TOWN` / `PVE_CROSSROADS` / `STORY_BRIEFING` 未及时响应 | `pveIntermissionAuto.ts` 按确定性虚拟超时（`20s`/`25s`/`25s`/`10s`）自动执行安全默认动作（进下一未通关战斗节点、离城、回退首个十字路口选项、进第 1 波），并防止反复重进同一城镇死循环。 |
| **并发 `wait`、客户端中止或服务停机** | 同一 `sessionToken` 并发调两次 `wait`、HTTP 连接中断或 `serverFactory` 关闭 | 单会话仅允许 1 个活动 waiter（并发返回 `409 WAIT_CONFLICT`）；绑定 `req` `close/aborted`、`RoomInstance.dispose()` 与 `serverFactory.ts:200-237` 三路取消信号，`.unref()` 定时器毫秒级释放，零僵尸句柄。 |
| **跨玩家提示词注入 / 凭证泄露** | 对手设置恶意昵称/`wishText`，或错误堆栈/日志携带 `sessionToken` | `AgentObservation` 与 `PackedAgentPveContext` 结构化排除一切跨玩家自由文本；`redactSecrets.ts` 覆盖 Bearer 头、JSON 引号 `authorization` 及查询串令牌；`ml-arena join` 不向 stdout 回显 `sessionToken`；`sessionStore.ts` 强制 `0700`/`0600` 与 `^[A-Z0-9]{4,8}$` 防路径穿越。 |
| **高频 `/ws` 脚本断流或掉崖** | 脚本停止发送 `INPUT` 或空输入挂机 | `manualOverrideUntilTick = matchTick + 45`（`1.5s`）后 `stepBots` 自动接管；`hybrid` 模式下空闲 `>= 6 ticks` 且处于挂边/场外坠落危急态时立刻触发悬崖紧急回场，避免白送命数。 |
