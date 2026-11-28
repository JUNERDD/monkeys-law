# 03 · PvE 与 PvP 统一形而上学：裂隙裁定熔炉与万界议事竞技场

> **Unified Metaphysics of PvE & PvP — The Rift Crucible & The Eternal Crucible**
> 本文档依据《猿猴法则：碎冕纪元》（*Monkey's Law: Chronicles of the Shattered Crown*）冻结总契约，将战役模式（`pve_campaign`、`pve_side_quest`）与全部竞技模式（`standard`、`sketch_brawl`、`deck`、`pure_deck_replay`）统一进同一套严密自洽、零时间悖论、零叙事割裂的宇宙法则体系中。

---

## 1. 统一总纲：为什么战役同袍会在竞技场全力交锋？

在《猿猴法则》的宇宙底层，万界并非依靠纯粹的物理惯性运转，而是运转于**万象契约总册（The Grand Ledger of Clauses）**之上——每一条物理律、重力常数、生老病死与恩怨契约，皆以**灵墨（Spirit Ink）**书写。

当**六大平行界域（The Six Parallel Realms）**每三百年迎来一次为期七日的**星轨大交汇（The Grand Conjunction，`T_-7d` 至 `T_0`）**时，隔绝各界的**法则界膜（Clause Membranes）**变薄并剧烈摩擦。本作全部六种玩法模式（`MATCH_MODES`）并非彼此孤立的系统孤岛，而是同一套宇宙律法在不同历史阶段与不同空间层级上的正反映射：

- **PvE 战役模式（`pve_campaign` / `pve_side_quest`）**：发生在六大界域的**主干实体世界线**之中。英雄小队直面**谐律圣冠（The Harmonious Crown）**碎裂引发的灾难、大宪章执笔官**维勒姆（High Censor Vellum，`censor_vellum`）**伪造的**欢宴忘忧伪律（Clause of Mirthful Oblivion）**，以及**虚无执政官·努尔（Archon Null，`archon_null`）**企图冻结一切许愿权的**万籁俱寂令（Decree of Stillness）**。
- **PvP 竞技模式（`standard` / `sketch_brawl` / `deck` / `pure_deck_replay`）**：发生在界膜交叠处开辟的受控口袋空间——**裂隙裁定熔炉（The Rift Crucible）**之中，由**原初黄金猴爪（The Monkey's Paw）**的公正仲裁面向——**竞技场裁判（Arena Referee，`portraitId: 'referee'`）**亲自主持。

### 1.1 裂隙裁定熔炉的双重历史身份（Dual Historical Role）

**裂隙裁定熔炉**在整部《碎冕纪元》的时间轴上承担着前后衔接、由“灾变泄压阀”升格为“新纪元宪法机关”的**双重历史职能**：

| 历史纪元 | 熔炉身份 (`en` / `zh-CN`) | 存在目的与运作逻辑 | 对应模式与剧情衔接 |
| :--- | :--- | :--- | :--- |
| **碎冕冲突期**<br>(`T_-7d` 至 `T_apex`，第一周目与第二周目交汇窗口) | **Rift Crucible / 裂隙裁定熔炉**（界膜缓冲与泄压沙盒） | 当六大平行界域的法则在交汇期剧烈对撞时，未经校验的狂暴愿望若直接落入主世界，将瞬间撕裂界膜。**竞技场裁判**利用碎冠残余的星灯空间与**第八残片·归零锚石（The Null Anchor）**的保护协议，将不同平行支线的斗士**平行同位体（Parallel Worldline Variants）**牵引至非致命口袋竞技场中，以“有限回合 + 猴爪反制”的压力测试消耗溢出律力，防止主世界线崩塌。 | 对应 `standard`、`sketch_brawl` 与 `deck`；完整解释为何战役尚未打到终章即可在 `astral_colosseum` 或 `obsidian_throne` 展开对决——熔炉投射的是界膜交叠处的“法则共振投影”，而非剧透实体废墟。 |
| **后碎冕宪政期**<br>(`T_apex+`，第五幕终局 Ch 20 之后) | **The Eternal Crucible / 万界议事竞技场**（碎冠的宪政替代品） | 在第 20 章《无字新律的黎明》击败寄生篡律者**维勒姆**后，英雄小队与复原的**星穹守护者·努尔**拒绝重新铸造一座凌驾众生之上的集权圣冠。取而代之，他们将**六枚界域律令残片**拆分为公开透明的**六界律槽（Six Realm-Clause Sockets）**，将**第七残片·仁慈枢轴（The Mercy Hinge）**化为非致命界膜弹射护场，将**第八残片·归零锚石**化为防崩熔断器，建立起**去中心化的万界民主裁律制度**——任何界域想要修订新法则，都必须在公开竞技场中以“一息成律”提交愿望、接受猴爪等价反制、经受实战检验，并随时面临全场斗士的**废律公投（`VOTE_EVICT`）**。 | 完美闭合**反悖论公理 6（无无意义梦境重置结局）**与**公理 7（多人竞技模式叙事嵌合）**：PvP 竞技场正是 PvE 真结局后新世界的常态宪政机构与万界庆典！ |

```mermaid
flowchart LR
    T0["T_origin (-300年) · 铸造谐律圣冠(8残片)与原初黄金猴爪安全阀"]
    T0 --> Tsplit["T_split (-12年) · 努尔剥离共情诞生镀金锁爵 · 维勒姆潜伏篡改跨界呈律"]
    Tsplit --> Fracture["T_-7d ~ T_apex (一/二周目交汇期) · 界膜冲突与欢宴忘忧伪律笼罩"]

    Fracture --> PvE["主干世界线: PvE 战役 · pve_campaign / pve_side_quest · 承受真实伤亡与闭环因果"]
    Fracture --> Crucible1["界膜缓冲槽: 裂隙裁定熔炉 · standard / sketch_brawl · 平行同位体非致命律法压测"]

    PvE --> Apex["T_apex+ (Act V Ch 20 真结局) · 击败无字僭主·维勒姆 · 永久废除集权圣冠"]
    Crucible1 -. "泄压保底 / 留存判例" .-> Apex

    Apex --> Eternal["万界议事竞技场 (The Eternal Crucible) · 去中心化民主裁律新纪元"]
    Eternal --> ModeStd["standard: 公开立宪对决"]
    Eternal --> ModeInk["sketch_brawl: 灵墨锻造试炼"]
    Eternal --> ModeDeck["deck: 活法修订案"]
    Eternal --> ModeReplay["pure_deck_replay: 史实封存复演"]
```

### 1.2 全部六大模式（`MATCH_MODES`）的统一宇宙定位

| 代码枚举 (`MatchMode`) | 双语名称 (`en` / `zh-CN`) | 所属层级 | 世界观核心职能 |
| :--- | :--- | :--- | :--- |
| `pve_campaign` | Story Campaign / 碎冕主线战役 | 主干世界线 | 亲历第一周目（欢宴面纱下）与第二周目（回溯 `T_-7d` 史实真相 + Act V `T_apex+` 终局）的因果史诗。 |
| `pve_side_quest` | Shrine Trial / 圣所支线试炼 | 界域秘境支点 | 六大界域的隐藏神龛试炼（如守护遗忘精灵、净化失落猴爪档案馆），直接锻造 6 件传说遗物并解锁真结局条件。 |
| `standard` | Arena Brawl / 裂隙裁定对决 | 口袋熔炉 / 议事厅 | 标准立宪裁决场：2–6 位同位体斗士在 1–10 回合内轮流通过“一息成律”提交动态自然语言法则，经猴爪编译生效并可随时公投废止。 |
| `sketch_brawl` | Ink Forge Brawl / 灵墨锻造乱斗 | 灵墨微律试炼场 | 跳过文字起草、直接使用**灵墨粉笔**在舞台实景中即时手绘地形构筑与附魔兵器，演练“揭壁成兵”的微缩立法技艺。 |
| `deck` | Rule Deck Remix / 活法修订案 | 历史宪法演进场 | 载入一卷封存律典残卷（`/?deck=<id>`）作为开局宪章，允许当代斗士在此基础上继续许愿增补或公投废除旧律。 |
| `pure_deck_replay` | Pure Deck Replay / 史实封存复演 | 不可变历史切面 | 锁定残卷内全部既有律法槽位、禁止新增愿望，让不同时代的斗士在绝对一致的历史法则常数下进行纯技艺复演。 |

### 1.3 原初黄金猴爪的双重人格协议（Arena Referee ↔ Cursed Paw Chronicler）

在代码资产中共享同一张立绘（`portraitId: 'referee'`）的两位核心见证者，在世界观中是 `T_origin` 锻造的**原初黄金猴爪（The Monkey's Paw）**一体两面的显化：

- **竞技场裁判（Arena Referee）**：主持 PvP 熔炉与**失落猴爪档案馆（`sq_monkey_archive`）**。它独立于欢宴伪律之外，在 `T_shatter` 第一枚残片被震落、圣冠初碎之际，便抢先将原型黄金猴爪藏于高空云层之上（`easter_golden_paw`），专待精通垂直回场的斗士触及。甚至连 PvP 战斗中决定性重击瞬间的**慢动作顿帧（Hitstop / Slow-Mo KO）**都有官方彩蛋解释——裁判躲在舞台暗墙后的**秘密茶室（`easter_referee_tearoom`）**里，一边慢条斯理冲泡乌龙茶、一边用茶盖轻压时间流速来细品精彩一击！
- **诅咒猴爪编年史官（Cursed Paw Chronicler）**：驻守 PvE 战役旁白与**诅咒十字路口（Cursed Crossroads）**篝火。由于编年史官的灵墨羽笔（`Chronicler's Star-Quill Blade`）必须实时绑定**当前圣冠总册的根条款**，在第一周目圣冠被维勒姆注入**欢宴忘忧伪律**期间，编年史官被迫以荒诞滑稽的口吻播报惨烈战争；直到第二周目伪律裂开、真相显露，它才得以恢复凝重而犀利的本音。

---

## 2. 全量 PvP 核心机制的宇宙学与律法学解释

以下逐条将 `@monkeys-law/shared`、`@monkeys-law/engine` 与 `@monkeys-law/compiler` 中的每一项核心常量与系统机制，锚定为严谨的《猿猴法则》世界观铁律。

### 2.1 重复英雄同场、非致命弹射与裂隙自律残响

| 游戏机制与代码常量 | 世界观正式名称 (`en` / `zh-CN`) | 设定原理与因果解释 |
| :--- | :--- | :--- |
| **同场最多 6 名相同斗士**<br>(`MAX_PLAYERS = 6`，如 6 名 `bramble` 或 6 名 `gilded` 同台混战) | **Parallel Worldline Variants / 平行同位体** 与 **Chroma Signatures / 灵墨色相签** | 星轨大交汇期间，相邻平行支线在界膜处相互擦碰。步入同一熔炉的 6 名“莓刃骑士”并非克隆体，而是来自 6 条微小分岔世界线的独立同位体（例如有的来自未曾目睹王城封锁的支线，有的来自更早完成觉醒的支线）。为防止同源个体接触引发本体信息湮灭，**竞技场裁判**在入场瞬间为每人铭刻互异的**灵墨色相签**（对应 6 组 `CHALK_PALETTE` 与玩家槽位主色），强行维持彼此的因果独立性。 |
| **百分比失衡击飞与命数制**<br>(`0..999%` 累计伤害、`1–5` 条命数，默认 `3`) | **Membrane Resonance & Non-Lethal Ejection / 界膜共振与非致命弹射** | 熔炉底层嵌入了**第七残片·仁慈枢轴**的保护律场，严禁肉体致死。斗士承受攻击后不会流血陨落，而是累积**律力失衡度（`0%–999%`）**；当冲量将失衡的斗士推过舞台四周的**击飞界线（Blast Zone）**时，界膜会将其瞬间无伤弹回星灯等候舱并消耗一枚**空间锚定信标（Stock）**。这彻底消除了“同盟挚友为何能毫不留情互殴”的心理违和。 |
| **骤死加时赛**<br>(`Sudden Death`: `150%` 起始伤害、`20s` 倒计时) | **Collapse Convergence Pulse / 终局坍缩脉冲** | 当一局裁定在时限内陷入平局，受控口袋熔炉无法无限期消耗界膜能量。此时**归零锚石**启动 `20s` 空间收束倒计时，将所有残存斗士的律力失衡度强行同步推升至 `150%` 临界值，迫使熔炉在一次惊心动魄的决胜交锋中完成收敛。 |
| **本地混沌电脑对手与 28 条自主愿望**<br>(`CHAOS_BOT_WISHES` / `CHAOS_BOT_WISHES_ZH`) | **Autonomous Rift Echoes / 裂隙自律残响** | 当房间未满编或开启陪练时，补位登场的并非无灵魂的木偶，而是**裂隙自律残响**——它们由星轨交汇中脱落的集体记忆与**故障九号（`glitch_nine`）**解放后自愿留驻竞技场的 `20-Tick` 推演微灵凝结而成。 |

#### 裂隙自律残响的 28 条自主愿望档案分类
`CHAOS_BOT_WISHES` 中的 28 条荒诞愿望并非随机胡言，而是六界市井集体潜意识在界膜中的投射，可分为四大民俗谱系：
1. **王冠与大桥民俗系**：念叨皇家大桥（Royal Bridge）、坍塌石桥与王室禁卫，源自第一界域 `crownlands` 民众对王冠堡垒围城的记忆残响。
2. **地下秘库与赏金系**：反复提及秘密地下宝库、领头羊皇冠赏金（Leader Crown Bounty）与掉金袋，源自第六界域皇家秘库传说与第三界域商路悬赏文化。
3. **市集庆典滑稽系**：偏爱香蕉皮、游行大气球、空中互换位置等欢宴意象，是**欢宴忘忧伪律**残留于界膜表层的喜剧回声。
4. **因果与追债审计系**：主动呼唤**因果鸭子（Karma Ducks）**与反重力惩罚，说明连自律残响都深谙第五界域契债巡察律的威慑力。

### 2.2 许愿议程：`WISH_PHASE`、双席呈律与“一息成律”反篡改条款

为什么 PvP 许愿环节被严格限定为 **25 秒（`WISH_PHASE`）**、每回合最多 **2 名呈律者（`MAX_WISHERS_PER_ROUND = 2`）**、愿望文本上限 **160 字符（`WISH_TEXT_MAX_LEN = 160`）**，且生效前必须经过 **6 秒全场公示（`CARD_REVEAL`，每张律卡 `3s`）**？这套极其精巧的参数体系，直接源于对抗**维勒姆式文字狱**的惨痛历史教训：

1. **一息成律条款（The Single-Breath Clause，`WISH_TEXT_MAX_LEN = 160`）**
   - 在碎冕前夕，**大宪章执笔官·维勒姆**正是借助动辄数千字、层层嵌套免责从句与隐蔽批注的官僚呈文，神不知鬼不觉地把**欢宴忘忧伪律**与掠夺性跨界条款夹带进圣冠总册。
   - **原初黄金猴爪**在 `T_origin` 便立下口头直呈古例，而在 `T_apex+` 颁布的《万界议事宪章》中更被写入第一条铁律：**任何新法提案必须由呈律者在一口气之内（`≤ 160` 字符）明文宣读完毕**，严禁长篇法典、严禁隐藏附注、严禁跨段指令注入（Prompt Injection / Jailbreak）。凡企图突破字符精神、塞入作弊后门者，立即移交**因果反转（`karma_reversal`）**处置。
2. **双席呈律制衡（Dual Petitioners，`MAX_WISHERS_PER_ROUND = 2`）**
   - 单人独断许愿会重演集权暴政；六人同时重写物理律则会令界膜瞬间过载崩塌。
   - 因此每回合在 `25s` 呈律窗口内开放**双席并行呈律**（优先照顾失利追赶者与轮值代表），让两股不同的意志在同一回合形成天然的辩证制衡——既保持戏剧张力，又守住宇宙稳态。
3. **明文公示仪式（Public Promulgation，`CARD_REVEAL`）**
   - 经裁判编译与 20 帧沙盒干跑验真后，所有生效律卡必须经过 `6s`（每张 `3s`）的公开宣读，同时公示精炼律名（`2..28` 字符）与**猴爪反制批注（`monkeyPawNote`，`10..140` 字符）**。一切利弊代价当场摊在阳光下，永绝黑曜书库时代的密室篡律。

```mermaid
sequenceDiagram
    participant P1 as 呈律者 A / B (MAX_WISHERS=2)
    participant All as 全场斗士 (2–6名同位体)
    participant Ref as 竞技场裁判 (Monkey's Paw)
    participant Gate as 静默检验门 (Acorn AST + 20-Tick干跑)
    participant Null as 归零锚石熔断器 (Circuit Breaker)

    Note over P1,All: 回合间歇: WISH_PHASE (25秒)
    P1->>Ref: 宣读愿望 (一息成律 <= 160 字符)
    All->>Ref: 投出废律公投票 (VOTE_EVICT)
    Ref->>Ref: 判定公平模式 (symmetric / monkey_paw_twist / karma_reversal)
    Ref->>Gate: 生成受限灵墨律法脚本 (<= 120 行, <= 6000 字符)
    Gate->>Gate: 静态法典审计 (AST) + 20-Tick 平行干跑压测
    alt 校验失败或悖论超限
        Gate-->>Ref: 驳回畸变脚本, 调取失落档案馆 10 大标准判例兜底
    else 校验通过
        Gate-->>Ref: 签发合法律卡, 按废律顺位写入六界律槽 (MAX_ACTIVE_RULES=6)
    end
    Ref->>All: CARD_REVEAL (6秒 / 每卡3秒) 明文公示律名与猴爪批注
    Note over All,Null: 进入新回合实战 (30Hz 确定性模拟)
    Null-->>Ref: 若某律触发 3 错 / 20帧内3超时 / 15ms停滞 -> 立即单槽熔断 (DISABLED_BY_BREAKER)
```

### 2.3 六界律槽、废律公投与虚无防崩熔断器

| 宪政组件 | 代码锚点与硬性边界 | 宇宙学对应与制度意义 |
| :--- | :--- | :--- |
| **六界律槽**<br>(`Six Realm-Clause Sockets`) | `MAX_ACTIVE_RULES = 6`<br>5 大律类：`physics`、`hazard`、`chaos`、`power`、`karma`<br>12 项斗士属性钳制 + 6 项舞台环境钳制（如全局重力上限 `1200`、缩放 `0.45..2.8`、移速 `0.3..3.0`） | 谐律圣冠原本由六枚界域律令残片共撑宇宙物理基底；熔炉据此严格开设 **6 个常驻律槽**，每槽对应一道界域承载频率。多层律法叠加遵循严密的合成法则（数值连乘/累加并受全局边界钳制、反向控制按异或 `xor` 抵消、打滑按逻辑或 `or` 叠加），保证万界再狂野也不会堕入无限发散奇点。 |
| **虚无防崩熔断器**<br>(`Archon Null's Anti-Collapse Fuse` / Circuit Breaker) | 连续错误 `BREAKER_CONSECUTIVE_ERRORS = 3`；20 帧窗口超时 `3` 次（`BREAKER_WINDOW_TICKS = 20`）；极端停滞 `15ms`；无效指令 `50` 次；单律限 `25` 实体 / `4` 区域（全室 `150` / `24`）；CPU 软硬限 `1.5ms` / `2.0ms`；单律堆内存 `8MB` | **第八残片·归零锚石**在**努尔**放下偏执后留给宇宙的最伟大制度遗产！昔日努尔因害怕失控愿望撕裂世界，试图用**万籁俱寂令**一刀切冻结全宇宙；而在熔炉体系中，归零锚石演化为精准的“局部保险丝”——一旦某条律法陷入逻辑死循环、企图超额召唤实体或透支时间切片，熔断器会瞬间精准切断该槽位（标记 `DISABLED_BY_BREAKER`），保住其余五槽与全体斗士的自由。 |
| **废律公投**<br>(`Constitutional Repeal Ballot` / `VOTE_EVICT`) | 满槽替换铁定顺位：<br>1. `DISABLED_BY_BREAKER`（已熔断恶法）<br>2. 最高 `evictVotes`（民意票决废止）<br>3. 最早 `activatedAtRound`（最陈旧旧例）<br>4. 最低 `slotIndex`（顺位兜底） | 碎冕时代最致命的制度缺陷，在于“圣冠写下的一条恶法三百年无法修改”。在熔炉中，每位斗士在每轮 `WISH_PHASE` 都握有神圣的**废律投票权**。当 6 槽满载迎来新法时，总册按不可篡改的宪政顺位自动清退——先清悖论废法、再清不得人心的苛政、最后自然迭代老旧条文，赋予万界律法永不僵化的纠错能力。 |

### 2.4 因果等价反制律：三大公平模式、因果鸭子中队与十大标准判例

**原初黄金猴爪**自 `T_origin` 诞生起便恪守唯一的宇宙热力学公理——**因果等价反制律（Symmetric Consequence）**：*总册从不冷冰冰地驳回梦想，但也绝不派发零代价的私利。*

#### 三大公平裁决模式与实战示范

| 裁决模式 (`fairnessMode`) | 触发判定条件 | 经典愿望与猴爪裁决示例 (`en` / `zh-CN`) |
| :--- | :--- | :--- |
| **`symmetric`**<br>（共担荒诞 / Symmetric Shared Chaos） | 愿望指向全场趣味变数、物理狂欢或公共奇观，无独占作弊意图。 | **呈律**：*「让地板全都变成弹簧蹦床！」*<br>**裁决**：全场开启 `Spring Trampoline Floor`，所有斗士共享极速弹跳混乱，零偏袒。 |
| **`monkey_paw_twist`**<br>（猴爪折冲 / Equivalent Tradeoff） | 愿望试图为呈律者本人谋求强化、霸体、巨化或武器特权。 | **呈律**：*「让我变成两倍大的无敌巨人！」*<br>**裁决**：准予 `scale × 2.0` 与重拳增伤，但猴爪批注：*「体积翻倍，挨打面积与受击击飞倍率同步狂飙，祝你躲好头顶铁砧！」* |
| **`karma_reversal`**<br>（因果反转 / Anti-Cheat Karma Backlash） | 愿望企图直接判胜、剥夺他人操作权、无限锁血或越狱篡改裁判协议。 | **呈律**：*「直接把对面所有人踢出场外判我获胜！」*<br>**裁决**：立即召唤**因果鸭子中队（`fb_karma_ducks`）**！呈律者头顶被强行贴上小丑徽记（`🤡`）、受击碰撞半径膨胀至 `1.35×`，3 只发出刺耳嘎嘎声的追踪橡皮鸭满场围剿作弊者。 |

#### 因果鸭子中队的跨模式血统：第五界域契债巡察鸭骑士团
**因果鸭子中队（`fb_karma_ducks` / Karma Duck Squadron）**绝非无源之水的玩笑，它直接隶属于**第五界域·机枢锚港与亡骸地窖（`brassharbor`）**的跨界司法执行队——**契债巡察鸭骑士团（The Order of Tax-Audit Waterfowl）**：
- 在 **PvE 诅咒十字路口**中，骑士团骑士长**征税鸭骑士·嘎嘎爵士（`tax_duck_knight`）**率部沿路拦截“无证空中连击与逃漏律税”的旅人；
- 在 **PvE 首领狂暴变异**中，骑士团通过 `boss_mut_cursed_tax_rain`（诅咒税雨）向贪财斗士追缴罚金；
- 在 **PvP 熔炉**中，一旦有人违背“一息成律”企图空手套白狼，**竞技场裁判**便直接向第五界域发去跨界法警协查令，空投 3 只巡察鸭执行现场惩戒！

#### 失落猴爪档案馆：十大标准判例残页（10 Pre-Verified Arena Fallback Cards）
当实时编译管线遇阻或处于无外网离线演练时，裁判会从**失落猴爪档案馆（`sq_monkey_archive`）**调取经三百年实战检定的 10 卷标准判例：

| 判例 ID | 双语名称 (`en` / `zh-CN`) | 律法渊源与界域档案出处 |
| :--- | :--- | :--- |
| `fb_moon_jump_chaos` | Moon-Jump Chaos / 月球弹跳狂潮 | 取样自**沉渊遗殿（`sunken_abyss`）**低重力场与星穹失重潮汐。 |
| `fb_falling_anvils` | Falling Anvil Rain / 天降铁砧雨 | 取样自**熔岩锻炉（`magma_foundry`）**余烬工坊高空铸模坠落事故档案。 |
| `fb_pinball_cage` | Pinball Cage Walls / 弹球牢笼护墙 | 取样自**霓虹街机顶（`neon_arcade`）**反冲光壁的边界封闭测试。 |
| `fb_meteor_spike_mania` | Meteor Spike Mania / 陨星扣杀狂潮 | 取样自**星穹圣殿（`astral_colosseum`）**外轨陨石雨冲击记录。 |
| `fb_hurricane_crosswind` | Hurricane Crosswind / 飓风侧向狂吹 | 取样自**天空圣殿（`sky_citadel`）**艾瑞丝云桥断链风暴判例。 |
| `fb_ice_platforms` | Glacial Slippery Decks / 极地滑冰甲板 | 取样自**霜峰冰川（`frostpeak_glacier`）**克里奥维克斯绝对零度封存案。 |
| `fb_stage_item_rain` | Royal Armory Rain / 王室神装天降 | 取样自**王冠堡垒（`crownhold_keep`）**地下秘库坍塌物资外泄案。 |
| `fb_spicy_damage_roulette` | Spicy Damage Roulette / 魔鬼辣椒轮盘 | 取样自**炼金毒蛙药剂师（`frog_apothecary`）**绯红椒酿试药失控记录。 |
| `fb_spring_trampoline` | Spring Trampoline Floor / 弹簧蹦床地板 | 取样自**翡翠树冠（`emerald_canopy`）**弹跳巨菇生态与听风翠竹梢弹力律。 |
| `fb_karma_ducks` | Karma Duck Squadron / 因果鸭子中队 | **契债巡察鸭骑士团**跨界违约缉拿令，专治越权作弊与恶意篡律。 |

### 2.5 封存律典残卷：可分享规则牌组（`/?deck=<id>`）

每当一场精彩的熔炉裁定诞生了令人拍案叫绝的律法组合，**竞技场裁判**便可用星灯火漆将当前生效的 `1..6` 条活跃规则（`RuleDeckSnapshotSchema`，`schemaVersion: 1`）完整封存为一卷**封存律典残卷（Bottled Pocket-Worldline Scroll，`/?deck=<id>`）**，归档入圣殿永久石库（SQLite WAL）：

- **防伪玉玺封缄（Server-Only Snapshot Invariant）**：`POST /api/decks` 仅凭 `{ roomId, matchId }` 由服务端直接拓印裁判亲手验真的 `activeRules`，严禁接收任何客户端上传的私写代码。在世界观中，这被称为**防伪玉玺封缄**——只有经由熔炉实战见证且盖有猴爪火漆的律典才具备跨界流通效力，从根源上杜绝“维勒姆私印伪律残卷流入民间”。
- **活法修订案（`deck` 模式 / Living Amendment）**：将一卷封存残卷设为开局底本，但允许当代斗士继续在回合间许愿追加新法、或通过 `VOTE_EVICT` 推翻其中过时的旧条文——恰如后世议会在先贤宪法之上持续修宪演进。
- **史实封存复演（`pure_deck_replay` 模式 / Immutable Historical Reenactment）**：完全封印全部 6 个律槽，禁止任何新愿望介入。它如同**星象神谕碑**对某段传奇世界线切面的绝对保真回放，供万界武者在同一套恒定法则常数下比拼纯粹身法与博弈，也是各大界域锦标赛的官方标准赛制。

---

## 3. 灵墨锻造（`sketch_brawl` / Ink Forge）形而上学

如果说 `standard` 模式是以**口语律文**撬动万象契约总册，那么 **`sketch_brawl`（灵墨锻造 / Ink Forge）** 则是斗士绕过文字草拟、直接以**灵墨粉笔（Spirit Ink Chalk）**在现实画布上挥毫落墨的**即兴微缩立法（Micro-Legislation）**。

### 3.1 灵墨粉笔经济周期与“揭壁成兵”物理原理

**灵墨粉笔**由世界树主脉树汁与谐律圣冠锻造火星凝结而成。在 `sketch_brawl` 熔炉中，每一项硬性数值上限都对应着真实的灵墨流体力学：

| 灵墨参数常量 (`sketch/types.ts`) | 数值 | 世界观物理机制解释 |
| :--- | :--- | :--- |
| `SKETCH_CHALK_MAX` / `INITIAL` | `100` / `65` | 每位斗士随身墨囊的饱和容量与入场初墨，避免开局即铺满全屏障碍。 |
| `SKETCH_CHALK_REGEN_PER_SEC` | `7.5 / s` | 斗士通过星灯呼吸法从熔炉界膜空气中缓慢虹吸的游离灵墨速率。 |
| `SKETCH_CHALK_HIT_REFUND` / `SHATTER_REFUND` | `6` / `16` | **灵墨守恒回流律**：自绘兵器命中对手激荡出灵光反哺 `6` 点；己方构筑物被击碎时崩散的灵墨碎片重新归囊返还 `16` 点。 |
| **`SKETCH_WALL_DISCOUNT_MULT`** / `WALL_PROXIMITY_PX` | **`0.75` (`-25%`)** / `96px` | **揭壁成兵（Peel-to-Equip）**：熔炉四周的石壁、铁梁与界膜边界常年承接万界法则冲刷，表面凝结了厚实的**游离凝墨（Latent Boundary Ink）**。在半空凭空落笔需消耗全额灵力撑开空间；而在距墙面 `96px` 内落笔，相当于**直接从界膜石壁上“揭”下一层现成的凝墨皮膜折叠成兵**（`peeledFromWall: true`），天然节省 **25%** 灵墨耗费！ |
| `SKETCH_MAX_STROKES` / `MAX_TOTAL_POINTS` | `2` 笔 / `40` 节点 | **双笔微律限制**：与“一息成律”一脉相承，临战绘物禁止繁琐仪式法阵——第一笔定形体，第二笔嵌附魔，落笔即成。 |
| `SKETCH_COOLDOWN_TICKS` / `INTERRUPT` / `SHIELD` | `14` / `24` / `16` ticks | 落笔凝形时的笔锋回气与短暂墨盾护身（`16` 帧）；若绘物中途惨遭对手打断，墨液反溅导致需额外 `24` 帧重整墨囊。 |
| `SKETCH_MAX_CONSTRUCTS_PER_PLAYER` / `ROOM` / `DEFS` | `3` / `14` / `32` | 防止某位疯狂画师把整座议事厅涂成密不透风的迷宫，确保空间通道永远留有破局之隙。 |

### 3.2 六大灵墨原型与双笔附魔对照表

| 类别 | 代码 ID (`SketchKind`) | 双语名称 (`en` / `zh-CN`) | 形而上学原理与几何映射规律 |
| :--- | :--- | :--- | :--- |
| **地形构筑** | `platform` | **Ink Ledge / 灵墨平台** | 横向平滑笔触：暂借一层“局部承重微律”，形成可下穿可立足的悬浮踏板，用于悬崖极限回场或空中卡位。 |
| **地形构筑** | `wall` | **Ink Barrier / 灵墨屏障** | 竖向顿挫笔触：凝结微型界膜立壁，阻断直线突进并可反弹部分飞行道具（`canReflect`）。 |
| **地形构筑** | `spring` | **Ink Spring / 灵墨弹板** | 折线或拱弧笔触：借调翡翠树冠弹跳巨菇的弹性律，将落点动能放大并高空抛射触碰者。 |
| **手绘兵器** | `melee` | **Ink Blade / 灵墨战刃** | 锐直剑锋或重斧笔触：按长宽比例实时具现为太刀、巨剑或重锤（映射 `katana` / `greatsword` / `hammer` 骨架），大尺寸高击飞但挥速更沉。 |
| **手绘兵器** | `ranged` | **Ink Blaster / 灵墨射线** | 管状指向笔触：导引加压墨束（映射 `slime_blaster` / `railgun`），将墨囊压强转化为中远距穿透射线。 |
| **手绘兵器** | `explosive` | **Ink Bomb / 灵墨爆弹** | 闭合圆团笔触：将不稳定压缩灵墨裹入脆壳（映射 `bomb` / `spring_mine`），抛投撞击或定时爆裂。 |

**第二笔附魔（`SketchAttachment`，`SKETCH_MAX_STROKES = 2`）**：
- **`scope`（Scoped / 瞄准镜）**：在射线兵器上方加绘十字或圆环准星，解锁激光预瞄准线（`scopedLaser: true`）与高速穿透弹道。
- **`heavy_head`（Heavy Head / 重锤头）**：在近战战刃顶端加绘厚重团块，牺牲部分敏捷度换取极强的破盾与终结击飞能力。
- **`fuse_mine`（Snap Mine / 感应雷）**：在爆弹外缘勾出引信触须，使其着陆化作贴地感应地雷，封锁落点与必经之路。

### 3.3 规整灵墨（`stylized`）与原初手稿（`raw`）的共振模式

- **规整灵墨（`stylized`，公开熔炉默认模式）**：在面向六界公开转播的议事竞技场中，裁判的**赛璐珞统御印（`CEL_INK = '#181412'`）**会自动将斗士激战中仓促挥就的笔迹规整为清爽的手绘重墨双色赛璐珞造型，既保障六人同屏激斗的清晰辨识度，也维护公共议事厅的礼仪秩序。
- **原初手稿（`raw`，私人秘室模式）**：在同盟亲友私设的闭门切磋熔炉中，裁判撤除美工润色印记，一笔一画忠实保留绘制者未经修饰的抖动笔锋与荒诞涂鸦，致敬灵墨最本真的自由创造力。

### 3.4 跨模式蓝图演进：从 PvP 熔炉走向 PvE 主世界
灵墨锻造并非止步于 `sketch_brawl`：
- **猴爪蓝图（Monkey's Paw Blueprints，PvP Phase 3）**：未来斗士可在 `WISH_PHASE` 直接绘制专属灵墨蓝图，经裁判赋予特殊规则词条后封存入 `RuleDeckSnapshot` 一并分享。
- **战役灵墨合一（PvE Phase 4）**：在主线战役中，灵墨粉笔将与英雄法力槽（`mana` / `MAG`）打通，直接受**灵语者莱拉（`mystic_lyra`）**的星灯共鸣与**米拉老板娘（`innkeeper_mira`）**的**狂岚姜香茗茶（`stormbrew_tea`）**回墨增幅；新晋角色**星灯墨徒·薇丝帕（`vesper_playable`）**更以原生揭壁书道将灵墨构筑直接带入抗击**故障九号**与**努尔**腐化墨墙的实战之中。

---

## 4. 十二座竞技舞台、十三件神兵、六大天象与七大殿堂嘉奖

### 4.1 十二座 PvP 舞台的界域归属与熔炉投影（All 12 `MAP_IDS`）

| 舞台 ID (`mapId`) | 双语名称 (`en` / `zh-CN`) | 所属界域 (`kingdom`) | 规模 / 主题 | 舞台构造与历史投影渊源 |
| :--- | :--- | :--- | :--- | :--- |
| `crownhold_keep` | Crownhold Keep / 王冠堡垒 | I · `crownlands` | `standard` / `keep` | 碎冕首战遗址。双塔浮空石桥、地下拱库与攻城补给木箱，映照典狱长克拉格独自焊死铁门封锁腐墨的悲壮抉择。 |
| `emerald_canopy` | Emerald Canopy / 翡翠树冠 | I · `crownlands` | `large` / `canopy` | 世界树灵墨泉眼核心。巨型弹跳蘑菇竖井、悬空藤桥与树根圣所，承载荆棘主母与遗忘精灵的生态冲突记忆。 |
| `sky_citadel` | Sky Citadel / 天空圣殿 | II · `highpeaks` | `standard` / `citadel` | 苍穹信使团高空枢纽。多层翡翠浮空群岛、漂浮云梯与外侧回场弹簧，源自艾瑞丝斩断云桥后残留的急流航道。 |
| `frostpeak_glacier` | Frostpeak Glacier / 霜峰冰川 | II · `highpeaks` | `large` / `glacier` | 东峰矗立太古**星象神谕碑**。极速双向冰滑带、冰川缆车与水晶天窗地窖，重现极寒巨像克里奥维克斯以绝对零度封存真相的孤峰。 |
| `sunspire_bazaar` | Sunspire Bazaar / 日尖沙海集市 | III · `sunspire` | `large` / `keep` | 六界商路黄金动脉。砂岩屋顶集市、丝绸天幕、商队升降台与黄铜弹跳鼓，映照金秤宰相卡西姆的冷酷抵押秤与商队突围战。 |
| `whispering_bamboo` | Whispering Bamboo / 听风翠竹圣境 | III · `sunspire` | `standard` / `canopy` | 听风竹主笙夫人编织记忆幻境的云雾山巅。摇曳竹桥、古石灯龛与高弹竹梢平台，呈现“温柔幻梦与冷冽真相”的悬空张力。 |
| `magma_foundry` | Magma Foundry / 熔岩锻炉 | IV · `ironcrypt` | `standard` / `foundry` | 远古火山机械锻炉。涨落岩浆潮、多层传送带、爆裂油桶与可碎铁栅，再现世界线 `IV-A` 中伊格尼斯锻造反垄断仿冠的狂热炉心。 |
| `neon_arcade` | Neon Arcade / 霓虹街机顶 | IV · `ironcrypt` | `standard` / `arcade` | 霓虹幻塔界顶层推演矩阵。弹球柱高塔、可碎玻璃天窗、全息石柱与中央跷跷板，正是故障九号守护 `20-Tick` 推演残魂的数据天台。 |
| `clockwork_harbor` | Clockwork Harbor / 机枢锚港码头 | V · `brassharbor` | `grand` / `foundry` | 海岸青铜巨轮与蒸汽吊机港。在世界线 `V-B` 缝合切面中，这里是海军上将伊格尼斯拼死抢运沉没世界难民与炉心的撤离码头。 |
| `sunken_abyss` | Sunken Abyss / 沉渊遗殿 | V–VI · `brassharbor` / `astralrealm` | `grand` / `abyss` | 沉没最底层的低重力（`1180`）水下砂岩遗殿，上层直通亡骸地窖。深海热泉喷口与珊瑚暗墙是深海漩涡梅尔斯特罗姆独自吞咽废律淤泥的滤池。 |
| `obsidian_throne` | Obsidian Throne / 黑曜律法王座 | VI · `astralrealm` | `colossal` / `astral` | 悬于星渊之上的大宪章书库外庭。鎏金律链浮桥、黑曜方尖碑弹柱与星穹密库，铭刻盲眼审判长索蕾恩的醒悟与维勒姆伪律败露之地。 |
| `astral_colosseum` | Astral Colosseum / 星穹圣殿 | VI · `astralrealm` | `colossal` / `astral` | 六界交汇最高中枢与西翼观星神谕台。曾是谐律圣冠加冕台与 `T_apex` 决战地，真结局后正式改制为**万界议事竞技场**的主议事厅。 |

*(注：早期遗产地图别名 `porcelain_court`、`glacier_rink`、`obsidian_foundry`、`pinball_parlor` 在档案馆中被记作“前纪元俯视投影草图”，对应 `easter_arcade_ghost` 记载的像素幽灵迁移史，现已全部规范映射至上述侧视宏大舞台。)*

### 4.2 十三件舞台神兵与补给的造物渊源（All 13 `MAP_PICKUP_KINDS`）

| 组别 | 道具 ID | 双语名称 (`en` / `zh-CN`) | 界域出处与工艺背景 |
| :--- | :--- | :--- | :--- |
| **核心 6 件** | `hammer` | Crownfall Hammer / 碎冠重锤 | 铁匠宗师戈林按王冠堡垒破门重槌仿制的熔炉重器，一击自带碎冠余震。 |
| **核心 6 件** | `bomb` | Blast Bomb / 爆裂定时弹 | 铁筏劫江王克拉戈麾下哥布林爆破工会的制式黑火药延时手雷。 |
| **核心 6 件** | `peach_heal` | Healing Peach / 回复蜜桃 | 流浪蜜桃信使（`peach_courier`）沿星灯商路派送的晨曦果园灵桃，可大幅抚平律力失衡度。 |
| **核心 6 件** | `star_orb` | Star Orb / 无敌星珠 | 谐律圣冠锻造时飞溅的高纯度星灯凝珠，短时间内令持握者免疫一切外部律法干涉。 |
| **核心 6 件** | `slime_blaster` | Slime Blaster / 史莱姆射线枪 | 炼金毒蛙药剂师（`frog_apothecary`）与青柠爆客早期流出的高压果胶喷射实验枪。 |
| **核心 6 件** | `spring_mine` | Spring Mine / 弹簧地雷 | 机枢锚港防盗工匠与翡翠弹跳菌胞结合而成的恶作剧踏板陷阱。 |
| **扩展 7 件** | `katana` | Storm Katana / 疾风太刀 | 听风翠竹与天空圣殿联袂锻造的轻质御风刀，挥斩可切开气流形成快攻连段。 |
| **扩展 7 件** | `greatsword` | Titan Greatsword / 泰坦巨剑 | 皇家角斗场冠军级重刃，亦是黄金猴爪神龛（`easter_golden_paw`）的经典赏赐。 |
| **扩展 7 件** | `railgun` | Plasma Railgun / 等离子磁轨炮 | 霓虹幻塔界磁轨安保原型炮，裁判在秘密茶室（`easter_referee_tearoom`）里也私藏了几把。 |
| **扩展 7 件** | `frost_staff` | Frostbite Staff / 寒霜法杖 | 霜峰冰川哨卫使用的液态极寒导流杖，可令目标陷入短暂冰封迟滞。 |
| **扩展 7 件** | `boomerang` | Razor Boomerang / 利刃回旋镖 | 日尖沙海商队斥候的曲线护镖兵刃，恪守“投出必有回响”的第三界域法则。 |
| **扩展 7 件** | `lightning_rod` | Thunder Rod / 雷霆召唤杖 | 天空圣殿高空避雷针截断改制的引雷器，可召来苍穹高压落雷。 |
| **扩展 7 件** | `ult_core` | Overdrive Core / 终极能量核 | 从星灯信标提纯的浓缩信念结晶，触碰即刻将斗士的灵墨共鸣推至终极爆发阈值。 |

### 4.3 六大动态天象事件（All 6 `ARENA_EVENT_KINDS`）

熔炉并非静止布景；每隔 `18..24s`（首次 `16..20s`，同场上限 `3` 项），六大界域过境时的引力与律力潮汐便会渗透界膜，引发宏大天象：

| 事件 ID | 双语名称 (`en` / `zh-CN`) | 对应界域潮汐与宇宙成因 |
| :--- | :--- | :--- |
| `meteor_shower` | Meteor Shower / 陨石天降 | **第六界域（`astralrealm`）**星海碎石带擦过熔炉穹顶，炽热星岩轰击并震碎脆弱石桥。 |
| `lightning_storm` | Thunderstorm Strike / 雷霆风暴 | **第二界域（`highpeaks`）**云桥断层释放高压静电荷，垂直雷柱锁定战场高点。 |
| `supply_airlift` | Supply Airlift / 空投补给 | **星灯旅途同盟（Lantern-Road Wayfarer Guild）**的补给飞艇（多由奇珍商皮普押运）乘降落伞空投高阶军械箱。 |
| `hurricane_gale` | Hurricane Gale / 飓风过境 | **第一至第二界域**交汇气压差引发的狂暴侧向风洞，迫使全场斗士重算跳跃与回场轨迹。 |
| `magma_geyser` | Volcanic Geysers / 熔岩喷泉 | **第四界域（`ironcrypt`）**地脉锻炉泄压，炙热岩浆裂隙蓄压冲天喷发，将斗士推上云霄。 |
| `overdrive_surge` | Overdrive Surge / 终极能量涌动 | **谐律圣冠残余星灯信标**短暂降临舞台中央，抢占信标者将汲取高浓度信念共鸣，极速充能终极大招。 |

### 4.4 七大殿堂嘉奖（All 7 Match Awards）

每场裁定或战役落幕后，**竞技场裁判 / 编年史官**都会在总册附录中铭刻一项专属嘉奖，表彰超越单纯胜负的斗士风骨：

| 嘉奖 ID | 双语名称 (`en` / `zh-CN`) | 模式归属 | 统计维度与总册颁奖词 |
| :--- | :--- | :--- | :--- |
| `gravitys_favorite` | Gravity's Favorite / 地心引力挚爱 | PvP | 被击飞次数最多——*「界膜弹射舱的终身贵宾，向地心引力致以最热烈的拥抱。」* |
| `dash_menace` | Knockout Menace / 重击霸主 | PvP | 造成伤害 `%` / 冲刺次数最高——*「把伤害百分比一路送上近地轨道，以动能证明物理律绝非纸上谈兵。」* |
| `chaos_architect` | Chaos Architect / 混乱建筑师 | PvP | 触发猴爪规则次数 / 许愿次数最多——*「掀起全场最疯狂的规则风暴，连黄金猴爪都为你签发特级折腾许可证。」* |
| `edge_walker` | Ledge Legend / 悬崖传奇 | PvP | 场外边缘滞留秒数最长且全身而退——*「在虚无与界膜的缝隙里跳华尔兹的边缘杂技大师。」* |
| `boss_slayer` | Boss Slayer / 首领终结者 | PvE | 对章节首领输出与决胜击杀最高——*「直面六界执念而不退半步的破壁之刃。」* |
| `team_savior` | Team Savior / 团队救星 | PvE | 危急时刻拉起倒地队友次数最多——*「强权只算计得失，唯有同袍记得谁在悬崖边伸过手。」* |
| `keeper_of_secrets` | Keeper of Secrets / 秘密守护者 | PvE | 发现隐藏彩蛋并抵达**觉醒黎明**真结局——*「拨开欢宴伪律迷雾、令星象神谕碑铭记真名的守秘人。」* |

---

## 5. PvE ↔ PvP 双向跨模式联动与裁判反应矩阵

### 5.1 公平零数值膨胀的双向联动钩子（Cross-Progression Hooks）

所有跨模式解锁严格恪守**不破坏 PvP 数值公平（Zero Grind-to-Win）**铁律——只解锁新舞台环境变体、新可玩挑战者、官方预设律典残卷、纯外观灵墨色板与裁判动态语音：

| 联动方向 | 触发条件（来源模式） | 解锁内容（目标模式） | 叙事自洽说明 |
| :--- | :--- | :--- | :--- |
| **PvE → PvP** | 通关第一周目各王国终章（Ch 3 / 6 / 8 / 10 / 12 / 16） | 解锁对应王国 PvP 舞台的**“纯净史实天象皮肤”**（自由切换 Cycle 1 欢宴晴空版或 Cycle 2 史实肃穆版）与界域主题预设残卷 | 英雄亲手稳固了某界域的法则界膜，裁判得以将完整的高精度投影纳入公开熔炉。 |
| **PvE → PvP** | 在第二周目完成天空圣殿、`20-Tick` 推演核心、黑曜圣庭三大盲区和解契约，并通过 `II-1` 后支线 `sq2_ink_apprentice`（或累计完成 5 场 `sketch_brawl` 对局） | 永久解锁 4 位新可玩挑战者（`aeris_playable`、`glitch_playable`、`solenne_playable`、`vesper_playable`）投入全 PvP 与 PvE 模式 | 被从历史悲剧中救出或觉醒的平行界域强者与星灯墨徒，正式以受邀代表身份步入万界议事竞技场。 |
| **PvE → PvP** | 通关支线试炼 `sq_monkey_archive` 或获得 `keeper_of_secrets` 嘉奖 | 在 `sketch_brawl` 解锁**星灯鎏金粉笔色板（Astral Gilded Chalk Swatch）**与**裁判真言语音包** | 成为被总册认证的“碎冠守秘人”后，裁判对你卸下欢宴客套，以平辈档案同行相待。 |
| **PvE → PvP** | 收集 6 件支线传说遗物（`relic_canopy_grace` 至 `relic_brass_chronometer`） | 在 `deck` 预设库中解锁 **6 卷“界域议长官定残卷”**（如《翡翠树冠恩赐律》《黄铜锚港时计律》），支持一键开房与 `/?deck=<id>` 分享 | 将英雄在六界试炼中见证的经典法则打包成公共宪政样本供全球玩家切磋。 |
| **PvP → PvE** | 在 PvP 中累计获胜、成功通过 `VOTE_EVICT` 废除一条熔断恶法、或在 `sketch_brawl` 触发 10 次“揭壁成兵” | 在 PvE 城镇的奇珍商皮普（`peddler_pip`）与灵语者莱拉（`mystic_lyra`）处解锁**纯外观灵墨拖尾、城镇挂毯勋章**，并在**诅咒十字路口**解锁**“熔炉老手切口（Crucible Veteran Quip）”**专属风味台词 | 裁判会将你在熔炉中的立宪声望带回主世界，令六界旅人对你另眼相看。 |
| **PvP ↔ PvE 彩蛋互通** | 任一模式触发 `fb_karma_ducks` 或遭遇 `tax_duck_knight` | 裁判与嘎嘎爵士在跨模式对话中互相引用欠税档案 | 以轻巧幽默的档案互通强化“万界同属一本总册”的鲜活整体感。 |

### 5.2 竞技场裁判（Arena Referee）跨进度动态语音矩阵

根据房间主持人的 PvE 进度阶段，裁判在 PvP 开场播报呈现三段微妙演变。工程落地时区分两条通道：**完整开场语音/读卡字幕**遵循 `StoryDialogueLineSchema`（`≤ 240` 字符 VO 播报），而**顶部 HUD 滚动横幅**严格遵循 `ANNOUNCE_MAX_LEN`（`≤ 80` 字符）：

| 战役进度阶段 | 开场语音 / 读卡播报（VO 字幕 `≤ 240` 字符） | 顶部 HUD 短横幅（`ANNOUNCE_MAX_LEN ≤ 80`） | 叙事功能 |
| :--- | :--- | :--- | :--- |
| **第一周目未通关**<br>（欢宴面纱期） | **ZH:** 「欢迎来到裂隙熔炉！一息成律，最多 160 字——别学某些大书吏偷偷在页脚塞免责条款，我的乌龙茶可不答应！」<br>**EN:** *"Welcome to the Rift Crucible! One breath, 160 characters max—don't sneak fine print into the footer like certain royal clerks, or my oolong tea gets cold!"* | **ZH:** 「裂隙熔炉开启：一息成律，严禁附注！」<br>**EN:** *"Rift Crucible live: one breath, zero fine print!"* | 以轻快吐槽埋下关于**维勒姆**与“一息成律”的早期伏笔。 |
| **第二周目回溯中**<br>（记忆觉醒期） | **ZH:** 「哟，披着溯时无名纱也敢来熔炉打架？放心，这里只看当下六道律槽——至于外面那笔三百年的旧账，我们回星穹再算。」<br>**EN:** *"Oh, brawling in the Crucible even under the Temporal Veil? Relax, only these six sockets count here—we'll settle that three-century ledger back at Astral Colosseum."* | **ZH:** 「无名纱已生效：六槽照常裁定，旧账星穹再算！」<br>**EN:** *"Temporal Veil noted: six sockets live, ledger pending!"* | 悄然确认裁判拥有跨回溯记忆，强化 PvP 与 Cycle 2 主线的呼吸同步。 |
| **真结局 `T_apex+` 后**<br>（万界议事期） | **ZH:** 「旧冠已碎，新律由众生共议！六界律槽已就绪，废律公投席开放——各位议员，请亮出你们的拳头与提案！」<br>**EN:** *"The old Crown is gone; new law belongs to all! Six realm sockets live, repeal ballots armed—councilors, present your fists and your clauses!"* | **ZH:** 「万界议事厅开庭：六界律槽与废律席就绪！」<br>**EN:** *"Eternal Crucible in session: sockets and ballots armed!"* | 正式宣告万界进入“永恒议事竞技场”新纪元，给予通关玩家极具仪式感的长期回响。 |

---

## 6. 给系统策划与开发者的对齐速查

1. **模式枚举与协议零冲突**：`MATCH_MODES` 全部 6 项枚举、`MAX_ACTIVE_RULES = 6`、`MAX_WISHERS_PER_ROUND = 2`、`WISH_TEXT_MAX_LEN = 160`、`SKETCH_WALL_DISCOUNT_MULT = 0.75` 与 `BREAKER_*` 阈值均已在世界观中拥有严密的宪政与宇宙学出处。
2. **安全不变量即世界观铁律**：服务端独占 `RuleDeckSnapshot` 拓印（防维勒姆私印伪律）、`QuickJS` 沙盒 + `20-Tick` 干跑 + 熔断器（归零锚石保护协议与故障九号起源）——项目的每一条工程安全底线，本身就是最动人的世界观法则。
3. **跨文档引用**：六大平行界域的详细生态见 [`01-cosmology-and-parallel-worlds.md`](./01-cosmology-and-parallel-worlds.md)；`T_origin -> T_apex+` 零悖论时间轴见 [`02-causal-loop-and-chronology.md`](./02-causal-loop-and-chronology.md)；10 位可玩斗士的个人传记与真名觉醒档案见 [`04-playable-heroes-and-awakenings.md`](./04-playable-heroes-and-awakenings.md)。
