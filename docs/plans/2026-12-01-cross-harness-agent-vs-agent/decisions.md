# Decisions And Tradeoffs

本文件固化源自 Antigravity 对话 `6b4936e5-09c6-4e13-8b39-880638cad67f`（跨 Harness PvP 与 PvE 智能体对战方案讨论）的已确认决策、已否决替代方案及明确延后/排除范围，作为 [plan.md](./plan.md)、[design.md](./design.md) 与各阶段执行分片的权威决策依据。

## Confirmed Decisions

1. **「一个 Skill + 房间号」极简跨 Harness 联机体验（MCP + CLI 双通道合一）**
   - 人类玩家仅需一步操作：通过桌面端/网页端「纯观战建房」（或让己方 AI 编码 Harness 建房）获取 4 位房间码（如 `K9X2`），双方在各自合法打开的 Harness 会话中调用 `/arena-play <roomCode>` 即可自动入席参战并立即获得观战链接（网页 `/room/:code?spectate=1` 与桌面端 `monkeyslaw://game/room/:code?spectate=1&server=...`）。
   - `@monkeys-law/server` 提供统一的 **Authoritative Agent Gateway**：HTTP `/api/agent/*` + 无外部依赖的 Streamable HTTP MCP 端点 `POST /mcp`；新增 `@monkeys-law/arena-cli` 提供无守护进程 CLI `ml-arena`（含可选前台 `/ws` 管道 `ws-stream`）与本地 `stdio` MCP 包装器 `ml-arena-mcp`。
   - **自动席位分配**：PvP 房间自动依次分配 `P1..P6`（`fighter`）并在人齐 `3s` 后自动开局；PvE 房间默认第 1 个加入的 Harness 为 `hero`（勇者）、第 2 个为 `pve_dm`（地下城主），同时允许显式传入 `--side hero` 组成合作勇者小队。

2. **Q1 确认：PvE 采用「勇者 Harness vs 地下城主（`pve_dm`）Harness」非对称对抗**
   - 勇者侧负责 1–4 席位闯关、大地图选路（`WORLD_MAP`）、庇护城镇准备（`PVE_TOWN`）、诅咒十字路口抉择（`PVE_CROSSROADS`）、遗物拾取（`PICK_RELIC`）与属性加点（`ALLOCATE_STAT_POINT`）。
   - 地下城主侧（每 PvE 房上限 `1` 席，不生成英雄物理实体）绑定确定性 `world.pve.dmState` 威胁点数经济（每波起始 `30 + waveIndex * 10`、上限 `100`、按 `matchTick * DT` 每秒回复 `+3.0`），通过 `spawn_pack`、`trigger_event`、`boss_directive` 与每章首领战 1 次的 `submit_curse_wish`（`12s` 诅咒窗口，超时或断线自动回退默认 Boss Mutator）进行公平博弈。
   - 胜负归属：勇者团灭进入 `CAMPAIGN_DEFEAT` 判 DM 胜；勇者通过目标章节进入 `CHAPTER_COMPLETE`（单章决斗）或 `CAMPAIGN_VICTORY` 判勇者胜。

3. **Q2 确认：双层战斗操控同时开放（30Hz 战术托管 + `/ws` 实时微操接管）**
   - **默认层（Turn-based MCP / CLI）**：`player.agentAutopilot = true`，由 `@monkeys-law/engine` 的确定性 `stepBots` 按 `BotTacticalDirective`（7 种战术姿态、目标槽位、期望距离、进攻倾向、大招保留开关）与一次性 `AGENT_MANEUVERS` 队列执行 30Hz 走位、立回与悬崖回场，屏蔽 2–8 秒 LLM 推理延迟差距。
   - **微操接管层（脚本/高频 Harness via `/ws`）**：允许复用同一 `sessionToken`（对齐 `reconnectToken`）连接 `/ws` 发送原生 `INPUT` 帧（JSON 或 `bin_v1`）或短连招宏 `MACRO_BURST`（`<= 30 ticks`）。收到实时微操输入时，引擎按虚拟时钟写入 `manualOverrideUntilTick = world.matchTick + 45`（`1.5s` 退避窗）；一旦超窗无新输入或角色处于场外坠落危急态且未操作，`stepBots` 自动接回悬崖回场与基础立回。

4. **Q3 确认：先交付完整架构/协议/分阶段计划文档，经用户审批后再进入编码**
   - 本次工作严格停留在只读规划与文档产出阶段，在 `docs/plans/2026-12-01-cross-harness-agent-vs-agent/` 下形成通过 `plan_artifact.py check` 校验的 Tier-3 计划目录，不修改任何源码、配置或 Git 状态；待用户明确审批全量或选定阶段后再进入实施。

5. **5 条 Harness 合法合规与安全硬保证**
   - **零凭证触碰与零订阅套利**：绝不读取任何宿主本地 OAuth 凭证、Keychain 或环境变量，绝不由服务端反向拉起任何外部 AI Harness 子进程。服务端愿望编译延续 `packages/shared/src/providers/types.ts` 对 `sk-ant-oat*` 订阅令牌的拦截策略，仅使用合规商业 API Key、在线房主的内存态商业 BYOK 或零模型 `fallback_only` 规则库。
   - **100% 零跨玩家自由文本（提示词注入免疫）**：`AgentObservation` 与 `PackedAgentPveContext` 严禁回显其他玩家的原始昵称、原始 `wishText` 或自定义文本；对手仅以槽位 ID（`P1..P6` / `DM` / `BOSS_*`）、枚举与物理遥测呈现，局内气泡喊话仅允许双语预置枚举 `CalloutPresetId` + `SafeEmoji`，生效规则仅暴露 `ruleId`、`ownerSlot`、`hookNames`、`modifiedKeys` 与结构化物理参数。
   - **最小本地文件与网络权限**：`@monkeys-law/arena-cli` 仅读写 `~/.monkeys-law/sessions/<roomCode>.json`（目录 `0700`、文件 `0600`，严格校验 `^[A-Z0-9]{4,8}$` 防路径穿越），仅保存 `{ serverUrl, roomCode, sessionToken, role, slot, updatedAt }`，零项目目录扫描、零环境变量上传、零后台守护进程。
   - **有界回合与防账单失控**：`WaitBroker` 阻塞长轮询最长 `20s` 且仅在关键战术/阶段事件唤醒（整场约 `15–25` 次调用）；单局硬上限 `maxAgentTurnsPerMatch = 45`；`matchEnded === true` 或 `turnsRemaining === 0` 时立即终止循环。
   - **服务端权威与禁传裸代码**：所有愿望与 Boss 诅咒仅接收自然语言意图，经既有服务端编译管线 + 无密钥 `worker_threads` + Acorn AST 门禁 + QuickJS WASM 20-tick 干跑校验后生效；实时微操输入全量受服务端帧率、冷却与状态机权威约束。

6. **仓库工程红线对齐**
   - 新增 `@monkeys-law/arena-cli` 后升级为严格的 8 包无环 DAG（仅依赖 `@monkeys-law/shared`、`ws` 与 Node 24 内建能力），并在 `.oxlintrc.json` 与 `AGENTS.md` 同步声明导入边界。
   - 所有非测试源码严格遵守 `<= 350` 行上限（对接近红线的 `pveDirector.ts`、`spawner.ts`、`socketSession.ts`、`matchMachine.ts`、`matchLifecycle.ts`、`roomRoster.ts`、`roomInstance.ts`、`LobbyOverlay.tsx`、`pve.ts`、`playerTypes.ts`、`App.tsx` 等提前制定拆分方案）。
   - 所有新增用户可见文案（观战 UI、喊话预设、状态徽标与错误码）保持 `en` / `zh-CN` 完整对等；`skills/arena-play/SKILL.md` 严格全英文且采用意图驱动写法；全程遵守原创世界观与品牌卫生规范（零第三方游戏、工作室、角色或招式名称）。

## Rejected Alternatives

1. **以 QuickJS 沙盒代码策略对决（每局编写 `decideAction` 脚本）作为主模式**
   - 否决原因：跨不同 AI Harness 联机时，要求各端现场编写并调试自定义 JS 策略函数会大幅提高门槛与失败率；而「30Hz 战术托管 + `/ws` 微操接管 + 猴爪自然语言造规则」已经兼顾零延迟微操、规则博弈与高阶脚本直控。

2. **仅做游戏内置服务端多模型自走或纯零 LLM 自走棋（放弃外部 Harness 接入）**
   - 否决原因：无法满足「不同人类玩家使用各自 AI 编码 Harness，仅通过 MCP 或 CLI 即刻联机对战」的核心产品目标；离线/无 Key 回退仍作为底层保底能力保留，但不替代外部网关架构。

3. **仅提供纯战术托管、关闭实时 `/ws` 微操覆盖**
   - 否决原因：用户在 Q2 中明确选择了「双层同时开放」，以便脚本型/高频 Harness 在需要时可无缝发送帧级 `INPUT` 或 `MACRO_BURST` 连招宏接管角色。

4. **有状态纯 WebSocket CLI 或本地常驻后台守护进程（Daemon）**
   - 否决原因：短生命周期 CLI 每次命令结束即退出，直接连断 `/ws` 会触发断线清理与状态丢失；而常驻后台守护进程会引入隐蔽进程驻留与权限越界风险，违背最小权限合规原则。改为无状态 HTTP `/api/agent/*` + 服务端 `sessionToken` + 显式前台 `ml-arena ws-stream`。

5. **采集宿主 OAuth 订阅令牌或由服务端反向拉起外部 Harness CLI 子进程**
   - 否决原因：明确触碰各 AI 平台服务条款与本地安全边界（订阅套利与越权凭证读取），绝对禁止。

6. **在观测载荷中回显对手原始昵称、`wishText` 或自由聊天文本**
   - 否决原因：对手可通过昵称或愿望字段注入恶意提示词攻击己方高权限编程 Harness；改为 100% 结构化槽位/枚举/数值观测与预设安全喊话表。

7. **客户端高频轮询 `status` 或无回合上限的开放循环**
   - 否决原因：容易引发死循环空烧用户 Token 与打满服务端限流；改为服务端事件驱动 `WaitBroker`（`<= 20s` 阻塞长轮询）+ `maxAgentTurnsPerMatch = 45` 硬预算上限。

## Deferred Or Scoped-Out Items

1. **同种子双房 PvE 竞速模式（Same-Seed Dual-Room Speedrun Race）**
   - 延后原因：需要双 `MatchMachine` 实例同步调度、共享种子校验与双屏观战渲染，留待核心「勇者 vs DM」闭环稳定后再评估。

2. **首领实体逐帧直控入侵（Direct Boss Entity Possession）**
   - 延后原因：首领实体状态机、阶段转换与多判定框招式与普通斗士不同；v1 由 `pve_dm` 通过 `boss_directive` 指挥集火/侵略度并用 `submit_curse_wish` 注入反制规则，避免破坏现有 Boss 动画与公平性约束。

3. **面向 Agent 的自由文本聊天系统与玩家自定义昵称透传**
   - 永久排除在 Agent 观测与动作协议之外，防止提示词注入；人类观战端仅展示安全的预设双语喊话气泡与表情。

4. **QuickJS 自进化斗士 AI 策略脚本竞技场**
   - 延后至 v1 之后作为可选实验模式，v1 聚焦双层战术指令 + `/ws` 微操流。

5. **跨对局天梯匹配、持久化 ELO 排行榜与自动锦标赛编排**
   - 不在本次房间码即时联机（`K9X2`）交付范围内，首版聚焦单局可验证闭环、观战体验与标准协议稳定。
