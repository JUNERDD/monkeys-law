# 卷十一：工程落地路线图与数据契约规范

> **Volume 11 — Production Implementation Roadmap & Schema Evolution Specifications**
>
> 本文档将 `docs/lore/01`–`10` 的完整剧情、双周目时间回环、实机 Canvas 过场演出、6 座可走动圣域城镇、三阶手绘赛璐璐怪物骨骼、10 名斗士与 14 名首领转化为**可直接执行的六包 Monorepo 工程规格书**，严格遵守 `AGENTS.md` 中的无环依赖图（Acyclic DAG）、非测试 `.ts`/`.tsx` 单文件 `<= 350` 行、`en`/`zh-CN` 双语对等与 `60fps` 渲染预算。

---

## 1. 六包 Monorepo 数据流与架构边界

在任何增量开发前，必须严守六大工作区的单向无环依赖：

```mermaid
flowchart LR
    Shared["@monkeys-law/shared\n(零Node/DOM依赖)\n目录/Schema/二进制编解码/协议"]
    Engine["@monkeys-law/engine\n(30Hz确定性模拟)\n双周目状态/演出节拍/可走动城镇"]
    Sandbox["@monkeys-law/sandbox\n(QuickJS WASM)\n受控法则与Boss变体"]
    Compiler["@monkeys-law/compiler\n(AI导演与干跑校验)\nStory/Crossroads/Oracle/Banter"]
    Server["@monkeys-law/server\n(权威房间与持久化)\nWS同步/SQLite卡组与周目存档"]
    Web["@monkeys-law/web\n(React 19 + 60fps Canvas)\n三阶赛璐璐骨骼/实机过场/双语i18n"]

    Shared --> Engine
    Shared --> Sandbox
    Shared --> Compiler
    Engine --> Compiler
    Sandbox --> Compiler
    Shared --> Server
    Engine --> Server
    Sandbox --> Server
    Compiler --> Server
    Shared --> Web
    Engine -. "仅限 transport/localWorker/**" .-> Web
```

### 关键架构与安全红线
1. **确定性时钟**：`StageBeatScript` 过场播放、城镇 NPC 巡逻日程、Boss 阶段切换与真名觉醒计时一律基于 `matchTick * DT`（`30Hz` 逻辑帧）与种子 PRNG，严禁在 `@monkeys-law/engine` 内使用 `Date.now()`、`performance.now()` 或 `Math.random()`。
2. **文件拆分纪律**：所有新增目录与渲染文件（如第 17–20 章数据、6 座城镇布局、14 套 Boss 程序化骨骼）按章/按幕/按界域拆分为内聚子模块，确保每个非测试 `.ts`/`.tsx` 文件严格控制在 `<= 350` 行内（包含注释与空行），严禁使用 `eslint-disable`。
3. **安全与沙盒不变量（`AGENTS.md` §4）**：
   - 双周目存档与 AI 导演调用绝不向前端打包或泄露任何非 `VITE_` 服务端密钥；`compileWorker` 线程继续以 `{ env: {} }` 启动，仅接收 `{ code, meta }`。
   - 房主 BYOK 凭据严格保留在 `RoomLlmKeyVault` 易失内存中，严禁随 `ConservedEpochState` 落盘至 SQLite。
   - M6 贯通 PvP 规则卡组时，`POST /api/decks` 维持仅快照服务端自有 `activeRules`，绝不接受客户端原始 JS 上传；所有 AI 路口/Boss 变体代码必须经 Zod + Acorn AST 门禁 + 20-Tick 无头干跑后方可在服务端 QuickJS WASM 执行。
4. **无孤立静态资源**：替换或废弃 `apps/web/public/` 下任何肖像、CG 或音效文件时，必须同步清理旧路径与加载器，确保 `apps/web/tests/publicAssets.test.ts` 全绿。

---

## 2. M0 现存缺陷与叙事断层优先修复清单

在扩充新内容之前，**里程碑 M0** 必须先清除现存代码库中经审计确认的所有硬伤与未激活钩子（不破坏既有存档与协议兼容性）：

| 编号 | 现存问题定位（真实文件与行号） | 根因与影响 | M0 精确修复方案 |
| :-: | :--- | :--- | :--- |
| **F1** | `packages/compiler/src/storyDirector.ts`（`ALLOWED_PORTRAIT_ID_SET`） | 仅允许 `'referee'`, `'oracle'`, `FIGHTER_IDS`, `ENEMY_ARCHETYPE_IDS`，遗漏了 `PVE_NPC_IDS`，导致 Ch 7 罗文长老、`sq_caravan_escort` 皮普、`sq_harbor_automaton` 戈林被迫硬编码 `portraitId: 'referee'` | 导入 `PVE_NPC_IDS` 并入 `ALLOWED_PORTRAIT_ID_SET`；同步修正 3 处章节/支线简报 `portraitId` 为 `'elder_rowan'`、`'peddler_pip'`、`'smith_gorim'` |
| **F2** | `apps/web/src/components/pve/storyCgCatalog.ts` | `ch2_emerald_canopy` 错映为 `cg-high-peaks.jpg`，`ch3_sky_citadel` 错映为 `cg-astral-realm.jpg` | 修正为对应界域 CG 映射，并补齐新增第 17–20 章及两座新城镇的 CG 槽位表 |
| **F3** | 5 处主线章节衔接断层：`chaptersAct2.ts`（Ch 4→5, Ch 6→7）、`chaptersAct3.ts`（Ch 10→11）、`chaptersAct4.ts`（Ch 13→14）、`chaptersExpansionLate.ts`（Ch 14→15） | 早期 8→12→16 章扩编时未重写通关台词，NPC 预告的下一章与 `nextChapterId` 直接矛盾 | 结合卷 06 的「缝合界线伏笔」重写 5 处 `chapterClearDialogue`，使跨界跳转成为「欢宴伪律与世界线拼接异常」的可感知线索 |
| **F4** | 7 处过期章节/界域计数：`chapterFinale.ts`、`bossBanter/templatesLate.ts`、`storyDirector.ts`、`easterEggs.ts`、`oracleDirector.ts`、`crossroadsPart3.ts`、`docs/plans/2026-11-28-ink-forge-pvp-pve.md` | 仍残留「12 章」「8 世界」「4 王国」「第 8 章进三阶段」「4 支线」等旧数值 | 统一修正为 **16 章 / 6 大平行界域 / 6 个支线**（进入 M6 后由 `CampaignCycle` 动态渲染为 20 章） |
| **F5** | `packages/shared/src/campaign/types.ts:L277`（`PveWaveDef.introDialogue`） | Schema 已定义逐波次对话字段，但 22 个任务均未填充且引擎未消费 | 在 `packages/engine` 波次切换管线激活 `wave.introDialogue`，触发实机气泡（非全屏阻塞弹窗） |
| **F6** | `packages/shared/src/campaign/scrollStageTypes.ts:L93-98`（`PveScrollCampEncounter`） | 16 个主线章节中段均有城镇 NPC 营地遭遇，但缺少专属对话字段 | 扩展 `rescueDialogue`（一周目）与 `cycle2Dialogue`（二周目），与实机气泡系统联动 |

---

## 3. 核心 TypeScript / Zod Schema 演进设计

以下所有 Schema 均落位于 `@monkeys-law/shared`，导出严格 `.strict()` 校验器与对应快速校验函数（`packages/shared/src/protocol/fastPveValidators.ts`、`fastPveTownValidators.ts`）。

### 3.1 双周目纪元与跨轮守恒状态（`CampaignCycle` & `ConservedEpochState`）

落位文件：`packages/shared/src/campaign/epochTypes.ts`（预计 ~140 行）。

```ts
import { z } from 'zod';
import { FIGHTER_IDS } from '../fighters.js';
import { PVE_KINGDOM_IDS } from './townTypes.js';

export const CAMPAIGN_CYCLES = ['chronicle_1', 'chronicle_2', 'convergence_act5'] as const;
export type CampaignCycle = (typeof CAMPAIGN_CYCLES)[number];
export const CampaignCycleSchema = z.enum(CAMPAIGN_CYCLES);

// 六大平行界域对应的 6 枚秘库主权封印（第二周目盲区埋设，决定 T_apex 合法分叉）
export const SOVEREIGN_SEAL_IDS = [
  'seal_crownlands_quarantine', // 克拉格自囚密匙
  'seal_highpeaks_bridge_oath', // 艾瑞丝断桥证言
  'seal_sunspire_true_ledger', // 金秤与竹影原契
  'seal_ironcrypt_20tick_audit', // 故障九号 20-Tick 灵魂审计证词
  'seal_brassharbor_ark_manifest', // V-B 舰队撤离清册与亡契豁免
  'seal_astral_blindfold_shard', // 索蕾恩伪律眼罩碎片
] as const;
export type SovereignSealId = (typeof SOVEREIGN_SEAL_IDS)[number];
export const SovereignSealIdSchema = z.enum(SOVEREIGN_SEAL_IDS);

// 历史观测盲区标记（不抹除一周目物理事实，仅改变 T >= T_apex 的边界条件）
export const BLIND_SPOT_FLAG_IDS = [
  'evacuated_flooded_valley',
  'spared_heart_beacon_sprites',
  'warned_sky_relay_civilians',
  'archived_oracle_true_coords',
  'copied_forged_chancellery_edict',
  'preserved_20tick_test_souls',
  'guided_vb_refugee_armada',
  'unmasked_vellum_wax_seal',
] as const;
export type BlindSpotFlagId = (typeof BLIND_SPOT_FLAG_IDS)[number];
export const BlindSpotFlagIdSchema = z.enum(BLIND_SPOT_FLAG_IDS);

export const ConservedEpochStateSchema = z
  .object({
    cycle: CampaignCycleSchema,
    rewindCount: z.number().int().min(0).max(99),
    // 若 NG1 跳过 sq_harbor_automaton，则于 Ch 16 战前营地由 smith_gorim 赠予备用工会黄铜时计壳体兜底，确保 NG1 必发纪元溯时
    chronometerAnchorSource: z.enum(['none', 'sq_harbor_automaton', 'gorim_backup_casing']),
    // T_apex + ε 时计主发条永久绷断（禁止二次时间回环），惰性壳体留作第五幕属性遗物
    chronometerMainspringSnapped: z.boolean(),
    oracleRememberedHeroIds: z.array(z.enum(FIGHTER_IDS)).max(10),
    plantedSeals: z.array(SovereignSealIdSchema).max(6),
    blindSpotFlags: z.array(BlindSpotFlagIdSchema).max(16),
    awakenedFighterIds: z.array(z.enum(FIGHTER_IDS)).max(10),
    unlockedChallengerIds: z
      .array(z.enum(['aeris_playable', 'glitch_playable', 'solenne_playable', 'vesper_playable']))
      .max(4),
    realmVeilIntegrity: z.record(z.enum(PVE_KINGDOM_IDS), z.number().min(0).max(1)),
  })
  .strict();

export type ConservedEpochState = z.infer<typeof ConservedEpochStateSchema>;
```

**守恒与分叉规则**：
- `cycle === 'chronicle_1'` 时，系统启用欢宴伪律台词池与喜剧滤镜；完成 Ch 16（`T_apex`）时**无条件触发** `Ending A` 纪元溯时（即便完成 0 个支线 / 0 个彩蛋：`gilded` 时停印 + `archon_null` 星火 + `referee` 黄金猴爪 + 戈林备用黄铜时计壳体兜底即可驱动），服务端将 `cycle` 切换为 `'chronicle_2'`，`rewindCount + 1`，保留 `oracleRememberedHeroIds`、已获传奇遗物印记与神谕记忆，重置章节推进但开启「溯时无名纱」与盲区交互点。
- 二周目期间，6 枚 `plantedSeals` 在 `town_starlight_cloister` 盲区圣龛中严格保持**无辐射休眠印记态**（遵守 `INV-4`，`T_apex` 前绝不点亮可见光柱）。当 6 枚齐备并重返 Ch 16 `T_apex` 时，自动将 `chronometerMainspringSnapped` 置为 `true` 并合法分叉进入 `cycle = 'convergence_act5'`，开放第 17–20 章及 `censor_vellum`（`bossPhases: 3`）终战。

---

### 3.2 实机 60fps Canvas 过场与舞台编排 Schema（`stageBeatTypes.ts` · `StageBeatScriptSchema`）

落位文件：`packages/shared/src/campaign/stageBeatTypes.ts`（与卷 10 100% 统一，预计 ~230 行）。目标是把 80%+ 的主线剧情从静态全屏弹窗（`StoryBriefingModal`）迁移进实时 60fps Canvas，支持漫画斜切拼刃分镜（`splitFrame`）、角色信念震颤/真名觉醒演出、8 类物理舞台异变与**15 秒可游玩溯时桥段**。

```ts
import { z } from 'zod';
import { StoryDialogueLineSchema } from './types.js';

export const STAGE_BEAT_MODES = [
  'non_blocking_overlay', // 玩家自由战斗，气泡与边缘运镜同步进行（波次/营地/战中对白默认模式）
  'playable_setpiece', // 玩家保留移动/跳跃/交互操控，舞台发生重大物理异变（如 15 秒可游玩回溯）
  'micro_cutscene', // 短时 <=4.5s 焦点特写（如拼刃斜切分镜、大 Boss 登场），支持联机一键跳过
] as const;

export const STAGE_TRANSFORM_KINDS = [
  'keep_gate_weld', // 王冠堡垒铁门内侧焊花封锁
  'canopy_sap_purge', // 翡翠巨木紫毒净化为新绿
  'citadel_bridge_sever', // 天空黄金云桥被艾瑞丝劈断
  'glacier_oracle_thaw', // 霜峰冰壳沿星轨龟裂露出神谕碑
  'worldline_seam_glitch', // IV-A 熔炉与 V-B 锚港界缝重影
  'veil_strip_wipe', // 破封反笔剥除伪造封条/伪律墨障（T_-7d 仅剥除伪造封城文书，非欢宴彩旗）
  'twenty_tick_freeze', // 局部冻结 20 ticks 并浮现青色干跑线框残影
  'epochal_rewind_field', // 全局青金逆流重力与倒放碎石拼合场
] as const;

export const StageBeatCueSchema = z
  .object({
    atTick: z.number().int().nonnegative(), // 30Hz 相对刻
    camera: z
      .object({
        op: z.enum(['pan', 'zoom', 'focusActor', 'splitFrame', 'shake', 'letterbox', 'reset']),
        targetX: z.number().finite().optional(),
        targetY: z.number().finite().optional(),
        scale: z.number().finite().min(0.75).max(1.65).optional(),
        actorId: z.string().min(1).max(48).optional(),
        secondaryActorId: z.string().min(1).max(48).optional(), // splitFrame 右侧特写角色
        intensity: z.number().finite().min(0).max(24).optional(),
        durationTicks: z.number().int().positive().max(300).optional(),
      })
      .strict()
      .optional(),
    actor: z
      .object({
        actorId: z.string().min(1).max(48),
        op: z.enum([
          'moveTo',
          'face',
          'pose',
          'emote',
          'clashLock',
          'convictionCrack',
          'awakenBurst',
        ]),
        x: z.number().finite().optional(),
        z: z.number().finite().optional(),
        pose: z
          .enum(['idle', 'guard', 'taunt', 'kneel', 'clash_lock', 'shatter_stagger', 'awaken_float'])
          .optional(),
        emote: z.enum(['!', '?', 'sweat', 'spark', 'crown_fracture', 'tea_steam']).optional(),
      })
      .strict()
      .optional(),
    stageTransform: z
      .object({
        kind: z.enum(STAGE_TRANSFORM_KINDS),
        originX: z.number().finite().optional(),
        durationTicks: z.number().int().min(6).max(450),
      })
      .strict()
      .optional(),
    balloon: z
      .object({
        speakerActorId: z.string().min(1).max(48),
        // 复用既有 StoryDialogueLineSchema（协议硬顶 <=240 字符；软性 UI 排版指南 <=120 EN / <=72 ZH）
        line: StoryDialogueLineSchema,
        style: z.enum(['hero', 'boss', 'referee', 'awakening_shout']),
        holdTicks: z.number().int().min(30).max(240), // 默认 90..135 ticks (3.0s..4.5s)
      })
      .strict()
      .optional(),
  })
  .strict();

export const StageBeatScriptSchema = z
  .object({
    id: z.string().min(1).max(64),
    trigger: z.enum([
      'stage_enter',
      'wave_intro',
      'camp_rescue',
      'boss_intro',
      'boss_enrage',
      'clash_lock',
      'boss_clear',
    ]),
    cycleCondition: z.enum(['cycle1_only', 'cycle2_only', 'act5_only', 'both']).optional(),
    mode: z.enum(STAGE_BEAT_MODES),
    totalTicks: z.number().int().min(30).max(1800), // 最长 60 秒（30Hz）
    skippable: z.boolean().default(true),
    cues: z.array(StageBeatCueSchema).min(1).max(48),
  })
  .strict();

export type StageBeatScript = z.infer<typeof StageBeatScriptSchema>;
```

**关联 AI 弹幕语气扩容（`packages/compiler/src/bossBanterDirector.ts`）**：
- `BossBanterTone` 由 `'taunt' | 'panic' | 'chronicler'` 扩展为 `'taunt' | 'panic' | 'chronicler' | 'paradox' | 'awakening'`，线缆上限保持 `4..96` 字符（与战斗侧边快闪条 `CombatCalloutStrip` 100% 对齐），而 `WorldComicBalloon` 复用 `StoryDialogueLineSchema` 的 `<= 240` 协议硬上限，同时在文案规范中维持 `<= 120` 英文 / `<= 72` 中文软性易读预算。

**引擎与渲染职责分离**：
- `@monkeys-law/engine` 仅维护 `activeBeatId`、`beatElapsedTicks`、跳过时的终态原子提交（`Atomic Skip Commit`）与受控 Actor 确定性位移。
- `@monkeys-law/web` 根据 `beatElapsedTicks + interpAlpha` 在 60fps 下插值运镜、渲染带暖黑描边的赛璐璐漫画气泡、防重叠排斥与 `splitFrame` 斜切分镜；模块拆分为 `stageCutsceneCamera.ts`、`stageSpeechBubbles.ts`、`stageGlitchOverlay.ts`（每文件 `<= 250` 行）。

---

### 3.3 可走动圣域城镇舞台 Schema（`WalkableTownStageDef` / `PveTownStageSpec`）

落位文件：`packages/shared/src/campaign/walkableTownTypes.ts`（与卷 08 100% 统一，预计 ~250 行）。将 4 座旧城镇 + 2 座新城镇（`town_cinder_undercity`, `town_starlight_cloister`）升级为可走动横版 2.5D 枢纽，涵盖 **11 类实体交互道具**、**3 层周目时空外观**与 **12 名城镇 NPC**（6 名星灯同盟常驻 + 6 名本地居民 `npc_*`）。

```ts
import { z } from 'zod';
import { PveKingdomIdSchema, PveNpcIdSchema, PveNpcServiceKindSchema } from './townTypes.js';

export const EXPANDED_PVE_TOWN_IDS = [
  'town_oakhaven',
  'town_frosthearth',
  'town_sunspire_oasis',
  'town_cinder_undercity', // NEW: Kingdom IV 熔炉下城·霓虹集
  'town_brass_anchorage',
  'town_starlight_cloister', // NEW: Kingdom VI 星辉回廊圣驿
] as const;
export type ExpandedPveTownId = (typeof EXPANDED_PVE_TOWN_IDS)[number];

export const LOCAL_TOWN_RESIDENT_IDS = [
  'npc_oakhaven_maren', // 闸门老匠·马伦 (town_oakhaven)
  'npc_frosthearth_tova', // 雪风信鸽手·托娃 (town_frosthearth)
  'npc_sunspire_nadir', // 沙晶吹匠·纳迪尔 (town_sunspire_oasis)
  'npc_undercity_bit', // 残帧检修童·比特四号 (town_cinder_undercity)
  'npc_harbor_brine', // 锈锚舵手·布莱恩 (town_brass_anchorage)
  'npc_cloister_vesper', // 星灯墨徒·薇丝帕 (town_starlight_cloister; NG2 解锁为 vesper_playable)
] as const;
export type LocalTownResidentId = (typeof LOCAL_TOWN_RESIDENT_IDS)[number];
export const AllTownNpcIdSchema = PveNpcIdSchema.or(z.enum(LOCAL_TOWN_RESIDENT_IDS));

export const TOWN_CYCLE_LAYERS = ['cycle1_veiled', 'cycle2_crisis', 'act5_convergence'] as const;
export type TownCycleLayer = (typeof TOWN_CYCLE_LAYERS)[number];
export const TownCycleLayerSchema = z.enum(TOWN_CYCLE_LAYERS);

export const TOWN_INTERACTIVE_PROP_KINDS = [
  'anvil', // 戈林铁砧：军械库与灵墨锻造敲击节拍
  'cauldron', // 米拉炉火炖锅：城镇料理 Buff 试吃与抛盘
  'lantern_tree', // 莱拉星灯灵树：灵宠孵化、抚摸与共鸣
  'bounty_board', // 凯尔火漆悬赏榜：接取最多 4 份悬赏契约
  'dummy_yard', // 校场练功木桩：实机试招与 DPS 连段统计
  'ink_wall', // 灵墨剥墙试笔板：练习 -25% 贴墙刮墨构筑
  'curio_cart', // 皮普行商篷车：购买奇珍与盲盒遗物
  'wishing_well', // 镇内祈愿井：投入金币触发趣味反馈或彩蛋线索
  'chronicle_stele', // 罗文编年碑：查阅界域档案与双周目线索板
  'rift_gate', // 星灯界桥传送门：进入世界地图 / 快捷启动 PvP 裂隙裁决场
  'secret_alcove', // 隐秘暗格 / 盲区圣龛：二周目存放休眠无辐射主权封印（INV-4）
] as const;

export const TownCutawayZoneSchema = z
  .object({
    id: z.string().min(1).max(48),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
    facadeStyle: z.enum([
      'timber_inn',
      'stone_hall',
      'silk_teahouse',
      'boiler_shop',
      'harbor_tavern',
      'astral_refectory',
    ]),
  })
  .strict();

export const TownInteractivePropDefSchema = z
  .object({
    propId: z.string().min(1).max(48),
    kind: z.enum(TOWN_INTERACTIVE_PROP_KINDS),
    x: z.number().finite(),
    z: z.number().finite(),
    elevationTier: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    interactRadius: z.number().finite().min(48).max(180),
    serviceKind: PveNpcServiceKindSchema.or(
      z.enum(['world_map', 'pvp_crucible', 'epoch_shrine', 'sparring_dummy', 'ink_practice']),
    ),
    label: z.string().min(1).max(48),
    labelZh: z.string().min(1).max(48),
    cycleMask: z.array(TownCycleLayerSchema).min(1).max(3).optional(),
  })
  .strict();

export const TownNpcScheduleDefSchema = z
  .object({
    npcId: AllTownNpcIdSchema,
    homeX: z.number().finite(),
    homeZ: z.number().finite(),
    patrolWaypoints: z.array(z.tuple([z.number().finite(), z.number().finite()])).max(4),
    idlePose: z.enum(['hammering', 'stirring', 'reading', 'lantern_chant', 'hawking', 'guarding']),
    ambientBarkCycle1: z.string().min(1).max(120),
    ambientBarkCycle1Zh: z.string().min(1).max(72),
    ambientBarkCycle2: z.string().min(1).max(120),
    ambientBarkCycle2Zh: z.string().min(1).max(72),
  })
  .strict();

export const TownCycleVariantDefSchema = z
  .object({
    layer: TownCycleLayerSchema,
    skyPaletteId: z.string().min(1).max(48),
    lightingTintHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    lanternBrightness: z.number().finite().min(0.2).max(1.5),
    bannerMood: z.enum(['festive_veil', 'tense_evacuation', 'astral_dawn']),
    extraPropIds: z.array(z.string().min(1).max(48)).max(12),
  })
  .strict();

export const WalkableTownStageDefSchema = z
  .object({
    townId: z.enum(EXPANDED_PVE_TOWN_IDS),
    kingdomId: PveKingdomIdSchema,
    stageWidth: z.number().int().min(2200).max(4600), // 覆盖 3200..4400px（含 4400px 星辉回廊圣驿）
    gravityMult: z.number().finite().min(0.5).max(1.2), // 默认 1.0；town_starlight_cloister 为 0.88
    minZ: z.number().finite(),
    maxZ: z.number().finite(),
    groundY: z.number().finite(),
    caravanDockX: z.number().finite(),
    spawnX: z.number().finite(),
    ambientAudioKey: z.string().min(1).max(64),
    cutaways: z.array(TownCutawayZoneSchema).max(8),
    zones: z
      .array(
        z
          .object({
            id: z.string().min(1).max(48),
            minX: z.number().finite(),
            maxX: z.number().finite(),
            name: z.string().min(1).max(48),
            nameZh: z.string().min(1).max(48),
          })
          .strict(),
      )
      .min(3)
      .max(6),
    props: z.array(TownInteractivePropDefSchema).min(4).max(20),
    npcSchedules: z.array(TownNpcScheduleDefSchema).min(4).max(10),
    cycleVariants: z.record(TownCycleLayerSchema, TownCycleVariantDefSchema),
  })
  .strict();

export type WalkableTownStageDef = z.infer<typeof WalkableTownStageDefSchema>;
export type PveTownStageSpec = WalkableTownStageDef;
```

**复用策略**：可走动城镇直接复用现有 2.5D 横版物理平面（`beltPlane`）、`OffscreenCanvas` 静态分层背景烘焙与多人同步协议（`PackedPveState.stageStyle` 扩展为 `'arena' | 'belt_scroll' | 'walkable_town'`），仅关闭敌方刷怪与扣血逻辑，保留交互键（`E` / 手柄 `X`）呼出轻量化抽屉面板（铁匠铺、料理锅、悬赏板）。

---

### 3.4 三阶手绘赛璐璐程序化骨骼 Schema（`EnemyVisualTier`）

落位文件：`packages/shared/src/campaign/enemyVisualRigTypes.ts`（数据契约，~150 行）与 `apps/web/src/render/mascot/rigs/`（渲染实现）。彻底终结当前 `EnemyArchetypeDef` 通过 `baseFighterId` 克隆主角人偶再缩放换皮的视觉雷同问题。

```ts
import { z } from 'zod';

export const ENEMY_VISUAL_TIERS = [
  'minion_compact', // 1 阶：紧凑小体量轮廓（单躯干 + 1 标志头饰/手持物，高频批量绘制）
  'elite_asymmetric', // 2 阶：非对称特种体型（如塔盾重装/爆弹背篓/亡契悬浮册，双部件联动）
  'boss_bespoke_rig', // 3 阶：完全独立多部件首领骨骼（与 10 名斗士零拓扑共享）
] as const;
export type EnemyVisualTier = (typeof ENEMY_VISUAL_TIERS)[number];
export const EnemyVisualTierSchema = z.enum(ENEMY_VISUAL_TIERS);

export const BOSS_SILHOUETTE_ARCHETYPES = [
  'iron_gate_colossus', // warden_crag：巨型铁闸盾背躯干
  'river_barge_warlord', // brigand_weld：双肩铁桨与铆钉蒸汽筏甲
  'briar_canopy_sovereign', // thornveil：缠根长裙与荆棘冠翼
  'bamboo_loom_weaver', // mirage_siren：悬浮织镜环与玉笛长袖
  'gale_valkyrie_wingframe', // zephyr_aeris：双翼涡轮披风与雷霆骑枪
  'glacier_monolith_titan', // cryovex：冰晶断崖双肩与神谕冷核
  'golden_scale_vizier', // dune_sultan：悬浮天平双臂与金沙华盖
  'furnace_anvil_admiral', // cinder_ignis：IV-A 熔炉背窑 / V-B 蒸汽烟囱舰甲
  'pixel_wireframe_phantom', // glitch_nine：碎裂 CRT 帧盒与浮点断臂
  'ossuary_ledger_lich', // arch_auditor：浮空账簿塔与骨链钟摆
  'abyssal_vortex_leviathan', // maelstrom：盘卷深海蛇尾与漩涡胸腔
  'obsidian_blind_swordmaster', // justiciar_vow：黑曜断链披风与双尺裁决巨刃
  'astral_halo_archon', // archon_null：三环星轨光轮与虚无披袍
  'unwritten_quill_usurper', // censor_vellum：千页契约翼、浮空金羽笔与黑墨王座
] as const;

export const ProceduralRigPartSpecSchema = z
  .object({
    partId: z.string().min(1).max(32),
    layer: z.enum(['back_cape', 'torso_core', 'limb_back', 'head_crest', 'limb_front', 'floating_orbit']),
    springStiffness: z.number().finite().min(0).max(40),
    phaseUnlock: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    offscreenCacheable: z.boolean(), // 静态刚体部件预烘焙至 OffscreenCanvas，降低 60fps 描边耗时
  })
  .strict();

export const EnemyVisualRigSpecSchema = z
  .object({
    tier: EnemyVisualTierSchema,
    silhouetteId: z.string().min(1).max(48),
    contourWidthPx: z.number().finite().min(2.6).max(3.6), // 锁死 AGENTS.md 2.6-3.6px 暖黑描边规范
    groundShadowScaleX: z.number().finite().min(0.6).max(2.6),
    parts: z.array(ProceduralRigPartSpecSchema).min(1).max(8),
  })
  .strict();
```

**`apps/web/src/render/mascot/` 350 行合规拆分方案**：
- `celMinionRigs.ts`（~260 行）：所有 1 阶 `minion_compact` 杂兵 + 静态头饰图元缓存。
- `celEliteRigs.ts`（~280 行）：所有 2 阶 `elite_asymmetric` 非对称精英。
- `celBossRigRegistry.ts`（~110 行）：按 `enemyKind` 分发至 5 个独立骨骼子文件（`celBossRigsAct1.ts`、`celBossRigsAct2.ts`、`celBossRigsAct3.ts`、`celBossRigsAct4.ts`、`celBossRigVellum.ts`，每文件 2–3 名 Boss，严格 `<= 320` 行）。
- **60fps 零分配保障**：所有弹簧坐标数组与部件变换矩阵预分配于 `MascotSpringPool`（按 `combatantId` 复用的固定结构），静态刚体子图元按 `(silhouetteId, phase, facing)` 惰性烘焙进 `OffscreenCanvas` 缓存池。

---

### 3.5 三选项悖论路口、全员扩容与二进制 `optMask` 32/32 破局方案

#### A. 诅咒路口升级（2 选项元组 → 2–3 选项悖论洞察）
在 `packages/shared/src/campaign/crossroadsTypes.ts` 中，将 `CrossroadsEncounterDef.choices` 从定长双元组扩展为 `2..3` 项（协议层 `PackedCrossroadsStateSchema.choices` 已预留 `.max(3)`，天然兼容！）：

```ts
export const CrossroadsChoiceDefSchema = z
  .object({
    id: z.string().min(1).max(48),
    label: z.string().min(1).max(80),
    labelZh: z.string().min(1).max(80),
    description: z.string().min(1).max(160),
    descriptionZh: z.string().min(1).max(160),
    tone: z.enum(['slapstick', 'paradox_insight']).default('slapstick'),
    requiresCycle2Insight: BlindSpotFlagIdSchema.optional(), // 仅二周目持有对应盲区洞察时显形第 3 选项
    grantsSealId: SovereignSealIdSchema.optional(),
    grantsBlindSpotFlag: BlindSpotFlagIdSchema.optional(),
  })
  .strict();
```

#### B. 斗士、首领、杂兵精英与章节/支线集合扩容
- **`FIGHTER_IDS`（6 → 10）**：新增 `'aeris_playable'`, `'glitch_playable'`, `'solenne_playable'`, `'vesper_playable'`（其中 `vesper_playable` 在 NG1 作为 `npc_cloister_vesper` 常驻 `town_starlight_cloister`，NG2 经 `sq2_ink_apprentice` 或 5 场 `sketch_brawl` PvP 解锁）。拆分 `packages/shared/src/fighters.ts` 为 `fightersCore.ts`（6 核心）+ `fightersChallengers.ts`（4 新斗士及各自共鸣称号）+ `fightersAwakening.ts`（真名觉醒数值与视觉覆写，PvP 自动禁用数值增益以维持竞技公平）。
- **`ENEMY_ARCHETYPE_IDS`（19 → 31）**：
  - **+6 名新杂兵与非对称精英（与卷 09 同步）**：`'crypt_thrall'`, `'foundry_riveter'`, `'pixel_drone'`（Tier 1），`'cinder_boiler_guard'`, `'sky_relay_interceptor'`, `'chancellery_bailiff'`（Tier 2）。
  - **+6 名新首领**：`'brigand_weld'`, `'mirage_siren'`, `'dune_sultan'`, `'arch_auditor'`, `'justiciar_vow'`, `'censor_vellum'`（严格维持 **`bossPhases: 3`**——P1 宪章执笔官、P2 六律僭主、P3 无字主权体 + 1% HP 6 英雄实机辩论终结节拍，完全合规于 `EnemyArchetypeDef.bossPhases: 1 | 2 | 3`）。
  - 向 `EnemyArchetypeDef` 追加 `visualRig: EnemyVisualRigSpec` 字段（保留 `baseFighterId` 仅作碰撞箱/基础受击响应回退，彻底剥离其外观绑定）。
- **`MAIN_CHAPTER_IDS`（16 → 20）**：新增 Act V 4 章：`'ch17_shattered_chancellery'`（红墨裁决柱 & 维勒姆投影，`justiciar_vow` 盟友驰援）、`'ch18_six_realm_bridge'`（`mapId: 'sky_citadel'`，横版群落 `'six_bridges'`，`15200px`）、`'ch19_twenty_tick_sanctuary'`、`'ch20_unwritten_dawn'`；拆分为 `chaptersAct5.ts`（`<= 340` 行）与 `scrollStagesPart6.ts`。
- **`SIDE_QUEST_IDS`（6 → 10）**：追加 4 个二周目裂隙支线：`'sq2_ink_apprentice'`、`'sq2_sky_relay'`、`'sq2_tick_sanctuary'`、`'sq2_twin_crucible'`（独立模块 `sideQuestsCycle2.ts`，`<= 340` 行）。

#### C. `PackedPlayer` 二进制 `optMask` 32/32 满载扩容方案（零 PvP 带宽回归）
经源码核查，`packages/shared/src/protocol/binary/snapshotPlayers.ts` 当前位图状态如下：
- `bf`（`u16`，L21–34）：已用 `10/16` 位（bit `0..9`），保留位 `10..15`（当前由 L134 `if (!r.check((bf & 0xfc00) === 0)) return null;` 校验）。
- `opt`（`u32`，L35–70）：**已满载 `32/32` 位**（bit `30` = `chalk`，bit `31` = `heldSketchId`），无法再追加任何可选字段。

**推荐工程方案（零开销条件扩展位图 `optExt`）**：
1. 占用 `bf` 的 **bit 10** 作为 `HAS_EXT_OPT_MASK` 标志位（L134 保留位校验更新为 `(bf & 0xf800) === 0`，仍余 5 个布尔保留位）。
2. 当且仅当 `bf & (1 << 10)` 为 `1` 时，紧随 `opt`（`u32`）之后读写 2 字节的 `optExt`（`u16`），提供 **16 个全新可选字段槽位**：

| `optExt` 位号 | 字段名 | 编码类型 | 用途 |
| :-: | :--- | :--- | :--- |
| bit 0 | `awakenedTier` | `u8` (`0..2`) | 0=常态，1=真名共鸣，2=真名觉醒（触发觉醒外观与 PvE 技能变体） |
| bit 1 | `visualTier` | `en(ENEMY_VISUAL_TIERS)` | 显式下发三阶骨骼等级，覆盖旧版推断 |
| bit 2 | `rigPartMask` | `u16` | 多部件 Boss 部位破损/展开状态（如维勒姆契约翼、克拉格闸门破碎） |
| bit 3 | `cutscenePose` | `u8` | 实机过场中受控角色的表演动作 ID |
| bit 4 | `veilGlitchPct` | `ratio` (`u8`) | 欢宴伪律剥落/界缝重影渲染强度（`0..1`） |
| bit 5 | `sealAuraMask` | `u8` | 已激活的 6 枚秘库主权封印光环位图 |
| bit 6..15 | *(预留)* | — | 供后续资料片与新玩法扩展 |

3. **性能与兼容性保障**：标准 PvP 房间若未使用上述字段，`HAS_EXT_OPT_MASK = 0`，**线缆负载增加严格为 0 字节**。同步提升 `SNAPSHOT_BINARY_VERSION`，并在 `snapshotDeltaPlayers.ts`、`snapshotDeltaCompare.ts`、`snapshotDeltaEncoder.ts`、`snapshotDeltaDecoder.ts` 与 `fastValidators.ts` 成对镜像更新，由 `packages/shared/src/__tests__/snapshotDeltaCodec.test.ts` 全量回归。

#### D. `PackedPveStateSchema` 集合上限扩容审计
核查 `packages/shared/src/protocol/pveSchemas.ts:L162–211` 现有上限：
- `chapterNumber`: `0..24`（已覆盖 20 章，无需改动）。
- `completedChapters`: `.max(24)`（已覆盖 20 章，无需改动）。
- `completedSideQuests`: `.max(12)`（已覆盖全部 10 个支线：`6` 一周目 + `4` 二周目 `sq2_*`）。
- `unlockedNodeIds` / `completedNodeIds`: 当前 `.max(48)` → **扩容至 `.max(64)`**（原 32 节点 + 2 新城镇 + 4 Act V 章节 + 4 新二周目支线神殿 + 1 终局路口 = 43 节点，预留充裕余量）。
- `discoveredSecrets`: 当前 `.max(12)` → **扩容至 `.max(18)`**（覆盖一周目 6 彩蛋 + 二周目盲区隐秘与神谕记录）。
- `stageStyle`: 扩展为 `z.enum(['arena', 'belt_scroll', 'walkable_town'])`。
- 新增 2 个可选子对象（PvP 省略，零开销）：`epochState?: ConservedEpochState` 与 `activeCutscene?: PackedCutsceneState`（仅传 `scriptId`, `elapsedTicks`, `skippable`）。

---

## 4. 分阶段工程落地路线图（Milestones M0 → M6）

### 4.1 里程碑总览矩阵

| 里程碑 | 阶段名称 | 核心交付物 | 主要涉及工作区 | 关键验证与测试门禁 |
| :-: | :--- | :--- | :--- | :--- |
| **M0** | 连续性止血与契约筑基 | 修复 F1–F6 全部 6 类既有缺陷、补齐 `PVE_NPC_IDS` 肖像白名单、激活 `introDialogue` 与营地对话 | `shared`, `compiler`, `engine`, `web` | `i18n.test.ts`, `campaignAndDifficulty.test.ts`, `storyDirector.test.ts` |
| **M1** | 实机 60fps 演出引擎 | 实现 `StageBeatScriptSchema`、引擎 `30Hz` 节拍驱动、Canvas 运镜/气泡/界缝故障层、迁移 Ch 1–16 核心桥段 | `shared`, `engine`, `web` | `arenaRenderer.test.ts`, 实机演出帧率与截图视觉验收 |
| **M2** | 三阶赛璐璐骨骼与 5 名新区域首领 | 实现 `EnemyVisualTier` 三阶骨骼拆分、移除主角换皮、落地 5 名新区域 Boss 替代复用（Ch 2/5/7/8/12/15） | `shared`, `engine`, `compiler`, `web` | `i18n.test.ts`, `arenaRenderer.test.ts`, 13 Boss 实机截图对比 |
| **M3** | 6 座可走动圣域城镇与实体交互 | 新增 `town_cinder_undercity` & `town_starlight_cloister`、实现 `walkable_town` 物理与 8 类实体交互道具 + NPC 日程 | `shared`, `engine`, `server`, `web` | `i18n.test.ts`, `pveTownHub` 集成测试, 6 城镇实机截图验收 |
| **M4** | 第一周目《帷幕纪元》精修与双层伏笔 | 全量落地卷 06 的 16 章+6 支线双语精修台词、四拍苏格拉底 Boss 辩论、Ch 11 平行变体伏笔与 Ch 16 溯时前奏 | `shared`, `compiler`, `web` | `i18n.test.ts`, `bossBanterDirector.test.ts`, `oracleDirector.test.ts` |
| **M5** | 第二周目《溯时七日》、3 选项路口与 10 斗士觉醒 | 落地 `ConservedEpochState`、`optExt` 二进制扩容、16 章溯时反转、3 选项悖论路口、6 枚主权封印、4 新斗士与 6 核心真名觉醒 | `shared`, `engine`, `compiler`, `server`, `web` | `snapshotDeltaCodec.test.ts`, `i18n.test.ts`, 双周目端到端回环测试 |
| **M6** | 第五幕真结局（Ch 17–20）与永恒 PvP 裁决场贯通 | 落地第 17–20 章、`censor_vellum` 多部件终战、去中心化终幕、城镇裂隙传送门直连 PvP & `sketch_brawl` 灵墨蓝图联动 | 全部 6 个工作区 | `pnpm check && pnpm build`, 全量视觉与联机回归验收 |

---

### 4.2 各里程碑精确落盘文件与验收细则

#### M0：连续性止血与契约筑基（预计最小风险先行 PR）
- **目标文件**：
  - `packages/compiler/src/storyDirector.ts`（并入 `PVE_NPC_IDS`、修正 16 章/6 界域系统提示词）。
  - `packages/shared/src/campaign/{chaptersAct2,chaptersAct3,chaptersAct4,chaptersExpansionLate,chapterFinale,easterEggs,crossroadsPart3,sideQuestsExpansion}.ts`（修复 5 处断层过渡、3 处 NPC 肖像 ID、过期计数）。
  - `packages/compiler/src/{oracleDirector.ts,bossBanter/templatesLate.ts}`（修正过期界域/章节数）。
  - `apps/web/src/components/pve/storyCgCatalog.ts`（修正 Ch 2/Ch 3 CG 映射）。
  - `packages/shared/src/campaign/scrollStageTypes.ts` & `packages/engine/src/pve/`（激活 `PveWaveDef.introDialogue` 与营地对话下发）。
- **验证门禁**：`pnpm --filter @monkeys-law/shared test && pnpm --filter @monkeys-law/compiler test && pnpm --filter @monkeys-law/web test`；确认零 i18n 漏词条、零既有单测回退。

#### M1：实机 60fps 演出引擎（去静态弹窗化）
- **目标文件**：
  - 新增 `packages/shared/src/campaign/stageBeatTypes.ts` 与 `packages/shared/src/campaign/cutscenes/{act1,act2,act3,act4}.ts`（按幕拆分，每文件 `<= 320` 行）。
  - 扩展 `packages/shared/src/protocol/pveSchemas.ts`（添加 `activeCutscene` 快照）与 `packages/engine/src/pve/cutsceneRunner.ts`（确定性 `30Hz` 节拍推进与 Skip 终态原子提交）。
  - 新增 `apps/web/src/render/cutscene/{stageCutsceneCamera.ts,stageSpeechBubbles.ts,stageGlitchOverlay.ts}`，将 `StoryBriefingModal.tsx` 降级为「无障碍文本回看 / 章节档案查阅器」。
- **验证门禁**：新增 `packages/engine/src/__tests__/cutsceneRunner.test.ts` 与 `apps/web/src/render/__tests__/stageSpeechBubbles.test.ts`；在本地开发服截取 Ch 1 开场与 Ch 16 溯时演出 60fps 实机截图验证。

#### M2：三阶手绘赛璐璐骨骼与 5 名新区域首领 + 6 名新杂兵/精英
- **目标文件**：
  - 新增 `packages/shared/src/campaign/enemyVisualRigTypes.ts`；在 `packages/shared/src/campaign/enemiesCore.ts` 与新增 `enemiesExpansionBosses.ts` 中定义 6 名新杂兵/精英（`crypt_thrall`, `foundry_riveter`, `pixel_drone`, `cinder_boiler_guard`, `sky_relay_interceptor`, `chancellery_bailiff`）及 5 名新区域 Boss（`brigand_weld`, `mirage_siren`, `dune_sultan`, `arch_auditor`, `justiciar_vow`，并同步更新 `ch_1b`, `ch_2b`, `ch_2c`, `ch_2d`, `ch_3b`, `ch_4b` 的 `bossId`）。
  - 重构 `apps/web/src/render/mascot/`，拆出 `celMinionRigs.ts`、`celEliteRigs.ts`、`celBossRigRegistry.ts` 与 `celBossRigsAct{1,2,3,4}.ts`（每文件 `<= 320` 行，与卷 09 模块名完全对齐）。
  - 同步更新 `packages/compiler/src/bossBanter/`（新增 `'paradox' | 'awakening'` 语气）与 `bossFallback/`，为 5 名新 Boss 补齐离线双语台词与 Telemetry 反制法则。
  - 更新 `apps/web/src/__tests__/i18n.test.ts` 中的敌人计数断言（`19 -> 30`，M6 加入 `censor_vellum` 后增至 `31`）与 `publicAssets.test.ts`。
- **验证门禁**：运行 `arenaRenderer.test.ts`，并在战局内逐一截取 5 名新 Boss + 8 名重构 Boss + 6 名新杂兵/精英实机截图，校验暖黑描边 `2.6–3.6px`、双阶 cel 阴影与零主角换皮残影。

#### M3：6 座可走动圣域城镇与 11 类实体交互道具
- **目标文件**：
  - 扩展 `packages/shared/src/campaign/townTypes.ts`（新增 `town_cinder_undercity`, `town_starlight_cloister` 及 6 名本地常驻居民 `npc_*`）并新增 `walkableTownTypes.ts`、`walkableTownsEarly.ts`、`walkableTownsLate.ts`。
  - 扩展 `packages/compiler/src/storyDirector.ts` 的 `ALLOWED_PORTRAIT_ID_SET` 同步纳入 6 名 `npc_*` 本地居民肖像 ID。
  - 扩展 `packages/shared/src/campaign/worldMapNodesMid.ts` 与 `worldMapNodesLate.ts`，将 2 座新城镇接入第 IV、VI 界域主干节点，并同步扩容 `unlockedNodeIds` 上限至 `64`。
  - 新增 `packages/engine/src/pve/walkableTownEngine.ts`（NPC 巡逻日程、11 类道具交互半径检测、练功木桩伤害统计、裂隙传送门触发）与 `apps/web/src/render/town/{townBackdropCache.ts,townPropsLayer.ts,townNpcLayer.ts}`（全量 `OffscreenCanvas` 预烘焙 + 180ms 剖面外墙淡出）。
- **验证门禁**：校验 6 座城镇在 `cycle1_veiled` / `cycle2_crisis` / `act5_convergence` 三层外观差分下均稳定维持 60fps 且所有 11 类交互道具在键鼠与手柄下响应准确；更新 `i18n.test.ts` 城镇、NPC 与地图节点数断言。

#### M4：第一周目《帷幕纪元》精修与双层伏笔落地
- **目标文件**：
  - 按卷 06 与卷 10 精修 `packages/shared/src/campaign/chapters*.ts` 与 `sideQuests*.ts` 的双语文本，确保每一句幽默台词均暗藏二周目可回扣的物理事实或界线缝合线索。
  - 升级 `packages/compiler/src/storyDirector.ts` 与 `bossBanterDirector.ts` 提示词，注入 `CampaignCycle` 语气参数与「四拍苏格拉底式战斗辩论」约束。
  - 校验所有 `StoryDialogueLine` 严格满足 `text`/`textZh <= 240`（实机气泡 `<= 140`）、`speaker <= 48`。
- **验证门禁**：`pnpm --filter @monkeys-law/compiler test` 与 `i18n.test.ts` 全绿；人工抽检 Ch 1、Ch 9、Ch 11、Ch 15、Ch 16 的中英文双语演出连贯性。

#### M5：第二周目《溯时七日》、3 选项路口、4 个裂隙支线与 10 斗士觉醒
- **目标文件**：
  - 新增 `packages/shared/src/campaign/epochTypes.ts`、`fightersChallengers.ts`、`fightersAwakening.ts`、`crossroadsParadoxChoices.ts`、`sideQuestsCycle2.ts`（`sq2_ink_apprentice`, `sq2_sky_relay`, `sq2_tick_sanctuary`, `sq2_twin_crucible`）。
  - 升级二进制协议：`packages/shared/src/protocol/binary/snapshotPlayers.ts`、`snapshotDeltaPlayers.ts`、`snapshotDeltaCompare.ts`（落实 `bf` bit 10 + `optExt: u16` 零开销扩展），同步更新 `fastValidators.ts` 与 `snapshotDeltaCodec.test.ts`。
  - 升级 `packages/compiler/src/crossroadsDirector.ts`（支持 `requiresCycle2Insight` 第 3 选项与自定义许愿审计）与 `packages/engine/src/pve/epochTransition.ts`（无条件 NG1 Ch 16 溯时与戈林备用时计兜底、`T_apex + ε` 主发条绷断、6 枚休眠主权封印校验）。
  - 扩展 `apps/server/src/storage/`（持久化房主/小队 `ConservedEpochState`，严守零敏感凭据泄漏）与 `apps/web/src/render/mascot/`（4 名新斗士骨骼 + 6 名核心真名觉醒视觉覆写；落实 `vesper_playable` 双轨解锁：`sq2_ink_apprentice` 或 5 场 `sketch_brawl` PvP）。
- **验证门禁**：`snapshotDeltaCodec.test.ts` 验证 PvP 零额外字节与 PvE `optExt` 往返无损；更新 `i18n.test.ts` 斗士数（`6 -> 10`）与支线数（`6 -> 10`）；新增 `packages/engine/src/__tests__/epochRewindLoop.test.ts` 覆盖「0 支线一周目通关 → 戈林兜底溯时守恒 → 盲区埋设 6 封印 → `T_apex + ε` 主发条绷断合法分叉」全链路。

#### M6：第五幕真结局（Ch 17–20）与永恒 PvP 裁决场贯通
- **目标文件**：
  - 新增 `packages/shared/src/campaign/chaptersAct5.ts`、`scrollStagesPart6.ts`（含 `ch18_six_realm_bridge` 的 `15200px` `'six_bridges'` 横版群落）、`worldMapNodesAct5.ts`，注册终局 Boss `censor_vellum`（`bossPhases: 3`，全敌人总数达 `31`）及独立骨骼 `apps/web/src/render/mascot/celBossRigVellum.ts`。
  - 新增 Ch 17–20 实机演出脚本 `packages/shared/src/campaign/cutscenes/act5.ts`（含 Ch 16 `T_apex` 六封印引爆分叉动画、Ch 19 `20-Tick` 灵魂圣所救援、Ch 20 1% HP 6 英雄实机辩论终结与圣冠去中心化终幕）。
  - 贯通可走动城镇的 `rift_gate`（星灯界桥传送门）与 PvP 房间创建 / 规则卡组浏览（`/?deck=<id>`）及 `sketch_brawl` 灵墨锻造蓝图复用，形成 PvE→PvP 无缝闭环。
- **验证门禁**：执行全量仓库验收命令并全部通过：

```bash
pnpm check   # pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
pnpm build   # Full Turborepo workspace & web production build
```

同时执行全套实机视觉巡检（6 座城镇、14 名首领、10 名斗士、Act V 终战与 PvP 灵墨锻造场），确认 100% 原创 IP 洁净、零超 350 行源码文件、零孤立静态资源与 60fps 稳定渲染。
