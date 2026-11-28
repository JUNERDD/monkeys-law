# Monkey's Law Ink Forge (Sketchcraft) PvP & PvE Plan

Status: Draft - awaiting approval
Created: 2026-11-28
Branch: `feat/ink-forge-sketchcraft`
Approval: Awaiting user decision on open product questions and execution scope (Phase 1 MVP vs Full Phase 1–4)

## Summary

本计划为 **Monkey's Law** 设计并落地 **「灵墨锻造 / 粉笔幻械」（Ink Forge / Sketchcraft）** 双层玩法体系（方案 D），将**局内零延迟手绘速写与剥离实体化（Sketch-and-Peel）**、**形状驱动的物理与数值调制**、**粉笔统一资源经济**，以及 **Monkey's Law 独有的猴爪 AI 裁判 + QuickJS WASM 沙盒** 深度融合，并规划其向 **Co-op Story Campaign（PvE 2.5D 横版清版与支线平台关）** 的统一延展方案。

### 核心设计原则（对齐仓库约束）

1. **原创世界观与美术一致性**：全链路使用 Monkey's Law 原创设定（**灵墨粉笔 / 涂鸦锻造 / 猴爪蓝图**），渲染严格遵循 `apps/web/src/render/mascot/celArtStyle.ts` 的手绘 2D 赛璐璐矢量语言（`CEL_INK = '#181412'`、`2.6–3.6px` 圆角描边、双色 cel 填充、无混合 AI 位图贴图），并通过 `OffscreenCanvas` 缓存保证 60fps 零热路径分配。
2. **双层时延解耦**：
   - **局内实时层（0ms 远端延迟）**：纯本地确定性几何特征识别器（位于 `packages/shared`），客户端实时预览、抬笔发送单条离散消息、服务端权威复算，离线单人 Web Worker（`SoloSessionHost`）与无 API Key 房间 100% 完整可用。
   - **局间/局外创意层（异步 AI 赋能）**：在回合间 `WISH_PHASE`、大厅工坊及 PvE 十字路口/城镇工坊中，允许玩家精细手绘专属蓝图（武器、机关或 PvE 灵伴），接入现有多厂商 LLM 管线（可选多模态识图 + 无 Key 几何自动合成）与 `worker_threads`（`{ env: {} }`）+ QuickJS WASM 验证池，赋予猴爪式喜剧词条与平衡副作用。
3. **30Hz 确定性与带宽纪律**：所有粉笔回复、构筑物耐久衰减、剥离动画计时均基于单调虚拟时间 `matchTick * DT` 与确定性 PRNG；绝不把完整笔迹塞进 30Hz `InputFrame` 或每帧快照，而是通过一次性 `SKETCH_DEFINED` 事件同步压缩矢量路径（RDP 抽稀 ≤32 点），高频二进制快照（`bin_v1`）仅携带 2 个紧凑可选字段（完美落在 `snapshotPlayers.ts` 剩余的 2 个 `u32` 可选位内）。
4. **严格无环包依赖与 350 行文件上限**：所有新增模块按单职责拆分（每非测试文件 ≤350 行），严守 `shared -> engine / sandbox -> compiler -> server / web` 无环 DAG 及安全红线（零前端密钥、零客户端执行不可信 JS）。

---

### 方案 D（PvP 灵墨大乱斗 `sketch_brawl`）完整架构

#### 1. 双层玩法闭环数据流

```mermaid
flowchart LR
  subgraph InMatch["局内实时层 (0ms 本地确定性, 30Hz 权威仿真)"]
    WebCanvas["Web Canvas 绘图叠加层<br/>鼠标速写 / 手柄轮盘+拉扯"] -->|"RDP 抽稀 <=32 点"| ClientPreview["本地共享识别器预览<br/>packages/shared/sketch"]
    ClientPreview -->|"COMMIT_SKETCH 离散 WS 消息"| EngineSketch["服务端/Worker 权威解析<br/>扣减粉笔 + 数值 Clamp + 生成造物"]
    EngineSketch -->|"一次性 SKETCH_DEFINED 广播"| SpriteBake["客户端 OffscreenCanvas 烘焙<br/>CEL_INK + 粉笔质感缓存"]
    EngineSketch -->|"30Hz bin_v1 快照 (仅 chalk + heldSketchId)"| WebRender["60fps 手持武器/场景构筑渲染"]
  end

  subgraph BetweenRounds["局间/局外创意层 (异步 AI 猴爪锻造)"]
    ForgePad["回合间画板 / 蓝图工坊<br/>手绘 + 可选命名"] -->|"SUBMIT_SKETCH_BLUEPRINT"| ServerCoord["Room 异步协调器<br/>BYOK / 免费池 / 几何兜底"]
    ServerCoord -->|"多模态识图或轮廓描述"| LlmApi["多厂商 LLM 适配层<br/>packages/compiler"]
    LlmApi -->|"无密钥 worker_threads"| VerifyPool["Acorn AST + 20-tick 干跑校验"]
    VerifyPool -->|"绑定 blueprintId + 猴爪词条"| BlueprintSlot["玩家本局快捷拓印蓝图槽 (1-2 槽)"]
    BlueprintSlot -.->|"局内高额粉笔一键/一笔拓印撕下"| EngineSketch
  end
```

#### 2. 局内实时交互：速写、剥离与形状驱动数值

- **操作入口与双端公平性**：
  - **键鼠端**：按住专用速写键（建议默认 `V` / `Tab` / 鼠标侧键，支持设置页自定义改键）激活半透明粉笔准星与舞台绘图叠层，左键拖拽绘制一笔（或短窗口 `0.45s` 内补画第 2 笔配件），松手立即提交；绘制期间 `A/D/W/Space` 仍保持基础移动与跳跃不锁死，角色周身展开半透明「灵墨护圈」（可格挡 1 次轻击，受重击打断并散落粉笔灰进入 `0.8s` 短冷却）。
  - **手柄端**：按住 `LB/L1` 打开 6 向速写快捷轮盘选择造物类别，推拉右摇杆控制「尺寸缩放与朝向角度」，松手即生成对应规格与手绘感轮廓，享受完全一致的尺寸-数值-粉笔联动公式与均衡延迟。
- **粉笔统一经济（`chalk: 0..100`）**：
  - 初始 `60`，自然恢复 `6.5 / s`（纯 `matchTick * DT` 计算）；近战命中对手 `+6`、打破舞台箱子/对手粉笔造物掉落「粉笔块」拾取 `+18`、靠近舞台实心墙面/背景板绘制享 `-25%` 粉笔折扣并触发经典**「从墙面撕下立体化（Peel-to-Equip）」**动效。
  - **构筑物防刷屏配额**：单名玩家场上最多同时存在 `3` 个粉笔场景构筑（平台/墙/跳板），超出时自动擦除最早一个（播放橡皮擦粉尘消散特效）；全房硬上限纳入 `MAX_STAGE_PLATFORMS` 预算（保留动态槽位池，避免破坏现有固定舞台平台）。
- **基础手势识别与「形状即属性」公式（位于 `packages/shared`）**：

| 手势/几何特征 | 识别目标 | 映射到现有引擎机制 | 尺寸与比例动态调制（服务端严格 Clamp） | 粉笔消耗 |
| :--- | :--- | :--- | :--- | :--- |
| **水平长线**（斜率 `< 20°`，无闭合） | **灵墨临时平台** | `PackedPlatform` (`kind: 'crumbling'`, `passThrough: true`, 带 `ownerPlayerId` 与 `ttlTicks`) | 线越长 → 平台越宽 (`90..260px`)、寿命略短；极短横线 = 低耗空中救场踏脚板 | `15–32` |
| **竖直/微弧线**（斜率 `> 65°`） | **灵墨屏障墙** | `PackedPlatform` (`kind: 'breakable_wall'`, 阻挡弹道与击退路径) | 线越高 → 墙越高 (`70..180px`)、耐久越高 (`25..65 HP`)；带弧度可反射 1 次轻型弹道 | `20–38` |
| **V 字 / 倒 V / 向上螺旋** | **灵墨弹簧垫** | `PackedPlatform` (`kind: 'spring'`) | 开口越大 → 垂直弹射初速度越强 (`1.0x..1.45x`)，触发 3 次或 `10s` 后消散 | `22–35` |
| **细长棒/斜刃轮廓**（高长宽比、一端细） | **近战粉笔刃/重锤** | 泛化 `WeaponDef.meleeSpec`（`katana` / `hammer` / `greatsword` 参数模板） | 头部占比大 → 偏重锤（高击飞、`breaksTerrain`、移速 `0.90x`）；细长 → 偏太刀（快出招、低前摇、范围长） | `25–50` |
| **L 形 / 枪械折线轮廓** | **粉笔射线枪 / 电磁炮** | 泛化 `blasterSpec` / `railgunSpec` | 枪管越长 → 弹速越快、后坐力/前摇越大；上方补画小圆（第 2 笔瞄准镜）→ 激光预瞄线 + 弹速 `+25%` | `28–55` |
| **闭合圆形 / 圆形+引线** | **粉笔炸弹 / 粘性雷** | 泛化 `bombSpec` / `mineSpec` | 圆半径越大 → 爆炸半径 (`75..135px`) 与击飞越大、投掷距离越短；内部画叉 → 落地感应地雷 | `24–45` |
| **快捷印章 / 双圈手势** | **拓印专属猴爪蓝图** | 召唤本局局间锻造的专属蓝图武器/机关 | 完整继承蓝图 AI 猴爪词条与自定义手绘矢量贴图，高耗高回报 | `65–85` |

- **局间「猴爪蓝图锻造」（扩展 `WISH_PHASE` 与大厅工坊）**：
  - 在 `sketch_brawl` 模式下，回合间 `WISH_PHASE` 提供双页签：**「规则许愿」**（原有自然语言改规则）与**「灵墨锻造」**（15 秒快速画板 + 可选 ≤32 字命名）。
  - **AI 猴爪编译与无 Key 兜底**：
    - 存在可用 LLM（BYOK 或平台免费池）时，优先将简化矢量 SVG/压缩 256×256 PNG（在支持 Vision 的 Provider 上）或结构化几何特征摘要（在纯文本 Provider 上）发送给猴爪裁判，生成：双语名称、吐槽评语、基础武器家族、合法边界内的数值修正系数、以及可选的受控 QuickJS 触发钩子（如“命中时召唤 1 只报应鸭”或“第 3 枪反向把自己轰飞”，必须通过现有 Acorn AST + 20-tick 干跑校验）。
    - 无 Key、额度耗尽或离线单人模式时，自动走 `packages/shared` 确定性**几何锻造合成器**（根据线条复杂度、对称度、闭合区数量确定性组合双语喜剧名 + 预设猴爪词条库），确保零阻塞、零报错。
  - **可分享蓝图与规则卡组**：蓝图矢量路径（≤48 点，约 `< 400B`）与元信息可随 `RuleDeckSnapshot`（新增可选 `sketchBlueprints` 字段或独立表）保存为服务端快照，支持 `/?deck=<id>` 分享复玩。
- **公共房间内容安全与视觉规整**：
  - 房间配置新增 `sketchDisplayMode: 'stylized' | 'raw'`（公共/默认房为 `'stylized'`：将玩家笔迹按识别骨架自动润色为手绘漫画感武器/道具轮廓，保留长短胖瘦与配件但规避不雅图形；好友私密房房主可切换 `'raw'` 完整展示原汁原味手绘涂鸦）。

---

### PvE 合作战役模式落地头脑风暴与可行方案

调研现有 PvE 代码后发现，**PvE 模式已具备极其成熟的基础设施**，灵墨玩法不仅能落地，而且能显著增强 PvE 的动作策略深度与联机配合趣味：

#### 现有 PvE 基础资产盘点

- **主线 16 章 2.5D 横版清版（Belt-Scroller）**：已具备 `beltPlane`（`minZ..maxZ` 纵深车道 `z`）、`scrollZones` 锁屏战区（清怪、`gate_breach` 破城门、`outpost_defense` 前哨坚守、`wayfarer_camp` 营地救援、`boss_arena` 首领战）、英雄 `mana / maxMana` 法力循环（[magicSystem.ts](file:///Users/zen/Documents/ZProject/vibe-arena/packages/engine/src/sim/pve/magicSystem.ts)）及可破坏物件（箱子、火药桶、城门、投石机）。
- **支线 4 个 Side Quest**：直接运行在 2D 平台舞台布局上，物理规则与 PvP 完全同源。
- **AI 锻造装备与持久化**：已存在 [ForgedPveGearSchema](file:///Users/zen/Documents/ZProject/vibe-arena/packages/shared/src/campaign/armoryTypes.ts#L48-L65)（`slot: 'weapon' | 'companion'`、元素、属性增量、猴爪诅咒）、**诅咒十字路口（`PVE_CROSSROADS`）** 自由许愿锻造（[pveCrossroads.ts](file:///Users/zen/Documents/ZProject/vibe-arena/packages/engine/src/state/pveCrossroads.ts)），以及 **庇护城镇（Sanctuary Town）** NPC/商铺/悬赏系统。

#### PvE 五大高契合度落地方向

```mermaid
flowchart TD
  SharedCore["共享灵墨核心 (packages/shared + engine)<br/>确定性几何识别 · 矢量缓存 · 粉笔/灵墨规则"]
  SharedCore --> PvpMode["PvP: 灵墨大乱斗 (sketch_brawl)<br/>2D 平台速写 · 抢墙撕械 · 局间猴爪蓝图"]
  SharedCore --> PveBelt["PvE 主线: 2.5D 清版战地灵墨<br/>投影到当前 z 轴车道 · 与法力/MAG 联动"]
  SharedCore --> PveForge["PvE 养成: 城镇/十字路口手绘神兵与灵伴<br/>ForgedPveGear 挂载自定义矢量外显"]

  PveBelt --> B1["1. 前哨坚守画路障墙 & 弹射聚怪阵"]
  PveBelt --> B2["2. 破城门/Boss 蓄力期画重锤或激光盾破招"]
  PveBelt --> B3["3. 倒地队友周围画护圈加速复活"]
  PveBelt --> B4["4. 画高台垫脚够到隐藏彩蛋机关"]
  PveForge --> F1["手绘永久主武器外观 + 猴爪诅咒词条"]
  PveForge --> F2["手绘漂浮灵伴 (Spirit Companion) 跟随发射法球"]
```

1. **PvE 战地速写（与 `mana` / `MAG` 深度融合，不新增冗余资源条）**：
   - 在 PvE 中直接复用英雄已有的 `mana`（或作为“灵墨魔力”双用，近战命中 `grantManaOnMeleeHit` 回蓝 → 切手绘释放战术构筑/临时重武），瞬间盘活 `MAG` 属性流派与城镇料理回蓝 Buff。
   - **2.5D 纵深适配**：画出的路障墙、弹簧聚怪阵与治疗护圈自动锁定在绘制者当前 `z` 车道（`isWithinZLane` 判定，墙体横跨 `±52` `z` 宽度），避免 2.5D 屏幕坐标歧义；在 2D 支线关则 100% 复用 PvP 平台物理。
   - **联机 Co-op 专属化学反应**：
     - **路障守点**：`outpost_defense` 战区画灵墨路障封锁敌兵冲锋线，远程队友站墙后输出；
     - **涂鸦救人**：队友倒地（`downedReviveProgress`）时画闭合大圆形成短暂「灵墨庇护圈」，抵挡杂兵打断并将拉人速度提升 `+50%`；
     - **队友接力撕墙**：A 队友用蓝在墙上画一把破门重锤不取下，B 队友路过按下交互/拾取直接撕下挥砸 `castle_gate`！
2. **城镇 & 十字路口「手绘永久神兵 / 手绘灵伴」**：
   - 最小改动即可产出极强记忆点：为 `ForgedPveGearSchema` 增加可选 `sketch?: SketchVectorAsset` 字段，在 `PVE_CROSSROADS` 许愿界面与城镇铁匠 NPC 增加**「亲手绘制外观」**画板。
   - 玩家不仅能手绘自己带进全部 16 章的**永久主武器**，还能手绘一只奇形怪状的**漂浮灵伴（`slot: 'companion'`）**——例如随手画一只墨水小猫/香蕉飞龙，AI 编年史官给它起名、定元素、附带一条猴爪趣味副作用，随后这只你亲手画的小生物会全程漂浮在角色身旁发射法球！
   - 持久化复用现有 `SyncCampaignProgressMessageSchema.forgedGear`（上限 24 件，单件矢量路径 ≤32 点，体积可控在几 KB 内）。
3. **Boss 机制双向互动（后期扩展）**：
   - Boss 释放横扫激光或陨石前，地面/空中浮现虚线提示，小队画出灵墨屏障可格挡激光并触发 Boss 失衡硬直；高难度后期 Boss（如 `glitch_nine`、`archon_null`）可反向在场地画出「腐化墨墙」，玩家击碎后可全队回蓝。
4. **遗物与支线彩蛋联动**：
   - 新增 2~3 个灵墨主题遗物（如“狂草墨砚：构筑上限 +1 且带火焰灼烧”），并允许用临时粉笔高台探索原本隐藏在高处的彩蛋水晶（如第 1/3/6 章彩蛋点）。

---

## Clarifying Questions

以下 4 个产品决策会直接影响实现范围与默认手感，请在进入编码前确认（若不指定，将默认采用括弧内推荐项）：

- [ ] **Q1. PvP 模式形态**：灵墨玩法是做成**独立新 PvP 模式**（`matchMode: 'sketch_brawl'`，推荐，零破坏现有标准模式手感），还是作为可开启的**房间开关**（`sketchForgeEnabled: boolean`，可在任意 PvP 舞台开启）？
- [ ] **Q2. 首期迭代范围（MVP 切分）**：本分支优先交付哪一档？
  - **推荐档（Phase 1 + Phase 2）**：先交付完整的 PvP 局内粉笔速写（武器 + 平台/墙/跳板）+ 手绘矢量烘焙与撕墙动效 + 手柄兼容 + 离线单人 Worker 支持；
  - **全量档（Phase 1–4）**：在同分支继续接通局间 AI 猴爪蓝图锻造（Phase 3）以及 PvE 战地灵墨 + 十字路口手绘武器/灵伴（Phase 4）。
- [ ] **Q3. 公共房涂鸦展示策略**：默认是否启用**「公共房漫画规整渲染（`'stylized'`）+ 房主可切换原始笔迹（`'raw'`）」**（推荐，兼顾联机合规与私密房恶搞乐趣）？
- [ ] **Q4. PvE 资源策略（若纳入 Phase 4）**：PvE 战地速写是**直接复用现有 `mana` 蓝条**（推荐，联动 `MAG` 与城镇料理 Buff，HUD 最清爽），还是与 PvP 一样使用**独立 `chalk` 粉笔条**？

---

## File And Code References

### 1. `@monkeys-law/shared`（零内部依赖：协议、识别器、数值约束）

- `packages/shared/src/rules.ts`（`MATCH_MODES` 第 32–39 行、`RuleDeckSnapshotSchema` 第 114–124 行）：扩展 `sketch_brawl` 模式及卡组可选蓝图预览元数据。
- `packages/shared/src/weapons/types.ts`（`WeaponDef` 第 107–132 行）与 `packages/shared/src/weapons/coreWeapons.ts`：定义形状调制参数化武器规格 `SketchWeaponModifier`（缩放 `damage`、`baseKb`、`range`、`startupTicks`、`moveSpeedMult`）。
- `packages/shared/src/maps/types.ts`（`PLATFORM_KINDS` 第 97–107 行、`PackedPlatformSchema` 第 139–158 行）：增加可选平台归属/灵墨风格标签（`sketchId` / `styleTag: 'ink_sketch'`）以区分动态粉笔构筑与固定地形。
- `packages/shared/src/protocol/clientMessages.ts`（第 54–172 行）：新增离散客户端消息 `COMMIT_SKETCH`（抽稀量化点列 ≤32 点、绘制世界包围盒、目标提示、手柄参数化载荷）与 `SUBMIT_SKETCH_BLUEPRINT`（局间/城镇蓝图锻造提交）。
- `packages/shared/src/protocol/serverMessages.ts`（第 75–158 行）：新增 `SKETCH_DEFINED` 一次性矢量定义广播（含 `sketchId`、规范化路径点、识别品类、调色板、规整/原始模式标识），并在 `RoomStatePayloadSchema` 携带当前有效 `sketches` 字典供重连/观战同步。
- `packages/shared/src/protocol/snapshot.ts`（`PackedPlayerSchema` 第 50–129 行）、`packages/shared/src/protocol/binary/snapshotPlayers.ts`（第 35–68、130 行）与 `packages/shared/src/protocol/binary/snapshotDeltaPlayers.ts`（第 22、87–115 行）：**关键约束**：`snapshotPlayers.ts` 的 `u32 optMask` 已用 30/32 位，因此 `PackedPlayer` 严格仅追加 **2 个可选字段**：`chalk?: number`（位 30）与 `heldSketchId?: string`（位 31），并同步更新 `snapshotDeltaPlayers.ts`（动态位 25–26）及快速校验器 `fastValidators.ts`。
- `packages/shared/src/campaign/armoryTypes.ts`（`ForgedPveGearSchema` 第 48–65 行）与 `packages/shared/src/protocol/pve.ts`（`SubmitCrossroadsBargainMessageSchema` 第 116–130 行、`SyncCampaignProgressMessageSchema` 第 174–193 行）：为 PvE 锻造武器与灵伴增加可选 `sketch` 矢量载荷。
- **新增模块（≤350 行/文件）**：
  - `packages/shared/src/sketch/types.ts`（Zod Schema：归一化笔迹点、识别结果、蓝图定义、严格常数上限）
  - `packages/shared/src/sketch/rdpSimplify.ts`（确定性 Ramer-Douglas-Peucker 抽稀 + 坐标量化）
  - `packages/shared/src/sketch/recognizer.ts`（纯本地几何特征提取 + 点云模板匹配器，客户端预览与服务端判定共用唯一事实源）
  - `packages/shared/src/sketch/statSynthesizer.ts`（形状尺寸/长宽比/双笔配件 → 武器与构筑数值 Clamp 换算器 + 离线几何蓝图合成器）

### 2. `@monkeys-law/engine`（纯无头 30Hz 确定性仿真）

- `packages/engine/src/sim/world/playerTypes.ts`（`PlayerState` 第 126–281 行）：追加 `chalk`、`maxChalk`、`sketchCooldownTicks`、`sketchShieldTicks`、`heldSketchId`、`heldSketchSpec`、`sketchBlueprintIds`。
- `packages/engine/src/sim/world/worldTypes.ts`（`WorldState` 第 224–260 行）：追加 `sketches: Map<string, WorldSketchDef>` 与动态构筑物生命周期追踪（严守单玩家上限 `3` 与房间硬上限）。
- `packages/engine/src/sim/step.ts`（主步进管线）与 `packages/engine/src/sim/combat/weapons.ts`（第 87–160 行）：接入每 tick 粉笔自然回复、粉笔构筑物寿命衰减/破损返还粉笔块、以及手持粉笔武器按 `heldSketchSpec` 动态调制攻击判定/投掷/移速惩戒。
- `packages/engine/src/sim/maps/dynamicPlatforms.ts` 与 `packages/engine/src/sim/destruction/terrainDestruction.ts`：支持动态粉笔平台/屏障墙/弹簧垫的创建、受击碎裂、旧造物自动擦除及向破坏者掉落粉笔充能。
- `packages/engine/src/state/wishFlowManager.ts`（第 113–250 行）与 `packages/engine/src/state/pvpRoundFlow.ts`：支持 `WISH_PHASE` 接收涂鸦蓝图提交，并在回合切换时保留玩家本局蓝图槽、清空临时场景构筑。
- `packages/engine/src/solo/soloSessionHost.ts` 与 `soloMessageRouter.ts`：确保 0ms 离线单人 Web Worker 完整支持 `COMMIT_SKETCH` 与无 Key 蓝图锻造。
- **PvE 延展锚点**：`packages/engine/src/sim/pve/magicSystem.ts`（第 33–87 行 `mana` 复用与 `MAG` 联动）、`packages/engine/src/sim/pve/beltScroll.ts`（第 34–44 行 `isWithinZLane` 2.5D 车道投影）、`packages/engine/src/sim/pve/reviveSystem.ts`（灵墨庇护圈加速救援）、`packages/engine/src/state/pveCrossroads.ts`（第 91–187 行手绘锻造装备/灵伴）。
- **新增模块**：
  - `packages/engine/src/sim/sketch/sketchCommit.ts`（权威验证、粉笔扣费、近墙折扣判定、构筑/武器生成）
  - `packages/engine/src/sim/sketch/sketchLifecycle.ts`（粉笔回复、构筑超时擦除、击碎返粉笔逻辑）
  - `packages/engine/src/sim/sketch/sketchBotAi.ts`（AI Bot 策略：悬崖救场画横板、远距画枪、残血画掩体墙）

### 3. `@monkeys-law/compiler` & `@monkeys-law/server`

- `packages/compiler/src/providers/types.ts`、`geminiAdapter.ts`、`openaiAdapter.ts`、`anthropicAdapter.ts`：为 `LlmCompileRequest` 增加可选 `imageBase64?: { mimeType: 'image/png'; data: string }`（严格限 `<= 48KB`），在不支持视觉的端点自动降级为结构化几何特征文本提示。
- `packages/compiler/src/prompts/`：新增 `sketchBlueprintPrompt.ts`（猴爪涂鸦锻造 Prompt，输出受限蓝图参数与可选 QuickJS 触发脚本，严守原创 IP 规范与喜剧反作弊）。
- `apps/server/src/rooms/instance/messageRouter.ts`、`wishCoordinator.ts`、`pveCrossroadsCoordinator.ts`：路由 `COMMIT_SKETCH`（带频率限制防洪）与 `SUBMIT_SKETCH_BLUEPRINT`（沿用现有 `compileQueue`、`{ env: {} }` worker pool、BYOK 内存密钥防泄露与 `AbortController` 围栏）。
- `apps/server/src/api/deckStore.ts`：扩展 SQLite 规则卡组快照，支持可选 `sketchBlueprints` 安全持久化。

### 4. `@monkeys-law/web`（60fps 渲染、交互与双语 UI）

- `apps/web/src/input/keyBindings.ts`、`inputController.ts`、`gamepad.ts`：新增速写按住键（默认 `V` / `Tab`）、鼠标世界坐标采集、双笔配件判定窗口、以及手柄 `LB/L1` 轮盘 + 右摇杆定尺寸交互。
- `apps/web/src/render/weapons/weaponVectorDraw.ts`、`weaponSpriteCache.ts`、`apps/web/src/render/mascot/celArtStyle.ts`：新增 `sketchSpriteCache.ts` 将 `SKETCH_DEFINED` 的矢量路径按 `stylized` / `raw` 模式烘焙为手绘赛璐璐 `OffscreenCanvas` 精灵，支持手持挥舞、投掷旋转与从墙面撕下剥离动画。
- `apps/web/src/render/arena/arenaRenderPasses.ts`：渲染实时半透明粉笔绘制预览线、墙面剥离残影、粉笔平台/护盾墙/弹簧垫质感、橡皮擦粉尘粒子。
- `apps/web/src/ui/WishModal.tsx`、`LobbyMatchSettings.tsx`、`HeroFighterDock.tsx`、`PveCampaignModals.tsx`：新增 HUD 粉笔条 + 蓝图拓印提示、局间「灵墨锻造」画板页签、大厅 `sketch_brawl` 模式与涂鸦展示模式选项、以及 PvE 十字路口/城镇手绘装备画板。
- `apps/web/src/i18n/locales/en.ts` 与 `zh-CN.ts`：补全全部 `en` / `zh-CN` 双语键并保证 `i18n.test.ts` 100% 校验通过。

---

## Plan Todos

### Phase 1 — 共享识别核心、协议与 PvP 局内粉笔速写 MVP（手势 + 粉笔经济 + 地形/武器仿真）

- [ ] **T1.1 共享灵墨数据契约与几何识别引擎（`packages/shared`）**：新建 `sketch/` 子模块（`types.ts`、`rdpSimplify.ts`、`recognizer.ts`、`statSynthesizer.ts`），实现确定性抽稀、6 类基础手势识别（平台/屏障墙/弹簧垫/近战/射线/炸弹）、尺寸-比例-双笔配件数值 Clamp 换算器，及单元测试覆盖边界与畸形输入。
- [ ] **T1.2 协议与 `bin_v1` 二进制/增量编解码扩展（`packages/shared`）**：新增 `sketch_brawl` 模式、`COMMIT_SKETCH`、`SKETCH_DEFINED` 消息，利用 `PackedPlayer` 剩余的 2 个可选位（`chalk`、`heldSketchId`）同步更新 `snapshot.ts`、`snapshotPlayers.ts`、`snapshotDeltaPlayers.ts`、`fastValidators.ts` 与二进制往返单测。
- [ ] **T1.3 权威 30Hz 仿真与粉笔经济闭环（`packages/engine`）**：在 `PlayerState` / `WorldState` 接入粉笔槽、近墙折扣、速写护圈打断、动态粉笔平台/墙/跳板（含每人 3 个上限与旧物自动擦除）、参数化手持武器属性调制、`sketchBotAi.ts`（Bot 会用粉笔救场和画武器），并接通 `SoloSessionHost` 离线 Web Worker。
- [ ] **T1.4 服务端消息路由与防洪限流（`apps/server`）**：在 `messageRouter.ts` / `rateLimiter.ts` 接入 `COMMIT_SKETCH` 校验与频率限制（例如每玩家 ≤3 次/秒），并在 `ROOM_STATE` 同步当前活跃 `sketches` 供观战与断线重连恢复。
- [ ] **T1.5 最小可玩前端绘图叠加层与 HUD（`apps/web`）**：接入按住 `V` / `Tab` 键鼠世界坐标绘图叠层（移动不锁死）、实时识别标签预览、粉笔槽 HUD 与基础粉笔线渲染，完成 Phase 1 本地端到端联调与手感验收。

### Phase 2 — “所画即所持”赛璐璐烘焙、撕墙动效、配件双笔与手柄公平适配

- [ ] **T2.1 手绘矢量 `OffscreenCanvas` 精灵烘焙管线（`apps/web`）**：实现 `sketchSpriteCache.ts`（支持 `stylized` 漫画规整与 `raw` 原笔迹双模式），统一应用 `CEL_INK` 描边、粉笔肌理与双色 cel 填充，接入 `weaponVectorDraw.ts` 实现“画什么手里拿什么”且 60fps 零热路径分配。
- [ ] **T2.2 墙面剥离动效与感官反馈（`apps/web` + `packages/shared`）**：新增粉笔摩擦/撕纸/橡皮擦 SFX 合成与粒子预设，实现靠近墙面绘制后“撕下立体化”弹性弹出动画、墙面粉笔残痕及构筑碎裂粉尘。
- [ ] **T2.3 双笔配件识别与手柄轮盘拉扯适配（`packages/shared` + `apps/web`）**：完善第 2 笔配件识别（瞄准镜/大锤头/引信雷），并为 `gamepad.ts` 实现 `LB/L1` 轮盘选型 + 右摇杆尺寸/角度拉扯，保证键鼠与手柄数值上限完全公平。

### Phase 3 — 局间「猴爪蓝图锻造」与多模态 AI / 沙盒闭环

- [ ] **T3.1 多模态/文本双路径蓝图编译器（`packages/compiler`）**：扩展 `LlmCompileRequest` 支持可选限幅 PNG 载荷与纯文本几何描述降级，编写 `sketchBlueprintPrompt.ts` 产出双语蓝图名称、猴爪吐槽、受限参数与可选 QuickJS 触发脚本，通过现有 Acorn AST + 20-tick 干跑校验与离线几何兜底。
- [ ] **T3.2 局间 `WISH_PHASE` 锻造流与局内拓印（`packages/engine` + `apps/server`）**：在 `wishFlowManager.ts` 与 `wishCoordinator.ts` 接入 `SUBMIT_SKETCH_BLUEPRINT` 异步编译（保留 `wishEpoch` 围栏、BYOK 零泄露与 `AbortController`），并将成品绑定到玩家本局蓝图槽，局内耗费高额粉笔即可拓印撕下。
- [ ] **T3.3 锻造画板 UI、双语本地化与卡组分享（`apps/web` + `apps/server`）**：在 `WishModal.tsx` 增加「灵墨锻造」画板页签（颜色/粗细/撤销/清空/命名），扩展 `deckStore.ts` 支持分享携带蓝图的规则卡组，补齐全部 `en` / `zh-CN` 文案并通过视觉截图验收。

### Phase 4 — PvE 合作战役全面落地（2.5D 战地灵墨 + 手绘神兵与灵伴）

- [ ] **T4.1 PvE 2.5D 战地灵墨与 `mana` 联动（`packages/engine` + `packages/shared`）**：将 `COMMIT_SKETCH` 接入主线 2.5D `belt_scroll`（自动投影到英雄当前 `z` 车道，`isWithinZLane` 阻挡敌兵/弹幕）与 2D 支线关，复用 `mana`（受 `MAG` 与城镇料理加成），实现前哨路障、倒地庇护加速救援与队友接力撕墙武器。
- [ ] **T4.2 十字路口 & 城镇手绘永久神兵与灵伴（`packages/shared` + `packages/engine` + `apps/server` + `apps/web`）**：扩展 `ForgedPveGearSchema` 与 `SUBMIT_CROSSROADS_BARGAIN` 支持可选手绘矢量外观，玩家可在十字路口或城镇绘制永久主武器或漂浮灵伴，经 AI 编年史官/几何兜底赋名与猴爪诅咒后跨章节持久化渲染。
- [ ] **T4.3 PvE 灵墨遗物与 Boss 破招联动（`packages/shared` + `packages/engine` + `apps/web`）**：新增 2~3 个灵墨主题遗物，为选定章节 Boss 蓄力阶段加入粉笔屏障格挡/破招反馈，补齐 PvE 集成测试与视觉验收。

---

## Grill-Me Outcome

- Transcript: Not run
- Outcome: Not run
- Summary: 本计划尚未执行 `$grill-me` 深度访谈；上述 4 个澄清问题（Q1–Q4）已提炼为高杠杆决策项，如需先逐题压力测试细节可随时启动 `$grill-me`。

---

## Build From Plan

- Ready to build: No（等待用户确认 Clarifying Questions Q1–Q4 及首期执行范围）
- Selected todos: 待用户勾选（建议首批勾选 Phase 1 `T1.1–T1.5` 验证 2D 平台格斗“边打边画”核心手感，再推进 Phase 2–4）
- Execution notes:
  1. 本迭代分支为 `feat/ink-forge-sketchcraft`（从 `main` 切出），后续所有实现提交按模块采用 Conventional Commits 提交到此分支，严禁直接推送 `main`。
  2. 每阶段严格遵守 `AGENTS.md` 规范：非测试源码文件 `<= 350` 行、ESM `.js` 相对导入后缀、`import type`、双语 `en`/`zh-CN` 完整覆盖、零第三方法律/IP 词汇污染。
  3. 每次涉及 `PackedPlayer` / `PackedPlatform` 协议修改时，必须同步更新 JSON Schema、快速校验器（`fastValidators.ts`）、全量二进制编解码（`snapshotPlayers.ts`）与增量编解码（`snapshotDeltaPlayers.ts`），并在 `packages/shared` 与 `apps/server` 运行二进制集成测试。
  4. 任何 Canvas 渲染、武器精灵与 HUD 改动完成后，除自动化测试外，必须启动本地服务并通过浏览器实时截图验收手绘赛璐璐画风一致性与 60fps 性能。

---

## Validation

每个 Phase 完成后运行对应验证命令，合并 PR 前必须全量通过：

1. **分包快速验证**：
   - `pnpm --filter @monkeys-law/shared test`（重点覆盖识别器确定性、RDP 抽稀、数值 Clamp 与 `bin_v1` 编解码往返）
   - `pnpm --filter @monkeys-law/engine test`（覆盖粉笔经济确定性、30Hz 无头 soak 稳定性、动态平台清理、PvE 2.5D `z` 轴判定与 `SoloSessionHost`）
   - `pnpm --filter @monkeys-law/compiler test`（覆盖多模态/文本降级、无 Key 几何兜底与 20-tick 干跑校验）
   - `pnpm --filter @monkeys-law/server test`（覆盖 `COMMIT_SKETCH` 限流、重连同步、BYOK 零泄露与卡组持久化）
   - `pnpm --filter @monkeys-law/web test`（覆盖 `i18n.test.ts`、`inputController.test.ts`、`celEntityCraftAndCache.test.ts` 与零分配性能基准）
2. **仓库全量门禁**：
   - `pnpm check`（`pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`）
   - `pnpm build`（完整 Turborepo 6 包构建）
3. **实时画面与手感验收（Phase 1 末及后续每阶段）**：
   - 启动 `pnpm dev`，分别在 PvP `sketch_brawl`（单人 Worker 与联机房间）与 PvE 主线/支线录制截图，验证手绘笔迹与 `CEL_INK` 角色/舞台的视觉统一性、剥离动画流畅度及键鼠/手柄操作手感。

---

## Risks

| 风险 | 影响 | 缓解策略 |
| :--- | :--- | :--- |
| **快节奏平台格斗中停手画画被打断、挫败感高** | 核心玩法变笨重，玩家只用普通攻击不愿画画 | 绘制期间保持方向移动与跳跃、提供可抗 1 次轻击的「灵墨护圈」、单笔 0.3–0.6s 成型，并在 Phase 1 优先做手感原型验证 |
| **`bin_v1` 快照体积膨胀或突破 `u32` 位掩码上限** | 破坏低带宽目标或引发解码回归 | 严格仅占用 `PackedPlayer` 剩余的 2 个位（`chalk` + `heldSketchId`），矢量路径仅在创建时经 `SKETCH_DEFINED` 发一次并缓存至 `OffscreenCanvas` |
| **畸形涂鸦钻数值空子（超长平台 / 1px 隐形武器）** | 破坏竞技公平或引发物理穿透 | 服务端对归一化包围盒、最小/最大尺寸、平台长度、武器攻击盒与单人构筑上限（≤3）执行强制 Clamp 与物理边界校验 |
| **公共联机房间出现不雅手绘涂鸦** | 社区内容安全与直播传播风险 | 默认公共房使用 `'stylized'` 漫画几何规整渲染，仅房主主动切换私密房 `'raw'` 模式才显示未经润色的原始笔迹 |
| **多模态 LLM 识图延迟或部分 Provider 不支持图片输入** | 回合间卡顿或第三方 OpenAI-Compat 报错 | 仅在回合间异步执行且严守 8s 总预算；对不支持 Vision 的 Provider 自动退化为几何特征文本提示，无 Key 或超时 100% 无缝降级本地几何锻造 |
| **2.5D PvE 屏幕绘制坐标与 `z` 纵深车道错位** | 玩家画的墙/平台挡不到同一条线上的敌人 | PvE 构筑自动吸附绘制者当前 `z` 坐标（或光标悬停敌人的 `z` 车道），并在绘制预览阶段明确渲染地面 `z` 投影椭圆影子 |
| **非测试源文件突破 `.oxlintrc.json` 350 行限制** | CI lint 失败 | 预先按单职责拆分为 `sketch/`、`sketchSpriteCache.ts`、`sketchCommit.ts` 等小模块，避免把逻辑堆进 `step.ts` 或 `weapons.ts` |

---

## Approval

- Status: Draft - awaiting approval
- Pending decisions: Clarifying Questions Q1–Q4 & target phase selection (`Phase 1` MVP vs `Phase 1–2` vs `Phase 1–4`)
