# 《猿猴法则：碎冕纪元》完整剧情、世界观与体量落地总纲

> **Monkey's Law: Chronicles of the Shattered Crown — Master Lore, Worldview & Production Bible**
>
> 本文档库（`docs/lore/`）是《猿猴法则》（*Monkey's Law*）的唯一官方设定源与工程落地蓝图，涵盖宇宙观、因果回环时间线、PvE/PvP/灵墨锻造统一形而上学、10 名可操控斗士、14 名主线首领、两周目主线战役（Chronicle I / Chronicle II + 第五幕真结局）、6 座可走动圣域城镇、三阶手绘赛璐璐怪物骨骼标准、60fps 实机演出脚本，以及六包 Monorepo 的增量 Schema 与里程碑路线图。

---

## 1. 宇宙电梯演讲（Universe Elevator Pitch）

三百年前（`T_origin`），六大平行界域在**万象契约总册**（*The Grand Ledger of Clauses*）之上共同铸成**谐律圣冠**（*The Harmonious Crown*），以八枚**律令残片**（*Decree Shards*）平衡诸界法则，并在圣冠之前锻造了**原初黄金猴爪**（*The Monkey's Paw*）作为热力学层面的**因果等价反制律**（*Symmetric Consequence*）安全阀——任何许愿都绝无免费午餐。

然而，每三百年一次的**星轨大交汇**（*The Grand Conjunction*）将六界重新拉近。黑曜律法署的前大宪章执笔官**维勒姆**（`censor_vellum`）暗中伪造跨界恶愿，逼迫曾经温和的星穹守护者**努尔**（`archon_null`）走向极端静默，又借着圣冠初裂之机，在总册表层覆盖了**欢宴忘忧伪律**（*Clause of Mirthful Oblivion*）——给惨烈的六界崩坏蒙上一层荒诞闹剧滤镜（**第一周目：帷幕纪元**），令世人在鸡腿、牙科保险与哥布林工会笑话中麻木欢笑，无暇追查幕后篡律之手。

直到第一周目终章（`T_apex`），小队在未净化的圣冠前触发大劫，才借助**黄铜锚港时计**与**星象神谕碑**启动**纪元溯时**（*Epochal Rewind*），身披**溯时无名纱**退回大交汇前的七天（`T_-7d`）。在**第二周目：溯时真相**中，荒诞帷幕剥落：英雄们亲手补完第一周目所见的一切物理伤痕（严格遵守**固定脊柱 / 诺维科夫自洽律**），同时在历史观测盲区中埋下六枚**秘库主权封印**，并解锁全员**真名觉醒**（*Sovereign Awakening*），于返回 `T_apex` 的瞬间合法分叉时间线，在**第五幕（第 17–20 章）**揭穿并击败无字僭主维勒姆。

终局并非回到旧王座，而是将圣冠权柄去中心化为面向诸界开放的**永恒裂隙裁决场**（*The Eternal Crucible*）——也就是玩家日常游玩的多人 **PvP 竞技场乱斗**、**规则卡组复现（`/?deck=`）**与**灵墨锻造（`sketch_brawl`）**。至此，PvE 双周目史诗、PvP 多人乱斗、灵墨粉笔创作、可走动圣域城镇与三阶手绘视觉语言完整闭环。

---

## 2. 宇宙观与双周目架构总图

```mermaid
flowchart TD
    Origin["T_origin (-300年): 锻造谐律圣冠 (8枚律令残片) / 原初黄金猴爪 / 星象神谕碑 / 星灯灵宠火花"]
    Split["T_split (-12年): 努尔剥离同理心诞下镀金锁爵 (gilded) / 维勒姆开始伪造跨界恶愿"]
    Origin --> Split

    subgraph Cycle2Past["第二周目 · 溯时七日 (T_-7d -> T_shatter, Chronicle II)"]
        direction LR
        VeilCloth["溯时无名纱: 补完一周目物理伤痕 (固定脊柱)"]
        BlindSpot["观测盲区行动: 埋设6枚秘库主权封印 + 营救宿命盟友 + 觉醒10名斗士"]
        VeilCloth --> BlindSpot
    end

    Shatter["T_shatter (第0日): 镀金锁爵击落首片残片阻断劫持 -> 圣冠裂为8片 + 欢宴忘忧伪律生效 + 缝合平行界线"]
    Split --> Shatter
    BlindSpot -. "严格对齐历史伤痕 (零悖论)" .-> Shatter

    subgraph Cycle1Present["第一周目 · 帷幕纪元 (T_present -> T_apex, Chronicle I: Ch 1-16)"]
        direction LR
        Slapstick["欢宴伪律滤镜: 喜剧表象掩盖悲剧真相"]
        SixRealms["穿行六大平行界域 + 6座可走动圣域城镇 + 12处诅咒路口"]
        ApexTrap["Ch 16 T_apex: 未净化圣冠重铸 -> 维勒姆夺权大劫"]
        Slapstick --> SixRealms --> ApexTrap
    end

    Shatter --> Slapstick
    ApexTrap -- "纪元溯时 (守恒记忆: 黄铜时计 + 神谕共鸣)" --> VeilCloth

    Fork["T_apex 合法分叉点: 6枚主权封印 + 故障九号20-Tick审计证词引爆伪律"]
    ApexTrap --> Fork
    BlindSpot -- "守恒隐态触发 (T >= T_apex)" --> Fork

    subgraph ActV["第五幕 · 真结局收敛 (T_apex+, Ch 17-20)"]
        direction LR
        Ch17_19["Ch 17-19: 碎宪官署 / 六界星桥保卫 / 20-Tick灵魂圣所"]
        VellumBoss["Ch 20: 决战无字僭主·维勒姆 (censor_vellum)"]
        Ch17_19 --> VellumBoss
    end

    Fork --> Ch17_19

    subgraph EternalPvP["后纪元稳态 · 永恒裂隙裁决场 (PvP & Ink Forge)"]
        direction LR
        PvPMode["裂隙乱斗: 6条并行法则槽 + 160字吐息律令 + 民主弹劾 + 因果鸭执法"]
        InkForge["灵墨锻造 (sketch_brawl): 剥墙构形 + 猴爪蓝图 + 可分享规则卡组 (/?deck=)"]
        PvPMode <--> InkForge
    end

    VellumBoss -- "圣冠去中心化 (无重启真稳态)" --> PvPMode
```

### 五大体验支柱的统一闭环

| 体验支柱 | 世界观锚点 | 核心落地形态 |
| :--- | :--- | :--- |
| **PvE 双周目史诗战役** | 欢宴伪律下的 16 章（NG1）→ 溯时七日真相与 3 选项悖论路口（NG2）→ 第五幕真结局（Ch 17–20） | 剧情从静态弹窗全面迁移至 60fps Canvas 实机镜头与气泡演出（见卷 06、07、10、11） |
| **PvP 永恒裂隙裁决场** | 诸界共识的法则压力测试场；允许平行界线同名同体斗士同台切磋 | 6 法则槽、`<=160` 吐息律令、`VOTE_EVICT` 弹劾、因果鸭反作弊、可分享规则卡组 `/?deck=`（见卷 03） |
| **灵墨锻造（Ink Forge）** | 现实底层的「灵墨（*Spirit Ink*）」；贴墙剥离残墨获 `-25%` 消耗折扣 | PvP `sketch_brawl` 与 PvE 英雄 `mana`/`MAG`、自定义神兵/灵宠蓝图完全贯通（见卷 01、03、11） |
| **可走动圣域城镇** | 星灯旅途同盟以调谐黄铜信标维系的 6 座跨界安全枢纽（每界 1 座） | 从静态菜单升级为 2.5D 横版可移动场景与实体交互道具（铁砧、炖锅、悬赏院、裂隙门）（见卷 08、11） |
| **三阶手绘赛璐璐骨骼** | 信念共鸣与法则畸变的外在形态层级，杜绝杂兵/首领复用主角换皮 | `minion_compact` / `elite_asymmetric` / `boss_bespoke_rig` 三阶独立程序化骨骼（见卷 09、11） |

---

## 3. 全卷目录导航与阅读路径（Annotated Directory Map）

| 卷号 | 文档路径（相对链接） | 核心覆盖内容 | 对应落地里程碑 | 主要服务对象 |
| :-: | :--- | :--- | :--- | :--- |
| **总纲** | [`./README.md`](./README.md) | 宇宙电梯演讲、双周目总图、全卷索引、标准中英术语与代码 ID 总表、创作铁律 | 全阶段（`M0`–`M6`） | 全体研发、文案、美术、策划 |
| **01** | [`./01-cosmology-and-parallel-worlds.md`](./01-cosmology-and-parallel-worlds.md) | 万象契约总册、灵墨物理、六大平行界域生态与主律、谐律圣冠八残片、原初猴爪双面体、星象神谕碑 | `M0`, `M3`, `M4` | 世界观策划、关卡美术、AI Director 提示词 |
| **02** | [`./02-causal-loop-and-chronology.md`](./02-causal-loop-and-chronology.md) | `T_origin` 至 `T_apex+` 完整年表、固定脊柱—分叉顶点因果总账、7 条反悖论数学级证明、世界线缝合解释 | `M0`, `M4`, `M5`, `M6` | 剧情策划、状态机与持久化研发 |
| **03** | [`./03-pve-pvp-unified-metaphysics.md`](./03-pve-pvp-unified-metaphysics.md) | PvE↔PvP 统一形而上学：裂隙裁决场、同名平行变体、6 法则槽、160 字吐息律令、弹劾投票、因果鸭、规则卡组、灵墨锻造 | `M0`, `M6` | 系统策划、规则编译器与 PvP 研发 |
| **04** | [`./04-playable-heroes-and-awakenings.md`](./04-playable-heroes-and-awakenings.md) | 10 名可操控斗士（6 核心深化 + 4 新解锁挑战者）起源、性格缺陷、人际羁绊、二周目崩塌试炼与真名觉醒技能组 | `M4`, `M5` | 角色策划、战斗数值、Web 骨骼动画 |
| **05** | [`./05-factions-sovereigns-and-bosses.md`](./05-factions-sovereigns-and-bosses.md) | 三极道德矩阵（静默极/诸界自救极/寄生篡律极）、全部 14 名首领的一周目面具 vs 二周目悲剧与哲学公理、阵营关系网 | `M2`, `M4`, `M5`, `M6` | 叙事策划、Boss AI、台词与弹幕生成 |
| **06** | [`./06-chronicle-1-veil-campaign.md`](./06-chronicle-1-veil-campaign.md) | 第一周目《帷幕纪元》第 1–16 章与 6 个支线全案：修复 5 处断层衔接与过期计数、埋设双层伏笔、定义首领替换表 | `M0`, `M1`, `M4` | 战役策划、`packages/shared/src/campaign` 研发 |
| **07** | [`./07-chronicle-2-rewind-and-true-ending.md`](./07-chronicle-2-rewind-and-true-ending.md) | 第二周目《溯时七日》16 章反转全案、12 处诅咒路口第 3 悖论选项、6 枚主权封印、新增支线与第五幕（Ch 17–20）真结局 | `M5`, `M6` | 战役策划、Crossroads AI、终局关卡研发 |
| **08** | [`./08-walkable-towns-npcs-and-props.md`](./08-walkable-towns-npcs-and-props.md) | 6 座可走动横版圣域城镇（含 2 座新城镇）地形分区、星灯旅途同盟 6 NPC 日程、实体交互道具与一周目/二周目场景差分 | `M3`, `M5` | 场景美术、城镇引擎、经济与悬赏系统 |
| **09** | [`./09-monster-boss-visual-silhouette-bible.md`](./09-monster-boss-visual-silhouette-bible.md) | 三阶手绘赛璐璐剪影与解剖圣经：彻底告别主角换皮，细化杂兵、非对称精英与 14 名独立多部件首领骨骼与 60fps 缓存规范 | `M2`, `M6` | Canvas 渲染研发（`apps/web/src/render/mascot/`） |
| **10** | [`./10-in-engine-storytelling-and-dialogue.md`](./10-in-engine-storytelling-and-dialogue.md) | 60fps 实机演出导演规范（镜头运镜、气泡、界缝故障、可游玩溯时桥段）+ 四拍苏格拉底式战斗辩论双语台词库（`en`/`zh-CN`） | `M1`, `M4`, `M5` | 前端动画研发、AI Banter/Story Director、本地化 |
| **11** | [`./11-production-roadmap-and-schema-specs.md`](./11-production-roadmap-and-schema-specs.md) | 面向六包 Monorepo 的完整技术方案：M0 Bug 修复清单、Zod/TS Schema 演进、`optMask` 32/32 扩容、M0→M6 里程碑与测试门禁 | 全阶段（`M0`–`M6`） | 主程、架构师、测试与 CI 负责人 |

### 角色化快速阅读路径（Role-Based Reading Order）

- **叙事与战役策划**：`README.md` → `01` → `02` → `05` → `06` → `07` → `10`
- **系统与全栈研发（`shared` / `engine` / `server`）**：`README.md` → `11` → `02`（因果状态机）→ `03`（PvP/灵墨规则）→ `08`（可走动城镇）
- **Canvas 美术与前端渲染（`apps/web/src/render/`）**：`README.md` → `09`（三阶骨骼与 60fps 缓存）→ `10`（实机过场运镜与气泡）→ `08`（6 城镇分层场景）→ `11`
- **AI Director 与本地化工程（`packages/compiler` / `i18n`）**：`README.md`（术语总表）→ `03` → `05` → `10`（四拍辩论模板与提示词语气）→ `11`（M0 白名单修复与字节上限）

### 三极道德矩阵速览（Tri-Polar Moral Matrix）

| 阵营极性 | 代表人物 | 核心动机与悲剧张力 | 详述卷目 |
| :--- | :--- | :--- | :--- |
| **极 A：绝对静默秩序**（*Protective Silence*） | `archon_null`（星穹守护者·努尔） | 曾为诸界平衡守护者，因目睹数百年自私恶愿撕裂世界而滑向绝望，企图以《万籁俱寂令》冻结一切自由意志来换取和平；高贵慈悲异化为窒息静默 | [`05`](./05-factions-sovereigns-and-bosses.md), [`07`](./07-chronicle-2-rewind-and-true-ending.md) |
| **极 B：六界自救执念**（*Tragic Realm Sovereignty*） | 11 位界域主权者（克拉格、索恩维尔、艾瑞丝等） | 无一人为脸谱化反派；每位首领均为拯救母界免于绝境而动用律令残片，却陷入单一哲学极端，在一周目欢宴伪律下被扭曲为滑稽反派 | [`05`](./05-factions-sovereigns-and-bosses.md), [`06`](./06-chronicle-1-veil-campaign.md) |
| **极 C：寄生篡律黑手**（*Parasitic Hypocrisy*） | `censor_vellum`（无字僭主·大宪章官维勒姆） | 罗文长老的前黑曜律法署上司；毫无自身信念，靠伪造跨界恶愿挑拨极 A 与极 B 互毁，并植入《欢宴忘忧伪律》收割主权灵墨 | [`02`](./02-causal-loop-and-chronology.md), [`05`](./05-factions-sovereigns-and-bosses.md), [`07`](./07-chronicle-2-rewind-and-true-ending.md) |

---

## 4. 中英标准术语与代码 ID 总索引表（Master Bilingual Canonical Glossary）

所有进入代码库（`packages/shared`、`packages/compiler`、`apps/web/src/i18n`）的字符串与枚举 ID **必须**严格遵循下表，确保全仓库零拼写漂移。

### 4.1 六大平行界域（The Six Parallel Realms — `PVE_KINGDOMS`）

| 序 | `kingdom` ID | 英文标准名（`en`） | 中文标准名（`zh-CN`） | 核心主律（`en` / `zh-CN`） | 关联关卡（`mapId`） | 圣域城镇（`townId`） |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| I | `crownlands` | Crownlands & Emerald Wilds | 王冠领地与翡翠森界 | Clause of Oath & Growth / 誓约与生机之律 | `crownhold_keep`, `emerald_canopy` | `town_oakhaven` |
| II | `highpeaks` | Storm & Rime Highpeaks | 苍穹风暴与永冻雪峰界 | Clause of Velocity & Stasis / 疾行与封存之律 | `sky_citadel`, `frostpeak_glacier` | `town_frosthearth` |
| III | `sunspire` | Sunspire Dunes & Jade Mirage | 日尖沙海与听风翠竹界 | Clause of Exchange & Echo / 等价与回响之律 | `sunspire_bazaar`, `whispering_bamboo` | `town_sunspire_oasis` |
| IV | `ironcrypt` | Crucible Forge & Neon Spire | 熔岩锻炉与霓虹幻塔界 | Clause of Craft & Simulation / 锻铸与推演之律 | `magma_foundry`, `neon_arcade` | `town_cinder_undercity` *(新增)* |
| V | `brassharbor` | Brass Harbor & Bone Crypt | 机枢锚港与亡骸地窖界 | Clause of Passage & Debt / 航渡与契债之律 | `clockwork_harbor`, `sunken_abyss` (上层地窖) | `town_brass_anchorage` |
| VI | `astralrealm` | Sunken Abyss & Astral Tribunal | 沉渊遗殿与星穹圣庭界 | Clause of Weight & Verdict / 沉淀与终裁之律 | `sunken_abyss`, `obsidian_throne`, `astral_colosseum` | `town_starlight_cloister` *(新增)* |

### 4.2 核心形而上学与系统概念（Core Cosmology Concepts）

| 英文标准术语（`en`） | 中文标准术语（`zh-CN`） | 代码 / 设定锚点 | 一句话规范定义 |
| :--- | :--- | :--- | :--- |
| The Grand Ledger of Clauses | 万象契约总册 | Root Reality Layer | 承载诸界物理法则的底层契约书卷，以灵墨书写并驱动现实运作 |
| Spirit Ink / Spirit Ink Chalk | 灵墨 / 灵墨粉笔 | `sketch_brawl`, `mana` | 由世界树与圣冠火花提纯的具象化法则墨液，亦是英雄与编年史官的共同介质 |
| Ink Forge / Sketchcraft | 灵墨锻造 / 涂鸦锻造 | `packages/shared/src/sketch/` | 斗士以灵墨直接在战场上勾勒地形、护盾与神兵的技艺（贴墙剥墨享 `-25%` 折扣） |
| Clause Membranes | 法则界膜 | `PVE_KINGDOMS` 边界 | 平时隔绝六大平行界域的半透法则屏障，确保各世界独立演化物理与历史 |
| The Grand Conjunction | 星轨大交汇 | `T_-7d` 至 `T_0` | 每 300 年出现一次、持续 7 天的六界轨道对齐窗口，开启跨界星灯界桥 |
| Wayfarer Lantern Bridges | 星灯界桥 | `worldMap` 跨界连线 | 大交汇期间连接六界的商贸与请愿光桥，也是裂隙裁决场的天然通道 |
| The Harmonious Crown / Shattered Crown | 谐律圣冠 / 碎冕 | 8 枚 `Decree Shards` | `T_origin` 锻造的诸界调和器；碎裂后化作 8 枚律令残片散落各界 |
| The Monkey's Paw | 原初黄金猴爪 | `easter_golden_paw`, `portraitId: 'referee'` | 早于圣冠铸成的热力学**因果等价反制律**安全阀，显化为竞技场裁判与诅咒编年史官双面体 |
| Arena Referee / Cursed Paw Chronicler | 竞技场裁判 / 诅咒猴爪编年史官 | `portraitId: 'referee'` | 原初猴爪的一体双面：前者主持共识 PvP 并管理档案，后者受当前主律约束记录战役 |
| The Oracle Monolith | 星象神谕碑 | `easter_oracle_prophecy` | `T_origin` 凿刻于冰川东塔与星穹观星台的双生石碑，立于伪律之外，铭记溯时旅人真名 |
| Conviction Resonance | 信念共鸣律 | `Sovereign Awakening` | 「墨泉之高，不逾其源；斗士之威，不逾其心」——信念升华方能突破真名觉醒阈值 |
| Clause of Mirthful Oblivion | 欢宴忘忧伪律 | Cycle 1 喜剧滤镜 | 维勒姆植入圣冠的篡改条款，用滑稽闹剧掩盖灭世惨剧，令众生沉溺荒诞而停止追责 |
| Temporal Veil | 溯时无名纱 | Cycle 2 隐身法则 | 溯时旅人必须佩戴的因果面纱，使史书记载其行迹为「无名裂隙旅人」，避免触发祖父悖论 |
| Decree of Stillness | 万籁俱寂令 | `archon_null` 终极议案 | 努尔因痛恨自私恶愿撕裂诸界而提出的极端静默方案——冻结一切许愿与自由意志 |

### 4.3 八枚律令残片（The Eight Decree Shards — `律令残片`）

| 序号 | 英文标准名（`en`） | 中文标准名（`zh-CN`） | 所属界域 / 职能 | 一周目流落去向与回收序 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Shard of Oath & Growth (`shard_01_oath`) | 誓约生机残片 | `crownlands`（第一界域） | 镇压于 `crownhold_keep` 与 `emerald_canopy` 之间，由克拉格与索恩维尔分持残韵（`1/8`） |
| 2 | Shard of Velocity & Stasis (`shard_02_velocity`) | 疾行封存残片 | `highpeaks`（第二界域） | 贯穿艾瑞丝雷矛并冻结于 `frostpeak_glacier` 冰川深核（Ch 4 + Ch 6，`3/8`） |
| 3 | Shard of Exchange & Echo (`shard_03_exchange`) | 等价回响残片 | `sunspire`（第三界域） | 落入日尖金秤与听风翠竹幻境，驱动无休止债务与记忆回响（Ch 7 + Ch 8，`4/8`） |
| 4 | Shard of Craft & Simulation (`shard_04_craft`) | 锻铸推演残片 | `ironcrypt`（第四界域） | 刺激 IV-A 熔炉仿冕铸造，并渗入霓虹幻塔的 `20-Tick` 推演核心（Ch 9 + Ch 10，`5/8`） |
| 5 | Shard of Passage & Debt (`shard_05_passage`) | 航渡契债残片 | `brassharbor`（第五界域） | 由 V-B 蒸汽提督伊格尼斯（航渡半片，Ch 11）与亡契总审计官马尔莱杰（Ch 12）分持（`6/8`） |
| 6 | Shard of Weight & Verdict (`shard_06_verdict`) | 沉淀终裁残片 | `astralrealm`（第六界域） | 沉坠于 `sunken_abyss` 深海漩涡，并与黑曜圣庭锁链共鸣（Ch 13 + Ch 15，`7/8`） |
| 7 | **The Mercy Hinge (`shard_07_mercy`)** | **仁慈枢轴** | 跨界豁免与宽恕机制 | **核心枢轴主框**于 Ch 3（`ch2_emerald_canopy`）心灯处回收（`2/8`）并于 Ch 16 祭坛扣入残片 8；其散逸的仁慈余烬则庇护遗忘精灵、`peach_courier` 与神谕碑共鸣（维勒姆胸腔铁笼囚禁的是盗取的万象总册原初墨核与主笔尖，非残片 7） |
| 8 | **The Null Anchor (`shard_08_null`)** | **归零锚石** | 全局复位与静默权限 | 由 `archon_null` 贴身执掌于 `astral_colosseum`（Ch 16，`8/8`）；维勒姆妄图借之篡写总册 |

### 4.4 全部 10 名可操控斗士（Playable Roster: 6 Core + 4 New Unlockables）

| `fighterId` | 英文名 / 中文名 | 状态 | 核心定位与二周目解锁 / 崩塌试炼焦点 | 真名觉醒 / 共鸣称号（`en` / `zh-CN`） |
| :--- | :--- | :--- | :--- | :--- |
| `bramble` | Bramble / 莓刃骑士 | 核心（6） | 绯红荆棘骑士团旧侍从；在教条誓言与生者之间崩塌重塑 | **Thorn-Crown Sovereign** / 荆冕圣骑 |
| `voltbean` | Volt Bean / 电光豆 | 核心（6） | 苍穹驿站逃兵快马；直面极速鲁莽致艾瑞丝受创之责 | **Astral Relay Conduit** / 星轨闪耀信使 |
| `aubergoliath` | Aubergoliath / 茄巨霸 | 核心（6） | 竞技场旧冠军；看穿克拉格自封与溃坝流民后于 `II-5` 卸下逞强面具 | **Atlas Bulwark** / 擎天磐石巨神 |
| `peachy` | Peachy / 蜜桃舞姬 | 核心（6） | 黎明果园剧团末代舞者；在血根真相与温柔幻境之间选择带刺慈悲 | **World-Blossom Weaver** / 万木繁花灵舞 |
| `zestlock` | Zestlock / 青柠爆客 | 核心（6） | 机枢炼金公会逐徒；直面「最优公式」震裂大锻炉的代价 | **Prime Alkahest Artificer** / 原初炼金宗匠 |
| `gilded` | Gilded / 镀金锁爵 | 核心（6） | **时间回环核心枢纽**：努尔剥离的同理心分身（第七秘库之子），于 `II-16`（`T_shatter`）击落首片残片并觉醒 | **Keymaster of the Unwritten Vault** / 无字秘库执钥人 |
| `aeris_playable` | Zephyr Aeris / 苍穹疾风·艾瑞丝 | **新增解锁** | 第二周目天空圣殿盲区契约解锁；高空疾风长矛精确空战手 | **Sky-Bridge Unifier** / 星桥引风者 |
| `glitch_playable` | Patch-09 / 灵墨骇客·九号 | **新增解锁** | 第二周目通过 `sq2_tick_sanctuary` 解放 `20-Tick` 推演核心解锁；合法灵墨帧影构筑诡术师 | **Canonical Compiler** / 真律守护编者 |
| `solenne_playable` | Solenne / 断链剑圣·索蕾恩 | **新增解锁** | 第二周目击碎维勒姆伪造眼罩解锁；精准架势反击剑圣 | **Eye of Living Justice** / 睁目衡法圣剑 |
| `vesper_playable` | Vespera / 星灯墨徒·薇丝帕 | **新增解锁** | NG1 常驻 `town_starlight_cloister` 的学徒 NPC；NG2 经 `sq2_ink_apprentice`（`II-1` 后）或完成 5 场 `sketch_brawl` PvP 解锁可玩 | **Chronicler of the Unbound Dawn** / 无羁黎明执笔人 |

### 4.5 全部 14 名主线首领（Complete Boss Roster: 8 Canon + 5 Regional + 1 Act V Final）

| `enemyKind` ID | 英文名 / 中文名 | 类别 / 阵营极性 | 出场主线章 | 一周目伪律面具 → 二周目真实悲剧 |
| :--- | :--- | :--- | :--- | :--- |
| `warden_crag` | Warden Crag / 岩壁典狱长·克拉格 | 原有（8）· 极 B | Ch 1 | 索要牙保的暴躁门卫 → 吞下首批蚀墨并焊死城门隔离瘟疫的自囚守门人 |
| `brigand_weld` | Iron-Raft Corsair Kraggor / 铁筏劫江王·克拉戈 | **新增** · 极 B | Ch 2, Ch 5 *(替代 `siege_brute`)* | 工会收租哥布林 → 家园被蓄水护城河淹没的流亡筑坝工程师 |
| `thornveil` | Matriarch Thornveil / 荆棘主母·索恩维尔 | 原有（8）· 极 B | Ch 3 | 神经质温室园丁 → 以荆棘锁死心灯以阻止圣树抽干遗忘精灵生机 |
| `mirage_siren` | Lady Sheng, Weaver of Jade Echoes / 听风竹主·笙夫人 | **新增** · 极 B | Ch 8 *(替代 `thornveil` 复用)* | 竹林幻影看守 → 将临终旅人最美记忆封入幻境免受苦痛的慈悲织梦者 |
| `zephyr_aeris` | Valkyrie Zephyr Aeris / 苍穹女武神·艾瑞丝 | 原有（8）· 极 B | Ch 4 | 傲慢 VIP 空运员 → 目睹伪造战书蔓延而亲手斩断天桥背负骂名的信使 |
| `cryovex` | Titan Cryovex / 极寒巨像·克里奥维克斯 | 原有（8）· 极 B | Ch 6 | 爱讲冷笑话的冰块 → 奉古誓冰封神谕碑以阻绝恐慌引发界线坍塌的守誓巨像 |
| `dune_sultan` | Vizier Qasim of the Golden Scale / 金秤宰相·卡西姆 | **新增** · 极 B | Ch 7 *(替代 `siege_brute`)* | 沙海收税头目 → 推翻奴隶主后迷信绝对抵押算法的冷酷契约宰相 |
| `cinder_ignis` | Forgemaster Cinder Ignis / 余烬锻炉主·伊格尼斯 | 原有（8）· 极 B | Ch 9 (IV-A), Ch 11 (V-B) | 铸假冠匠人 / 走私船长 → 平行双变体：IV-A 铸仿冕破垄断；V-B 蒸汽舰撤离沉没界难民 |
| `glitch_nine` | Glitch Nine / 故障九号·格利奇 | 原有（8）· 极 B | Ch 10 | 街机整活黑客 → `0x09` 迭代幸存者，为阻止 `20-Tick` 测试灵魂被擦除而劫持笔记 |
| `arch_auditor` | Arch-Lich Malledger / 亡契总审计官·马尔莱杰 | **新增首领骨骼** · 极 B | Ch 12 *(升级 `necromancer_adept`)* | 催签三联单的加班巫妖 → 受契债律束缚，因君王违约而被迫驱使亡兵永恒行军 |
| `maelstrom` | Leviathan Maelstrom / 深海漩涡·梅尔斯特罗姆 | 原有（8）· 极 B | Ch 13 | 暴躁咸水海王 → 甘居沉渊底部吞噬废弃时间线与剧毒恶愿的深海滤毒者 |
| `justiciar_vow` | Justiciar Solenne, Blindfold of Obsidian / 黑曜盲眼审判长·索蕾恩 | **新增** · 极 B | Ch 15 *(替代 `maelstrom` 复用)* | 律庭肃静执法者 → 莓刃旧主；自盲双眼只依书面条文裁决，却被维勒姆伪律利用 |
| `archon_null` | Archon Null / 虚无执政官·努尔 | 原有（8）· **极 A** | Ch 16（三阶段） | 消除恶愿的宇宙暴君 → 痛心诸界自残的原初星穹守护者；二周目和解并肩作战 |
| `censor_vellum` | High Censor Vellum, The Unwritten Usurper / 无字僭主·大宪章官维勒姆 | **新增真最终 Boss** · **极 C** | **Act V (Ch 17–20)** | 一周目幕后隐身执笔官 → 毫无信念的寄生篡律者，植入欢宴伪律并收割主权灵墨 |

### 4.6 六座圣域城镇与星灯旅途同盟 NPC（6 Sanctuary Towns & 6 Guild NPCs）

| `townId` | 英文名 / 中文名 | 所属界域 | 状态 |
| :--- | :--- | :--- | :--- |
| `town_oakhaven` | Oakhaven Frontier / 橡港边境镇 | `crownlands` | 原有（升级可走动） |
| `town_frosthearth` | Frosthearth Refuge / 霜炉避风镇 | `highpeaks` | 原有（升级可走动） |
| `town_sunspire_oasis` | Sunspire Oasis / 日尖绿洲镇 | `sunspire` | 原有（升级可走动） |
| `town_cinder_undercity` | Crucible Undercity / 熔炉下城·霓虹集 | `ironcrypt` | **新增城镇** |
| `town_brass_anchorage` | Brass Anchorage / 黄铜锚港镇 | `brassharbor` | 原有（升级可走动） |
| `town_starlight_cloister` | Starlight Cloister / 星辉回廊圣驿 | `astralrealm` | **新增城镇** |

**星灯旅途同盟（*Lantern-Road Wayfarer Guild*）6 名常驻 NPC**（依托调谐黄铜信标在圣域城镇与战道营地之间往来值守）：

| `npcId` | 英文名 / 中文名 | 职责与服务（`role` / `serviceKind`） | 关键主线关联 |
| :--- | :--- | :--- | :--- |
| `elder_rowan` | Elder Rowan / 罗文长老 | `chronicler` / `chronicle`（编年册与主线回溯） | 维勒姆在黑曜律法署的旧日下属；掌握碎冕前六界通商总账 |
| `warden_kael` | Warden Kael / 凯尔巡防官 | `warden` / `bounty_board`（悬赏板与战备） | 边境巡防统领；二周目协助隐秘疏散城镇与护送补给 |
| `innkeeper_mira` | Innkeeper Mira / 米拉老板娘 | `innkeeper` / `inn`（炉火料理与休憩增益） | 负责调谐驱逐异象的「星路黄铜提灯」，维系六界驿站安全 |
| `smith_gorim` | Master Gorim / 戈林铁匠宗师 | `blacksmith` / `armory`（军械与灵墨锻造台） | 与 `cinder_ignis` 同出大锻炉的师兄弟，知晓双界伊格尼斯的工艺印记 |
| `mystic_lyra` | Mystic Lyra / 莱拉灵语者 | `mystic` / `spirit_shrine`（星灯灵宠与灵墨共鸣） | 揭示灵宠乃圣冠初铸火花；通晓听风翠竹与神谕碑共鸣频率 |
| `peddler_pip` | Peddler Pip / 皮普奇珍商 | `peddler` / `curios`（奇珍百货与盲盒遗物） | 行商情报网枢纽；明确与诅咒路口编年史官划清界限 |

### 4.7 PvP 永恒裂隙裁决场标准术语（PvP Crucible Terms）

| 英文标准术语（`en`） | 中文标准术语（`zh-CN`） | 代码锚点 | 世界观释义 |
| :--- | :--- | :--- | :--- |
| The Eternal Crucible / Rift Crucible | 永恒裂隙裁决场 / 裂隙裁决场 | `MATCH_MODES` (`standard`, `sketch_brawl`, `deck`, `pure_deck_replay`) | 圣冠去中心化后的跨界共识擂台，任何界线斗士皆可在此以规则博弈 |
| Six Active Rule Slots | 六联法则槽 | `MAX_ACTIVE_RULES = 6` | 对应六大平行界域的并行承载上限，超出则必须通过投票或熔断腾槽 |
| Breath-Clause | 吐息律令 | `WISH_TEXT_MAX_LEN = 160` | 一口气内吟诵完毕的自然语言愿文，交由原初猴爪编译器即时转译为沙盒法则 |
| Democratic Eviction | 共识弹劾 | `VOTE_EVICT`, `ruleSlotEviction.ts` | 斗士共同投票废止荒谬或失衡律令的机制，象征去中心化后的集体自治 |
| Fairness Triad | 公平三态 | `symmetric`, `monkey_paw_twist`, `karma_reversal` | 原初猴爪热力学反制的三种执裁方式：众享混沌、双刃代价、业力反噬 |
| Karma Duck Squadron | 因果鸭执法中队 | `fb_karma_ducks` | 针对贪婪/越狱愿文的自动化业力法警，赐予小丑冠并扩大受击箱 |
| Crystallized Rule Deck | 晶化律令卡组 | `RuleDeckSnapshotSchema`, `/?deck=<id>` | 由服务端封存的平行界线历史法则切片，可供任意房间原样复现或续写 |
| Wall-Peel Ink Discount | 剥墙引墨折扣 | `SKETCH_WALL_DISCOUNT_MULT = 0.75` | 从竞技场边界残留的旧律灵墨中直接剥离墨线，构筑消耗降低 `25%` |

### 4.8 二十章主线、六大支线与六大隐藏彩蛋速查索引

#### 主线战役（Ch 1–16 双周目本体 + Ch 17–20 第五幕真结局）

| 章号 | `missionId` | 所属界域 | 舞台（`mapId`） | 规范首领（`bossId`） | 关键主线定位 |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `ch1_crownhold_keep` | `crownlands` | `crownhold_keep` | `warden_crag` | 碎冠初裂；二周目揭示克拉格自囚防疫真相 |
| 2 | `ch_1b_river_rapids` | `crownlands` | `emerald_canopy` | `brigand_weld` *(替换复用)* | 急流漂筏；流亡筑坝工程师克拉戈首现 |
| 3 | `ch2_emerald_canopy` | `crownlands` | `emerald_canopy` | `thornveil` | 世界树心灯；解锁 `sq_sprite_sanctuary` |
| 4 | `ch3_sky_citadel` | `highpeaks` | `sky_citadel` | `zephyr_aeris` | 天空圣殿狂岚；电光豆与艾瑞丝旧日羁绊 |
| 5 | `ch_2b_goblin_siege` | `highpeaks` | `crownhold_keep` | `brigand_weld` *(替换复用)* | 攻城城垣；补完 Ch 4→5 跨界缝合衔接 |
| 6 | `ch4_frostpeak_glacier` | `highpeaks` | `frostpeak_glacier` | `cryovex` | 永冻冰川与东塔星象神谕碑；补完 Ch 6→7 衔接 |
| 7 | `ch_2c_sunspire_caravan` | `sunspire` | `sunspire_bazaar` | `dune_sultan` *(替换复用)* | 日尖集市；罗文肖像修正，解锁 `sq_caravan_escort` |
| 8 | `ch_2d_mirage_citadel` | `sunspire` | `whispering_bamboo` | `mirage_siren` *(替换复用)* | 听风翠竹幻境；蜜桃舞姬直面温柔幻象试炼 |
| 9 | `ch5_magma_foundry` | `ironcrypt` | `magma_foundry` | `cinder_ignis` (IV-A) | 熔岩锻炉；世界线 IV-A 伊格尼斯，解锁 `sq_forge_trials` |
| 10 | `ch6_neon_arcade` | `ironcrypt` | `neon_arcade` | `glitch_nine` | 霓虹幻塔；`20-Tick` 推演灵魂伏笔，解锁 `sq_monkey_archive` |
| 11 | `ch_3c_clockwork_docks` | `brassharbor` | `clockwork_harbor` | `cinder_ignis` (V-B) | 机枢锚港；平行变体「蒸汽舰队提督伊格尼斯」，解锁 `sq_harbor_automaton` |
| 12 | `ch_3b_necromancer_crypt` | `brassharbor` | `sunken_abyss` | `arch_auditor` *(首领升级)* | 亡骸地窖；违约王契审计官马尔莱杰 |
| 13 | `ch7_sunken_abyss` | `astralrealm` | `sunken_abyss` | `maelstrom` | 沉渊遗殿；深海滤毒者，解锁 `sq_shadow_mirror` |
| 14 | `ch_4a_astral_gauntlet` | `astralrealm` | `astral_colosseum` | `dark_clone` | 星穹长廊试炼；补完 Ch 13→14→15 双处衔接 |
| 15 | `ch_4b_obsidian_tribunal` | `astralrealm` | `obsidian_throne` | `justiciar_vow` *(替换复用)* | 黑曜圣庭；莓刃旧主盲眼审判长索蕾恩 |
| 16 | `ch8_astral_colosseum` | `astralrealm` | `astral_colosseum` | `archon_null`（三阶段） | `T_apex` 加冕点：NG1 触发纪元溯时；NG2 集齐 6 封印合法分叉 |
| 17 | `ch17_shattered_chancellery` *(新增)* | `astralrealm` | `obsidian_throne` | 红墨裁决柱 & 维勒姆投影 *(索蕾恩作为盟友驰援)* | 第五幕启程：突入碎宪官署，粉碎伪律文书库（Ch 17–18 `justiciar_vow` 协同作战） |
| 18 | `ch18_six_realm_bridge` *(新增)* | `highpeaks` | `sky_citadel` *(横版群落 `'six_bridges'`, `15200px`)* | 多界精英联袭 | 六界星桥保卫战：和解后的界域主权者跨界驰援 |
| 19 | `ch19_twenty_tick_sanctuary` *(新增)* | `ironcrypt` | `neon_arcade` | `censor_vellum`（化身） | `20-Tick` 灵魂圣所：与故障九号守护模拟体免于格式化 |
| 20 | `ch20_unwritten_dawn` *(新增)* | `astralrealm` | `astral_colosseum` | `censor_vellum`（真最终 Boss · `bossPhases: 3` + 1% HP 6 英雄辩论终结） | 无字黎明：与复原努尔并肩击溃维勒姆，开启永恒 PvP 裁决场 |

#### 十大支线（6 一周目 + 4 二周目裂隙支线）与六大隐藏彩蛋

- **6 一周目支线试炼（`SIDE_QUEST_IDS`）**：`sq_sprite_sanctuary`（遗忘精灵圣所 → `relic_canopy_grace`）、`sq_caravan_escort`（日尖香料商队护航 → `relic_sunspire_compass`）、`sq_forge_trials`（远古锻造师试炼 → `relic_molten_edge`）、`sq_monkey_archive`（失落猴爪档案馆 → `relic_paw_blessing`）、`sq_harbor_automaton`（机枢暴走人偶镇压 → `relic_brass_chronometer`）、`sq_shadow_mirror`（深渊魔镜试炼 → `relic_astral_aegis`）。
- **4 二周目裂隙支线（`CYCLE2_SIDE_QUEST_IDS`）**：`sq2_ink_apprentice`（无字手稿失窃案，`II-1` 后解锁 `vesper_playable`）、`sq2_sky_relay`（第七季风的末班密信，`II-4` 后）、`sq2_tick_sanctuary`（二十帧倒计时大营救，`II-10` 后解锁 `glitch_playable`）、`sq2_twin_crucible`（双世铁砧共鸣试炼，`II-11` 后，IV-A 与 V-B 双伊格尼斯重逢）。
- **6 隐藏彩蛋（`EASTER_EGG_IDS`）**：`easter_golden_paw`（黄金猴爪神龛）、`easter_arcade_ghost`（霓虹像素彩蛋幽灵）、`easter_referee_tearoom`（裁判的秘密茶室）、`easter_mercy_courier`（蜜桃信使的仁慈誓约）、`easter_oracle_prophecy`（星象神谕碑的预言）、`easter_true_ending`（碎冠真相守护者）。

---

## 5. 设定铁律与连贯性戒律（Canon & Continuity Commandments）

凡对 `docs/lore/` 进行扩写，或将本总纲内容落地至代码与美术资源时，**必须同时满足以下三组硬约束**：

### 5.1 七大反悖论时间律（7 Anti-Paradox Invariants）
1. **显式物理起源律（Explicit Physical Origin）**：谐律圣冠、原初黄金猴爪、星象神谕碑与星灯灵宠火花均在 `T_origin`（300 年前）有明确物理铸造来源；`relic_brass_chronometer` 于回环前 `T_-12y` 由戈林与黄铜锚港工匠锻造（零自举悖论），`T_shatter → T_apex` 间隔为 3 个表观年。
2. **固定脊柱律（Strict Novikov Spine）**：`T_-7d` 至 `T_shatter`（7 日交汇期）内，第一周目中所有已被目击的物理结果（城门焊封、天桥断裂、冰封神谕碑、首片残片脱落）在第二周目中必须全部发生，不得事后抹除；欢宴忘忧伪律仅于 `T_shatter`（第 0 日）植入，绝不早于该节点生效。
3. **观测盲区埋设律（Observational Blind-Spot Planting / `INV-4`）**：第二周目的一切逆转筹码——6 枚标准主权封印（`seal_crownlands_quarantine`, `seal_highpeaks_bridge_oath`, `seal_sunspire_true_ledger`, `seal_ironcrypt_20tick_audit`, `seal_brassharbor_ark_manifest`, `seal_astral_blindfold_shard`）——在二周目全程保持无辐射休眠印记态（`T_apex` 前绝不升起可见星穹光柱），仅在 `T_apex + ε` 同时引爆。
4. **守恒记忆载体律（Conserved Epoch Memory）**：NG1 Ch 16 `T_apex` 无论支线完成数均为必发纪元溯时（若跳过 `sq_harbor_automaton`，则由戈林在 Ch 16 战前营地交予工会备用黄铜时计壳体兜底）；跨周目记忆依托黄铜时计与神谕共鸣守恒，而时计主发条于 `T_apex + ε` 永久绷断锁死，杜绝无限循环（惰性黄铜壳体留作第五幕属性遗物）。
5. **无名面纱隔离律（Temporal Veil Non-Contradiction / `INV-3`）**：溯时英雄在过去身披**溯时无名纱**，除星象神谕碑与努尔外，任何过去居民与首领均不得直呼其本名，仅可辨认招式韵律或称为「蒙面旅人」。
6. **顶点合法分叉律（Lawful Fork at `T >= T_apex`）**：时间线仅在返回第一周目终章瞬间（`T_apex`）后，因盲区 6 枚休眠主权封印与 `20-Tick` 审计日志生效而合法分叉进入第五幕（`T_apex+`），保持第一周目全体验完整有效。
7. **非重置真稳态律（Non-Resetting Post-Cycle Equilibrium）**：第五幕击败维勒姆后宇宙向前迈入去中心化的永恒裂隙裁决场，绝不使用「一切只是梦」或「回到起点无限循环」式消解。

### 5.2 统一手绘赛璐璐视觉铁律（Unified 2D Cel-Vector Medium）
- 所有实时战局、可走动城镇与实机过场 Canvas 元素必须遵守 `apps/web/src/render/mascot/celArtStyle.ts` 的统一风格：暖黑圆角外描边（`CEL_INK = '#181412'`，外轮廓 `2.6–3.6px`）、扁平双阶赛璐璐明暗、严格正交 2D 横版视角、柔和深色椭圆地面接触影。
- 严禁在实时 Canvas 中混入独立生成的 AI 栅格精灵表、斜视角道具图集或瓦片贴图；静态栅格插画严格限定于非 Canvas 界面槽位（开始页主视觉、世界地图底图、8-bit RGBA 角色立绘与章节 CG）。
- 静态背景与城镇路面必须预烘焙至 `OffscreenCanvas`，确保 60fps 热路径零逐帧对象分配。

### 5.3 双语对等与代码卫生铁律（Bilingual Parity, IP Hygiene & Monorepo Rules）
- **100% 原创 IP 洁净**：全仓库（含 `docs/lore/`、代码注释、测试夹具、LLM 系统提示词、i18n 与资源名）严禁出现任何第三方作品、工作室、角色、招式名称或「类 XX / 受 XX 启发」表述，仅使用《猿猴法则》原创设定或中性行业术语。
- **全量 `en` / `zh-CN` 对等**：任何新增章节、斗士、首领、城镇、NPC、遗物、路口选项、气泡台词或错误码必须同步补全英文与简体中文词条，并通过 `apps/web/src/__tests__/i18n.test.ts` 校验。
- **350 行源码红线与无环依赖图**：非测试 `.ts`/`.tsx` 源码文件严格遵守 `.oxlintrc.json` 的 `eslint/max-lines: 350` 限制，所有增量模块严格服从 `@monkeys-law/shared` → `engine`/`sandbox` → `compiler` → `server`/`web` 无环依赖拓扑。
