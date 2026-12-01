# Phase 2: PvE Hero vs Dungeon Master Asymmetrical Mode & Intermission Auto-Flow

Shard: phase-2-pve-hero-vs-dm

## Objective And Scope

本阶段基于源会话 `6b4936e5` 中已确认的 **Q1 决策（PvE 勇者 Harness vs 地下城主 `pve_dm` Harness 非对称对抗）**，在 [phase-1-engine-roster-autopilot.md](./phase-1-engine-roster-autopilot.md) 落地常驻观战席与双层 30Hz 战术托管的基础上，完整补齐 PvE 非对称对抗与幕间全自动推进底座。相关全局架构边界与跨阶段协议契约见 [design.md](../design.md) 与 [decisions.md](../decisions.md)。

核心交付目标包含六个方面：

1. **`pve_dm` 非对称席位契约与共享目录**：在 `@monkeys-law/shared` 中定义 `pve_dm` 席位规则（每个 PvE 房间最多 `1` 席，不生成 `world.players` 英雄物理实体，直接绑定 `world.pve.dmState`）、4 类克制精英编队目录、4 类可投放天灾事件、首领指挥参数及全链路 Zod Schema。
2. **纯确定性威胁点数经济（`world.pve.dmState`）**：严守 `AGENTS.md` 确定性红线，所有威胁值初始化、自然回复、冷却倒计时与诅咒窗口计时均仅依赖单调虚拟时间 `matchTick * DT`（`30Hz`）与确定性种子 PRNG（`world.pveRng` / `world.eventRng`），绝不出现 `Date.now()`、`performance.now()` 或 `Math.random()`。
3. **DM 四大权威行动原语与安全上限**：实现 `spawn_pack`、`trigger_event`、`boss_directive` 与 `submit_curse_wish`（每章 Boss 战 `1` 次、`12s` 确定性诅咒窗口 + 超时/断线自动回退默认 Boss Mutator），严格受 `MAX_ACTIVE_COMBATANTS`（`16`）、`MAX_ACTIVE_ARENA_EVENTS`（`3`）、预警时长（`1.8–2.2s`）以及 Acorn AST + QuickJS 20-tick 干跑验证管线约束。
4. **勇者幕间自主推进与防卡死超时兜底**：打通 `WORLD_MAP`、`PVE_TOWN`、`PVE_CROSSROADS`、`STORY_BRIEFING`、`CHAPTER_COMPLETE`（含 `PICK_RELIC`、`ALLOCATE_STAT_POINT`、城镇料理/悬赏/奇物/商店与装备穿戴）的权限矩阵与 Agent 房间超时自动推进机制，确保纯 AI 或人机混合 PvE 对局永不软锁。
5. **非对称胜负结算与零自由文本 `PackedAgentPveContext`**：明确单章决斗（默认）与多章战役的胜负判定条件，并定义供 Phase 3 `AgentObservation.pveContext` 消费的零跨玩家自由文本观测结构（严格杜绝间接提示词注入）。
6. **350 行硬上限拆分方案**：针对当前已触顶或临界的 PvE 源码文件（`pveDirector.ts` 350L、`spawner.ts` 347L、`pveDirectorCoordinator.ts` 337L、`pveMessageHandlers.ts` 331L、`pve.ts` 308L 等）落实前置拆分计划，确保新增代码全量通过 `oxlint` 350 行限制。

### 明确不在本阶段范围内

- HTTP `/api/agent/*` 路由、`WaitBroker` 长轮询实现、`POST /mcp` 与 Web 观战 HUD 渲染（归属 [phase-3-server-gateway-spectator-ui.md](./phase-3-server-gateway-spectator-ui.md)，本阶段仅输出引擎/服务端协调器事件与方法契约）。
- `@monkeys-law/arena-cli` 与 `skills/arena-play/SKILL.md`（归属 [phase-4-arena-cli-and-skill.md](./phase-4-arena-cli-and-skill.md)）。
- 改变纯人类 PvE 合作模式下的大地图与庇护城镇无限制自由浏览体验（超时自动推进仅在存在 Agent 勇者或显式开启 PvE 对抗/自动推进策略时激活）。

---

## Target Files And Contracts

### 1. 现状代码锚点与 350 行文件压力盘点（实测 `wc -l`）

仓库 `.oxlintrc.json` 对所有非测试源码强制执行 `eslint/max-lines: 350`（含空行与注释）且禁止滥用 `eslint-disable`。以下为本阶段关联文件的精确行号与实测行数：

| 文件路径 | 实测行数 | 关键锚点与现状约束 | 本阶段处理策略 |
| :--- | :---: | :--- | :--- |
| `packages/engine/src/state/pveDirector.ts` | **350L** | 已达硬上限；`PveDirector`（`L96-L350`）、`onRoundActiveStart`（`L171-L180`）、`handleRoundActiveTick`（`L341-L343`）、`handleChapterCompleteTimeout`（`L347-L349`） | **必须先拆**：将 DM 编排与幕间超时推进分别抽至 `pveDmDirector.ts` 与 `pveIntermissionAuto.ts`，并精简委托包装使 `pveDirector.ts` 降至 `<= 295L` |
| `packages/engine/src/sim/pve/spawner.ts` | **347L** | 仅剩 3 行余量；`spawnPveActor`（`L63-L201`，`L65` 强制 `MAX_ACTIVE_COMBATANTS` 上限）、`drainPendingWaveSpawns`（`L203-L216`）、水晶/信标生成（`L218-L347`） | **必须先拆**：将 `L218-L347` 抽至 `packages/engine/src/sim/pve/objectiveSpawner.ts`，`spawner.ts` 降至 `<= 230L`；DM 执行器独立落盘至 `dmExecutor.ts` |
| `apps/server/src/rooms/instance/pveDirectorCoordinator.ts` | **337L** | 距上限 13 行；`startBossMutatorCompile`（`L288-L302`）、中止信号桶（`L47-L48`）、`dispose`（`L101-L106`） | 新增 `pveDmCoordinator.ts` 承接 DM 诅咒窗口编排，本文件仅做最小委托（净增 `<= 8L`） |
| `packages/engine/src/sim/pve/bossLifecycle.ts` | **337L** | `requestBossMutator`（`L89-L100`）、`checkBossPhaseTransitions`（`L108-L220`，在 `L140`/`L175`/`L213` 触发 Boss Mutator） | 不在此文件堆叠 DM 逻辑；保持 `PVE_BOSS_MUTATOR_REQUESTED` 上报，由 `pveRuntimeHooks.ts` 与 `pveDmDirector.ts` 分流 |
| `packages/engine/src/sim/pve/campaignState.ts` | **333L** | `getActiveHeroPlayers`（`L71-L73`）、`createPveRuntimeState`（`L115-L200+`） | 仅在 `createPveRuntimeState` 中新增 `dmState: null`（1 行），详细初始化放在 `sim/pve/dmState.ts` |
| `apps/server/src/rooms/instance/pveMessageHandlers.ts` | **331L** | `isBlockedByConnectedHost`（`L42-L49`）、`handlePveActionResult`（`L66-L84`）、`routePveClientMessage`（`L86-L331`） | **先拆**：将鉴权助手与 `SYNC_CAMPAIGN_PROGRESS` 分支（`L37-L84`、`L264-L329`）抽至 `pveAuthAndSync.ts`，本文件降至 `<= 240L` |
| `packages/engine/src/state/matchMachine.ts` | **334L** | PvE 方法委托（`L210-L292`）、`tick`（`L313-L333`） | 复用 Phase 1 的 `matchMachine.agent` 单一门面挂载 `executePveDmAction` 与 `getPackedAgentPveContext`，避免膨胀顶层方法表，确保 Phase 1 + Phase 2 合计仍保持 `<= 342L` |
| `packages/engine/src/state/matchLifecycle.ts` | **329L** | `advanceMatchPhase`（`L242-L314`），`L250-L253` 对 `WORLD_MAP` 与 `PVE_TOWN` 直接 `break` 无超时推进 | 委托 `ctx.pve.handleIntermissionTick()`（净增 `<= 6L`） |
| `packages/engine/src/state/roomRoster.ts` | **328L** | `isAuthorizedPveActor`（`L90-L112`）、`addPlayer`（`L154-L225`）、`migrateHost`（`L291-L302`） | 复用 Phase 1 拆出的 `state/seatRegistry.ts`（`NonCombatantSeat`），并将 PvE 权限判定抽至 `rosterQueries.ts`（189L）保持本文件 `<= 335L` |
| `packages/engine/src/sim/pve/waveInit.ts` | **327L** | `startPveWave`（`L75-L160+`） | 仅调用 `resetDmWaveThreat(world, waveIndex)`（1–2 行） |
| `packages/engine/src/sim/snapshot/pveState.ts` | **315L** | `buildPackedPveState`（`L116-L200+`） | 仅在返回值附加 `packPveDmSummary(pve.dmState)` 调用（<= 5 行），打包逻辑放 `sim/pve/dmState.ts` |
| `packages/engine/src/state/pveRuntimeHooks.ts` | **310L** | `installBossMutatorAction`（`L137-L176`）、`drainPveRuntimeSideEffects`（`L217-L283`，`L245-L260` 派发 `PVE_BOSS_MUTATOR_REQUESTED`）、`stepPveRoundActivePhase`（`L285-L310`） | 将 DM 诅咒拦截判断委托给 `pveDmDirector.ts`（净增 `<= 15L`） |
| `packages/shared/src/protocol/pve.ts` | **308L** | PvE 客户端 WS 消息 Schema（`L39-L243`）与 `canonicalizePveRoomConfig`（`L252-L308`） | **先拆**：将 `canonicalizePveRoomConfig`（`L252-L308`）抽至 `packages/shared/src/protocol/pveRoomConfig.ts` 并在 `pve.ts` 重新导出，降至 `<= 255L` |
| `packages/engine/src/sim/pve/scrollZones.ts` | **306L** | `activateScrollZone`（`L35-L160+`），2.5D 横版清版每进入新锁屏战区时重置 `pve.waveIndex = zoneIndex + 1`（`L55`） | 在 `activateScrollZone` 中同步调用 `resetDmWaveThreat(world, pve.waveIndex)`（2 行），保证 2.5D 主线与 2D 支线一致 |
| `packages/engine/src/state/pveCrossroads.ts` | **306L** | `CROSSROADS_FORGING_FALLBACK_TICKS = 420`（`L36`）、`stepPveCrossroadsTickAction`（`L271-L306`） | 已具备选择超时兜底与结算自动回地图，仅复用其权限与结果状态 |
| `packages/engine/src/state/pveTransitions.ts` | **295L** | `enterPveStoryBriefing`（`L70-L140`）、`enterPveCampaignVictory`（`L186-L210`）、`enterPveChapterCompleteOrVictory`（`L212-L270`）、`enterPveCampaignDefeat`（`L272-L295`） | 接入 DM 章节状态重置与单章/全战役胜负结案事件 |
| `packages/engine/src/sim/pve/bossBehaviors.ts` | **292L** | `findPrimaryHeroTarget`（`L59-L74`）、`stepBossChoreography`（`L164-L292`，基础冷却 `L218-L219`） | 接入 `dmState.bossDirective` 集火目标与攻击倾向倍率（`<= 20L`） |
| `apps/server/src/rooms/instance/pveMachineBridge.ts` | **291L** | `ExtendedPveMachineMethods`（`L83-L129`）与类型化桥接函数 | 新增 DM 行动与诅咒提交桥接（`<= 35L`） |
| `packages/engine/src/state/pveTown.ts` | **286L** | `findAuthorizedTownActor`（`L41-L51`）、`enterPveTownAction`（`L74-L122`）、`leaveTownAction`（`L256-L286`） | 兼容 Agent 房间城镇超时倒计时初始化与 `pve_dm` 明确拒绝 |
| `packages/engine/src/state/pveWorldMap.ts` | **283L** | `buildPveCombatTelemetry`（`L120-L136`）、`enterPveWorldMap`（`L149-L164`）、`enterMapNodeAction`（`L213-L283`） | 在 `enterPveWorldMap` 支持 Agent 房间超时初始化（`<= 12L`） |
| `packages/engine/src/sim/pve/waveEncounters.ts` | **275L** | `stepPveSimulation`（`L217-L275`） | 每 tick 调用 `stepPveDmState(world)`（2 行），驱动威胁回复、冷却衰减与 `12s` 诅咒窗口倒计时 |
| `packages/shared/src/protocol/fastPveValidators.ts` | **249L** | `PVE_STATE_OPT_KEYS`（`L45-L73`）、`isValidFastPveState`（`L144-L249`） | 注册可选 `dmState` 键并委托 `isValidFastPveDmSummary` 校验（`<= 12L`） |
| `packages/engine/src/sim/arenaEvents/director.ts` | **245L** | `triggerArenaEvent`（`L94-L149`）、`stepArenaEvents`（`L155-L245`） | DM `trigger_event` 直接复用 `triggerArenaEvent`；`dmState.active` 时暂停随机事件自动定时刷新以把天灾节奏权完全交给 DM |
| `packages/shared/src/protocol/pveSchemas.ts` | **244L** | `PackedPveStateSchema`（`L190-L244`，`.strict()`） | 追加可选字段 `dmState: PackedPveDmSummarySchema.optional()`（供观战 HUD 与客户端渲染威胁条与诅咒倒计时） |
| `packages/engine/src/sim/world/pveTypes.ts` | **232L** | `PvePendingSpawn`（`L88-L98`）、`PveRuntimeSideEffect`（`L117-L127`）、`PveWorldRuntimeState`（`L129-L232`） | 追加 `dmState: PveDmRuntimeState | null` 与 DM 副作用类型定义 |
| `apps/server/src/rooms/instance/pveBossMutator.ts` | **177L** | `launchBossMutatorCompile`（`L30-L177`，含 B15/B14/B3 守卫） | 支持可选 `dmCurseWishText` 参数透传至 `compileQueue.enqueueBossMutatorCompile`，并保留全部 B15/B14/B3 竞态防护 |
| `packages/compiler/src/compilePipeline.ts` / `prompts/bossMutatorPrompts.ts` / `pipeline/types.ts` | **145L / 129L / 109L** | `CompileBossMutatorInput`、`compileBossMutator`（`L82-L141`）、`buildBossMutatorUserPrompt`（`L73-L120`） | 增加可选 `customCurseWish?: string` 字段，经 `sanitizePlainText(..., WISH_TEXT_MAX_LEN)` 注入 Boss Mutator 提示词，仍强制走 Acorn AST + 20-tick 沙盒验证 |

*(注：经仓库核验，`packages/shared/src/campaign/crossroads.ts` 并不存在，十字路口配置与类型实际位于 `packages/shared/src/campaign/crossroadsTypes.ts`（101L）与 `crossroadsCatalog.ts`（36L）；`packages/shared/src/campaign/worldMap.ts` 为 153L，`walkableTowns.ts` 为 25L。)*

---

### 2. `pve_dm` 席位契约与共享目录（`@monkeys-law/shared`）

新增 `packages/shared/src/agent/pveDm.ts`（零 Node/DOM 依赖，目标 `<= 260L`）与 `packages/shared/src/agent/pveContext.ts`（目标 `<= 240L`），并从 `packages/shared/src/agent.ts` 与 `packages/shared/src/index.ts` 重新导出。

#### 2.1 `pve_dm` 席位不变量

与 Phase 1 定义的 `PARTICIPANT_ROLES = ['combatant', 'spectator', 'pve_dm']` 对齐：

- **模式限定**：仅在 `isPveMatchMode(config.matchMode)`（`pve_campaign` / `pve_side_quest`）的房间允许分配 `pve_dm` 席位；PvP 房间请求 `side: 'pve_dm'` 时返回 `400 INVALID_ROLE_FOR_MODE`。
- **单席上限**：每个 PvE 房间最多 `1` 名 `pve_dm` 参与者（复用 Phase 1 `packages/shared/src/agent/roles.ts` 导出的 `MAX_PVE_DM_SEATS = 1`）。第 2 个请求 `pve_dm` 的连接直接拒绝（`DM_SEAT_TAKEN`）；`side: 'auto'` 在 PvE 房间中按「已有 `>= 1` 名 `combatant` 勇者且无 `pve_dm` 时分配 `pve_dm`，否则分配 `combatant` 勇者」执行。
- **零物理实体**：`pve_dm` 席位保存在 Phase 1 拆出的 `packages/engine/src/state/seatRegistry.ts`（`NonCombatantSeat`，与 `spectator` 同源机制），**绝不插入 `world.players`**，不占用 `MAX_ACTIVE_COMBATANTS`（`16`）与 `MAX_PLAYERS`（`6` 勇者槽位），不参与 `promoteQueuedSpectators` 晋升，也不计入 `getActiveHeroPlayers(world)`（`campaignState.ts:71-73`）的团灭判定与敌方血量人数缩放；而外部 Agent 勇者以 `isBot: false, isAgent: true` 正常入列 `world.players` 的 `'heroes'` 阵营。
- **状态绑定**：进入 PvE 关卡或开战时，`world.pve.dmState` 自动绑定当前 `pve_dm` 的 `participantId` 与 `slot: 'DM'`；若 `pve_dm` 在局中断线超过宽限期或主动离开，`dmState.active` 置为 `false`（已打开的诅咒窗口立刻触发默认回退），但勇者仍可继续完成当前关卡而不会软锁。

#### 2.2 威胁点数常量与四大 DM 行动目录（`packages/shared/src/agent/pveDm.ts`）

```ts
export const DM_THREAT_CONSTANTS = {
  maxThreat: 100,
  waveBaseThreat: 30,
  waveStepThreat: 10,          // 波次起始威胁 = min(100, 30 + waveIndex * 10)
  regenPerSec: 3.0,            // 纯 matchTick * DT 确定性回复：+3.0 / s
  eventCooldownSec: 18,        // trigger_event 全局冷却 18s (540 ticks)
  bossDirectiveCost: 10,       // boss_directive 消耗 10 点
  bossDirectiveCooldownSec: 5, // boss_directive 冷却 5s (150 ticks)
  curseWindowSec: 12,          // Boss 狂暴诅咒窗口 12s (360 ticks)
  curseWindowTicks: 360,
} as const;
```

*(波次索引说明：为确保第 1 波起手即具备一次标准战术召唤或蓄力空间，定义 0-based `waveOrder = Math.max(0, waveIndex - 1)`，波次起始威胁为 `min(100, 30 + waveOrder * 10)`；即第 1 波起手 `30`，第 2 波 `40`，第 3 波 `50`，封顶 `100`，与 `waveIndex` 为 0-based 时的 `30 + waveIndex * 10` 完全等价，代码中显式记录 `0-based` 换算防止 off-by-one。)*

**4 类克制精英编队目录（`DM_SPAWN_PACK_CATALOG`）**——全部映射自仓库现有敌兵原型（`packages/shared/src/campaign/enemiesCore.ts` 与 `enemiesExpansion.ts`），零新增未定义原型：

| `packId` | 双语展示名 (`en` / `zh-CN`) | 威胁消耗 | 独立冷却 | 注入 `pendingSpawns` 成员（全部经 `spawnPveActor`） | 克制定位 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `shield_wall` | `Bastion Shield Wall` / `铁壁盾阵` | `28` | `14s` (`420 ticks`) | `1x bastion_knight` (`elite`) + `2x ironpaw_raider` (`minion`) | 正面抗伤封走位，克制突进/近战连段 |
| `sniper_crossfire` | `Prism Crossfire` / `棱晶远程齐射` | `34` | `16s` (`480 ticks`) | `1x frost_sentinel` (`elite`) + `1x necromancer_adept` (`elite`) | 左右双侧夹击火力网，逼迫勇者离场或交位移 |
| `barrel_saboteurs` | `Powder Keg Saboteurs` / `爆弹工兵队` | `22` | `12s` (`360 ticks`) | `2x bomb_goblin` (`minion`) + `1x cinder_boiler_guard` (`elite`) | 区域封锁与高击飞破阵，克制原地站桩/守信标 |
| `shadow_stalkers` | `Abyssal Stalkers` / `深渊暗影突袭` | `45` | `20s` (`600 ticks`) | `2x abyss_shade` (`elite`) + `1x sky_relay_interceptor` (`elite`) | 高机动空战追杀，克制远程拉扯与残血救人 |

**4 类可投放天灾机关目录（`DM_ARENA_EVENT_CATALOG`）**——直接映射 `packages/shared/src/events.ts:131-201` 已有 `ARENA_EVENT_CATALOG`，完整保留原有公平预警时长：

| `eventKind` | 威胁消耗 | 全局天灾冷却 | 原有预警时长 (`telegraphSec`) | 持续时长 (`activeSec`) |
| :--- | :---: | :---: | :---: | :---: |
| `meteor_shower` | `42` | `18s` (`540 ticks`) | `2.2s` | `6.5s` |
| `lightning_storm` | `38` | `18s` (`540 ticks`) | `1.8s` | `6.0s` |
| `hurricane_gale` | `40` | `18s` (`540 ticks`) | `2.0s` | `7.5s` |
| `magma_geyser` | `50` | `18s` (`540 ticks`) | `2.0s` | `5.0s` |

*(注：`supply_airlift` 与 `overdrive_surge` 为纯有益补给事件，不列入 DM 攻击性技能池。)*

**DM 行动统一 Zod 判别联合 Schema（`PveDmActionSchema`）**：

```ts
export const DM_SPAWN_PACK_IDS = [
  'shield_wall',
  'sniper_crossfire',
  'barrel_saboteurs',
  'shadow_stalkers',
] as const;
export type DmSpawnPackId = (typeof DM_SPAWN_PACK_IDS)[number];

export const DM_ARENA_EVENT_KINDS = [
  'meteor_shower',
  'lightning_storm',
  'hurricane_gale',
  'magma_geyser',
] as const;
export type DmArenaEventKind = (typeof DM_ARENA_EVENT_KINDS)[number];

export const DM_BOSS_AGGRESSIONS = ['measured', 'relentless', 'zoning', 'execute_low_hp'] as const;
export type DmBossAggression = (typeof DM_BOSS_AGGRESSIONS)[number];

export const PveDmActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('spawn_pack'),
    packId: z.enum(DM_SPAWN_PACK_IDS),
    side: z.union([z.literal(-1), z.literal(0), z.literal(1)]).optional(),
  }).strict(),
  z.object({
    kind: z.literal('trigger_event'),
    eventKind: z.enum(DM_ARENA_EVENT_KINDS),
  }).strict(),
  z.object({
    kind: z.literal('boss_directive'),
    focusHeroSlot: z.string().regex(/^P[1-6]$/).nullable(),
    aggression: z.enum(DM_BOSS_AGGRESSIONS),
  }).strict(),
  z.object({
    kind: z.literal('submit_curse_wish'),
    wishText: z.string().min(1).max(WISH_TEXT_MAX_LEN),
    epoch: z.string().min(1).max(96).optional(),
  }).strict(),
]);
```

同时导出供 `PackedPveState`（`packages/shared/src/protocol/pveSchemas.ts`）与 `fastPveValidators.ts` 使用的紧凑观战摘要 `PackedPveDmSummarySchema`（含 `active`、`threat`、`maxThreat`、`eventCooldownSec`、`curseWindowRemainingSec`、`curseUsedThisChapter`、`bossFocusSlot`、`bossAggression`、`matchOutcome`——纯数值与枚举，零自由文本）。

---

### 3. 引擎确定性 `dmState` 与四大原语执行（`@monkeys-law/engine`）

#### 3.1 运行时状态结构（`packages/engine/src/sim/world/pveTypes.ts` & `packages/engine/src/sim/pve/dmState.ts`）

在 `PveWorldRuntimeState`（`pveTypes.ts:129-232`）新增 `dmState: PveDmRuntimeState | null`：

```ts
export interface PveDmCurseWindowRuntime {
  readonly epoch: string;
  readonly bossId: EnemyArchetypeId;
  readonly bossName: string;
  readonly difficulty: DifficultyLevel;
  readonly round: number;
  remainingTicks: number; // 初始 360 (12s @ 30Hz)，每 tick 减 1
  status: 'open' | 'compiling' | 'resolved' | 'timed_out';
}

export interface PveDmBossDirectiveRuntime {
  readonly focusHeroId: string | null;
  readonly focusHeroSlot: string | null; // 'P1'..'P6'
  readonly aggression: DmBossAggression;
  readonly appliedAtTick: number;
}

export interface PveDmRuntimeState {
  active: boolean;
  dmParticipantId: string | null;
  duelSingleChapter: boolean;
  threat: number;
  readonly maxThreat: number; // 100
  packCooldownTicks: Record<DmSpawnPackId, number>;
  eventCooldownTicks: number;
  bossDirectiveCooldownTicks: number;
  bossDirective: PveDmBossDirectiveRuntime | null;
  curseUsedThisChapter: boolean;
  curseWindow: PveDmCurseWindowRuntime | null;
  packsSpawnedCount: number;
  eventsTriggeredCount: number;
  matchOutcome: 'ongoing' | 'heroes_victory' | 'dm_victory';
}
```

#### 3.2 30Hz 确定性步进与事件流

```mermaid
flowchart TD
  WaveStart["Wave / Scroll Zone Start"] --> InitThreat["Set threat = min(100, 30 + waveOrder * 10)"]
  InitThreat --> TickLoop["stepPveSimulation 30Hz Tick"]
  TickLoop --> Regen["threat = min(100, threat + 3.0 * DT) and decrement cooldown ticks"]
  TickLoop --> BossCheck["checkBossPhaseTransitions"]
  BossCheck -->|"Enrage and DM active and not used"| OpenCurse["Open 12s (360-tick) curseWindow and emit PVE_DM_CURSE_WINDOW_OPENED"]
  BossCheck -->|"No DM or curse already used"| AutoMut["Emit standard PVE_BOSS_MUTATOR_REQUESTED"]
  OpenCurse -->|"DM submits wishText"| CompileWish["Emit PVE_BOSS_MUTATOR_REQUESTED with dmCurseWishText"]
  OpenCurse -->|"remainingTicks == 0 or DM leaves"| FallbackMut["Mark timed_out and emit default PVE_BOSS_MUTATOR_REQUESTED"]
  CompileWish --> AcornQjs["pveBossMutator -> Acorn AST + QuickJS 20-tick verify -> installBossMutator"]
  FallbackMut --> AcornQjs
```

1. **波次起手威胁**：`startPveWave`（`waveInit.ts:75`）与 2.5D 横版清版 `activateScrollZone`（`scrollZones.ts:35`）均调用 `resetDmWaveThreat(world, pve.waveIndex)`：仅在 `dmState.active` 时将 `dmState.threat` 设为 `Math.min(100, 30 + Math.max(0, waveIndex - 1) * 10)`（若当前剩余威胁高于新波基线，取 `Math.max(dmState.threat, baseThreat)` 以避免跨波惩罚蓄力策略，同时严格封顶 `100`），并清空上一波残留的 `bossDirective`。
2. **每帧回复与冷却衰减**：`stepPveSimulation`（`waveEncounters.ts:217-275`）在 `world.phase === 'ROUND_ACTIVE'` 时调用 `stepPveDmState(world)`：
   - `dmState.threat = Math.min(dmState.maxThreat, dmState.threat + DM_THREAT_CONSTANTS.regenPerSec * DT)`；
   - 将 `packCooldownTicks[id]`、`eventCooldownTicks`、`bossDirectiveCooldownTicks` 各递减 `1`（下限 `0`）；
   - 当 `dmState.curseWindow?.status === 'open'` 时递减 `remainingTicks -= 1`，若归零则立刻调用 `expireDmCurseWindowToFallback(world)` 标记 `'timed_out'` 并向 `pve.pendingEffects` 压入标准 `PVE_BOSS_MUTATOR_REQUESTED`；
   - 阈值唤醒提示：当 `dmState.threat` 从 `< 22` 跨过 `>= 22`（最低技能消耗）且冷却就绪时，标记可供 Phase 3 `WaitBroker` 消费的 `dm_threat_ready` 边沿信号。
3. **`spawn_pack` 执行契约（`packages/engine/src/sim/pve/dmExecutor.ts`）**：
   - 校验阶段为 `ROUND_ACTIVE`、`dmState.active`、威胁点数 `>= pack.cost`、`packCooldownTicks[packId] === 0`；
   - **硬容量保护**：计算当前在场人数与排队人数之和 `world.players.length + pve.pendingSpawns.length`；若 `world.players.length >= MAX_ACTIVE_COMBATANTS`（`16`）或排队余量不足 `1`，返回 `{ ok: false, reason: 'COMBATANT_CAP_REACHED' }` 且**绝不扣费**；否则最多注入 `Math.min(pack.members.length, MAX_ACTIVE_COMBATANTS - world.players.length)`（且总待刷队列上限受 `MAX_ACTIVE_COMBATANTS` 约束），逐条推入 `world.pve.pendingSpawns`（在 2.5D 横版战区自动填充 `spawnMinX`/`spawnMaxX` 为当前 `scrollBounds` 锁屏区间，并使用 `world.pveRng()` 分配合法 `spawnZ` 车道，延迟 `0.35s * idx` 交由既有 `drainPendingWaveSpawns` 刷出）；
   - 同步递增 `pve.waveObjectiveTarget`（仅在 `elimination` / `vanguard_miniboss` 类按击杀计数的波次下避免进度条提前满格，Boss 波次仍以击杀 Boss 为清波条件，与 `waveEncounters.ts:188-197` 保持一致）。
4. **`trigger_event` 执行契约（`dmExecutor.ts` + `arenaEvents/director.ts`）**：
   - 校验 `ROUND_ACTIVE`、`dmState.active`、威胁 `>= def.cost`、`eventCooldownTicks === 0`；
   - 先校验 `world.activeArenaEvents.length < MAX_ACTIVE_ARENA_EVENTS`（`3`，`events.ts:102`），否则返回 `{ ok: false, reason: 'EVENT_CAP_REACHED' }` 不扣费；
   - 调用现有 `triggerArenaEvent(world, action.eventKind)`（`director.ts:94-149`），自动复用 `world.eventRng` 选点、`1.8–2.2s` 预警圈（`telegraph` 阶段）及双语播报；成功返回 `true` 后才扣减威胁并将 `eventCooldownTicks = 540`（`18s`）；
   - 在 `stepArenaEvents`（`director.ts:215`）补充判断：当 `world.pve?.dmState?.active === true` 时，跳过第 2 步随机自动排程（`L215-L244`），仅保留第 1 步活跃事件推进，避免随机天灾与 DM 主动投放撞车导致不公平叠加。
5. **`boss_directive` 执行契约（`dmExecutor.ts` + `bossBehaviors.ts`）**：
   - 校验 `ROUND_ACTIVE`、场上存在存活 Boss（`p.role === 'boss' && p.lifecycle === 'ALIVE'`）、威胁 `>= 10`、`bossDirectiveCooldownTicks === 0`；
   - 将 `focusHeroSlot`（`'P1'..'P6'`）解析为对应存活勇者的内部 `player.id`（若传 `null` 或目标已倒地则回退最近存活勇者），写入 `dmState.bossDirective` 并设 `bossDirectiveCooldownTicks = 150`（`5s`）；
   - 在 `bossBehaviors.ts` 的 `findPrimaryHeroTarget`（`L59-L74`）中优先读取 `world.pve?.dmState?.bossDirective`：若指定的 `focusHeroId` 存活且敌对则锁定之；若 `aggression === 'execute_low_hp'` 则在无显式目标时优先锁定血量比最低（或击飞率最高）的勇者；
   - 在 `stepBossChoreography`（`L218-L219`）中按 `aggression` 施加有界冷却与招式权重调制（例如 `'relentless'` 冷却系数 `0.85x` 偏好冲锋震荡、`'zoning'` 偏好弹幕扇面与雷柱、`'measured'` `1.0x`，所有系数严格 Clamp 在 `[0.80, 1.15]` 内，确保 Boss 前摇 `bossWindupTicks` 与攻击间隔守恒不被破坏）。
6. **`submit_curse_wish` 与 `12s` 诅咒窗口契约（`pveRuntimeHooks.ts` + `pveDmCoordinator.ts` + `pveBossMutator.ts` + `packages/compiler`）**：
   - **每章限 1 次**：`checkBossPhaseTransitions`（`bossLifecycle.ts:140,175,213`）照旧压入 `PVE_BOSS_MUTATOR_REQUESTED`。`drainPveRuntimeSideEffects`（`pveRuntimeHooks.ts:245-260`）检测到 `pve.dmState?.active === true && !pve.dmState.curseUsedThisChapter` 时，**截流**本次即时编译，改为打开 `dmState.curseWindow`（`remainingTicks: 360`，生成确定性 `epoch` 存入 `epochs.pendingBossMutatorEpochs`），将 `curseUsedThisChapter = true`，并向引擎 `pendingSideEffects` 推送 `PVE_DM_CURSE_WINDOW_OPENED`（携带 `epoch`、`bossId`、`remainingSec: 12` 及脱敏 `combatTelemetry`）。对于 3 阶段 Boss 的第 2 次狂暴，因 `curseUsedThisChapter` 已为 `true`，自动走默认 Boss Mutator 流程。
   - **提交与编译**：DM 在 `12s` 内提交 `submit_curse_wish({ wishText, epoch })`，引擎校验 `curseWindow.status === 'open'`（若提供了 `epoch` 则须精确匹配），经 `sanitizeText(wishText, WISH_TEXT_MAX_LEN)` 清洗后将 `curseWindow.status = 'compiling'`，释放携带 `dmCurseWishText` 的 `PVE_BOSS_MUTATOR_REQUESTED` 副作用。
   - **复用现有安全编译管线**：`pveBossMutator.ts`（`L74-L94`）将 `dmCurseWishText` 透传至 `compileQueue.enqueueBossMutatorCompile` -> `compileBossMutator`（`compilePipeline.ts:82-141`）-> `buildBossMutatorUserPrompt`（`bossMutatorPrompts.ts:73-120`），在用户提示词 JSON 中附加 `dmCurseWish` 字段，并由 `BOSS_MUTATOR_SYSTEM_PROMPT` 要求将其转译为带猴爪副作用与数值封顶的合法沙盒规则，**依然 100% 必须通过 Acorn AST 静态门禁 + `{ env: {} }` worker_threads + QuickJS 20-tick 无头干跑校验**；编译失败或无 Key 时自动降级至 `selectBossFallbackMutator`（依据 `combatTelemetry` 匹配反制风格）。
   - **超时与断线永不卡关**：`remainingTicks` 归零，或 `pve_dm` 席位断开/离房时，引擎同步将 `curseWindow.status = 'timed_out'` 并派发无 `dmCurseWishText` 的标准 `PVE_BOSS_MUTATOR_REQUESTED`，立即执行默认 Boss Mutator 编译与安装；原有 B15/B14/B3 竞态与 epoch 守卫（`pveBossMutator.ts:38-132`）全部生效。

---

### 4. 勇者幕间自主推进、权限矩阵与超时兜底

#### 4.1 统一权限矩阵（修复 `isAuthorizedPveActor` 与 `isBlockedByConnectedHost`）

现状问题：`roomRoster.ts:90-93` 的 `isAuthorizedPveActor(playerId)` 在检查身份之前先执行了 `if (this.hostPlayerId === null || this.hostPlayerId === playerId) return true`，且 `pveMessageHandlers.ts:44` 的 `isBlockedByConnectedHost` 同样在 `hostId === playerId` 时直接放行。当 Phase 1 的 `migrateHost` 允许 `hostPlayerId` 降级至 `spectator` 或 `pve_dm` 时，若不前置校验 `playerId` 为 `'heroes'` 阵营参战实体，就会发生 **`pve_dm` / `spectator` 房主借 `hostPlayerId === playerId` 越权调用队级幕间导航（`SELECT_MAP_NODE` / `ENTER_MAP_NODE` / `PICK_RELIC` / `NEXT_CHAPTER` / `RETRY_CHAPTER` / `SUBMIT_CROSSROADS_BARGAIN`）** 的提权缺陷。为此，必须建立严格的四角色权限矩阵与前置守卫顺序：

| 参与者角色 | 队级幕间导航 (`WORLD_MAP` / `PVE_TOWN` / `PVE_CROSSROADS` / `STORY_BRIEFING` / `PICK_RELIC` / `NEXT_CHAPTER` / `RETRY_CHAPTER`) | 个人养成 (`ALLOCATE_STAT_POINT` / `EQUIP_PVE_LOADOUT` / `BUY_SHOP_ITEM`) | DM 行动 (`spawn_pack` / `trigger_event` / `boss_directive` / `submit_curse_wish`) |
| :--- | :--- | :--- | :--- |
| **`combatant` 人类/Agent 房主** | 允许（须为 `world.players` 中 `team === 'heroes'` 实体） | 允许（针对自身 `playerId`） | 拒绝 (`UNAUTHORIZED`) |
| **`combatant` 人类/Agent 勇者（房主为 `spectator`/`pve_dm` 或断线宽限期内）** | **最低 `joinedOrder` 在线勇者**获得队级代理权（含 Agent 勇者） | 允许（针对自身 `playerId`） | 拒绝 (`UNAUTHORIZED`) |
| **常驻 `spectator` 房主** | **一律拒绝** (`UNAUTHORIZED`)，不阻断勇者代理（仅保留大厅配置、BYOK 与 `ABORT_MATCH`） | 拒绝 (`UNAUTHORIZED`，无英雄实体) | 拒绝 (`UNAUTHORIZED`) |
| **`pve_dm`（即使当前持有 `hostPlayerId`）** | **一律拒绝** (`UNAUTHORIZED`)，严禁替勇者选路/领遗物/买装备/签契约 | **一律拒绝** (`UNAUTHORIZED`) | **唯一允许**（需匹配 `dmState.dmParticipantId`） |

**强制守卫求值顺序（杜绝非参战房主提权）**：
1. **`roomRoster.ts:90-112`（`isAuthorizedPveActor`）**：**第一步（先于 `hostPlayerId === playerId` 快速分支）**校验调用方不是 `seatRegistry` 中的 `NonCombatantSeat`（`spectator` / `pve_dm`），且在 `world.players` 中存在满足 `isRoomMember(p) && p.team === 'heroes' && p.lifecycle !== 'SPECTATOR_QUEUED'` 的参战勇者实体；不满足一律直接返回 `false`（即便 `hostPlayerId === playerId` 或 `hostPlayerId === null`）。通过该前置守卫后：若 `this.hostPlayerId === playerId` 返回 `true`；若当前处于幕间阶段且 `hostPlayerId === null`、或当前房主为 `NonCombatantSeat`（`spectator`/`pve_dm`）、或参战房主处于断线宽限期，则委派给最低 `joinedOrder` 的在线 `'heroes'` 参战勇者（含 `isAgent: true`）。
2. **`pveAuthAndSync.ts`（拆分自 `pveMessageHandlers.ts:42-49` 的 `isBlockedByConnectedHost`）**：对所有勇者队级与城镇消息先判定调用方非 `pve_dm` / `spectator`（否则直接返回 `UNAUTHORIZED`，不得被 `hostId === playerId` 短路放行）；仅当 `hostId` 指向 `world.players` 中在线的 `'heroes'` 参战房主且 `hostId !== playerId` 时才阻塞其他勇者，确保 `spectator` / `pve_dm` 房主既无法越权执行勇者操作、也不会阻塞勇者小队自主推进。
3. **`pveTown.ts:41-51`（`findAuthorizedTownActor`）与 `pveArmoryShop.ts:75-78,114-117,172-178`**：同步校验调用方为 `world.players` 中 `team === 'heroes'` 的有效勇者实体，从引擎层彻底封死 `pve_dm` 与 `spectator` 越权路径。

#### 4.2 幕间超时自动推进表（`packages/engine/src/state/pveIntermissionAuto.ts`）

仅当房间处于 **Agent 自主模式**（存在至少 1 名 Agent 勇者或 `pve_dm` 席位，即 `roster.hasAutonomousPveParticipants()`）时启用以下确定性超时（全部用 `world.phaseTimeLeftSec` 在 30Hz 步进中扣减，纯人类合作房仍维持 `WORLD_MAP: 0` / `PVE_TOWN: 0` 无限浏览）：

| PvE 阶段 | 纯人类默认时长 | Agent / DM 房超时时长 | 勇者可执行的自主动作 (`arena_pve`) | 超时确定性兜底动作（零软锁） |
| :--- | :---: | :---: | :--- | :--- |
| `WORLD_MAP` | `0`（不超时） | **`20s`** | `select_map_node`、`enter_map_node`、`allocate_stat_point`、`equip_loadout`、`buy_shop_item` | 经 `resolveWorldMapNavigationTarget` 选取下一个未通关已解锁的 `stage` 节点并自动进入；若仅剩已访城镇则优先取主线战斗节点，防止死循环 |
| `PVE_TOWN` | `0`（不超时） | **`25s`** | `town_talk_npc`、`town_order_meal`、`town_accept_bounty`、`town_claim_bounty`、`town_buy_curio`、`buy_shop_item`、`allocate_stat_point`、`equip_loadout`、`leave_town` | 自动调用 `leaveTownAction` 返回 `WORLD_MAP`（记录 `autoLeftTownId` 避免立即重进同一城镇） |
| `PVE_CROSSROADS` | `45s` | **`25s`** | `submit_crossroads_bargain`（预设 `choiceId` 或自由许愿）、`select_map_node`（结算后离场） | 复用既有 `stepPveCrossroadsTickAction`（`pveCrossroads.ts:271-306`）：选择超时自动落 `choices[0].fallbackOutcome`，锻造超时 `420 ticks` 回退，结算超时自动回 `WORLD_MAP` |
| `STORY_BRIEFING` | `35s` | **`10s`** | `advance_story`、`skip_story`、`equip_loadout` | 复用既有 `matchLifecycle.ts:257-261` 自动调用 `enterWaveIntro(1)` |
| `CHAPTER_COMPLETE` | `25s` | **`20s`**（多章模式） / **即时结算**（单章决斗） | `pick_relic`、`allocate_stat_point`、`buy_shop_item`、`next_chapter` | 单章决斗直接置 `matchOutcome = 'heroes_victory'` 结案；多章模式复用 `handleChapterCompleteTimeout` 自动领第 1 张遗物并推进 |
| `CAMPAIGN_DEFEAT` / `CAMPAIGN_VICTORY` | `25s` / `30s` | 保持原有，且立即通知 `matchEnded: true` | `retry_chapter`（仅非决斗模式） | 决斗模式不再无限重开，直接向 `WaitBroker` 发出终局信号并等待自然回到 `LOBBY_WARMUP` |

---

### 5. 胜负结算与零自由文本 `PackedAgentPveContext` 契约

#### 5.1 胜负判定规则

- **单章决斗模式（`duelSingleChapter: true`，PvE 勇者 vs DM 默认模式）**：
  - 勇者小队全灭进入 `CAMPAIGN_DEFEAT`（`pveRuntimeHooks.ts:301-303` -> `pveTransitions.ts:272-295`） => `dmState.matchOutcome = 'dm_victory'`，发出 `PVE_DM_MATCH_CONCLUDED`（`winnerSide: 'pve_dm'`, `reason: 'heroes_defeated'`）。
  - 勇者击倒本章首领进入 `CHAPTER_COMPLETE`（或直达 `CAMPAIGN_VICTORY`，`pveTransitions.ts:212-270`） => `dmState.matchOutcome = 'heroes_victory'`，发出 `PVE_DM_MATCH_CONCLUDED`（`winnerSide: 'heroes'`, `reason: 'chapter_cleared'`）。
- **多章战役模式（`duelSingleChapter: false`）**：
  - 仅在 `CAMPAIGN_DEFEAT` 判 `dm_victory`，在 `CAMPAIGN_VICTORY` 判 `heroes_victory`；中途 `CHAPTER_COMPLETE` 照常进入遗物选择与大地图推进。

#### 5.2 零自由文本 `PackedAgentPveContext`（`packages/shared/src/agent/pveContext.ts`）

严格满足「观测载荷 **100% 零跨玩家自由文本**」安全红线（供 Phase 3 `AgentObservation.pveContext` 直接序列化给双方 Harness）：

```ts
export const PackedAgentPveContextSchema = z
  .object({
    missionId: CampaignMissionIdSchema,
    isSideQuest: z.boolean(),
    chapterNumber: z.number().int().min(0).max(24),
    stageStyle: z.enum(['arena', 'belt_scroll', 'walkable_town']),
    waveIndex: z.number().int().min(0).max(12),
    totalWaves: z.number().int().min(1).max(12),
    waveKind: PveEncounterKindSchema,
    waveObjectiveProgress: z.number().finite().nonnegative(),
    waveObjectiveTarget: z.number().finite().positive(),
    enemiesRemaining: z.number().int().nonnegative(),
    partyGold: z.number().int().nonnegative(),
    activeRelicIds: z.array(CampaignRelicIdSchema).max(16),
    relicChoices: z.array(CampaignRelicIdSchema).max(3).optional(),
    relicPickedId: CampaignRelicIdSchema.nullable().optional(),
    // 大地图与城镇仅暴露 ID / 数值枚举，严禁包含 NPC/玩家自由文本
    currentNodeId: PveWorldMapNodeIdSchema.optional(),
    unlockedNodeIds: z.array(PveWorldMapNodeIdSchema).max(64).optional(),
    completedNodeIds: z.array(PveWorldMapNodeIdSchema).max(64).optional(),
    currentTownId: PveTownIdSchema.optional(),
    activeTownBuff: PveTownBuffIdSchema.nullable().optional(),
    availableTownMealIds: z.array(PveTownBuffIdSchema).max(8).optional(),
    availableTownCurioIds: z.array(PveCurioOfferIdSchema).max(16).optional(),
    availableTownBountyIds: z.array(PveBountyIdSchema).max(8).optional(),
    activeBounties: z.array(PackedPveBountyProgressSchema).max(4).optional(),
    // 十字路口仅暴露枚举 ID 与数值结果，严禁回显 customWishText / summary 自由文本
    crossroads: z
      .object({
        nodeId: PveWorldMapNodeIdSchema,
        encounterId: CrossroadsEncounterIdSchema,
        status: z.enum(['choosing', 'forging', 'resolved']),
        choiceIds: z.array(z.string().regex(/^[a-z0-9_-]{1,48}$/)).max(3),
        selectedChoiceId: z.string().regex(/^[a-z0-9_-]{1,48}$/).nullable(),
        resolutionGoldDelta: z.number().int().optional(),
        resolutionWaveTwist: CrossroadsWaveTwistSchema.optional(),
      })
      .strict()
      .optional(),
    // 按槽位 'P1'..'P6' 索引的勇者数值构筑，严禁出现玩家昵称或锻造装备自定义文本
    heroBuildsBySlot: z.record(
      z.string().regex(/^P[1-6]$/),
      z
        .object({
          fighterId: FighterIdSchema,
          level: z.number().int().min(1).max(99),
          statPoints: z.number().int().min(0).max(200),
          stats: PveHeroStatsSchema,
          equippedWeaponId: z.string().regex(/^[a-z0-9_-]{1,64}$/),
          equippedCompanionId: z.string().regex(/^[a-z0-9_-]{1,64}$/).nullable(),
          potions: z.number().int().min(0).max(9),
          tonics: z.number().int().min(0).max(9),
        })
        .strict(),
    ),
    // 结构化战斗遥测（无自由文本，供 DM 决策刷怪与 Boss 诅咒）
    combatTelemetry: z
      .object({
        bossHpPct: z.number().int().min(0).max(100),
        maxCombo: z.number().int().nonnegative(),
        rangedHitRatio: z.number().finite().min(0).max(1),
        heroesDownedCount: z.number().int().nonnegative(),
      })
      .strict(),
    // DM 专属状态（仅对 pve_dm 角色与公开威胁条字段可见）
    dm: z
      .object({
        active: z.boolean(),
        duelSingleChapter: z.boolean(),
        threat: z.number().finite().min(0).max(100),
        maxThreat: z.number().int().positive(),
        threatRegenPerSec: z.number().finite().positive(),
        eventCooldownSec: z.number().finite().nonnegative(),
        bossDirectiveCooldownSec: z.number().finite().nonnegative(),
        packCooldownsSec: z.record(z.enum(DM_SPAWN_PACK_IDS), z.number().finite().nonnegative()),
        affordablePackIds: z.array(z.enum(DM_SPAWN_PACK_IDS)).max(4),
        affordableEventKinds: z.array(z.enum(DM_ARENA_EVENT_KINDS)).max(4),
        activeCombatantsCount: z.number().int().min(0).max(MAX_ACTIVE_COMBATANTS),
        maxCombatants: z.number().int().positive(),
        activeArenaEventsCount: z.number().int().min(0).max(MAX_ACTIVE_ARENA_EVENTS),
        maxArenaEvents: z.number().int().positive(),
        bossActive: z.boolean(),
        bossFocusHeroSlot: z.string().regex(/^P[1-6]$/).nullable(),
        bossAggression: z.enum(DM_BOSS_AGGRESSIONS).nullable(),
        curseUsedThisChapter: z.boolean(),
        curseWindow: z
          .object({
            epoch: z.string().min(1).max(96),
            bossId: EnemyArchetypeIdSchema,
            remainingSec: z.number().finite().nonnegative(),
            status: z.enum(['open', 'compiling', 'resolved', 'timed_out']),
          })
          .strict()
          .nullable(),
        matchOutcome: z.enum(['ongoing', 'heroes_victory', 'dm_victory']),
      })
      .strict()
      .optional(),
  })
  .strict();
```

**信息对称与脱敏守卫**：
- 勇者侧观测不泄露 DM 未提交的意图，仅看到公开威胁值与当前场上实体/预警事件；
- DM 侧观测与 `dm_curse_window` 唤醒载荷仅包含 `heroBuildsBySlot`、`activeRelicIds` 与数值 `combatTelemetry`，绝不包含勇者原始昵称、十字路口 `customWishText`、`forgedGear.name/flavor/curseSummary` 或 `chronicleEvents` 文本；
- 若 `forgedGear` 装备在勇者槽位上，`equippedWeaponId`/`equippedCompanionId` 仅暴露正则受限的机器 ID（如 `forged_1`）与结构化元素/属性增量，绝不透传文本描述。

---

### 6. 跨 Shard 导出符号清单

- `@monkeys-law/shared`：
  - `packages/shared/src/agent/pveDm.ts`：`DM_THREAT_CONSTANTS`、`DM_SPAWN_PACK_IDS`、`DM_SPAWN_PACK_CATALOG`、`DM_SPAWN_PACK_BY_ID`、`DM_ARENA_EVENT_KINDS`、`DM_ARENA_EVENT_COSTS`、`DM_BOSS_AGGRESSIONS`、`PveDmActionSchema`、`PveDmAction`、`PackedPveDmSummarySchema`、`PackedPveDmSummary`、`PVE_AGENT_INTERMISSION_DURATIONS`、`isValidFastPveDmSummary`
  - `packages/shared/src/agent/pveContext.ts`：`PackedAgentPveContextSchema`、`PackedAgentPveContext`、`PveHeroAgentActionSchema`、`PveHeroAgentAction`
  - `packages/shared/src/protocol/pveRoomConfig.ts`：`canonicalizePveRoomConfig`（由 `protocol/pve.ts` 重导出，保持零破坏性）
- `@monkeys-law/engine`：
  - `packages/engine/src/sim/pve/objectiveSpawner.ts`：`spawnCorruptedCrystals`、`setupBeaconHoldoutZone`（由 `sim/pve/spawner.ts` 重导出）
  - `packages/engine/src/sim/pve/dmState.ts`：`createPveDmRuntimeState`、`resetDmWaveThreat`、`stepPveDmState`、`packPveDmSummary`、`buildPackedAgentPveContext`
  - `packages/engine/src/sim/pve/dmExecutor.ts`：`executePveDmActionOnWorld`、`openDmCurseWindow`、`expireDmCurseWindowToFallback`
  - `packages/engine/src/state/pveDmDirector.ts`：`executePveDmDirectorAction`、`handleDmCurseWindowIntercept`、`handleDmDisconnectedInWindow`、`concludePveDmMatchIfEligible`
  - `packages/engine/src/state/pveIntermissionAuto.ts`：`initializeAgentIntermissionTimer`、`stepPveIntermissionAutoTick`
  - `MatchMachine.agent` 门面方法（复用 Phase 1 `state/agentControl.ts`）：`matchMachine.agent.executePveDmAction(participantId, action)`、`matchMachine.agent.getPackedAgentPveContext(viewerRole, viewerId)`
  - `MatchSideEffect` 新增事件：`PVE_DM_CURSE_WINDOW_OPENED`、`PVE_DM_THREAT_READY`、`PVE_DM_MATCH_CONCLUDED`
- `@monkeys-law/compiler`：
  - `CompileBossMutatorInput.customCurseWish?: string` 与 `BuildBossMutatorPromptInput.customCurseWish?: string`
- `@monkeys-law/server`：
  - `apps/server/src/rooms/instance/pveDmCoordinator.ts`：`PveDmCoordinator`（承接 DM 诅咒窗口与 `launchBossMutatorCompile` 衔接）
  - `apps/server/src/rooms/instance/pveAuthAndSync.ts`：`isBlockedByConnectedHost`、`mapPveReasonToErrorCode`、`handlePveActionResult`、`handleSyncCampaignProgressMessage`

---

## Task Todos

- [x] **T2.1 前置 350 行安全拆分（零行为变更重构）**：拆分 `packages/shared/src/protocol/pve.ts`（抽出 `pveRoomConfig.ts`）、`packages/engine/src/sim/pve/spawner.ts`（抽出 `objectiveSpawner.ts`）、`apps/server/src/rooms/instance/pveMessageHandlers.ts`（抽出 `pveAuthAndSync.ts`），并在拆分后运行现有测试确认零回归。
- [x] **T2.2 `@monkeys-law/shared` DM 目录与零自由文本观测契约**：新增 `packages/shared/src/agent/pveDm.ts` 与 `pveContext.ts`，定义 `DM_THREAT_CONSTANTS`、4 类克制编队（含 `en`/`zh-CN` 双语名）、4 类可投放天灾、行动 Zod Schema、`PVE_AGENT_INTERMISSION_DURATIONS` 及 `PackedAgentPveContextSchema`；同步更新 `pveSchemas.ts`、`fastPveValidators.ts` 与 `packages/shared/src/index.ts`。
- [x] **T2.3 `@monkeys-law/engine` 确定性 `dmState` 与威胁经济**：在 `sim/world/pveTypes.ts` 扩展 `PveWorldRuntimeState.dmState` 与 DM 副作用枚举；新增 `sim/pve/dmState.ts` 实现波次威胁重置（`min(100, 30 + waveOrder * 10)`）、`+3.0/s` 纯 `matchTick * DT` 回复、冷却衰减及 `packPveDmSummary` / `buildPackedAgentPveContext`；在 `waveInit.ts`、`scrollZones.ts`、`waveEncounters.ts` 与 `sim/snapshot/pveState.ts` 挂载调用。
- [x] **T2.4 `@monkeys-law/engine` DM 四大原语执行器与安全上限**：新增 `sim/pve/dmExecutor.ts`，实现 `spawn_pack`（受 `MAX_ACTIVE_COMBATANTS` 约束并经 `pendingSpawns` 刷出）、`trigger_event`（调用 `triggerArenaEvent`，受 `MAX_ACTIVE_ARENA_EVENTS` 约束并在 `director.ts` 中于 DM 活跃时停用随机天灾排程）、`boss_directive`（在 `bossBehaviors.ts` 中生效集火目标与有界攻击倾向）以及 `submit_curse_wish`（`12s` / `360 ticks` 确定性窗口与超时自动回退）。
- [x] **T2.5 `@monkeys-law/engine` 权限矩阵、幕间自动推进与胜负结算**：在 `state/pveDmDirector.ts` 与 `state/pveIntermissionAuto.ts` 实现 DM 导演编排、单章决斗/多章战役胜负结案（`CAMPAIGN_DEFEAT` 判 DM 胜、`CHAPTER_COMPLETE`/`CAMPAIGN_VICTORY` 判勇者胜）、`WORLD_MAP`/`PVE_TOWN`/`STORY_BRIEFING` Agent 超时兜底推进；更新 `roomRoster.ts`（`rosterQueries.ts`）、`pveDirector.ts`、`pveRuntimeHooks.ts`、`pveTransitions.ts`、`matchLifecycle.ts`、`matchMachine.ts`、`pveTown.ts` 与 `pveWorldMap.ts`，确保 `pve_dm` 严格隔离于勇者幕间动作且纯观战房主不阻塞 Agent 勇者推进。
- [x] **T2.6 `@monkeys-law/compiler` 与 `@monkeys-law/server` Boss 诅咒愿望管线**：在 `packages/compiler` 扩展 `CompileBossMutatorInput` / `buildBossMutatorUserPrompt` 支持经清洗的 `customCurseWish`（沿用 Acorn AST + QuickJS 20-tick 干跑）；在 `apps/server/src/rooms/instance/` 新增 `pveDmCoordinator.ts` 并更新 `pveBossMutator.ts`、`pveDirectorCoordinator.ts`、`pveMachineBridge.ts`、`pveTownMessageHandlers.ts` 与 `sideEffects.ts`，打通 `12s` 诅咒窗口与断线/超时自动回退。
- [x] **T2.7 确定性单元测试与安全回归**：新增/补充 `packages/shared/src/__tests__/pveDmContracts.test.ts`、`packages/engine/src/__tests__/pveDmSimulation.test.ts`（覆盖同种子回放确定性、威胁回复/上限、4 编队 `MAX_ACTIVE_COMBATANTS` 护栏、4 天灾 `MAX_ACTIVE_ARENA_EVENTS` 与预警时长、`12s` 诅咒窗口提交与超时/断线回退、`WORLD_MAP`/`PVE_TOWN` 超时防卡死、单章/全章胜负，以及 **`pve_dm` 与 `spectator` 即使持有 `hostPlayerId` 调用 `SELECT_MAP_NODE`/`ENTER_MAP_NODE`/`PICK_RELIC`/`NEXT_CHAPTER`/`RETRY_CHAPTER`/`SUBMIT_CROSSROADS_BARGAIN` 亦全部返回 `UNAUTHORIZED`** 的防提权回归）以及 `apps/server/src/__tests__/pveDmBossMutator.test.ts`（覆盖 DM 诅咒愿望经 `{ env: {} }` worker 校验、`pveAuthAndSync.ts` 非参战房主阻断守卫与无自由文本观测脱敏断言）。

---

## Verification

- **静态与 350 行门禁校验**：
  - `pnpm lint`（重点确认所有修改/新增非测试文件严格满足 `eslint/max-lines <= 350` 且零 `eslint-disable` 绕过）
  - `pnpm format:check`
  - `pnpm typecheck`
- **分层单元与集成测试**：
  - `pnpm --filter @monkeys-law/shared test`（验证 `PveDmActionSchema`、`PackedAgentPveContextSchema`、`PackedPveStateSchema` 与 `fastPveValidators` 双向一致性及 `en`/`zh-CN` 双语目录完整性）
  - `pnpm --filter @monkeys-law/compiler test`（验证带 `customCurseWish` 的 `compileBossMutator` 仍强制通过 Acorn AST 与 20-tick 沙盒预演，并在失败/无 Key 时确定性回退）
  - `pnpm --filter @monkeys-law/engine test`（验证同 `matchSeed` 两次完整 PvE 勇者 vs DM 跑帧快照字节级确定性、4 大原语成本/冷却/上限、`12s` 诅咒窗口提交与超时/断线回退、幕间超时自动推进、权限隔离与胜负判定）
  - `pnpm --filter @monkeys-law/server test`（验证 `pveDmCoordinator`、`pveBossMutator` B15/B14/B3 竞态防护、DM 断线自动释放诅咒窗口及 `isBlockedByConnectedHost` 观战房主兼容）
- **全仓回归验证**：
  - `pnpm check && pnpm build`
