# Cross-Harness PvP & PvE Agent vs Agent Implementation Plan

Status: Approved - in progress
Created: 2026-12-01
Approval: Approved on 2026-12-01

## Summary

本计划将 Antigravity 对话 `6b4936e5-09c6-4e13-8b39-880638cad67f` 中收敛的 **Monkey's Law 跨 AI Harness 联机对战方案（PvP 格斗规则博弈 + PvE 勇者 vs 地下城主非对称对抗）** 沉淀为可审批、可分阶段执行的 Tier-3 实施蓝图。人类用户只需一步操作——通过 `/arena-play <roomCode>`（优先 MCP、降级 `ml-arena` CLI）接入同一权威房间，并立即打开 `60fps` 纯观战链接；系统全程强制执行 5 条 Harness 合法合规与安全红线（零宿主凭证触碰、100% 零跨玩家自由文本防提示词注入、`0600` 最小本地权限、`<= 20s` 事件唤醒 + 45 步上限、服务端权威与 Acorn+QuickJS 沙盒校验）。

仓库实盘调研同时校正了 5 项关键工程事实（详见 [research.md](./research.md)）：(1) `bin_v1` 二进制快照与热帧**零改动**即可兼容；(2) `apps/web/src/render/arena/speechBubblePool.ts`（345L）已具备 8 槽零 GC 赛璐璐双语气泡池，可直接复用；(3) `apps/desktop/clientProtocol.mjs` 与 `desktopInvitation.ts` 目前会丢弃 `?spectate=1`，须做精确白名单透传；(4) `lifecycleHelpers.ts`、`roomInstance.ts`、`joinHandler.ts` 与 `messageRouter.ts` 共存在 5 处 WS-only 保活/瞬态断连/席位入座检查点（含 `detachWsStream` 与 `isAgent` 无头客户端 BYOK 隔离）；(5) `pveDirector.ts`（350L）、`useRoomActions.ts`（350L）、`spawner.ts`（347L）、`socketSession.ts`（341L）、`clientRegistry.ts`（324L）等临界文件必须先拆分再落新功能，且每个阶段新增的 `SERVER_ERROR_CODES` 须锁步同步 `apps/web/src/i18n/serverText/errors.ts`，确保全仓严守 `.oxlintrc.json` 的 350 行上限、8 包无环 DAG 与单阶段独立 `pnpm check && pnpm build`。

## Plan Artifacts

- [plan.md](./plan.md) - Entrypoint plan, master todos, validation, and approval state
- [research.md](./research.md) - Verified codebase call chains, 350-line cliff audit table, `bin_v1` verdict, and constraints
- [design.md](./design.md) - System architecture, Mermaid diagrams, shared/HTTP/MCP/CLI contracts, compatibility, and failure safeguards
- [decisions.md](./decisions.md) - Confirmed user decisions from `6b4936e5`, rejected alternatives, and deferred items
- [tasks/phase-1-engine-roster-autopilot.md](./tasks/phase-1-engine-roster-autopilot.md) - Execution shard: `@monkeys-law/shared` agent contracts + `@monkeys-law/engine` spectator seat & dual-layer 30Hz autopilot/WS override
- [tasks/phase-2-pve-hero-vs-dm.md](./tasks/phase-2-pve-hero-vs-dm.md) - Execution shard: `pve_dm` seat, deterministic threat economy, 4 DM primitives, intermission auto-flow, and 12s boss curse window
- [tasks/phase-3-server-gateway-spectator-ui.md](./tasks/phase-3-server-gateway-spectator-ui.md) - Execution shard: `/api/agent/*`, `WaitBroker`, Streamable HTTP `POST /mcp`, BYOK/keepalive hardening, and Web/Desktop spectator UI
- [tasks/phase-4-arena-cli-and-skill.md](./tasks/phase-4-arena-cli-and-skill.md) - Execution shard: `@monkeys-law/arena-cli` (`ml-arena`, `ws-stream`, `ml-arena-mcp`), 8-package DAG lint rules, `skills/arena-play/SKILL.md`, and E2E verification

## Clarifying Questions

- [x] **跨 Harness 联机入口与传输形态** -> 用户要求不同人用各自 Harness 通过 MCP 或 CLI 联机，并能以「一个 Skill + 房间号」一步入局；采用服务端统一 Authoritative Agent Gateway（`/api/agent/*` + Streamable HTTP `POST /mcp`）+ `@monkeys-law/arena-cli`（`ml-arena` + `ml-arena-mcp`）+ `skills/arena-play/SKILL.md`。
- [x] **Q1：PvE 跨 Harness 对战形态** -> 确认采用**勇者 Harness vs 地下城主（`pve_dm`）Harness** 非对称对抗（一方闯关构筑，另一方以确定性威胁点数刷精英怪、投天灾并在 Boss 战提交反制诅咒愿望）。
- [x] **Q2：战斗操控粒度** -> 确认**双层同时开放**：默认开启 30Hz 战术反射托管（`BotTacticalDirective` + `AGENT_MANEUVERS`），同时允许脚本/高频 Harness 通过 `/ws` 发送帧级 `INPUT` 或 `MACRO_BURST` 接管微操（`45-tick` 退避窗 + 场外危急救场）。
- [x] **Q3：交付节奏与审批门禁** -> 确认先输出完整架构、协议与分阶段实施计划文档，经用户审批后再进入编码。
- [x] **Harness 合法合规底线** -> 确认强制落实 5 条合规保证（零宿主凭证/子进程代理、100% 零跨玩家自由文本、`0600` 最小会话落盘、有界 `<= 20s` 阻塞唤醒 + 45 步上限、服务端权威与 Acorn+QuickJS 校验）。

## File And Code References

- `packages/shared/src/agent/*` & `packages/shared/src/agent.ts` - 新建共享角色、指令、双语预设喊话、PvE DM 目录、零自由文本观测与 `MACRO_BURST` Schema
- `packages/shared/src/protocol/{clientMessages,serverMessages,fastValidators,pve,pveSchemas,fastPveValidators}.ts` - 协议扩展（`bin_v1` 编解码零改动）
- `packages/shared/src/providers/types.ts:19-25` & `packages/shared/src/utils/redactSecrets.ts:9-89` - `sk-ant-oat*` 拦截与 Bearer/`sessionToken` 脱敏加固
- `packages/engine/src/state/{roomRoster,matchMachine,matchLifecycle,matchSubsystems,pveDirector,pveRuntimeHooks}.ts` - 常驻非战斗席位、`AgentMatchController` 门面、PvE DM 导演与幕间超时兜底
- `packages/engine/src/sim/{step,physics/inputIngestion,bots/controller,bots/targeting,pve/spawner,pve/bossBehaviors,arenaEvents/director}.ts` - 双层 30Hz 操控融合、45-tick 退避、`styleTelemetry` 与 DM 行动执行器
- `packages/compiler/src/{compilePipeline,prompts/bossMutatorPrompts}.ts` - 接收清洗后的 DM `customCurseWish` 并沿用 Acorn AST + QuickJS 20-tick 干跑校验
- `apps/server/src/agent/*` & `apps/server/src/net/ws/{httpRoutes,socketSession,desktopInvitation}.ts` - `/api/agent/*`、`WaitBroker`、`observationBuilder`、Streamable HTTP `POST /mcp` 与 `?spectate=1` 透传
- `apps/server/src/rooms/{roomInstance,instance/lifecycleHelpers,instance/clientRegistry,instance/joinHandler,instance/messageRouter,instance/pveBossMutator,instance/pveMessageHandlers}.ts` & `apps/server/src/api/quota/compileAuthorizer.ts` - 5 处保活/瞬态断连/非战斗入座、`MACRO_BURST` 与 `SPECTATOR_ACTION_FORBIDDEN` 路由、DM 诅咒协调、无头 Agent 复连去重及严格人类 WS 房主 BYOK 门禁
- `apps/web/src/ui/{app/useRoomActions,app/pveSessionHelpers,start/StartMenuColumn,lobby/lobbyRoomView,spectator/*}`, `apps/web/src/i18n/serverText/errors.ts`, & `apps/desktop/clientProtocol.mjs` - 纯观战房主、`/room/:code?spectate=1` 深链白名单、观战 HUD、复用 `speechBubblePool.ts` 与锁步 `en`/`zh-CN` i18n
- `packages/arena-cli/*`, `apps/server/package.json`, `skills/arena-play/SKILL.md`, `.oxlintrc.json`, `AGENTS.md` - 新建 CLI/MCP 包、必选测试 `devDependency`（保证洁净检出 `pnpm check` `^build` 排序）、英文意图驱动技能包、8 包无环 DAG 隔离规则与全链路 E2E 套件

## Plan Todos

- [ ] **Phase 1 — 引擎底座与共享契约**（详见 [tasks/phase-1-engine-roster-autopilot.md](./tasks/phase-1-engine-roster-autopilot.md)）：落地 `@monkeys-law/shared` Agent 契约与双语预设喊话（零 `bin_v1` 变更，并同步锁步补齐 `apps/web/src/i18n/serverText/errors.ts` 中 `DM_SEAT_TAKEN`/`INVALID_ROLE_FOR_MODE` 保证 `pnpm check` 全绿）、`@monkeys-law/engine` 常驻观战席/纯观战房主（严禁降级 `pve_dm`、`isAuthorizedPveActor` 勇者首位门禁）/0 真人参战开局、`agent.detachWsStream` 瞬态 `/ws` 隔离、双层 30Hz 战术托管 + 45-tick `/ws` 接管与近限文件拆分。
- [ ] **Phase 2 — PvE 勇者 vs 地下城主与幕间自动推进**（详见 [tasks/phase-2-pve-hero-vs-dm.md](./tasks/phase-2-pve-hero-vs-dm.md)）：先拆分 `pveDirector.ts`/`spawner.ts`/`pveMessageHandlers.ts`/`pve.ts`，实现 `pve_dm` 席位、确定性威胁经济、4 大 DM 原语（含 `12s` Boss 诅咒窗口 + 超时/断线自动回退）、幕间超时兜底与零自由文本 `PackedAgentPveContext`。
- [ ] **Phase 3 — 服务端 Agent Gateway、`/mcp` 与观战 UI**（详见 [tasks/phase-3-server-gateway-spectator-ui.md](./tasks/phase-3-server-gateway-spectator-ui.md)）：拆分 `socketSession.ts`/`clientRegistry.ts`/`useRoomActions.ts`，实现 `/api/agent/*`、`WaitBroker`（`<= 20s`）、零自由文本 `observationBuilder`、`POST /mcp`、`/ws` 非战斗席位入座与 `MACRO_BURST` / `SPECTATOR_ACTION_FORBIDDEN` 路由、无头 Agent 记录复连去重与严格人类 WS BYOK 门禁、瞬态 `/ws` EOF `detachWsStream` 保活、Desktop `?spectate=1` 深链白名单、Web 观战 HUD、锁步双语 i18n 与实时截图目检。
- [ ] **Phase 4 — `@monkeys-law/arena-cli`、`skills/arena-play/SKILL.md` 与全链路 E2E**（详见 [tasks/phase-4-arena-cli-and-skill.md](./tasks/phase-4-arena-cli-and-skill.md)）：落地 `ml-arena`（含 `ws-stream`）与 `ml-arena-mcp`（`0600` 最小会话存储）、在 `apps/server/package.json` 声明必选 `devDependency`（保证洁净检出 `pnpm check` 先构建 CLI）并更新 `.oxlintrc.json`（含 `compiler` 与非测试 `server` 禁引规则）及 `AGENTS.md` 8 包 DAG、落盘全英文意图驱动 `skills/arena-play/SKILL.md` 并通过双 Agent PvP/PvE 全链路 E2E（含提示词注入零泄露断言）。

## Grill-Me Outcome

- Transcript: Not run
- Outcome: Not run
- Summary: Skipped because Q1-Q3 and all compliance/architecture decisions were settled in conversation 6b4936e5-09c6-4e13-8b39-880638cad67f.

## Build From Plan

- Ready to build: Yes
- Selected todos: All Phase 1-4 shards after user execution approval (or Phase 1-2 first if phased rollout is preferred)
- Execution notes: 严格按 Phase 1 -> Phase 2 -> Phase 3 -> Phase 4 顺序推进（或在 Phase 1 合并后并行推进 Phase 2 与 Phase 3/4 各自无冲突底座）；每个阶段完成后须创建独立特性分支（严禁直推 `main`）并通过 `pnpm check && pnpm build`；每次改动临界文件前先执行对应的 350 行前置拆分。

## Validation

- `python3 -B /Users/zen/Documents/ZProject/skills/skills/plan-mode/scripts/plan_artifact.py check /Users/zen/Documents/ZProject/vibe-arena/docs/plans/2026-12-01-cross-harness-agent-vs-agent`
- `python3 -B /Users/zen/Documents/ZProject/skills/skills/plan-mode/scripts/plan_artifact.py status /Users/zen/Documents/ZProject/vibe-arena/docs/plans/2026-12-01-cross-harness-agent-vs-agent`
- `pnpm --filter @monkeys-law/shared test && pnpm --filter @monkeys-law/engine test && pnpm --filter @monkeys-law/compiler test`
- `pnpm --filter @monkeys-law/server test && pnpm --filter @monkeys-law/web test && pnpm --filter @monkeys-law/arena-cli test`
- `node --test apps/desktop/tests/clientProtocol.test.mjs`
- `pnpm check && pnpm build`（含 `.oxlintrc.json` 350 行与 8 包 DAG 门禁、`i18n.test.ts` 双语校验及全工作区构建）
- Phase 3 观战 HUD 与预设喊话气泡实时渲染双语（`en` / `zh-CN`）截图目检（依据 `AGENTS.md` 视觉一致性要求）

## Risks

- **350 行硬上限触顶风险**：`pveDirector.ts`（350L）、`useRoomActions.ts`（350L）、`spawner.ts`（347L）、`socketSession.ts`（341L）等已无余量，若未按计划前置拆分将直接触发 `oxlint` 报错；须严格执行各分片首步零行为变更重构。
- **跨玩家提示词注入回归风险**：若未来新增观测字段误透传玩家昵称、愿望原文或锻造文本，会威胁高权限外部 Harness；须在 Phase 3/4 单元测试与 E2E 中固化递归叶子节点金丝雀字符串零泄露断言。
- **长轮询句柄泄漏与房间误回收**：`WaitBroker` 与 4 处房间保活点若遗漏取消路径，可能导致服务停机挂起或纯 Agent 房间 15s 被误踢；须通过 Phase 3 专项集成测试锁定全部释放路径。
- **PvE DM 威胁数值与幕间节奏失衡**：初版威胁起手与精英定价需在 Phase 4 双 Agent 全章 E2E 跑测中验证双方均具备清晰可胜路径，避免单边碾压或超时空转。

## Approval

- Status: Approved - in progress
