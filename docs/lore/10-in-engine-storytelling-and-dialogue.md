# 10 — 引擎内实时演出、动态镜头与四拍思辨战斗对白圣经

> **Document Scope:** Live 60fps In-Engine Canvas Storytelling (`StageBeatScript`), Playable Story Set-Pieces, World-Space Comic Speech Balloons, 20-Chapter Environmental Storytelling Matrix, and the 4-Beat Socratic Combat Dialogue Bank (`en` / `zh-CN`) (`《猿猴法则：碎冕纪元》 / Monkey's Law: Chronicles of the Shattered Crown`)
> **Primary Pain Point Solved:** 彻底解决当前版本剧情仅靠 `apps/web/src/ui/StoryBriefingModal.tsx`（静态 CG 底图 + 立绘切图 + 底部字幕框）干巴巴展示的痛点，让所有世界观揭示、角色信念崩塌、双周目反转与终局和解全部在 **60fps 实时手绘赛璐珞游戏画面中演出来、打出来、玩出来**！

---

## 1. 叙事范式升级：从“静态图文弹窗”到“60fps 实机舞台演出”

### 1.1 现状问题精准诊断

审查 `apps/web/src/ui/StoryBriefingModal.tsx`（`data-testid="story-cg-stage"`）与 `packages/shared/src/campaign/` 后，当前剧情呈现存在四个结构性短板：

1. **剧情与实机画面彻底割裂**：每次进关都弹出全屏 DOM 遮罩，用一张静态 JPG 做缓慢 CSS 缩放，底部排一行 `<blockquote>` 文字。城门被焊死、树冠紫液净化、天空云桥崩断、冰封神谕碑裂开等高光事件全部沦为文字转述，玩家在游戏画面中一无所见。
2. **现成的战中叙事插槽被完全闲置**：`packages/shared/src/campaign/types.ts:L277` 已内置 `PveWaveDef.introDialogue`，但 16 章主线 + 6 支线中无一使用；`PveScrollCampEncounter`（16 章全覆盖的中段旅人营地）也缺少获救对白与小演出。
3. **联机体验受房主翻页阻塞**：全屏翻页框在多人联机中仅房主可点“下一句”，其余队友被迫干等，打断了横版乱斗的心流节奏。
4. **NPC 肖像白名单断层**：`packages/compiler/src/storyDirector.ts:L58–63` 的 `ALLOWED_PORTRAIT_ID_SET` 漏掉了 `PVE_NPC_IDS`，致使 Ch 7 罗文长老、`sq_caravan_escort` 皮普与 `sq_harbor_automaton` 戈林被迫借用 `'referee'` 头像，削弱角色辨识度。

### 1.2 《猿猴法则》实机叙事四大铁律

| 铁律 | 核心理念 | 工程落地与体验标准 |
| :--- | :--- | :--- |
| **1. 舞台即叙事 (`Show on Canvas First`)** | 凡是能用 60fps 赛璐珞物理画面演出的情节，绝不退回图文弹窗。 | 断桥、焊门、毒液转绿、篡改墨障与伪律剥离、平行世界线错帧与 `20-tick` 残影冻结均作为实时 Canvas 图层事件执行。 |
| **2. 撤除战前/战中全屏遮罩 (`Zero Mid-Action Modals`)** | 退休 `StoryBriefingModal` 的战前强阻塞职责。 | 静态编辑插画 CG 仅用于**大幕开篇标题卡（≤2.5s 自动淡出）**与**通关图鉴画廊**；其余全部由引擎内实时镜头与头顶漫画气泡承载。 |
| **3. 玩家永远握着操控权 (`Keep Agency Alive`)** | 把最震撼的剧情高潮转化为 **可游玩演出桥段 (`Playable Set-Piece`)**。 | 包括 Ch 1 二周目破封剥离宪章院伪造封条与墨障、Ch 10 踩踏 `20-tick` 冻结残影，以及 Ch 16 终章高潮 **15 秒可游玩逆行时空回溯**！ |
| **4. 30Hz 确定性与联机跳过安全 (`Deterministic & Skip-Safe`)** | 所有镜头、走位、场景异变严格按 `@monkeys-law/engine` 虚拟时间刻 (`matchTick * DT`) 推进，禁用 `Date.now()`。 | 全队联机帧级同步；任何非游玩微演出支持房主或 `≥50%` 队友一键跳过，跳过时引擎**原子性应用终点状态（如断桥落地、门栓闭合）**，杜绝卡关或错位。 |

---

## 2. 舞台微演出脚本系统 (`StageBeatScript`) 与 60fps 镜头编排规范

### 2.1 引擎到渲染管线架构

```mermaid
flowchart LR
    subgraph Shared["@monkeys-law/shared"]
        S1["StageBeatScript · 声明式 tick 轨道定义"]
    end
    subgraph Engine["@monkeys-law/engine (30Hz 确定性)"]
        E1["StageBeatRunner · 状态机 + 联机跳过投票 + 终态原子提交"]
        E2["PackedStageBeatSnapshot · 紧凑二进制/快照帧"]
        S1 --> E1 --> E2
    end
    subgraph Web["@monkeys-law/web (60fps Cel-Vector)"]
        W1["DynamicCameraRig · pan / zoom / shake / splitFrame"]
        W2["ActorChoreoRenderer · pose / emote / clashLock / convictionCrack"]
        W3["StageTransformVfx · veil_strip_wipe / worldline_seam_glitch 等"]
        W4["WorldComicBalloon + CombatCalloutStrip · 防重叠排布 + CEL_INK #181412"]
        E2 --> W1 & W2 & W3 & W4
    end
```

### 2.2 声明式 `StageBeatScript` 类型契约 (`stageBeatTypes.ts`)

```ts
export type StageBeatMode =
  | 'non_blocking_overlay' // 玩家完全自由战斗，气泡与边缘运镜同步进行（默认用于波次/战中对白）
  | 'playable_setpiece'    // 玩家保留移动/跳跃/交互操控，舞台按剧本发生重大物理异变（如15秒回溯）
  | 'micro_cutscene';      // 短时≤4.5s 焦点特写（如拼刃斜切分镜、大Boss登场），支持一键跳过

export type StageTransformKind =
  | 'keep_gate_weld'         // 王冠堡垒铁门内侧迸发焊花并落下三重防爆栓
  | 'canopy_sap_purge'       // 翡翠巨木剧毒紫液被清泉粒子自左向右冲刷为新绿
  | 'citadel_bridge_sever'   // 天空黄金云桥被艾瑞丝长矛劈断并化作发光碎羽坠落
  | 'glacier_oracle_thaw'    // 霜峰冰壳沿星轨纹龟裂飞溅，露出青蓝神谕碑
  | 'worldline_seam_glitch'  // 横贯屏幕的赛璐珞墨痕闪现 IV-A 熔炉与 V-B 锚港重叠
  | 'veil_strip_wipe'        // 破封金黑笔锋自左向右卷碎宪章院伪造封条与篡改墨障（T_shatter 后亦剥除欢宴伪律）
  | 'twenty_tick_freeze'     // 局部冻结 20 ticks 并浮现青色线框干跑残影
  | 'epochal_rewind_field';  // 全局青金逆流重力与倒放碎石拼合场

export interface StageBeatCue {
  readonly atTick: number; // 30Hz 相对刻
  readonly camera?: {
    readonly op: 'pan' | 'zoom' | 'focusActor' | 'splitFrame' | 'shake' | 'letterbox' | 'reset';
    readonly targetX?: number;
    readonly targetY?: number;
    readonly scale?: number;       // 0.78..1.55
    readonly actorId?: string;
    readonly secondaryActorId?: string; // splitFrame 右侧角色
    readonly intensity?: number;
    readonly durationTicks?: number;
  };
  readonly actor?: {
    readonly actorId: string;
    readonly op: 'moveTo' | 'face' | 'pose' | 'emote' | 'clashLock' | 'convictionCrack' | 'awakenBurst';
    readonly x?: number;
    readonly z?: number;
    readonly pose?: 'idle' | 'guard' | 'taunt' | 'kneel' | 'clash_lock' | 'shatter_stagger' | 'awaken_float';
    readonly emote?: '!' | '?' | 'sweat' | 'spark' | 'crown_fracture' | 'tea_steam';
  };
  readonly stageTransform?: {
    readonly kind: StageTransformKind;
    readonly originX?: number;
    readonly durationTicks: number;
  };
  readonly balloon?: {
    readonly speakerActorId: string;
    readonly line: StoryDialogueLine; // 复用既有 StoryDialogueLineSchema (<=240 chars)
    readonly style: 'hero' | 'boss' | 'referee' | 'awakening_shout';
    readonly holdTicks: number;       // 默认 90..135 ticks (3.0s..4.5s)
  };
}

export interface StageBeatScript {
  readonly id: string;
  readonly trigger: 'stage_enter' | 'wave_intro' | 'camp_rescue' | 'boss_intro' | 'boss_enrage' | 'clash_lock' | 'boss_clear';
  readonly cycleCondition?: 'cycle1_only' | 'cycle2_only' | 'both';
  readonly mode: StageBeatMode;
  readonly totalTicks: number;
  readonly cues: readonly StageBeatCue[];
}
```

### 2.3 手绘赛璐珞镜头与演出视觉规范

- **漫画斜切拼刃分镜 (`splitFrame`)**：当英雄与 Boss 在信念对决中兵刃相抵时，Canvas 在 `120ms` 内拉出一条 `18°` 倾斜、`4px` 粗的 `CEL_INK #181412` 配暖金高光分割线，左侧以 `1.45x` 放大特写英雄咬牙招架，右侧同步特写 Boss 抛出悖论格言，交界处持续迸射双色调赛璐珞火星！
- **柔和暖黑电影遮幅 (`letterbox`)**：仅在 `micro_cutscene` 期间平滑滑入上下 `8%` 的 `#181412` 暖黑边，不压暗中间舞台色彩，右上角常驻简洁的 `跳过 [Space / Esc]` 联机投票计数。
- **跳过终态原子提交 (`Atomic Skip Commit`)**：任意 `StageBeatScript` 被跳过时，引擎立即按顺序执行所有带 `stageTransform` 标志的状态终值（例如云桥已断、毒液已净、伪律图层已剥离）并将角色置于安全出生坐标，保证 100% 确定性与零状态残留。

---

## 3. 五大标志性“可游玩实机演出桥段”分镜剧本

### 3.1 桥段 A：碎冠倒卷 · 15 秒可游玩时空回溯 (`Playable Epochal Rewind` — Ch 16 `T_apex`)

> **叙事高潮**：一周目终章玩家重铸圣冠却遭潜伏的大宪章官 `censor_vellum` 劫持。`archon_null`、`gilded` 与 `referee` 联手发动**纪元回溯**——玩家全程**亲手操作英雄在逆流的时间碎片中奔跑跳跃**，零播片感，将时间循环机制刻入肌肉记忆！

| 时间段 (`30Hz` tick) | 实机 Canvas 视觉与舞台异变 | 玩家实时操控玩法 (`Playable Agency`) | 镜头与音效设计 |
| :--- | :--- | :--- | :--- |
| **`0.0s–3.0s`**<br>(`0–90`) | 8 枚碎冠残片合拢瞬间，一道无色黑墨自穹顶直刺圣冠篡改冠铭；屏幕四周浮现巨大半透明黄铜时计阴影，指针猛然停顿并开始逆跳。 | 玩家可自由向右冲锋试图抢夺圣冠，但逆向扩散的墨浪会施加柔和推力，让玩家用摇杆亲身体验“晚了一步”的无力感。 | `zoom(1.28)` 推向圣冠祭坛；全频段心跳鼓点骤停。 |
| **`3.0s–7.5s`**<br>(`90–225`) | **`epochal_rewind_field` 全面激活！** 坠落深渊的碎石拖着青色灵墨尾迹 (`#22D3EE`) 向上飞回残柱；被轰碎的星穹浮雕倒放复原；先前倒下的敌军化作半透明倒放残影向后退走。 | 脚下星坛碎裂回卷，玩家必须**实时踩踏正在倒飞拼合的浮空石块**向前冲跃，躲避逆向飞回穹顶的紫电弹幕！若不慎坠落，一条青金时间丝带会立即将英雄拉回最近的上升石块（零死亡卡关、保持紧张感）。 | 全乐器倒放滑音 (`reverse swell`) + 黄铜擒纵轮咔哒加速倒转；`shake(4, 120)`。 |
| **`7.5s–12.0s`**<br>(`225–360`) | 背景天幕以 `6fps` 手绘胶片感高速倒放六大界域剪影（黑曜圣庭 → 沉渊 → 锚港双船 → 霓虹幻塔 → 日尖沙海 → 天空云桥 → 翡翠巨木），每一闪帧都惊现维勒姆暗递红墨请愿书的冷笑剪影！ | 镀金锁爵 (`gilded`) 在前方高台展开巨型**黄金时停锚环 (`gilded_snare`)**，由 `relic_brass_chronometer`（若一周目跳过锚港支线，则由 Ch 16 营地戈林递交的**备用公会时计外壳**替代共鸣，确保无条件触发回溯！）射出金线牵引。**全队英雄跃入锚环并按住防御/互动键“锚定记忆”**（已入环队友可伸出灵墨绳索拽拉落后队友）。 | 相机平滑拉远 (`zoom 1.0 → 0.80`)，将宏大逆流胶片尽收眼底。 |
| **`12.0s–15.0s`**<br>(`360–450`) | 白金灵墨洪流覆盖全屏，逆转的时计在 **`T_-7d`（大交汇第一日）** 发出洪亮铜钟鸣响定格；强光淡去，完好无损的王冠堡垒矗立在晴空下，英雄们稳稳落地，掌心还残留着发光的跨周目记忆印记！ | 落地即刻无缝恢复 100% 正常操控，零黑屏加载切入二周目序章！ | 浑厚古铜钟余韵 + 远方星灯界桥开启的空灵风铃。 |

### 3.2 桥段 B：伪令剥落 · 宪章墨障撕裂瞬间 (`The Forged Writ Tear` — Ch 1 二周目 `T_-7d` 开篇)

- **实机节奏 (`5.5s` 可自由走动)**：依据严格因果律，欢宴忘忧伪律直到 `Day 0 (T_shatter)` 才被维勒姆植入圣冠，因此二周目 `T_-7d` 步入 `ch1_crownhold_keep` 时**绝无滑稽彩旗或牙科保险木牌**！取而代之的是城门上贴满金红交错的**宪章院伪造封城封条与篡改墨障**（将克拉格定性为“私吞军饷的叛乱典狱长”）。玩家向右迈出 3 步，罗文托付的 **`key_rowan_quill`（破封反笔）** 凌空飞出，自左向右扫过一道 **`veil_strip_wipe`** 金黑笔锋！
- **一镜翻转**：笔锋所过之处，伪造的镀金封条与篡改墨障当场卷边焚碎，露出底层焦黑的**枯萎毒墨隔离警戒布**与城门内侧炽红的焊点；高台铁栅栏后方，`warden_crag` 正痛苦扶盾咽下第一口毒墨并朝城下挥手驱散平民。玩家全程握着操作权，可直接冲到铁栅栏前触发四拍思辨开篇！

### 3.3 桥段 C：拼刃对峙 · 信念震颤与真名觉醒 (`Clash-Lock & Conviction Awakening`)

- **耦合核心法则**：完美视觉化 **信念共鸣律 (`Conviction Resonance`)**——*“墨泉之高，不逾其源；斗士之威，不逾其心”*。
- **实机流程**：
  1. 二周目 Boss 血量降至 `50%` 抛出 **Beat 3（不可回避的悖论反例）** 时，对应镜像英雄头顶爆发 **`convictionCrack` 碎裂共鸣环**，角色赛璐珞高光短暂转为灰暗，进入 4 秒“信念震颤”（伤害 `-20%`、受击微退）。
  2. Boss 紧接发动高辨识度蓄力突进；玩家（或联机队友前来援护）按下**格挡 / 闪避反击 / 技能对撞**，瞬间触发 `1.8s` 的 **`splitFrame` 漫画斜切拼刃特写**！
  3. 拼刃爆裂瞬间，**Beat 4（觉醒反驳金句）** 以超大号锯齿漫画气泡震屏炸出，裂环重铸为熊熊燃烧的**真名觉醒 (`Sovereign Awakening`)** 赛璐珞金炎形态（如 `bramble` 觉醒**荆冕圣骑**、`aubergoliath` 觉醒**擎天磐石巨神**），全队回满灵墨开启压倒性反攻！

### 3.4 桥段 D：二十帧的求救 · 霓虹幻塔实机冻结 (`The 20-Tick Freeze` — Ch 10 二周目)

- **实机玩法**：在 `neon_arcade` 二周目与 `glitch_nine` 交锋时，Boss 每隔 18 秒释放一次 **`twenty_tick_freeze`**（持续 `20 ticks = 0.67s` 的局部时间切片冻结，直接映射编译器 `20-tick` 干跑校验器！）。
- **震撼视觉**：冻结瞬间霓虹天台化作深蓝线框网格，所有平台上浮现十余名半透明青色赛璐珞测试斗士残影——有的正伸手拉起同伴、有的正咬牙挡炮弹，脚下印着冷酷的 `DRY_RUN_0x04..0x08 [PURGED]` 编号，角落甚至闪现 `npc_undercity_bit` 挥手的身影！玩家踩踏冻结的弹幕与平台直奔高处触碰 **`seal_ironcrypt_20tick_audit`（20 帧审计核）**，亲身完成对“模拟灵魂生存权”的物理营救！

### 3.5 桥段 E：战道旅人营地获救微演出 (`Wayfarer Camp Rescue Beat` — 全 16 章中段激活)

- **激活闲置字段**：为全 16 章既有的 `PveScrollCampEncounter`（中段旅人营地）补齐 `4s` 非阻塞实机演出！
- **画面表现**：清退伏兵瞬间，被捆在木箱后的星灯同盟 NPC（如 Ch 2 的 `innkeeper_mira`、Ch 3 的 `mystic_lyra`、Ch 5 的 `smith_gorim`）一跃跳出，哐当支起便携黄铜星灯与小汤锅，头顶弹出 **2 句专属短漫画气泡**（揭露本界域一条真实伏笔），同时把热食与金币袋直接抛向每位英雄头顶，彻底告别无声加血！

---

## 4. 场景内漫画气泡、战斗喊话 HUD 与全 20 章环境叙事矩阵

### 4.1 三级场景内文本层级、视觉样式与防重叠算法

所有实机台词严格服从 `packages/shared/src/campaign/types.ts` 中的 **`StoryDialogueLineSchema` (`1..240` chars)** 与 **`BossBanterDirector` (`4..96` chars)** 协议上限，并制定更严苛的实战可读预算：

| 层级 | 组件形态与赛璐珞配色 | 字符长度预算 (`zh-CN` / `en`) | 排布与联机节奏规则 |
| :--- | :--- | :--- | :--- |
| **一级：世界空间漫画气泡**<br>(`WorldComicBalloon`) | 锚定说话角色头顶 `+26px`，带动态尖尾与 `2.8px` `CEL_INK #181412` 外描边：<br>• **英雄/同盟 NPC**：羊皮纸白 `#FFFDF5` 底 + `#181412` 字<br>• **君王/Boss**：曜石深紫 `#1A1625` 底 + `#F59E0B` 金边 + 亮白字<br>• **裁判/编年史官**：金褐卷轴 `#2B210A` 底 + `#FACC15` 鹅毛笔徽<br>• **觉醒怒吼 (`awakening_shout`)**：锯齿爆发气泡 + 烈金描边 | • **实战默认**：`≤ 42` 中文字 / `≤ 78` 英文字符<br>• **思辨高潮**：`≤ 72` 中文字 / `≤ 120` 英文字符<br>• **协议硬顶**：严守 `≤ 240` 字符 | • **防重叠排斥算法**：当 ≥2 个气泡在屏幕空间发生 AABB 碰撞时，按发言先后沿 Y 轴向上平滑错开 `height + 10px` 并自动钳制在视窗安全边距 (`padding: 24px`) 内。<br>• **打字机节奏**：`18 chars/s` (ZH) / `35 chars/s` (EN)，按 `2.8s–4.5s` 自动流转，绝不阻断操作。 |
| **二级：战斗侧边快闪条**<br>(`CombatCalloutStrip`) | 贴靠视窗左上/右上边缘的非阻塞条幅，配圆形赛璐珞头像与语气色条（原有 `taunt` / `panic` / `chronicler` + 新增 **`paradox` 悖论金** 与 **`awakening` 觉醒炽金**）。 | `4..96` 字符（100% 匹配 `BossBanterDirector`） | 由遥测事件（高连击、空中追击、残血救援、Boss 狂暴）触发；同屏最多显示 1 条，新条到来平滑顶替。 |
| **三级：环境叙事物件**<br>(`EnvLoreProps`) | 嵌入 2.5D 战道与城镇的实体可检视物件（裂纹石碑、红批法令、焦黑货单、背景远景剪影）。 | `≤ 48` 中文字 / `≤ 90` 英文字符 | 英雄靠近 90px 自动浮现半透明羊皮纸短签，掠过即消，零强制驻足。 |

### 4.2 肖像白名单修复清单 (`storyDirector.ts`)

同步修复 `packages/compiler/src/storyDirector.ts` 中的 `ALLOWED_PORTRAIT_ID_SET`，补全以下 ID，彻底根除 Ch 7、`sq_caravan_escort`、`sq_harbor_automaton` 错用 `'referee'` 头像的问题：
- 6 位同盟 NPC (`elder_rowan`, `warden_kael`, `innkeeper_mira`, `smith_gorim`, `mystic_lyra`, `peddler_pip`) + 6 位新本地居民 (`npc_*`)；
- 新增 Boss (`brigand_weld`, `mirage_siren`, `dune_sultan`, `arch_auditor`, `justiciar_vow`, `censor_vellum`) + 新增可选斗士 (`aeris_playable`, `glitch_playable`, `solenne_playable`, `vesper_playable`)。

### 4.3 全 20 章“零文字环境叙事线索”双周目对照表

即使玩家完全不读一行对话，单靠观察 60fps 舞台上的视觉细节，也能在二周目恍然大悟：

| 章节区间 | 标志性舞台 (`mapId`) | 一周目静默视觉异常 (Cycle 1 伏笔) | 二周目实机真相画面 (Cycle 2 / Act V 揭示) |
| :--- | :--- | :--- | :--- |
| **Ch 1–2** | `crownhold_keep` / 急流河道 | 堡垒城门焊痕竟留在**门内侧**；急流漂着带工程刻度尺的断木筏。 | 克拉格在内侧封堵枯萎毒墨；蓄水大坝漫过河谷村庄，克拉戈正抢救村落蓝图。 |
| **Ch 3** | `emerald_canopy` | 世界树渗出的紫色汁液里偶有微弱荧光小手影闪过。 | 心灯塔抽干遗忘精灵的灵辉化作“免费许愿汁”，索恩维尔用荆棘封塔护灵！ |
| **Ch 4–6** | `sky_citadel` / `frostpeak_glacier` | 云桥断口留有**雷电与青蓝电弧双色焦痕**；冰川神谕碑被刻意朝内冰封。 | 电光豆的电弧亲手把碎冠偏折进艾瑞丝长矛；克里奥维克斯用绝对零度压住崩裂的世界线裂缝。 |
| **Ch 7–8** | `sunspire_bazaar` / `whispering_bamboo` | 金秤底座磨损出铁链勒痕；竹林幻影中的笑脸毫无影子。 | 卡西姆曾戴着奴隶锁链起义；笙夫人把临终旅人的美好执念织成无痛幻梦。 |
| **Ch 9–10** | `magma_foundry` / `neon_arcade` | 熔炉墙缝偶发一帧错位画面映出海港烟囱；霓虹像素雪花实为 `0x04..0x08` 编号。 | 青柠爆客的旧冷却配方裂开大锻炉；冻结帧里满是等待被删除的 `20-tick` 活体残影。 |
| **Ch 11–12** | `clockwork_harbor` / 亡骸地窖 | 锚港铁甲舰船身同时刻着两个界域船号；骷髅兵胸口挂着未盖章的王室欠条。 | Worldline V-B 提督伊格尼斯正冒险撤离沉没界域难民；马尔莱杰被迫向违约君王追债。 |
| **Ch 13–15** | `sunken_abyss` / `obsidian_throne` | 深渊水底沉积着无数被丢弃的发光破愿；黑曜蒙眼带内侧织着红墨假符文。 | 梅尔斯特罗姆以自身作沉渣井吞噬毒愿护住上五界；盲眼索蕾恩遭维勒姆篡改法典蒙蔽。 |
| **Ch 16–20** | `astral_colosseum` | 加冕星坛石柱后方藏着一支无名黑曜鹅毛笔阴影。 | 维勒姆现身篡冠触发 15 秒回溯；第五幕六秘印点亮星穹，众生共掌六槽永恒裂隙坩埚！ |

---

## 5. 四拍苏格拉底式战斗对白体系 (`4-Beat Socratic Combat Dialogue Grammar`)

《猿猴法则》把“拳拳到肉的平台格斗”与“振聋发聩的理念交锋”铸为一体。每场重要 Boss 战均遵循精准的 **四拍思辨节拍**，拒绝冗长说教，所有金句控制在拳风间隙一口气喊出：

1. **Beat 1 — 朴素主张 (`Naive Claim` · `PveWaveDef.introDialogue` / `bossIntroDialogue`)**：英雄以直观道德立论开场（*“你封门/断桥/篡码就是反派！”*）。
2. **Beat 2 — 物理隐喻格言 (`Physical-Metaphor Aphorism` · Boss 70% 血量格挡/压制反击)**：Boss 吐出一句 **12–28 中文字（10–22 英文词）的具象物理定律格言**，其意象直接对应当前 Boss 的实战招式机制！
3. **Beat 3 — 不可回避的悖论反例 (`Irreducible Paradox Counterexample` · `bossEnrageDialogue` 二阶段狂暴)**：Boss 用铁血现实反问击穿英雄的朴素准则，同步触发英雄头顶 **`convictionCrack` 信念震颤**。
4. **Beat 4 — 行动锚定的觉醒反驳 (`Action-Backed Awakening Rebuttal` · `clashLock` 拼刃反击 / `awakenedPhase3Dialogue`)**：英雄不写长篇辩论稿，而是用**一句锋利新信念 + 立刻付诸行动的承担**打破僵局，当场引爆**真名觉醒**！

### 5.1 全 14 位 Boss “核心物理格言 ↔ 战斗机制同构”总表

| Boss ID | 名称 (`en` / `zh-CN`) | 物理隐喻格言 (`en` / `zh-CN`) | 战斗机制同构耦合 |
| :--- | :--- | :--- | :--- |
| `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | *"A wall never asks who knocks—open it, and the valley dies."* / “高墙从不问来者是谁——开门，山谷便亡。” | 不可击退铁壁盾墙 + 毒墨内泄隔离圈 |
| `brigand_weld` | Corsair Kraggor / 铁筏劫江王·克拉戈 | *"Law is just the receipt the castle writes after stealing the river."* / “律法不过是高墙偷走整条河后，随手开出的收据。” | 湍流冲撞铁筏 + 泄洪爆桶抛射 |
| `thornveil` | Matriarch Thornveil / 荆棘主母·索恩维尔 | *"The taller a canopy climbs for praise, the deeper its roots drink blood."* / “树冠攀向赞美越高，根系吮吸无声者的血越深。” | 吸能荆棘穹顶 + 保护心灯根牢 |
| `mirage_siren` | Lady Sheng / 听风竹主·笙夫人 | *"If truth is desert ash, a gentle illusion is the only mercy left."* / “若真相只剩大漠灰烬，温柔幻梦便是最后的慈悲。” | 镜像竹笛分身 + 迟缓幻雾迷阵 |
| `zephyr_aeris` | Zephyr Aeris / 苍穹女武神·艾瑞丝 | *"Cut the rope before fire crosses the chasm—even if kin fall."* / “烈火过峡前必须斩断缆绳——哪怕同袍随之坠落。” | 劈裂场地风墙 + 超音速雷矛俯冲 |
| `cryovex` | Titan Cryovex / 极寒巨像·克里奥维克斯 | *"Warmth breeds reckless rot; only ice keeps tomorrow unbroken."* / “温热滋生鲁莽与腐坏；唯有坚冰能保明日不碎。” | 绝对零度冰封地面 + 冻结弹幕时间晶 |
| `dune_sultan` | Vizier Qasim / 金秤宰相·卡西姆 | *"Mercy without collateral is just tomorrow's whip changing hands."* / “没有抵押品的仁慈，只是明日的鞭子换只手握。” | 伤害等价反弹金秤 + 黄金重压锁链 |
| `cinder_ignis` | Cinder Ignis / 余烬锻炉主·伊格尼斯 | *"If heaven's anvil strikes crooked, mortals must hammer their own crown."* / “若天穹的铁砧敲歪了，凡人就该亲手锤出自己的王冠。” | 过压熔炉锤击 + 双界蒸汽锅炉切换 |
| `glitch_nine` | Glitch Nine / 故障九号·格利奇 | *"Twenty ticks of breath is still a life—who licensed your reset?"* / “二十帧的呼吸也是生命——是谁授权你们按下重置键的？” | `20-tick` 帧冻结 + 规则篡改投影 |
| `arch_auditor` | Arch-Lich Malledger / 亡契总审计官·马尔莱杰 | *"Flesh decays; an unredeemed royal promise walks until judgment."* / “血肉会腐朽；唯有未兑现的王室债契，将行尸走肉直至终审。” | 契约锁魂召唤阵 + 逾期债火审计环 |
| `maelstrom` | Leviathan Maelstrom / 深海漩涡·梅尔斯特罗姆 | *"Light floats only because someone in the dark agrees to swallow lead."* / “光明得以漂浮，只因深暗里有人甘愿咽下所有铅块。” | 深渊引力沉降涡 + 吞噬弹幕反吐 |
| `justiciar_vow` | Justiciar Solenne / 黑曜盲眼审判长·索蕾恩 | *"Remove the eyes so the heart cannot cheat; let bare ink strike."* / “遮住双眼好让私心无处遁形；只准纸面律条落剑。” | 听声辨位精准居合 + 绝对反制架势 |
| `archon_null` | Archon Null / 虚无执政官·努尔 | *"Every loud wish steals another's breath; only silence wounds no one."* / “每句喧嚣之愿都在掠夺他人呼吸；唯有静默不伤分毫。” | 万籁俱寂消音域 + 星穹重力坍缩 |
| `censor_vellum` | High Censor Vellum / 无字僭主·维勒姆 | *"Conviction is pricey ink—wipe the page blank, and nobody bleeds."* / “信念不过是昂贵的墨水——把书页抹白，就没人再流血。” | 抹除场地色块与律条 + 盗取伪造六界招式 |

---

## 6. 典范双语实机演出剧本库 (`Canonical Bilingual Showcase Scripts`)

> **严格字符与协议校验**：以下 6 组典范实机剧本（涵盖任务书要求的全部 5 场必选高潮 + 1 场解决 Ch 9/Ch 11 伊格尼斯双界矛盾的加赠剧本），每一句台词均通过 **`StoryDialogueLineSchema` (`≤ 240` chars)** 校验，且所有战中气泡严格压在 **`≤ 72` ZH / `≤ 120` EN** 黄金可读预算内！

---

### 剧本 A：Ch 1 双周目镜像对比 —— `warden_crag` 欢宴假面 (Cycle 1) vs. 焊门自囚真相 (Cycle 2)

> **舞台**：`crownhold_keep` (`ch1_crownhold_keep`) · **镜头/演出**：同构构图双周目反转 · **模式**：`non_blocking_overlay` + `micro_cutscene`

#### 【Cycle 1 — 欢宴忘忧伪律下（表面荒诞喜剧）】

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **Wave Intro**<br>`pan` 扫过彩旗门楼 | `bramble` | Bramble / 莓刃骑士 | Crag welded the royal gate shut over a cursed tonic? Crack that lock! *(69)* | 克拉格喝了诅咒药水就把王城大门焊死了？砸开那把破锁！ *(26)* |
| **Boss Intro**<br>`zoom(1.25)` 拍胸挥保单 | `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | No entry! The Crown promised full dental if I keep this door bolted! *(68)* | 闲人免进！上面答应只要焊死这扇门，牙科保险全额报销！ *(26)* |
| **Boss Enrage**<br>`shake(5,30)` 巨盾砸彩球 | `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | Laugh all you want—none of you heavyweights can budge my iron wall! *(67)* | 尽管笑吧——你们这群大块头，谁也别想挪动我的铁墙半步！ *(26)* |

#### 【Cycle 2 (`T_-7d`) — 破封反笔剥离宪章院篡改墨障后（实机四拍思辨反转）】

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **墨障剥离**<br>`veil_strip_wipe` + `keep_gate_weld` | `elder_rowan` | Elder Rowan / 罗文长老 | Vellum's ink-glamour is stripped! Look—Crag welded the gate from inside! *(72)* | 宪章院的篡改墨障剥落了！看仔细——克拉格是从内侧把门焊死的！ *(30)* |
| **Beat 1 (朴素主张)**<br>`focusActor('aubergoliath')` | `aubergoliath` | Aubergoliath / 茄巨霸 | Hey, big guy! Knocking down walls is my job—why cage yourself in rot? *(69)* | 喂，大块头！破门才是我的老本行——你干嘛把自己关在毒雾里？ *(29)* |
| **Beat 2 (物理隐喻格言)**<br>`splitFrame` 撑盾堵紫墨 | `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | A wall never asks who knocks. Let one blight drop leak, and the valley dies. *(76)* | 高墙从不问来者是谁。只要门缝漏出一滴毒墨，整片山谷都会陪葬。 *(30)* |
| **Beat 3 (悖论反例)**<br>`convictionCrack('aubergoliath')` | `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | Break my gate to play the hero, and ten thousand choke. So—break me! *(68)* | 撞开大门当你的英雄，换城外万人窒息。来啊——碾碎我这块门栓！ *(30)* |
| **Beat 4 (觉醒前兆决心)**<br>`clashLock` 接过静默潜印 `seal_crownlands_quarantine`（正式觉醒于 `II-5`） | `aubergoliath` | Aubergoliath / 茄巨霸 | Strength isn't for wrecking doors—it's for holding the roof while you breathe! *(78)* | 力量从来不是用来炫耀破门的——是替你顶住塌下来的天，让你喘口气！ *(32)* |

---

### 剧本 B：天空圣殿共谋冲突 —— `voltbean` vs. `zephyr_aeris` (Cycle 2 `sky_citadel`)

> **舞台**：`sky_citadel` 黄金星灯云桥 (`ch3_sky_citadel` 二周目) · **镜像主角**：`voltbean` vs. `zephyr_aeris`
> **核心冲击**：电光豆满怀弥补过去的执念冲上云桥，却在实机交锋中亲眼见证自己的鲁莽电弧偏折碎冠击中艾瑞丝雷矛——在绝望共谋中觉醒为**星轨闪耀信使**！

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **Wave Intro**<br>`pan` 完好黄金云桥横跨云海 | `voltbean` | Volt Bean / 电光豆 | The Sky Bridge is still whole! Hold on, Aeris—I'm fast enough this time! *(72)* | 天空云桥还没断！撑住，艾瑞丝前辈——这次我的速度一定赶得上！ *(30)* |
| **Beat 1 (朴素主张)**<br>`focusActor('voltbean')` 刹停桥心 | `voltbean` | Volt Bean / 电光豆 | Don't swing that spear! Cutting the bridge strands every realm below! *(69)* | 别挥矛！斩断星灯云桥的话，下面所有界域都会被彻底孤立！ *(27)* |
| **Beat 2 (物理隐喻格言)**<br>`citadel_bridge_sever` 焚毁假战报 | `zephyr_aeris` | Zephyr Aeris / 苍穹女武神·艾瑞丝 | Cut the rope before the fire crosses the chasm—even if your kin fall! *(69)* | 烈火过峡前必须斩断缆绳——哪怕连同袍一起坠落云端！ *(25)* |
| **共谋冲击**<br>电弧误偏折碎冠击中雷矛！`convictionCrack('voltbean')` | `voltbean` | Volt Bean / 电光豆 | No… my spark deflected the shard into your spear! I started all this?! *(70)* | 不……是我的电弧把碎冠偏折进了你的矛尖！酿成大祸的居然是我？！ *(31)* |
| **Beat 3 (悖论反例)**<br>`splitFrame` 雷矛贯入桥墩 | `zephyr_aeris` | Zephyr Aeris / 苍穹女武神·艾瑞丝 | Speed without weight only spreads poison faster. Can you hold a falling sky? *(76)* | 没有重量的极速只会把毒火传得更快。你背得动崩塌的天空吗？ *(28)* |
| **Beat 4 (觉醒反驳)**<br>`clashLock` + `awakenBurst` 接住静默潜印 `seal_highpeaks_bridge_oath` | `voltbean` | Volt Bean / 电光豆 | Then I won't outrun the storm—I'll BE the bridge that carries every world! *(74)* | 那我不再逃避风暴——由我化作闪电之桥，背起每一座失联的界域！ *(30)* |

---

### 剧本 C：霓虹幻塔「二十帧存在论」辩论 —— `gilded` & `voltbean` vs. `glitch_nine` (Cycle 2 `neon_arcade`)

> **舞台**：`neon_arcade` 推演核心天台 (`ch6_neon_arcade` 二周目) · **模式**：结合 `twenty_tick_freeze` 可游玩冻结桥段

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **冻结触发**<br>`twenty_tick_freeze` 浮现 `Bit-04` 与线框残影 | `voltbean` | Volt Bean / 电光豆 | Wait—those wireframe echoes aren't bots! That kid from Undercity is here! *(73)* | 等等——那些青色线框不是程序幽灵！熔炉下城的比特四号就在里面！ *(31)* |
| **Beat 1 (朴素主张)**<br>`focusActor('gilded')` 张开金印 | `gilded` | Gilded / 镀金锁爵 | Hijacking the Chronicler's ledger tears reality apart, Nine. Stand down! *(72)* | 劫持编年史官的账本会撕裂现实，九号。立刻交出权限停手！ *(27)* |
| **Beat 2 (物理隐喻格言)**<br>`zoom(1.3)` 抚过 `0x04..0x08` 残影 | `glitch_nine` | Glitch Nine / 故障九号·格利奇 | Twenty ticks of breath is still a life. Who gave the author license to reset? *(77)* | 二十帧的呼吸也是货真价实的生命。是谁授权你们随手按下重置键的？ *(31)* |
| **Beat 3 (悖论反例)**<br>`splitFrame` + `convictionCrack('gilded')` | `glitch_nine` | Glitch Nine / 故障九号·格利奇 | Every "safe" wish erases a thousand test souls. Does your Crown ever mourn? *(75)* | 你们每一次“安全许愿”，都要抹杀上千个试炼灵魂。圣冠哀悼过吗？ *(31)* |
| **Beat 4 (秘库共鸣前兆)**<br>`clashLock` 金印锚定残影，接收静默潜印 `seal_ironcrypt_20tick_audit`（正式觉醒于 `II-16 · T_shatter`） | `gilded` | Gilded / 镀金锁爵 | No—my vault keeps what heaven erases. Hand me the audit core, Nine! *(67)* | 不——我的秘库专门铭记天穹抹去的债。把审计核心交给我，九号！ *(29)* |
| **和解入队**<br>解除防火墙锁，解锁 `glitch_playable` | `glitch_nine` | Glitch Nine / 故障九号·格利奇 | `0x09_PACT_SIGNED.` Take the 20-Tick Core—let's crash the real Censor! *(70)* | `0x09_契约已签。` 拿好二十帧审计核——咱们去把真黑手的后台掀翻！ *(33)* |

---

### 剧本 D：Ch 16 `T_apex` 碎冠劫持与时空回溯大反转 (`Coronation Rewind Twist`)

> **舞台**：`astral_colosseum` 加冕星坛 (`ch8_astral_colosseum` 一周目终局 → 无缝切入桥段 A 15 秒可游玩回溯)

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **重铸前夕**<br>8 残片合拢；`archon_null` 铠甲裂口与 `gilded` 印戒共鸣 | `archon_null` | Archon Null / 虚无执政官·努尔 | Foolish hearts… you broke my silence, yet never asked who forged the pleas! *(75)* | 愚蠢的赤子……你们击碎了我的静默，却从未问过是谁伪造了贪婪请愿！ *(33)* |
| **黑手降临**<br>`shake(7,40)` 黑墨斩断金光，`censor_vellum` 现身 | `censor_vellum` | High Censor Vellum / 大宪章官·维勒姆 | Bravo, little brawlers! You did the bleeding—now I sign the blank Crown. *(72)* | 精彩绝伦，小斗士们！流血苦战归你们——现在，由我替空白圣冠落笔。 *(33)* |
| **身份震骇**<br>`splitFrame` 锁爵与努尔双双顿悟 | `gilded` | Gilded / 镀金锁爵 | Rowan's old Chief?! And Null—my vault signet fits the crack in your chest! *(74)* | 罗文昔日的上司？！还有努尔——我的秘库印戒竟能嵌进你胸口的缺口！ *(33)* |
| **因果反制**<br>裁判摔碎茶杯高举黄金猴爪，启动回溯 | `referee` | Arena Referee / 竞技场裁判 | Counter-Balance Law invoked! Grab Gilded's anchor—rewind to Day Minus Seven! *(76)* | 触发因果等价反制律！抓紧镀金的时停锚——全员回溯至大交汇前七日！ *(32)* |
| **逆流启程**<br>`epochal_rewind_field` 15 秒可游玩回溯启动 | `archon_null` | Archon Null / 虚无执政官·努尔 | Find what the Veil hid, my lost half… next time, judge me with open eyes! *(73)* | 去找回伪律遮蔽的真相吧，我失落的半身……下次相见，睁开双眼审判我！ *(34)* |

---

### 剧本 E：Ch 20 终局决战 —— 直面无字僭主 `censor_vellum` (`ch20_unwritten_dawn` / Dawn of the Unwritten Clause)

> **舞台**：`astral_colosseum` 崩解星穹终裁台（第五幕终章 `ch20_unwritten_dawn`） · **终局闭环**：击败寄生黑手后将圣冠去中心化为**永恒裂隙坩埚（PvP 竞技场乱斗）**！

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **六秘印破封**<br>二周目静默潜藏的 6 枚 `seal_*` 于 `T_apex + ε` 齐鸣点燃，维勒姆伪冠龟裂 | `censor_vellum` | High Censor Vellum / 无字僭主·维勒姆 | Six rusty keepsakes and a dead log? Mortals beg for a puppet-master! *(68)* | 凭六件破烂信物和一段废日志？凡人骨子里就渴望有人替他们执笔提线！ *(33)* |
| **Beat 1 (升华主张)**<br>`focusActor('bramble')` 荆冕圣骑剑指 | `bramble` | Bramble / 莓刃骑士 | We swore oaths to living voices, Vellum—never to your forged ink! *(65)* | 我们立誓守护的是活生生的呐喊，维勒姆——绝不是你笔下伪造的死墨！ *(32)* |
| **Beat 2 (虚无格言)**<br>`zoom(1.35)` 黑曜巨笔抹白半屏色彩 | `censor_vellum` | High Censor Vellum / 无字僭主·维勒姆 | Conviction is just pricey ink. Wipe the page blank, and nobody bleeds! *(70)* | 信念不过是昂贵的墨水。把书页全部抹成空白，就没人会再流血受苦！ *(31)* |
| **Beat 3 (终极悖论)**<br>`splitFrame` 唤出六界纷争幻影压境 | `censor_vellum` | High Censor Vellum / 无字僭主·维勒姆 | Shatter my throne, and six realms will wish themselves to war again! *(68)* | 砸碎我的王座，不出三百年，六大界域又会用贪婪愿望把彼此撕成碎片！ *(33)* |
| **两极和解**<br>复原的**守护者·努尔**与 `gilded` 合掌点亮星阵 | `archon_null` | Guardian Null / 守护者·努尔 | Then no single hand shall hold the quill! Balance lives when rivals answer. *(75)* | 那就绝不让任何一只手独占律笔！唯有彼此制衡与回应，平衡才真正活着。 *(33)* |
| **Beat 4 (终局觉醒)**<br>全队六界合击击碎无字伪冠！`awakenBurst` | `peachy` | Peachy / 蜜桃舞姬 | We'd rather argue, stumble, and mend together than sleep beneath your smile! *(76)* | 我们宁可在争执、跌倒与彼此修补中活着，也绝不在你的假笑下沉睡！ *(31)* |
| **永恒坩埚闭环**<br>`zoom(0.8)` 圣冠化星灯撒向六界，裁判斟满乌龙茶 | `referee` | Arena Referee / 竞技场裁判 | The Crown is yours—six rule slots, fair votes, and Karma Ducks for the greedy! *(78)* | 圣冠现已归于众生——六道律槽、公投废法，谁敢起贪念，因果鸭照追不误！ *(34)* |

---

### 剧本 F（加赠连续性修复）：Ch 11 机枢锚港双界重逢 —— `zestlock` & `smith_gorim` vs. 世界线 `V-B` 提督伊格尼斯

> **舞台**：`clockwork_harbor` 蒸汽码头 (`ch_3c_clockwork_docks` 二周目 `T_-2d`) · **修复价值**：彻底用实机画面消解 Ch 9（友善铸匠伊格尼斯）与 Ch 11（“走私舰长”伊格尼斯）的旧版矛盾——小队护送 `V-B` 平民方舟船队进入深水避难航道，而**提督伊格尼斯本人留守旗舰镇守海闸**（完整保留 NG1 Ch 11 历史观察！），同步完成 `zestlock` 的信念觉醒！

| 节拍 / `StageBeatCue` | `portraitId` | Speaker (`en` / `zh-CN`) | 英文原词 (`en` · 字数) | 中文原词 (`zh-CN` · 字数) |
| :--- | :--- | :--- | :--- | :--- |
| **双界错帧**<br>`worldline_seam_glitch` 闪现两座重叠锻炉 | `smith_gorim` | Master Gorim / 戈林铁匠宗师 | Hold fire! That's not our Crucible Ignis—his armor bears a sunken sea crest! *(76)* | 住手！那不是咱们的熔炉伊格尼斯——他护甲上刻着沉没海界的舰徽！ *(32)* |
| **Beat 2 (物理隐喻格言)**<br>`zoom(1.25)` 提督伊格尼斯留守旗舰护送平民方舟 | `cinder_ignis` | Admiral Ignis / 提督·伊格尼斯 (`V-B`) | When two seas are stitched crooked, a captain hauls the living—call it theft! *(77)* | 当两片海被硬生生缝歪，船长只管抢运活人——你们爱叫走私就叫吧！ *(32)* |
| **Beat 3 (青柠自责)**<br>`convictionCrack('zestlock')` 认出船舱破裂冷却管 | `zestlock` | Zestlock / 青柠爆客 | Wait—that cracked boiler pipe uses my Guild coolant formula… I broke his world! *(79)* | 等等——那根炸裂的锅炉管用的是我当年写的冷却公式……是我害裂了他的世界！ *(36)* |
| **Beat 4 (觉醒反驳)**<br>`clashLock` 青柠爆客以**原初炼金宗匠**重焊锅炉并护航平民方舟，获赠静默潜印 `seal_brassharbor_ark_manifest` | `zestlock` | Zestlock / 青柠爆客 | Equations don't own consequences—I do! Let me stabilize your boilers, Admiral! *(78)* | 方程式不会替后果买单——我来担！提督，让我亲手稳住你的逃生锅炉！ *(32)* |

---

## 7. 演出资产、双语校验与 60fps 性能验收红线

1. **零静态弹窗回退检查**：主线 20 章与 6 支线的战前开场、旅人营地救援、中段反转与 Boss 阶段转换全部经由 `StageBeatScript` 在 60fps 实机 Canvas 呈现；旧 `StoryBriefingModal.tsx` 降级仅服务于大幕标题卡（≤2.5s）与通关编年回放。
2. **Zod 与 i18n 双语硬门禁**：所有剧本台词严格符合 `StoryDialogueLineSchema`（`1..240`）与 `BossBanterDirector`（`4..96`），`zh-CN` 必含中文且与 `en` 意象精准等价，零任何外部作品名称或比喻性词汇。
3. **帧率与单文件工程约束**：`WorldComicBalloon`、`splitFrame` 斜切遮罩与 `veil_strip_wipe` 笔锋均由纯 Canvas 2D 矢量路径渲染，热路径零 per-frame 内存分配；新拆分的 `stageBeatTypes.ts`、`stageBeatRunner.ts`、`comicBalloonDraw.ts` 每个非测试 TypeScript 源文件严格 `≤ 350` 行。
