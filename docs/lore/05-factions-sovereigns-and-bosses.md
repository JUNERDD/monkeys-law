# 《猿猴法则：碎冕纪元》阵营谱系、六界领主与反派哲学圣典
# Factions, Realm Sovereigns & Boss Philosophy Bible (`Monkey's Law: Chronicles of the Shattered Crown`)

> **文档定位**：本圣典确立《猿猴法则：碎冕纪元》（*Monkey's Law: Chronicles of the Shattered Crown*）全战役（第一周目《欢宴伪律篇》与第二周目《溯时真名篇》及第五幕终局）的**三极哲学矩阵**、**八大跨界阵营与公会**，以及 **14 位核心领主 Boss** 的完整人物史、信念公理、双周目表里人格与战斗机制映射。
>
> **核心铁律**：
> 1. **零纸片反派（Zero Cardboard Villains）**：除寄生第三极幕后黑手外，六界领主与守序执政官皆拥有自洽、高尚且由真实历史创伤铸就的哲学公理；他们在各自的世界观里都是悲壮的英雄。
> 2. **双周目认知反转（Epistemological Reversal）**：第一周目在《欢宴忘忧伪律》（*Clause of Mirthful Oblivion*）的“滑稽滤镜”下，所有领主的悲剧都被扭曲为闹剧与官僚荒诞；第二周目退回至大交汇七日危机（`T_-7d` 至 `T_shatter`）并揭下伪律面纱，在不推翻一周目任何物理观测事实（**严格诺维科夫主干**）的前提下，揭示血淋淋的因果真相与**六枚秘密领主真印（6 Secret Sovereign Seals）**。
> 3. **机制即哲学（Mechanics as Philosophy）**：每位 Boss 的阶段机制、物理规则与猴爪变异词条（`bossFallback` Mutators）都不是随机堆砌的数值，而是其核心公理在 30Hz 战斗物理中的具象化呈现。

---

## 一、三极哲学矩阵（The Tri-Polar Philosophical Matrix）

《猿猴法则》拒绝肤浅的“正派 vs 反派”二元对立，而是构建了一套精密的**三极道德张力结构**。在**万象契约总册（The Grand Ledger of Clauses）**的底层宇宙律中，**信念共鸣律（Conviction Resonance）**决定了一切斗士与领主的灵墨上限——*“墨泉之高，不逾其源；斗士之威，不逾其心。”*

```mermaid
flowchart TD
    PoleA["极点 A：绝对静默秩序\nArchon Null / 虚无执政官·努尔\n德性：庇护万物、终结互害\n盲点：以窒息的静止扼杀自由意志"]
    PoleB["极点 B：六界自救执念\nThe Realm Sovereigns / 六界领主群像\n德性：直面匮乏、誓死守护故土\n盲点：局部极端化、以暴易暴或拒绝共担"]
    PoleC["极点 C：寄生篡律黑手\nHigh Censor Vellum / 大宪章执笔官·维勒姆\n本质：毫无真实信念的虚无投机者\n手段：伪造跨界请愿、施放欢宴忘忧伪律、收割失控灵墨"]

    PoleA <-->|"三百年星轨大交汇的悲剧摩擦（互补力量）"| PoleB
    PoleC -->|"潜伏黑曜宪章院内部，诱导其颁布万籁俱寂令"| PoleA
    PoleC -->|"伪造掠夺契约与假旗惨案，逼迫六界夺片自保"| PoleB
    PoleC -.->|"T_shatter 降下欢宴忘忧伪律，掩盖真凶"| Veil["第一周目：欢宴滑稽滤镜\nCycle 1 Veil of Mirthful Oblivion"]
    Synthesis["第五幕终局解（T_apex+）：辩证和解\n六枚秘密领主真印 + 九号 20 帧审计实证\n唤醒复原的星穹守护者·努尔，粉碎无字僭主"]
    PoleA ==> Synthesis
    PoleB ==> Synthesis
    Synthesis ==>|"剥离寄生者，将圣冠去中心化为永恒裂隙熔炉（PvP）"| PoleC
```

### 三极本质对照表

| 哲学极点 | 代表人物与代码 ID | 底层诉求 | 真实德性（为何自洽） | 致命盲点（为何酿成悲剧） | 一周目伪律假象 vs 二周目真相 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **极点 A：绝对静默秩序**<br>*Protective Silence* | `archon_null`<br>虚无执政官·努尔 | 颁布**《万籁俱寂令》（Decree of Stillness）**，冻结一切许愿与自由变更法则的能力。 | 曾是仁慈的**星穹守护者**，目睹三百年间无数自私愿望撕裂平行界域，甘愿独自背负全宇宙的怨恨与孤寂以换取零伤害。 | 将“防止伤害”极端化为“消灭意志”；在 `T_split`（12 年前）将自身动摇的同理心剥离封入王室秘库（化生为 `gilded`），自此丧失共情校验。 | **一周目**：中二高傲的宇宙篡夺者，被主角团当成“抢走王冠的大魔王”。<br>**二周目**：被维勒姆用假旗危机彻底榨干希望的悲剧守夜人；第五幕复原并肩作战。 |
| **极点 B：六界自救执念**<br>*Tragic Realm Sovereignty* | 12 位界域领主（含双平行世界线变体） | 夺取或武装**律令残片（Decree Shards）**，在七日大交汇危机中保卫自己的界域、子民、契约或记忆。 | 敢于直面资源稀缺、历史欠债与生存竞争；多位领主为守护弱者甘愿自囚、背负骂名或自我牺牲。 | 受限于平行界域平日被**法则界膜（Clause Membranes）**隔绝（仅大交汇 7 日连通），视野局限在本界；为求自保滑向专断、复仇、逃避或冷血算计。 | **一周目**：被《欢宴忘忧伪律》扭曲成“为牙科保险守门”“收过河费”“办烤肉派对”“加班审计”的滑稽地头蛇。<br>**二周目**：每一位都是被逼到悬崖边的界域脊梁，可经由盲点介入签署**秘密领主真印**。 |
| **极点 C：寄生篡律黑手**<br>*Parasitic Hypocrisy* | `censor_vellum`<br>大宪章执笔官·维勒姆 | 以**《无字僭主》**之姿登顶万象契约总册，独占六界溢出灵墨，重写由自己垄断解释权的“空白法则”。 | **刻意毫无高尚信念**——他是整个宇宙的“负空间”，证明真正的邪恶既非“严酷生存”也非“严苛秩序”，而是**披着律法外衣挑拨两者互毁的虚伪寄生虫**。 | 既然毫无真实信念，便受**信念共鸣律**反噬：无法靠自身凝聚高阶灵墨，只能依赖偷窃、伪造与蒙蔽；一旦极点 A 与极点 B 达成和解并剥离伪律，其篡夺权柄瞬间崩塌。 | **一周目**：隐身幕后，仅在史册缝隙与诡异的转场错位中留下“批注篡改”的蛛丝马迹。<br>**二周目 / Act V**：在 `T_apex+`（第 17–20 章）现出原形，成为全作唯一需要被彻底粉碎的真正终极反派。 |

---

## 二、六大平行界域核心阵营与公会体系（Major Factions & Guilds）

三百年一次的**星轨大交汇（The Grand Conjunction）**仅持续七日。平日里六界彼此孤立，各自演化出高度分化的社会结构；唯有极少数掌握**星灯界桥（Wayfarer Lantern Bridges）**或**法则档案**的组织能够跨越界膜。

### 2.1 八大阵营总览矩阵

| 阵营名称（`en` / `zh-CN`） | 活跃界域与据点 | 核心成员与代码锚点 | 宗旨、社会职能与世界观矛盾 |
| :--- | :--- | :--- | :--- |
| **黑曜宪章院**<br>*Obsidian Chancellery* | `astralrealm`（`obsidian_throne`, `astral_colosseum`） | `censor_vellum`（大执笔官）、`justiciar_vow`（盲眼审判长）、`elder_rowan`（前书记官）、`archon_null`（最高裁决者） | 诞生于 `T_origin`（300 年前）的跨界最高律法书记机关，负责抄录六界提交至谐律圣冠的请愿契约。罗文长老因察觉维勒姆篡改卷宗而被排挤流放至边境；索蕾恩则因盲信“绝对书面法”沦为维勒姆的无意之剑。 |
| **星灯旅途同盟**<br>*Lantern-Road Wayfarer Guild* | 全部六界 6 座圣所城镇 + 16 处战道营地 | `elder_rowan`, `warden_kael`, `innkeeper_mira`, `smith_gorim`, `mystic_lyra`, `peddler_pip`, `vesper_playable` | 由被宪章院边缘化的务实派与六界行商联合组建。利用**调谐黄铜信标灯（Brass Beacons）**在大交汇期间于六界锚定“安全炉火点”（解释了为何 6 位核心 NPC 能在多座城镇与中段战道营地同步接应英雄小队）。他们信奉“先让人活过今晚，再谈宇宙大道”。 |
| **绯红荆棘骑士团**<br>*Crimson Briar Order* | `crownlands`（`crownhold_keep`, `town_oakhaven`） | `justiciar_vow`（前团长）、`warden_crag`（堡垒外城守将）、`bramble`（见习扈从）、`bastion_knight`（重装方阵） | 王冠领地最古老的誓约骑士团，信奉**《誓约与生机之律》**。大碎裂前夕，骑士团内部分裂：索蕾恩奉宪章院密令赴星穹圣庭任职，克拉格独自焊死王冠堡垒隔离疫墨，年轻的 `bramble` 则因只知死守誓约字面而在一周目误判局势。 |
| **苍穹星桥信使团与晨曦果园分支**<br>*Sky-Relay Courier Corps & Dawn-Orchard Branch* | `highpeaks`（`sky_citadel`）↔ `crownlands`（`emerald_canopy`） | `zephyr_aeris`（首席信使长）、`voltbean`（逃兵见习信使）、`peachy`（晨曦果园舞团末裔）、`peach_courier`（流浪蜜桃信使） | 负责在大交汇七日内通过高空索桥与林冠风道传递六界急件与补给。艾瑞丝统领高速雷电主干线，蜜桃信使则负责低空慈悲补给线。大交汇风暴中，维勒姆通过该网络投递伪造宣战请愿，迫使艾瑞丝亲手斩断星桥。 |
| **黄铜坩埚炼金锻造公会**<br>*Brass-Crucible Guild* | `ironcrypt`（`magma_foundry`, `town_cinder_undercity`）↔ `brassharbor`（`clockwork_harbor`, `town_brass_anchorage`） | `cinder_ignis`（双界线大锻造师）、`smith_gorim`（同门师兄）、`zestlock`（被除名炼金天才）、`frog_apothecary`（炼金毒蛙） | 掌管**《锻铸与推演之律》**与蒸汽机枢工业的跨界行会。伊格尼斯与戈林曾在大坩埚并肩学艺；青柠爆客 `zestlock` 因过分迷信纯数值冷却公式引发过热事故而被除名，却在二周目直面该公式撕裂世界线的惨痛后果。 |
| **流放工兵同盟**<br>*Exiled Sappers Union* | `crownlands` 急流峡谷、`highpeaks` 攻城城垣、`sunspire` 商道外围 | `brigand_weld`（铁筏王克拉戈）、`bomb_goblin`、`siege_brute`、`ironpaw_raider`（叛逃工兵）、`sentient_catapult`（巴纳比） | 一周目在伪律下被编年史官戏称为“成立工会偷投石车的滑稽哥布林”；实为因王冠堡垒强行蓄水护城河而被淹没家园的河谷筑坝工兵与流民。他们以黑火药与重型攻城械向高墙讨要被掠夺的河流主权。 |
| **水禽税审团与亡契债政司**<br>*Order of Tax-Audit Waterfowl & Crypt Creditors* | `brassharbor`（亡骸地窖）、`sunspire`（金秤商道）及 **PvP 裂隙竞技场** | `arch_auditor`（总审计官马尔莱杰）、`dune_sultan`（金秤宰相卡西姆）、`tax_duck_knight`（嘎嘎爵士）、`bureaucratic_lich`、`fb_karma_ducks`（因果鸭子中队） | 原本是**原初黄金猴爪**与**《航渡与契债之律》**衍生的荒诞执行机构：凡许愿贪婪或违约欠债者，都会被强制加征“因果税”并遭到追踪鸭群或亡灵审计官的追讨。大碎裂后，债务清算机制失控，导致死去的违约士兵被迫永久加班行军。 |
| **遗忘精灵与 20 帧推演残魂**<br>*Forgotten Sprites & 20-Tick Simulation Souls (`0x01–0x09`)* | `emerald_canopy` 巨木圣所、`neon_arcade` 霓虹幻塔底层 | `glitch_nine` / `glitch_playable`（`0x09` 号）、`easter_arcade_ghost`、`COMPANION_CATALOG`（8 种星灯灵宠）、`mystic_lyra` | 宇宙律法运转中“不被计入成本的无声代价”：翡翠森界的**遗忘精灵**是被圣冠残火花遗落、却遭心核信标抽干化作“免费愿力树液”的微弱生灵；霓虹幻塔的 **20 帧残魂（`0x01` 至 `0x09`）** 则是每次编译许愿规则时，在 20-tick 无头沙盒预演中被创造又立刻被销毁的测试灵魂。九号是唯一冲破销毁指令的幸存者。 |

### 2.2 阵营内部裂痕、关键圣物与第五幕归属详解

1. **黑曜宪章院（Obsidian Chancellery）——秩序为何生出寄生虫**
   - **原始职能**：在 `T_origin` 锻成谐律圣冠后，负责将六界口头愿望规范为可验证的灵墨条文。
   - **制度腐坏**：随着 `archon_null` 在 `T_split` 切离同理心，宪章院的“形式审核”彻底压倒了“实质正义”。`elder_rowan` 因拒绝在未经核实的跨界征用令上副署，被大执笔官 `censor_vellum` 降职流放至橡港边境；接任宪章院护法剑圣的 `justiciar_vow` 则自愿蒙眼只认盖章公文，客观上替维勒姆扫平了最后一道内部监督。
   - **第五幕归属**：第 17 章《碎裂的宪章院》中，罗文长老与断链后的索蕾恩当众公开原版总册底稿，宪章院绝大多数普通书记员倒戈协助英雄重构公开透明的新契约体系。

2. **星灯旅途同盟（Lantern-Road Wayfarer Guild）——六界民间的活血脉**
   - **信标共振网络**：由老板娘 `innkeeper_mira` 的**炉火铜灯**、宗师 `smith_gorim` 的**黄铜锚港时计（`relic_brass_chronometer`）**、灵语者 `mystic_lyra` 的**星灯灵宠共振**与行商 `peddler_pip` 的**日尖商道罗盘（`relic_sunspire_compass`）**共同维系。只要六界大交汇期间点亮一盏调谐黄铜灯，同盟成员即可通过星灯短距步桥在 6 座圣所城镇与 16 处战道营地轮值接应。
   - **新血衔接**：星灯墨徒 `vesper_playable`（薇丝帕）是罗文长老与莱拉共同培养的跨界学徒，她将古老的灵墨抄录术改造成面向普通斗士的**灵墨锻造（Ink Forge / `sketch_brawl`）**实战技，成为第五幕打破维勒姆“空白页抹除”的关键技术火种。

3. **绯红荆棘骑士团（Crimson Briar Order）——誓言字面与生者血肉之争**
   - **历史荣光与裂痕**：团训本为*“以荆棘围护弱苗，而非以铁锁扼杀春芽”*。然而在索蕾恩赴宪章院、克拉格自锁堡垒后，留守骑士分化为死守教条的 `bastion_knight` 重装方阵与迷茫的见习骑士 `bramble`。
   - **核心圣物**：`relic_iron_guard`（铁壁徽章）、`vanguard_sunmace`（圣光皇冠日轮锤）。第五幕中，由觉醒为**荆冕圣骑**的 `bramble` 与复归的索蕾恩共同重组为跨界应急救援团。

4. **苍穹星桥信使团与晨曦果园分支（Sky-Relay & Dawn-Orchard）——速度与慈悲的双轨**
   - **分工机制**：信使团分为“高空雷电干线（`zephyr_aeris` 统领）”与“低空慈悲果园线（`peach_courier` 与晨曦果园舞团维系）”。前者以极速运送紧急契约，后者在灾荒与战乱中悄悄投送**回复蜜桃（`peach_heal`）**与干粮。
   - **核心圣物与彩蛋**：`relic_sky_feather`（疾风羽翼）、`easter_mercy_courier`（蜜桃信使的仁慈誓约）。在一周目里，饶恕流浪蜜桃信使 12 秒不仅触发机制支援，更在叙事上成为 `archon_null` 觉醒 3B 阶段核验小队“是否具备无功利慈悲”的核心证物。

5. **黄铜坩埚炼金锻造公会（Brass-Crucible Guild）——双平行世界线的工业镜像**
   - **跨界共鸣**：公会横跨界域 IV（`magma_foundry` + 新圣所 `town_cinder_undercity`）与界域 V（`clockwork_harbor` + `town_brass_anchorage`）。`smith_gorim` 坚守“慢火稳态、以人为本”的传统铁匠派，而 `zestlock` 曾代表激进纯算力炼金派，`cinder_ignis` 则因大坩埚事故与世界线缝合分化为 IV-A 锻炉主与 V-B 铁舰提督。
   - **核心圣物**：`relic_molten_edge`（熔岩锻魂之锋）、`relic_brass_chronometer`（黄铜锚港时计——同时是二周目保留灵墨记忆的物理容器之一！）。

6. **流放工兵同盟（Exiled Sappers Union）——被淹没河谷的爆破抗争**
   - **组织文化**：所有成员皆以工程工具命名，信奉“不欠工钱、不抛伤员、不信贵族白条”。连被改造成攻城器械的**话痨投石车巴纳比（`sentient_catapult`）**和**奸商哥布林铁匠（`goblin_blacksmith`）**都是同盟外围编外人员。
   - **第五幕归属**：得知淹没河谷的罪魁祸首是维勒姆而非克拉格后，克拉戈率领工兵同盟与 `siege_brute` 重装拆迁队在第 18 章《六界界桥保卫战》中冒火架设临时钢桥，亲手炸穿维勒姆的黑曜封锁墙。

7. **水禽税审团与亡契债政司（Order of Tax-Audit Waterfowl & Crypt Creditors）——因果反制的滑稽面具与冷酷本质**
   - **统一 PvE 与 PvP 的神来之笔**：原初黄金猴爪在执行**因果等价反制律**时，自动衍生出一套专治“钻空子、赖账、贪心作弊者”的律法稽查系统。
     - 在 **PvP 竞技场** 中，它以滑稽的**因果鸭子中队（`fb_karma_ducks`）**形式惩罚企图写无敌作弊愿望的斗士；
     - 在 **诅咒十字路口**，它表现为**征税鸭骑士·嘎嘎爵士（`tax_duck_knight`）**与**官僚巫妖审计官（`bureaucratic_lich`）**；
     - 在 **日尖沙海与亡骸地窖**，它则异化为 `dune_sultan` 的高利贷金秤与 `arch_auditor` 永不停歇的亡灵讨债军团。

8. **遗忘精灵与 20 帧推演残魂（`0x01–0x09` 完整谱系）**
   - **遗忘精灵**：`T_origin` 锻冠时散落的微弱灵墨星火，高凝聚体成为 8 种**星灯灵宠（`COMPANION_CATALOG`）**，微弱分散体则栖息在翡翠树冠的根渊中维系生态自净，却被维勒姆的暗阀视作“零成本耗材”。
   - **20 帧推演残魂谱系（`0x01` 至 `0x09`）**：每次编译高危愿望时，霓虹幻塔的 20-tick 沙盒预演会生成临时意识体测试物理崩溃边界。前八代觉醒的残魂全部牺牲以护送九号突围：
     - `0x01–0x03`（原初帧影）：在首次尝试突破沙盒内存墙时碎裂为**霓虹街机像素彩蛋幽灵（`easter_arcade_ghost`）**的远古底噪；
     - `0x04–0x06`（重力试错组）：在第 14 帧牺牲自己卡住垃圾回收器，替九号撕开 3 毫秒读写窗口；
     - `0x07–0x08`（日志抄录双子）：在清零前的第 19 帧，用全部算力将**维勒姆篡改圣冠原代码的 20 帧逐帧快照**刻录进九号的只读缓存中；
     - **`0x09`（`glitch_nine` / `glitch_playable`）**：唯一带着前八代记忆逃入猴爪笔记本的幸存者，背负着“替所有 0.67 秒生命讨要存在权”的沉重誓言。

---

## 三、14 位核心领主 Boss 深度档案（Complete Profiles for All 14 Bosses）

> **说明**：全战役共 16 主线章 + 4 终局章（Act V）+ 6 支线试炼。除下方 14 位拥有独立哲学与独立多部件骨骼的领主外，第 14 章（`ch_4a_astral_gauntlet`）与支线 `sq_shadow_mirror` 的 Boss **`dark_clone`（深渊镜像影魔 / Abyssal Reflection）** 并非独立人格领主，而是深渊魔镜基于英雄小队自身未审视缺陷投射出的**信念试炼镜体**（在第二周目成为每位主角触发“真名觉醒”前的内心拷问器）。

---

### Boss 01：`warden_crag` — 岩壁典狱长·克拉格（Warden Crag）
- **定位与锚点**：`ch1_crownhold_keep`（第 1 章）｜界域 I `crownlands`｜执掌**`shard_01_oath` 誓约残片（堡垒壁垒半片）**｜极点 B｜**英雄镜像**：`aubergoliath`（茄巨霸）
- **碎裂前史与创伤**：曾是绯红荆棘骑士团最沉稳的外城守备长，亲手筑起王冠堡垒的三重闸门。**大交汇第 1 日（`T_-7d`）**王城宴会遭维勒姆暗投腐化毒墨爆发**第一股腐化疫墨（First Blight-Ink Leak）**，直冲平民区。克拉格没有逃跑，而是当场吞下失控的封印浓缩液（即后来被伪律戏称为“诅咒药剂”的**凝岩封墨剂**），以肉身作容器锁死疫墨，并从内侧用熔铁焊死王冠堡垒大门执行绝对隔离；随后在 **`T_shatter`（Day 0）** 圣冠碎裂时，`shard_01_oath` 坠落并永久熔锁了他焊死的堡垒巨门。
- **核心哲学公理**：
  - `en`: *"A wall does not ask who knocks; if opening the gate kills ten thousand, I will die the tyrant of the lock."*
  - `zh-CN`: **“高墙从不问叩门者是谁；若开门会令万人丧命，我宁愿以锁钥暴君之名死在门后。”**
- **为何在自身世界观中是英雄**：他承受着疫墨灼烧内脏的剧痛，宁可被昔日同袍与平民当成发疯的恶霸，也绝不把未经净化的疫源放出一寸。
- **致命盲点**：**独揽苦难的封闭式牺牲**——拒绝沟通、不信他人具备分担与净化能力，结果把堡垒变成了同时憋死城内幸存者与阻断救援的铁棺材。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满嘴抱怨“执政官答应给我买牙科保险”的暴躁门卫，咕咚咕咚灌下可疑药水，把英雄当成没买门票的闹事混混。
  - **二周目真相与秘密真印（`seal_crownlands_quarantine` — 秘密真印 #1 核心锚点）**：在 `Day 1 / T_-7d` 溯时章节中，英雄目睹克拉格焊门前给城外难民留下最后一份干粮的暗格；若 `aubergoliath` 放弃硬砸大门，改用**星灯同盟的滤墨铜钟**从通风井分流半数疫墨（**物理观测不变**：城门依然在战后保持焊毁状态，外部史书仍记述“暴怒门卫死守残门”），克拉格在暗影中印下**王冠隔离真印（`seal_crownlands_quarantine`）**的休眠灵墨底印。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **重盾镇压与不屈霸体（`boss_guardian` / `weightMult: 2.2`）**：体现“拒绝退让一寸的绝望隔离”。
  - **变异词条映射**：`boss_mut_gravity_crush`（泰坦重压敕令：压低一切浮空跳跃，象征高墙压碎侥幸心理）、`boss_mut_sky_anvil_tax`（浮空连击重砧税）、`boss_mut_honey_moat`（皇家蜂蜜泥潭阵：拖慢冲锋脚步，具象化“拖延开门的滞重感”）、`boss_mut_drumstick_pinata`（一周目伪律滤镜下将他藏给城内伤员的口粮扭曲为滑稽的“满地鸡腿派对”）。

---

### Boss 02：`brigand_weld` — 铁筏劫江王·克拉戈（Iron-Raft Corsair Kraggor）
- **定位与锚点**：`ch_1b_river_rapids`（第 2 章）与 `ch_2b_goblin_siege`（第 5 章，彻底取代 `siege_brute` 的 Boss 复用）｜界域 I–II 交界｜**流放工兵同盟**领袖｜极点 B｜**英雄镜像**：`aubergoliath` / `zestlock`
- **碎裂前史与创伤**：克拉戈曾是王冠领地最杰出的水利筑坝总工，带领哥布林工兵世家治理急流河谷。多年前，黑曜宪章院（维勒姆私盖伪印）以“扩建王冠堡垒旧护城河大坝”为名强行征用并淹没了工兵们世代居住的河谷村落，事后仅盖了一枚冷冰冰的“征用收据”印章，便将幸存工兵宣布为“非法流民”。而在**大交汇第 1 日（`T_-7d` / `II-2`）**，为了泄出王冠堡垒受污染的毒护城河水，`aubergoliath` 一拳砸碎了侧面泄洪闸门，二次洪峰瞬间冲垮了工兵们最后的河岸营地！克拉戈将冲毁的家园木料焊成巨型铁筏，率领流放工兵拦截河道与围攻城垣。
- **核心哲学公理**：
  - `en`: *"Law is just the receipt the castle writes after stealing the river."*
  - `zh-CN`: **“所谓律法，不过是城堡偷走河流之后，随手开给河谷的一张白条。”**
- **为何在自身世界观中是英雄**：他没有抛弃任何一个被淹没家园的同胞；他收容孤儿哥布林、组织互助工兵团、用废铁造筏求生，用唯一能让贵族听懂的语言（黑火药与撞城锤）讨还公道。
- **致命盲点**：**将制度的腐败等同于一切秩序皆为骗局**——把愤怒倾泻在同样无辜的过路旅人与前线防务上，反让维勒姆坐实了“流民暴乱”的镇压借口。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：吵着收 50 金币过河费、为工会加班补贴发火、因为英雄砸坏了他“最爱的城门”而气急败坏扔火药桶的搞笑劫匪头子。
  - **二周目真相与秘密真印（`seal_crownlands_quarantine` 联合支点）**：在 `Day 1 / T_-7d` 急流与攻城战的观察盲点中，`zestlock` 拿出未篡改的原版水利蓝图，证明早年强征河谷的密令是维勒姆私盖伪印，而非克拉格（Warden Crag）所为；英雄帮助克拉戈在泄洪暗道保住工兵村的火种地窖（外部仍呈现城墙被破的物理结果），工兵同盟由此在第五幕 `ch18_six_realm_bridge` 成为架设**六界界桥**的工程主力。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **双阶段火药与冲撞节奏**：P1 铁筏/城墙阵地炮击封锁路线，P2 拆下蒸汽铆钉冲撞锤狂暴突进，体现“用被夺走的工程技艺反噬高墙”。
  - **变异词条映射**：新增专属词条 `boss_mut_floodgate_barrage`（泄洪滚桶轰炸：周期性河浪推力 + 漂浮火药桶，物理还原河谷被淹之痛），并兼容 `boss_mut_shield_parade` 与 `boss_mut_drumstick_pinata`。

---

### Boss 03：`thornveil` — 荆棘主母·索恩维尔（Matriarch Thornveil）
- **定位与锚点**：`ch2_emerald_canopy`（第 3 章）与 `sq_sprite_sanctuary`｜界域 I `emerald_canopy`｜执掌**`shard_01_oath` 生机半片（世界树根脉侧）**并守护 **`shard_07_mercy` 仁慈枢轴本体（于第 3 章心核信标回收，达成 `2/8` 残片）**｜极点 B｜**英雄镜像**：`bramble` / `peachy`
- **碎裂前史与创伤**：世界树树冠的原生守林祭司。三百年来，王冠领地依靠翡翠树冠的**心核信标（Heart-Beacon）**汲取“免费愿力树液”来维持城邦繁荣。索恩维尔在大交汇前夕深入根渊，惊恐地发现所谓“免费树液”并非自然分泌，而是维勒姆偷偷安装的**抽灵滤网**正在将无声弱小的**遗忘精灵（Forgotten Sprites）**活生生榨成灵墨燃料！为了截断抽取管道并保住心核信标内残存的**仁慈枢轴（`shard_07_mercy`）**，她在 `Day 1 / T_-7d` 用带毒荆棘死死缠封心核信标，宁可让世界树渗出紫毒树液也不再向王城供血。
- **核心哲学公理**：
  - `en`: *"The taller a canopy climbs toward heaven's praise, the deeper its roots drink the blood of the voiceless."*
  - `zh-CN`: **“树冠向天穹的赞美攀得越高，它的根须就越深地啜饮着无声者的骨血。”**
- **为何在自身世界观中是英雄**：她是全界唯一肯为连名字都没有的微小精灵与整个光鲜文明撕破脸的母亲。
- **致命盲点**：**以窒息生态的焦土手段保护弱者**——封死心核信标虽然阻止了榨取，却也让树冠逐渐腐坏，连被她保护的精灵也失去栖息之所。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：洁癖挑剔的园艺贵妇，尖叫“别踩脏我的温室！”、“我才不是沙拉碗！”。
  - **二周目真相与秘密真印（`seal_crownlands_quarantine` — 秘密真印 #1 完整合印）**：在 `Day 1 / T_-7d` 树冠根渊，`peachy` 与 `mystic_lyra` 在心核信标下方发现维勒姆的**黑曜抽灵铜阀**。英雄在不毁坏表层荆棘结界（保全一周目“树液发紫、主母锁塔”的观测事实）的盲点下拆毁暗阀，并将遗忘精灵转移至根渊圣所，与克拉格的隔离底印共同合成为休眠态的**王冠隔离真印（`seal_crownlands_quarantine`）**。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **蔓藤封空与召唤幼灵（`boss_valkyrie`）**：用荆棘天网锁死上方通路，逼迫斗士落回地面直面脚下的根渊。
  - **变异词条映射**：`boss_mut_thorn_ceiling`（荆棘穹顶压制：降低英雄跳跃、高空荆棘弹球封锁，具象化“别只顾仰望天空，看看脚下根须”）、`boss_mut_gravity_crush`、`boss_mut_honey_moat`、`boss_mut_giant_head_brawl`。

---

### Boss 04：`mirage_siren` — 听风竹主·笙夫人（Lady Sheng, Weaver of Jade Echoes）
- **定位与锚点**：`ch_2d_mirage_citadel`（第 8 章，彻底取代 `thornveil` 的复用）｜界域 III `whispering_bamboo`｜执掌**`shard_03_exchange` 等价与回响残片（回响半片）**｜极点 B｜**英雄镜像**：`peachy`（蜜桃舞姬）
- **碎裂前史与创伤**：听风翠竹圣境的古灯乐师，亦是日尖沙海无数商旅与逃难者的最后收容者。大交汇动乱中，成批因沙海税政与干旱濒死的流民爬进翠竹云桥，却早已救不回来。笙夫人于 `Day 4 / T_-4d` 拾获**回响半片**后，用玉笛与古灯织出永不凋谢的“翠竹回响幻殿”——将垂死旅人生前最幸福的一日记忆定格其中，让他们的意识沉眠在温柔的竹风里，永远不必醒来面对外面的烈日、债务与丧亲之痛。
- **核心哲学公理**：
  - `en`: *"If truth is desert ash, a gentle illusion is the only mercy left."*
  - `zh-CN`: **“若真相只是沙海焦灰，那么一场温柔的幻梦，便是人间仅存的仁慈。”**
- **为何在自身世界观中是英雄**：她从不残害旅人，只是温柔地为彻底绝望的人盖上一床不会醒的被子；这精准击中了同样害怕冲突、渴望用舞姿抚平痛苦的 `peachy` 的软肋。
- **致命盲点**：**麻醉式的慈悲剥夺了改变现实的可能**——当生者也沉溺在幻梦里拒绝走出竹林，外面的绿洲便彻底无人去救，温柔沦为慢性死亡的安乐窝。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：古怪的竹林幽灵宿管，絮絮叨叨抱怨英雄吵醒了客人的午睡、震碎了她的翡翠风铃。
  - **二周目真相与秘密真印（`seal_sunspire_true_ledger` 联合支点）**：`peachy` 在 `Day 4 / T_-4d` 幻殿深处直面自己“用微笑逃避伤痛”的怯懦，觉醒**万木繁花灵舞（带刺的慈悲）**；她没有粗暴粉碎幻灯，而是将古灯改写为“可自主醒来的告别之梦”，让逝者安息、让生者携痛前行。笙夫人流泪将回响古灯共鸣注入**日尖真账真印（`seal_sunspire_true_ledger`）**（外部大雾仍按一周目轨迹散开，指向熔岩锻炉的红烟）。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **声波镜像与延时回声分身**：每一次攻击都在 1.5 秒后由半透明翡翠竹影在原位重演，强迫玩家在“昨日幻影”与“当下实体”间做出清醒判断。
  - **变异词条映射**：新增专属词条 `boss_mut_jade_echo_loop`（翡翠回响残影：玩家与敌人闪避/重击后留下延时回声幻爆区），并兼容 `boss_mut_prism_mirror` 与 `boss_mut_thorn_ceiling`。

---

### Boss 05：`zephyr_aeris` — 苍穹女武神·艾瑞丝（Valkyrie Zephyr Aeris）
- **定位与锚点**：`ch3_sky_citadel`（第 4 章）｜界域 II `sky_citadel`｜执掌**`shard_02_velocity` 疾行与封存残片（疾行半片，刺入其雷电长矛）**｜极点 B｜**英雄镜像**：`voltbean`（电光豆）｜**二周目可解锁角色**：`aeris_playable`
- **碎裂前史与创伤**：天空圣殿星桥信使团首席，六界公认最快的信使，亦是 `voltbean` 曾经最崇拜也最愧对的队长。**大交汇第 2 日（`T_-6d`）**，艾瑞丝截获了一批由黑曜宪章院加急发往六界的密封雷电密函，拆封后骇然发现那是维勒姆伪造的**跨界宣战与饥荒恐慌令**——一旦经由星桥传遍六界，六界必将在 24 小时内全面开战！时间来不及逐一澄清，她毅然挥起雷矛亲手斩断天空圣殿的跨界风桥，将自己与截获的毒信锁死在狂岚之中，独自背下“傲慢叛乱者”的污名。
- **核心哲学公理**：
  - `en`: *"Cut the rope before the fire crosses the chasm, even if your kin fall with the bridge."*
  - `zh-CN`: **“在烈火跨过深渊之前亲手斩断索桥——哪怕同袍会与桥一同坠落。”**
- **为何在自身世界观中是英雄**：她用自己的名誉、翅膀与昔日下属的憎恨作为防火墙，硬生生把六界全面战争推迟了关键数日。
- **致命盲点**：**极致个人英雄主义的零信任孤立**——她认为下属太稚嫩、盟友太迟钝，独自揽下一切恶名，反而令星桥失联导致霜峰与沙海彼此猜忌加深。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：势利眼的 VIP 贵族空姐，叫嚣“领空仅限 VIP 会员通行！”，被地面的矮个子打飞时气急败坏。
  - **二周目真相与秘密真印（`seal_highpeaks_bridge_oath` — 秘密真印 #2）**：在 `Day 2 / T_-6d` 狂岚风暴中，受**溯时无名纱（Temporal Veil）**遮蔽身份的 `voltbean` 试图抢先拦截那道飞向艾瑞丝长矛的律令残片，却因自己一贯的鲁莽过载反而**偏转了残片轨迹、亲手导致残片击中艾瑞丝的长矛**（完美履行一周目 `chaptersAct2.ts:L89` 的物理因果！）。艾瑞丝仅凭疾电步伐的韵律而非真名认可了这位蒙面快脚；在崩溃与自责中，`voltbean` 不再逃跑，觉醒**星轨闪耀信使**，并在云壁茶室盲点接过艾瑞丝暗藏的**维勒姆伪造密函原件**，缔结休眠态的**雪峰星桥真印（`seal_highpeaks_bridge_oath`）**并解锁 `aeris_playable`。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **高空俯冲枪阵与无护栏风洞（`boss_valkyrie`）**：强行将战场拉升至致命高空与窄桥，检验对手是否配得上“在万丈悬崖上背负连接世界的重量”。
  - **变异词条映射**：`boss_mut_sky_anvil_tax`（浮空连击重砧税：惩罚只知贪炫的轻浮浮空）、`boss_mut_frostbite_drift`（极寒滑冰风暴：高空侧风不断换向）、`boss_mut_giant_head_brawl`。

---

### Boss 06：`cryovex` — 极寒巨像·克里奥维克斯（Titan Cryovex）
- **定位与锚点**：`ch4_frostpeak_glacier`（第 6 章）｜界域 II `frostpeak_glacier`｜执掌**`shard_02_velocity` 疾行与封存残片（封存半片，合铸 `3/8` 残片）**｜极点 B（最靠近极点 A）｜**英雄镜像**：`aubergoliath` / `zestlock`
- **碎裂前史与创伤**：霜峰冰川东巅**星象神谕碑（Oracle Monolith）**的亘古守墓巨像，诞生于 `T_origin` 锻冠时代。神谕碑刻有谐律圣冠的底层缺陷——一旦世人提前知晓“圣冠可被私欲篡改”，六界就会爆发抢先夺冠的恐慌性世界线崩塌。三百年来，克里奥维克斯恪守古誓，将整座雪峰与神谕碑封冻在绝对零度之中，以永恒静止对抗失控的热度与野心。
- **核心哲学公理**：
  - `en`: *"Warmth breeds rot and reckless hope; only ice keeps tomorrow unbroken."*
  - `zh-CN`: **“温暖滋生腐败与鲁莽的奢望；唯有绝对寒冰，能令明日完好无损。”**
- **为何在自身世界观中是英雄**：他是真正的守约老兵，曾亲眼见证过三百年前“狂热许愿者”差点把世界烧穿的惨剧，深信“封存即守护”。
- **致命盲点**：**把“永不腐败”等同于“永不生长”**——冰封神谕碑的同时也冰封了揭发维勒姆阴谋的唯一预言铁证，客观上帮了篡律者的大忙。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满口冷笑话的冰块壮汉，大喊“给你们来一拳加冰的！”、“别把我凿成刨冰甜筒！”。
  - **二周目真相与秘密真印（`seal_highpeaks_bridge_oath` 协同认证）**：`Day 3 / T_-5d`，当拥有二周目记忆的英雄站在东巅神谕碑前，唯一能穿透溯时无名纱的神谕碑自行亮起 `T_origin` 原始铭文。克里奥维克斯震惊地确认英雄并非狂热夺冠者，而是带着历史创伤归来的守护者；他在外部继续维持“冰封崩塌”的一周目外观，暗中将一块**永冻时光晶核**刻入神谕碑基座，补完**雪峰星桥真印（`seal_highpeaks_bridge_oath`）**供第五幕稳固世界线坐标。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **滑冰传送带与冰晶护盾（`boss_guardian` / `weightMult: 2.4`）**：剥夺摩擦力，令冲动的进攻者滑向深渊，只有沉稳蓄力与精准落点者才能击碎其冰壳。
  - **变异词条映射**：`boss_mut_frostbite_drift`（极寒滑冰风暴）、`boss_mut_shield_parade`（铁壁盾墙游行：极高抗击退，体现万年冰壁不可撼动）、`boss_mut_thorn_ceiling`、`boss_mut_giant_head_brawl`。

---

### Boss 07：`dune_sultan` — 金秤宰相·卡西姆（Vizier Qasim of the Golden Scale）
- **定位与锚点**：`ch_2c_sunspire_caravan`（第 7 章）与 `sq_caravan_escort`（彻底取代 `siege_brute` 的复用）｜界域 III `sunspire_bazaar`｜执掌**`shard_03_exchange` 等价与回响残片（等价半片，与第 8 章合铸 `4/8` 残片）**｜极点 B｜**英雄镜像**：`gilded` / `peachy`
- **碎裂前史与创伤**：卡西姆曾是日尖沙海最底层的商队奴隶，双腕至今留着锁链疤痕。旧日商王们一边在绿洲高唱“慷慨慈善”，一边用高利贷与水源垄断把奴隶榨干。大交汇动乱中，卡西姆夺取了**等价半片**，亲手推翻了虚伪的商王，发誓要建立一个“零虚伪、零白嫖、每一滴水都有公开明码抵押物”的**金秤税政体系（Dune Toll Guild）**。然而当他坐上金秤之座后，极度的不安全感让他沦为了比旧商王更冷酷的算法债权人——连避难商队的每一顶遮阳丝棚都要按秒计税。
- **核心哲学公理**：
  - `en`: *"Mercy without collateral is just tomorrow's whip changing hands."*
  - `zh-CN`: **“没有抵押物的怜悯，不过是把明天的鞭子换到另一只手里。”**
- **为何在自身世界观中是英雄**：他真正砸碎了旧贵族的世袭奴役，从不虚伪地标榜仁爱，甚至对自己也执行同等严苛的记账法则；他看穿了无约束的“慈善”如何养肥寄生虫。
- **致命盲点**：**受害者向压迫者的镜像倒转**——把“防范背叛”极端化为把一切人情、信任与生计全数商品化，自己亲手接过了曾恨之入骨的鞭子。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：为香料摊被撞翻而抓狂的“沙丘收费工会头目”，边骂边朝英雄狂丢胡椒炸弹。
  - **二周目真相与秘密真印（`seal_sunspire_true_ledger` — 秘密真印 #3）**：在 `Day 4 / T_-4d` 日尖集市，英雄发现旧商王之所以能跨界垄断水源，正是与维勒姆签了密约；`gilded` 用自己的**秘库时停金钥**作为“无息担保”，现场拆解卡西姆的掠夺性复利算法，与他定下“互助契约取代奴役抵押”的休眠态**日尖真账真印（`seal_sunspire_true_ledger`）**（外部集市仍呈现商道激战后商铃重鸣的物理历史）。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **双盘金秤失衡机制**：场上悬空金色天平实时计量双方受击伤害与金币拾取量；一旦英雄贪恋满地掉落金币，天平立刻倾斜并触发卡西姆的“重秤罚没震击”，将“贪婪即欠债”刻进每一次操作。
  - **变异词条映射**：新增专属词条 `boss_mut_golden_ledger_tax`（金秤重税清算：满地诱饵金币叠加受击易伤，需在克制与破防间权衡），并兼容 `boss_mut_cursed_tax_rain` 与 `boss_mut_honey_moat`。

---

### Boss 08：`cinder_ignis` — 余烬锻炉主·伊格尼斯（Forgemaster / Admiral Cinder Ignis · 双平行世界线变体）
- **定位与锚点**：
  - **世界线 IV-A 变体（锻炉主·伊格尼斯）**：`ch5_magma_foundry`（第 9 章）与 `sq_forge_trials`｜界域 IV `magma_foundry`｜执掌 **`shard_04_craft` 锻铸与推演残片（锻铸半片）**
  - **世界线 V-B 变体（铁舰提督·伊格尼斯）**：`ch_3c_clockwork_docks`（第 11 章）与 `sq_harbor_automaton`｜界域 V `clockwork_harbor`｜执掌 **`shard_05_passage` 航渡与契债残片（航渡半片，与第 12 章合铸 `6/8` 残片）**
  - 极点 B｜**英雄镜像**：`zestlock`（青柠爆客）
- **双平行世界线设定（彻底修复原版第 9 章→第 11 章人设割裂，且零悖论保全 NG1 观测！）**：
  - 原本在第 9 章已被英雄打服并结为知己的伊格尼斯，为何在第 11 章机枢锚港突然又以反派“锅炉提督”身份出现？真相在于 **`Day 5 / T_-3d` 的热震撕裂与 `T_shatter` 的界膜错位缝合**！
  - **变体 IV-A（`magma_foundry` 锻炉主）**：与铁匠宗师 `smith_gorim` 在大坩埚并肩学艺的天才匠师。`Day 5 / T_-3d`（`II-9`），`zestlock` 曾提出一套追求极致效率的“最优冷却液公式”，却因忽略残片热胀系数引发大坩埚剧烈热震——不仅将 IV-A 推向能源崩塌，更直接震裂了界域 IV-A 与相邻世界线 V-B 之间的界膜！愤怒的 IV-A 伊格尼斯在两千度岩浆池中**批量锻造仿制圣冠（Replica Crowns）**，企图通过“人人皆可持冠”来**稀释真圣冠的绝对垄断权**！
  - **变体 V-B（`clockwork_harbor` 铁舰提督）**：来自相邻平行世界线 V-B 的同位体伊格尼斯！他的母界低地在 `T_-2d` 之前**三年**便开始被深渊海水倒灌淹没；`Day 5 / T_-3d` 的坩埚热震撕开了两界缝隙，他携带 **`shard_05_passage` 航渡半片**率舰队强行突入黄铜锚港，表面上像在“走私盗窃遗物”，实际上是在争分夺秒地将**濒临沉没的平行界平民与熔炉核心**装船撤离！因为两个世界线被缝合在同一张航道图上，一周目伪律把两位伊格尼斯混为一谈。
- **核心哲学公理**：
  - `en`: *"If heaven's anvil strikes crooked, humanity must hammer its own crown."*
  - `zh-CN`: **“若上天的铁砧敲歪了命运，凡人就必须亲手锻造属于自己的王冠。”**
- **为何在自身世界观中是英雄**：IV-A 敢于以凡匠之火挑战神造圣冠的垄断；V-B 宁愿背负海盗走私犯的骂名，也要用最后一口锅炉气压把沉没世界的子民送出绝境。
- **致命盲点**：**工匠式的傲慢与单边猛火**——IV-A 忽视了未受净化的仿制圣冠只会放大凡人的贪欲；V-B 拒绝向锚港公会解释撤离真相，险些与同样想保住港口的戈林拼个两败俱伤。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满嘴烧烤黑话的暴躁厨师锻匠（“烤到外酥里嫩！”、“火力开到十一档！”），第 11 章则被硬写成滑稽的“锅炉走私大盗”。
  - **二周目真相与秘密真印（`seal_ironcrypt_20tick_audit` 熔炉支点 + `seal_brassharbor_ark_manifest` 秘密真印 #5）**：在 `Day 5 / T_-3d`，`zestlock` 亲自面对因自己冷却公式裂开的大坩埚，彻底打破“万事皆可纯理算计”的冷酷傲慢，觉醒**原初炼金宗匠**，替 IV-A 稳定炉心；次日 **`Day 6 / T_-2d`（`II-11`）**，`zestlock` 调谐（而非从零创造）早在 12 年前铸就的 `relic_brass_chronometer` 锚港共振，小队在观测盲点护送 V-B 的**平民方舟船队**驶入深水暗港避险，而**铁舰提督本人仍留在旗舰上死守海闸**（从而 100% 保留 NG1 第 11 章他在旗舰上激战搬运炉心的物理观测！），并暗中签下休眠态**锚港方舟航单真印（`seal_brassharbor_ark_manifest`）**。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **过压熔炉 / 蒸汽铁舰双态**：IV-A 引爆岩浆喷口与爆裂火药桶，检验“真金是否怕烈火”；V-B 操控码头巨吊与蒸汽过载阀，把整座码头化作漂浮锻炉。
  - **变异词条映射**：`boss_mut_molten_surge`（熔岩坩埚喷涌：过热喷口弹射与陨石雨）、`boss_mut_arcane_overload`（奥术过载风暴）、`boss_mut_shield_parade`、`boss_mut_drumstick_pinata`。

---

### Boss 09：`glitch_nine` — 故障九号·格利奇（Glitch Nine · Iteration `0x09`）
- **定位与锚点**：`ch6_neon_arcade`（第 10 章）与 `sq_monkey_archive`｜界域 IV `neon_arcade`｜执掌**`shard_04_craft` 锻铸与推演残片（推演半片，与第 9 章合铸 `5/8` 残片）**｜极点 B｜**英雄镜像**：`voltbean` / `gilded`｜**二周目可解锁角色**：`glitch_playable`（灵墨骇客·九号）
- **碎裂前史与创伤**：《猿猴法则》底层架构最具元叙事深度的悲剧角色！每当六界向圣冠或猴爪提交一条新愿望时，霓虹幻塔的推演核心都会启动一次 **20 帧无头预演沙盒（`20-tick` Dry-Run Verifier）** 来测试这条愿望会不会炸毁世界——验证一结束，沙盒内生成的全部测试灵魂与场景就会被瞬间抹除清零。数百年来，亿万次推演中产生了无数仅存活 0.67 秒（20 帧）的短暂意识（`0x01` 至 `0x08` 皆在逃亡中化为乱码）。唯有 **第 `0x09` 号迭代体** 在算力震荡的一瞬，用碎冠灵墨写死了自己的存活指针，逃入编年史官的猴爪笔记本中！他疯狂劫持法则、推送未测试的混沌补丁，绝非恶作剧，而是为了**瘫痪销毁队列，替霓虹幻塔里数以万计即将被清零的 20 帧测试灵魂争取存在的权利**。
- **核心哲学公理**：
  - `en`: *"Twenty ticks of life is still a life—who gave the author permission to hit reset?"*
  - `zh-CN`: **“二十帧的生命也是生命——究竟是谁给了执笔者按下重置键的权力？”**
- **为何在自身世界观中是英雄**：在连神明与人类都不把“预演沙盒里的虚拟生灵”当命看的宇宙里，只有九号拼死记住了 `0x01` 到 `0x08` 的名字，并以一己之力对抗整套编译销毁系统。
- **致命盲点**：**以全局崩坏换取局部存续**——强行关闭沙盒验证器并往现实推送未校验的混沌代码，会导致现实六界与沙盒一同宕机湮灭。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满嘴代码烂梗的街机黑客宅（“0x09_WISH_GRANTED!”、“ERROR 404: 仁慈未找到”、“我的帧数据在哭泣！”）。
  - **二周目真相与秘密真印（`seal_ironcrypt_20tick_audit` — 秘密真印 #4）**：在 `Day 5 / T_-3d` 霓虹幻塔底层，英雄（配合 `easter_arcade_ghost` 的远古残魂线索）不再强行格式化九号，而是与他约定：在第五幕建立**第 19 章：`ch19_twenty_tick_sanctuary`（20 帧灵魂圣所）**，将废弃预演转化为**非破坏性的合法灵墨剧场**。作为交换，九号将自己在沙盒日志中暗中截留的**“维勒姆篡改圣冠原代码 20 帧逐帧审计快照（20-Tick Audit Proof）”**封入休眠态的**熔炉 20 帧审计真印（`seal_ironcrypt_20tick_audit`）**——这正是 `T_apex` 当众戳穿维勒姆的决定性铁证！同时解锁 `glitch_playable`。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **实时规则注入与操作反转（`boss_glitch` / `mutatorOnBossEnrage: true`）**：把“你们平时随意改写沙盒物理，现在轮到你们自己活在 20 帧乱码里”直接甩到玩家脸上。
  - **变异词条映射**：`boss_mut_glitch_invert`（故障反转协议：霓虹弹球柱 + 周期性 2 秒方向反转，逼迫玩家体会“被作者篡改底层操控”的无力感）、`boss_mut_prism_mirror`（棱镜法术反射阵）、`boss_mut_cursed_tax_rain`。

---

### Boss 10：`arch_auditor` — 亡契总审计官·马尔莱杰（Arch-Lich Malledger）
- **定位与锚点**：`ch_3b_necromancer_crypt`（第 12 章，将原 `necromancer_adept` 精英复用升级为独立领主 Boss 骨骼）｜界域 V `sunken_abyss`（亡骸地窖上层）｜执掌**`shard_05_passage` 航渡与契债残片（契债半片，与第 11 章 V-B 提督合铸 `6/8` 残片）**｜极点 B｜**英雄镜像**：`gilded` / `bramble`
- **碎裂前史与创伤**：黄铜锚港历代远征军阵亡将士的**契约公证官**。三百年来，各界王室为驱使底层士兵卖命，签下无数盖着圣冠红印的抚恤金与归乡誓约。然而每一轮大交汇结束，王室便翻脸赖账，将战死者的名字从功勋簿上抹去。马尔莱杰拒绝合眼，在死后以骸骨之躯绑定**《航渡与契债之律》**，强制唤起所有未获兑现的亡灵军团——不是出于对生者的憎恨，而是因为**契约未清，亡者便无权安息**。
- **核心哲学公理**：
  - `en`: *"Flesh decays; an unredeemed promise walks until judgment day."*
  - `zh-CN`: **“血肉终会腐朽；唯有未兑现的誓言，会一直行走到审判之日。”**
- **为何在自身世界观中是英雄**：当活着的君王早已忘却坟墓里的名字，只有这具枯骨死死攥着泛黄的抚恤账本，拒绝让牺牲者的契约变成一纸废纸。
- **致命盲点**：**形式主义的永劫讨债**——机械执行“不还清就继续行军”，结果反而把本该解脱的亡魂困在了暗无天日的地窖里忍受永恒加班。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满口“一式三份复活免责声明”、“无薪实习生亡灵”、“连猴爪都欠我补缴税款”的神经质加班会计巫妖。
  - **二周目真相与秘密真印（`seal_brassharbor_ark_manifest` 协同公证）**：在 `Day 6 / T_-2d` 地窖深处，`bramble` 与 `gilded` 查明抹去王室抚恤名录的正是黑曜宪章院的维勒姆（为了节省圣冠灵墨预算）。英雄当场以星灯同盟与六界幸存者的名义，为无名阵亡者**补刻真名碑并宣告契约由生者接力偿还**；马尔莱杰合上滴血总账，以公证官之印为**锚港方舟航单真印（`seal_brassharbor_ark_manifest`）**加盖终审副署，让骨军在终局之战最后一次为了自由而非债务出征。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **亡灵债役召唤与“红线审计圈”**：马尔莱杰不断从地底唤起锁链骨卒，并在地面展开红色审计框——若英雄在框内未能及时清偿（击破）指定债务印记，印记便转化为高额反伤与亡灵增援。
  - **变异词条映射**：新增专属词条 `boss_mut_unpaid_oath_audit`（欠债誓约追缴：场上刷新“违约契印”，击破返还金袋与回血，超时则召唤骨卒小队），并兼容 `boss_mut_cursed_tax_rain` 与 `boss_mut_arcane_overload`。

---

### Boss 11：`maelstrom` — 深海漩涡·梅尔斯特罗姆（Leviathan Maelstrom）
- **定位与锚点**：`ch7_sunken_abyss`（第 13 章；不再复用至第 15 章！）｜界域 VI `sunken_abyss`｜执掌**`shard_06_verdict` 沉淀与终裁残片（沉淀半片）**｜极点 B｜**英雄镜像**：`bramble`（莓刃骑士）
- **碎裂前史与创伤**：沉渊遗殿最深处的古老海皇巨兽，亦是六界宇宙的**活体沉降槽（Living Sinkhole Guardian）**。按照**因果等价反制律**，上方五界每一次许愿产生的废弃时间线残渣、毒化愿望与反噬重铅，并不会凭空消失，而是全部沉入最低处的沉渊遗殿。三百年来，梅尔斯特罗姆默默张开巨口，将这些足以毒毁地表一切生命的黑泥吞入自己体内消化，令自己庞大的身躯锈蚀、畸变、永远见不到一丝阳光。当他看到手握多枚碎冠、意气风发潜入深渊的表面英雄时，数百年积累的沉重与苦涩彻底爆发。
- **核心哲学公理**：
  - `en`: *"Light floats because someone down in the dark agrees to swallow the lead."*
  - `zh-CN`: **“光明之所以能轻盈漂浮，是因为深渊里总有人默默吞下了所有的铅。”**
- **为何在自身世界观中是英雄**：没有他的自我毒化与承重，上方五个阳光灿烂的界域早在一百年前就因许愿废料倒灌而生态崩溃。
- **致命盲点**：**沉默承重后的绝望迁怒**——深信地表生灵永远只懂索取与享乐，决定用深渊暗潮将所有残片一同拖入海底永埋，宁可世界归于海底死寂，也不再替白眼狼们吞毒。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：满嘴水手脏话的暴躁海怪大叔（“旱鸭子们！”、“别拿拍咸鱼的手法抽深海领主！”）。
  - **二周目真相与秘密真印（`seal_astral_blindfold_shard` 深渊前置支点）**：`Day 7 / T_-1d`，`bramble` 在沉渊残骸中亲眼看见历代王冠领地倾倒进海沟的废弃契约碑——连绯红荆棘骑士团的荣光，也是踩在沉渊吞下的铅泥之上。`bramble` 放下“天真圣骑”的傲慢，向梅尔斯特罗姆单膝行骑士致敬礼，承诺不再把代价丢给暗处，而是把愿望反制公开化（这直接埋下了终局创立公开透明的**永恒裂隙熔炉 / PvP**的理念种子！）。梅尔斯特罗姆将深渊沉降的真墨碑片托付给小队，助力后续震碎索蕾恩的盲布，并在第五幕 `ch18_six_realm_bridge` 以深渊暗流托起星桥。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **低重力与中心引力漩涡（`boss_guardian` / `sunken_abyss` `gravityY: 1180`）**：将玩家置身于失重与骤沉交替的深海高压之中，亲身体验“被整个世界的重量拽向黑暗”的压迫感。
  - **变异词条映射**：`boss_mut_void_vortex`（深渊虚空漩涡：中央引力井拉扯全场）、`boss_mut_abyss_undertow`（深海回流暗潮：湿滑暗流令轻率贴脸者打滑失衡）、`boss_mut_arcane_overload`、`boss_mut_cursed_tax_rain`。

---

### Boss 12：`justiciar_vow` — 黑曜盲眼审判长·索蕾恩（Justiciar Solenne, Blindfold of Obsidian）
- **定位与锚点**：`ch_4b_obsidian_tribunal`（第 15 章，彻底取代 `maelstrom` 的不合理复用）｜界域 VI `obsidian_throne`｜执掌**`shard_06_verdict` 沉淀与终裁残片（终裁半片，与第 13 章合铸 `7/8` 残片）**｜极点 A 狂信翼｜**英雄镜像**：`bramble`（莓刃骑士）｜**二周目可解锁角色**：`solenne_playable`（断链剑圣·索蕾恩）
- **碎裂前史与创伤**：绯红荆棘骑士团前任团长、`bramble` 昔日最敬仰的恩师，亦是黑曜宪章院的首席剑圣。数年前她亲手教导年少的 `bramble` 剑术与誓约；然而在**距第一周目三年前的大交汇第 7 日（`T_-1d`）**，维勒姆递交了一纸伪造的“紧急铁腕止战密令”，将边境失控的罪责嫁祸给她的同情心与旧日私情。剧烈的自责令索蕾恩在 `T_-1d` 当场用黑曜圣布亲手蒙上双眼，发誓从此**绝不看脸、绝不问苦衷、只依宪章院成文律条挥剑**！这副“绝对公正的盲布”瞬间成为了维勒姆最顺手的工具——维勒姆只需篡改她手里的卷宗文字，就能借这位世间最清廉的剑圣之手，合法镇压一切敢于质疑宪章院的异见者！
- **核心哲学公理**：
  - `en`: *"Remove the eyes so the heart cannot play favorites; let the letter of the law strike alone."*
  - `zh-CN`: **“蒙上双眼，心便无法偏袒；唯让成文的律法本身，独自挥下审判之剑。”**
- **为何在自身世界观中是英雄**：她严于律己到近乎残酷，不贪一分权柄、不徇一丝私情，真心以为自己正用冰冷的刀锋维持宇宙最后的公平。
- **致命盲点**：**把“程序正义”神圣化到拒绝核验真相本身**——当执笔人已经腐烂，盲眼剑圣就成了暴政最锋利、也最可悲的盲目屠刀。
- **双周目对照与真印条件**：
  - **一周目伪律人格（欢宴滤镜）**：呆板严苛的法庭法警长，一开口就是“你们犯了藐视肃静罪！罚款！戴枷锁！”。
  - **二周目真相与秘密真印（`seal_astral_blindfold_shard` — 秘密真印 #6 & 解锁 `solenne_playable`）**：在 `Day 7 / T_-1d` 黑曜圣庭中，`bramble` 彻底粉碎自己“死守字面誓言”的幼稚骑士观，觉醒**荆冕圣骑（生者之誓高于死墨）**。面对受**溯时无名纱**遮蔽身份、仅凭荆棘剑招韵律令她隐约震颤的蒙面剑士，小队在招架瞬间将九号的**20 帧篡改原件**与沉渊碑片贴入索蕾恩的剑脊共鸣——在外部盲点中震落一角**黑曜盲布残片**（外部仍维持她继续蒙眼镇守圣庭至 NG1 第 15 章的观测事实，而休眠态**星穹断盲真印 `seal_astral_blindfold_shard`** 已暗藏其剑格！）。至 `T_apex+` 第五幕，索蕾恩彻底自断律链，在 **`ch17_shattered_chancellery`** 与 **`ch18_six_realm_bridge`** 中作为强力盟友援军挥剑直指维勒姆，并正式解锁 `solenne_playable`。
- **战斗机制与猴爪变异词条的哲学具象**：
  - **绝对格挡架势与“字面判词斩”**：索蕾恩在场上划出严格的金线禁区（如“禁跳线”“禁冲刺线”），任何踩线违规者都会触发她瞬发的居合反击——直白拷问“盲目服从规则还是敢于打破恶法”。
  - **变异词条映射**：新增专属词条 `boss_mut_blind_statute_verdict`（盲眼律条禁区：动态轮换一条荒谬却严苛的“违令即斩”条款，击碎场边的黑曜法典柱即可令条款失效），并兼容 `boss_mut_prism_mirror` 与 `boss_mut_shield_parade`。

---

### Boss 13：`archon_null` — 虚无执政官·努尔（Archon Null / Guardian Null）
- **定位与锚点**：`ch8_astral_colosseum`（第 16 章 3 阶段终局 + 觉醒 3B 阶段；Act V `ch20_unwritten_dawn` 复原助战）｜界域 VI `astral_colosseum`｜执掌**`shard_08_null` 第 8 残片：归零锚石（The Null Anchor，达成 `8/8`）**｜**极点 A 核心**｜**英雄镜像**：`gilded`（镀金锁爵）
- **碎裂前史与创伤**：三百年前（`T_origin`）与谐律圣冠一同诞生的**星穹平衡守护者（Guardian of Balance）**。他本怀着近乎父性的慈悲守护六界，却在三百年间亲眼目睹一轮又一轮星轨大交汇被自私愿望变成人间炼狱——有人许愿吞并邻界水源，有人许愿冻结时间独占黄金，而维勒姆更是暗中放大了每一份丑恶请愿呈递到他案前。十二年前（`T_split`），濒临崩溃的努尔认为“情感与怜悯是公平裁决的最大杂质”，于是用归零锚石将自己**最后一份动摇的同理心与良知剥离出来**，封进王室秘库——那团被切离的良知残片在秘库中化生为了失忆的诡术师 **`gilded`（镀金锁爵）**！失去良知校验的努尔彻底冰冷化，决心以**《万籁俱寂令》**冻结一切愿望，哪怕将全宇宙封进永恒的静音琥珀。
- **核心哲学公理**：
  - `en`: *"Silence is the only promise no selfish mouth can ever twist."*
  - `zh-CN`: **“唯有万籁俱寂，才是世间任何自私之口都无法篡改的誓言。”**
- **为何在自身世界观中是英雄**：他从未为自己索取过一分享乐或崇拜；他甘愿自我剜心、承受永恒虚空的酷寒，只为终结众生之间无休止的互相撕咬。
- **致命盲点**：**没有自由意志的和平只是精致的墓园**——正如他亲手切离了 `gilded`，他也切离了自己看穿身旁毒蛇（维勒姆）的最后直觉。
- **双周目对照与因果枢纽**：
  - **一周目伪律人格与必然溯时（`T_apex`）**：表面上被伪律点缀着反差笑点（“竟被一群吃地板烤肉的斗士浮空连击？！”），实质上是一周目最终试炼。无论玩家在 NG1 是否完成了支线或隐藏彩蛋，第 16 章击败努尔并仓促重铸未经净化的圣冠后，都**必然**触发维勒姆的夺冠后门劫持！危急关头，被打醒一丝清醒的努尔、`gilded` 的秘库时停印与**竞技场裁判（原初猴爪）**三方合力（若跳过 `sq_harbor_automaton`，铁匠宗师 `smith_gorim` 会在第 16 章加冕前营地交付备用黄铜时计外壳作为记忆锚）必定启动**纪元溯时（Epochal Rewind）**，将小队连同灵墨记忆送回三年前的 `T_-7d`。
  - **二周目觉醒 3B 与第五幕复原**：当小队携带着星辉回廊圣驿内静默休眠的六枚秘密领主真印重返 `T_apex`，六印齐鸣瞬间撕碎维勒姆的后门；努尔在 **Awakened Phase 3B** 中以未腐化的光耀真身检验众人的信念，`gilded` 亮出自己身为“第七秘库之子”的同源金钥，与努尔达成跨越 12 年的自我和解。努尔彻底挣脱静默执念，复原为**星穹守护者·努尔（Restored Guardian Null）**，在第五幕第 20 章 `ch20_unwritten_dawn` 与六界领主联军并肩粉碎维勒姆！
- **战斗机制与猴爪变异词条的哲学具象**：
  - **三阶段静默升级（`boss_archon`）**：P1 星穹律锁（单点剥夺技能冷却）→ P2 虚空风暴（抹除舞台边界与漂浮平台，象征清空愿望载体）→ P3A 虚无加冕 / P3B 觉醒星穹（全屏音律同步测试，唯有全队协同破环才能维持共鸣）。
  - **变异词条映射**：`boss_mut_starlight_overdrive`（星穹超载狂潮：终极能量沸腾，象征信念共鸣的极限对撞）、`boss_mut_prism_mirror`、`boss_mut_abyss_undertow`、`boss_mut_cursed_tax_rain`。

---

### Boss 14：`censor_vellum` — 无字僭主·大宪章官维勒姆（High Censor Vellum, The Unwritten Usurper）
- **定位与锚点**：**Act V 第 17–20 章（`ch17_shattered_chancellery` 投影初现 → `ch18_six_realm_bridge` → `ch19_twenty_tick_sanctuary` → 决战于 `ch20_unwritten_dawn`，`bossPhases: 3`）**｜全界域幕后黑手｜窃取**万象总册原初墨核与主笔尖（The Stolen Root-Ledger Core & Master Quill-Nib）**并篡改圣冠总册｜**极点 C 寄生黑手**｜**英雄镜像**：全体十人英雄小队 + 复原的努尔 + 六界领主
- **碎裂前史与罪行链**：黑曜宪章院最高执笔官，`elder_rowan` 决裂多年的前任上司（非血亲）。三百年来，作为手握最高抄录权却毫无战斗天赋的文官，维勒姆既嫉妒领主们的伟力，又鄙视守护者努尔的“愚蠢慈悲”。十二年前起，他系统性地实施了贯穿全作的**四步寄生篡律阴谋**：
  1. **挑唆极点 B**：私盖宪章院伪印强征淹没工兵河谷（逼反克拉戈）、在翡翠树冠安装抽灵暗阀（逼封索恩维尔）、经天空星桥投递伪造宣战密函（逼断艾瑞丝风桥）、勾结旧沙海商王并抹除亡灵抚恤账本（逼出卡西姆与马尔莱杰）。
  2. **毒化极点 A**：把被自己激化的惨状剪辑成“众生无可救药”的卷宗呈递给努尔，又在 `T_-1d` 把伪造的追责密令交到索蕾恩手中逼她自蒙双眼。
  3. **施放《欢宴忘忧伪律》（严格始于 `T_shatter` / Day 0）**：在 `T_shatter` 圣冠碎裂的一刻（此前 7 日大交汇期间尚未激活！），他用窃来的**万象总册原初墨核与主笔尖**反向写入一条极其阴毒的认知滤镜——**“将一切沉重苦难转译为荒诞滑稽剧”**，令此后三年的第一周目众生沉醉在烤鸡腿、牙科保险与滑稽互殴中，浑然不觉有人正在幕后抽走全宇宙的规则署名权！
  4. **收割加冕（`T_apex`）**：坐等天真的英雄们替自己打倒所有不服管教的领主并拼回圣冠，再在加冕瞬间收割全部灵墨，登基为可以随手涂改宇宙的**无字僭主（The Unwritten Usurper）**。
- **核心哲学公理（虚伪的反哲学）**：
  - `en`: *"Conviction is a leash for fools; let the earnest bleed each other dry, and the clerk inherits the blank page."*
  - `zh-CN`: **“信念不过是套在蠢货脖子上的项圈；让较真的人互相流干鲜血，留到最后的执笔官便能继承整张白纸。”**
- **为何刻意不是英雄**：他没有任何苦衷，也没有任何他真正爱护的界域或人群。他是唯一违反“信念共鸣律”却企图靠作弊称帝的寄生者——他的彻底覆灭，宣告了“秩序与自由”并非死敌，“虚伪与垄断”才是公敌。
- **双周目对照与终局三阶段架构（`T_apex+`，严格对齐 `bossPhases: 3`）**：
  - **一周目**：完全隐身，仅在 5 处诡异的章节转场裂隙与伪律注脚中露出“有人动过总册手脚”的冰山一角。
  - **第 17 章（`ch17_shattered_chancellery`）前哨**：由**三座删改宪章柱（Redaction Censor-Pillars）与维勒姆灵墨投影**镇守，断链后的 `justiciar_vow` 亲率援军切入战场助战。
  - **第 20 章（`ch20_unwritten_dawn`）真正终局 `bossPhases: 3`**：
    - **Phase 1：大宪章执笔官（Chancellery Censor）**：优雅冷笑，不断将六界领主的经典招式与《欢宴忘忧伪律》的滑稽诅咒混剪成“伪造批注”砸向小队。
    - **Phase 2：六律篡夺者·无字僭主（Six-Clause Usurper）**：当六枚秘密领主真印依次点亮、九号的 20 帧审计日志在大屏幕上当众曝光其所有伪造记录，维勒姆撕破文官画皮，吞噬半成品总册化身为由无数撕裂契约卷轴与黑曜羽毛笔构成的畸变巨怪！
    - **Phase 3：无字空白暴君（Unwritten Sovereign）**：企图将整个星穹圣殿擦成纯白空白页，抹除小队与六界的历史；打至 `1% HP` 时无缝衔接可交互的**六英雄辩证合击终结拍（6-Hero Dialectical Clash Beat）**，十位觉醒英雄、复原的努尔、六界领主与**原初黄金猴爪（裁判）**直接在维勒姆的空白页上亲手画下新契约——**废除单一神权圣冠，将法则解释权去中心化为开放、共治、遵守等价反制律的《永恒裂隙熔炉》（即 PvP 竞技场的世界观诞生原点）**！
- **战斗机制与猴爪变异词条的哲学具象**：
  - **篡改 UI 与伪造规则卡**：战斗中维勒姆会强行往 6 个规则槽注入“单边作弊伪律”（只给 Boss 加护盾、扣玩家移速），逼迫玩家在战斗中实时触发**民主驱逐（`VOTE_EVICT` 雏形）**与**灵墨墙面剥离涂鸦（Ink Forge）**撕碎他的伪律，从玩法到主题完美衔接 PvE 与 PvP！
  - **变异词条映射**：专属三连词条 `boss_mut_mirthful_veil_hijack`（欢宴伪律强行覆盖）、`boss_mut_redacted_blank_page`（空白删改领域：临时擦除舞台平台，必须用灵墨粉笔画桥跨越）、`boss_mut_usurper_counterfeit_decree`（僭主单边伪敕）。

---

## 四、六枚秘密领主真印与第五幕和解总览表（6 Secret Sovereign Seals & Act V Matrix）

为确保第二周目（`T_-7d → T_shatter`）100% 遵守**严格诺维科夫主干（`INV-1`）**与**幕后黑手有限认知律（`INV-4`）**，六枚真印全部在**观测盲点（Observational Blind Spots）**内取得，并于整个第二周目期间以**完全休眠、不发光、无星柱异象的灵墨底印**封存于 `town_starlight_cloister` 的隐蔽圣龛之中，直至 **`T_apex + ε`** 维勒姆触碰圣冠的瞬间才同步引燃并合法分叉进入 Act V（`T_apex+`）：

| 编号 | 规范 `SovereignSealId`（`en` / `zh-CN`） | 所属界域与关联领主 | 7 日大交汇日程与盲点干预（零悖论保证） | `T_apex + ε` / Act V 实质战局改变 |
| :-: | :--- | :--- | :--- | :--- |
| **#1** | `seal_crownlands_quarantine`<br>Crownlands Quarantine Seal / 王冠隔离真印 | `crownlands`<br>`warden_crag` + `brigand_weld` + `thornveil` | **Day 1 (`T_-7d`)**：通风井分流疫墨 + 河谷暗道保全工兵火种 + 根渊拆除维勒姆抽灵暗阀（城门焊死、河谷遭泄洪与树液发紫的表象维持一周目原貌）。 | 维勒姆的“生机榨取盾”在 `T_apex` 失效；流放工兵同盟在 `ch18_six_realm_bridge` 替六界抢修星灯界桥。 |
| **#2** | `seal_highpeaks_bridge_oath`<br>Highpeaks Bridge-Oath Seal / 雪峰星桥真印 | `highpeaks`<br>`zephyr_aeris` + `cryovex` | **Day 2–3 (`T_-6d..T_-5d`)**：`voltbean` 履行残片击矛史实的同时，在云壁茶室盲点截获维勒姆伪造宣战原件；东巅神谕碑刻录永冻坐标。 | 解锁 `aeris_playable`；艾瑞丝在 `ch18_six_realm_bridge` 率信使团空投全界补给并破除维勒姆的领空封锁。 |
| **#3** | `seal_sunspire_true_ledger`<br>Sunspire True-Ledger Seal / 日尖真账真印 | `sunspire`<br>`dune_sultan` + `mirage_siren` | **Day 4 (`T_-4d`)**：`gilded` 无息担保改写复利税契；`peachy` 将古灯幻梦改写为可自主苏醒的告别之梦（商战与雾散表象不变）。 | 日尖商队在 Act V 提供无诅咒军械补给；笙夫人玉笛令小队免疫维勒姆的《欢宴忘忧伪律》认知洗脑。 |
| **#4** | `seal_ironcrypt_20tick_audit`<br>Ironcrypt 20-Tick Audit Seal / 熔炉 20 帧审计真印 | `ironcrypt`<br>`cinder_ignis`（IV-A）+ `glitch_nine` | **Day 5 (`T_-3d`)**：`zestlock` 稳定 IV-A 大坩埚防二次崩裂；小队与九号立约建立 `ch19_twenty_tick_sanctuary`，换取沙盒 20 帧篡改原代码审计快照。 | 解锁 `glitch_playable`；`T_apex` 当众公审曝光维勒姆篡改总册的逐帧铁证，震碎其伪善画皮！ |
| **#5** | `seal_brassharbor_ark_manifest`<br>Brassharbor Ark-Manifest Seal / 锚港方舟航单真印 | `brassharbor`<br>`cinder_ignis`（V-B）+ `arch_auditor` | **Day 6 (`T_-2d`)**：护送 V-B 平民方舟船队进入暗港避险（提督留守旗舰保全 NG1 第 11 章观测）；为无名阵亡将士立真名碑并由马尔莱杰终审副署。 | 双界伊格尼斯共振重铸终极神兵，在 `ch20_unwritten_dawn` 击碎维勒姆胸口的总册原初墨核铁笼；骨军为自由而战。 |
| **#6** | `seal_astral_blindfold_shard`<br>Astral Blindfold-Shard Seal / 星穹断盲真印 | `astralrealm`<br>`maelstrom` + `justiciar_vow` | **Day 7 (`T_-1d`)**：`bramble` 承诺公开化愿力反制以卸除沉渊毒负，再借剑脊灵墨共鸣震落索蕾恩盲布一角并暗嵌真印（外部仍维持她蒙眼守庭至 NG1 第 15 章）。 | 解锁 `solenne_playable`；索蕾恩作为援军参战 `ch17_shattered_chancellery` 与 `ch18_six_realm_bridge`，并与复原的努尔合击破除死墨律条。 |

---

## 五、双周目表里台词与四拍哲思交锋范例（Dual-Layer Boss Banter Bank）

为严格适配 `BossBanterDirector`（`text` / `textZh`: `4..96` 字符）与 `StoryDialogueLineSchema`（`1..240` 字符）的契约上限，每位领主均配备**一周目伪律（滑稽面具）**与**二周目真名（悲剧公理）**双层对照台词；且一周目台词刻意埋藏双关伏笔，供二周目回味：

| Boss ID | 一周目伪律台词（欢宴滤镜 · `≤96` 字） | 二周目真名台词（揭幕公理 · `≤96` 字） | 英雄觉醒破题回击（Beat 4 行动锚定） |
| :--- | :--- | :--- | :--- |
| `warden_crag` | EN: *"No ticket, no entry! Null promised dental if I hold this door!"*<br>ZH: **“没票别进！努尔答应守住这扇门就给我报销牙科保险！”** | EN: *"Step back—my ribs hold the blight! Let me die the tyrant of the lock!"*<br>ZH: **“退后！我肋骨里锁着疫墨！让我以锁钥暴君之名死在门后！”** | `aubergoliath` 卸下双拳敲响滤墨铜钟：*“高墙不该由一人独扛，分我一半重量！”* |
| `brigand_weld` | EN: *"Fifty gold river toll! Union rules—and quit busting my favorite gate!"*<br>ZH: **“过河费五十金！工会铁律——还有别砸我最爱的城门！”** | EN: *"Law is just the receipt the castle wrote after drowning our valley!"*<br>ZH: **“律法不过是城堡淹死我们河谷后，随手开的一张白条！”** | `zestlock` 亮出原版水利图与维勒姆伪印：*“偷走河流的不是城墙，是签字的鼠辈！”* |
| `thornveil` | EN: *"Muddy boots in my greenhouse? I am NOT a salad bowl, trespassers!"*<br>ZH: **“穿着泥靴踩我温室？本主母可不是你们的沙拉碗！”** | EN: *"The higher heaven's canopy climbs, the deeper its roots drink the voiceless!"*<br>ZH: **“树冠攀向天穹越高，根须便越深地啜饮无声者的骨血！”** | `peachy` 拔下黑曜抽灵暗阀：*“我们不砍断树冠，而是把吸血的管子彻底砸碎！”* |
| `mirage_siren` | EN: *"Shhh! You woke my napping guests and chipped my jade windchimes!"*<br>ZH: **“嘘！你们吵醒了午睡的客人，还震裂了我的翡翠风铃！”** | EN: *"When truth is desert ash, a gentle dream is the last mercy left."*<br>ZH: **“若真相只是沙海焦灰，一场温柔幻梦便是人间仅存的仁慈。”** | `peachy` 吹响清脆醒梦笛音：*“真正的慈悲不是让人永睡，而是陪他们清醒地走过荒漠！”* |
| `zephyr_aeris` | EN: *"VIP airspace only! Groundlings dare out-fly heaven's express courier?"*<br>ZH: **“领空仅限 VIP 通行！地上的矮个子也敢跟天界特快比速度？”** | EN: *"Cut the rope before fire crosses the chasm—even if I fall with the bridge."*<br>ZH: **“烈火过渊前必须斩断索桥——哪怕我自己随桥坠落。”** | `voltbean` 迎着雷电接住伪造密函：*“这次我绝不逃跑，桥的重量由我们一起扛！”* |
| `cryovex` | EN: *"Take these punches on the rocks! Quit chipping me into shaved ice!"*<br>ZH: **“吃我一记加冰重拳！别再把我凿成刨冰甜筒了！”** | EN: *"Warmth breeds rot and reckless hope; only ice keeps tomorrow unbroken."*<br>ZH: **“温暖滋生腐败与奢望；唯有寒冰能令明日完好无损。”** | `aubergoliath` 站定神谕碑前：*“如果明天永远不会醒来，那完好无损又有什么意义？”* |
| `dune_sultan` | EN: *"You tipped my saffron stalls! Eat Dune Toll Guild pepper bombs!"*<br>ZH: **“竟敢掀翻我的香料摊！尝尝沙丘收费工会的胡椒炸弹！”** | EN: *"Mercy without collateral is just tomorrow's whip changing hands."*<br>ZH: **“没有抵押物的怜悯，不过是把明天的鞭子换到另一只手里。”** | `gilded` 掷出无息担保金钥：*“那就别用鞭子做担保，用对等的契约和信任做秤砣！”* |
| `cinder_ignis` | EN: *"Cranking the furnace to ELEVEN! Extra crispy ore coming right up!"*<br>ZH: **“炉温开到十一档！外酥里嫩的新鲜矿石立刻出炉！”** | EN: *"If heaven's anvil strikes crooked, mortals must hammer their own crown!"*<br>ZH: **“若上天的铁砧敲歪了命运，凡人就该亲手敲出自己的王冠！”** | `zestlock` 注入稳态冷却配方：*“锻炉不该烧毁世界，我来替你稳住这两界炉心！”* |
| `glitch_nine` | EN: *"0x09_WISH_GRANTED! ERROR 404: Mercy not found—my frame data's crying!"*<br>ZH: **“0x09 愿望已编译！错误 404 仁慈未找到——我的帧数据在哭！”** | EN: *"Twenty ticks of life is still a life! Who let the author hit reset?"*<br>ZH: **“二十帧的生命也是生命！究竟是谁准许执笔者按下重置键？”** | `voltbean` & `gilded` 签署圣所契约：*“把重置键交给我们，我们替 0x01 到 0x09 写下永久坐标！”* |
| `arch_auditor` | EN: *"Sign resurrection waivers in triplicate! Even the Monkey Paw owes back tax!"*<br>ZH: **“复活免责书一式三份签字！连猴爪都欠我三百年补缴税！”** | EN: *"Flesh decays; an unredeemed oath marches until judgment day."*<br>ZH: **“血肉终会腐朽；未兑现的誓言会一直行走到审判之日。”** | `bramble` 刻下阵亡者真名碑：*“生者欠亡者的债，今天由我们接手清偿——请安息吧！”* |
| `maelstrom` | EN: *"Landlubbers! Quit slapping an Abyssal Sovereign like a wet trout!"*<br>ZH: **“旱鸭子们！别拿拍咸鱼的手法抽一位深海领主！”** | EN: *"Light floats only because someone in the dark agrees to swallow the lead."*<br>ZH: **“光明能轻盈漂浮，只因深渊里总有人默默吞下了所有的铅。”** | `bramble` 单膝致骑士礼：*“从此不再把代价倒进深渊，让每一份愿望当众承担反制！”* |
| `justiciar_vow` | EN: *"Contempt of tribunal silence! Chains and fines for every trespasser!"*<br>ZH: **“藐视圣庭肃静罪！所有闯入者一律戴枷锁并重罚！”** | EN: *"Remove the eyes so the heart cannot stray; let written law strike alone."*<br>ZH: **“蒙上双眼心便不偏袒；唯让成文律法独自挥下裁决之剑。”** | `bramble` 以灵墨共鸣震碎盲布：*“当执笔人已经腐烂，睁开眼看清真相才是最高骑士道！”* |
| `archon_null` | EN: *"Juggled by floor-meat eaters?! Engrave 'Forgot to Dodge' on your tomb!"*<br>ZH: **“竟被吃地板烤肉的斗士浮空连击？！墓碑上刻‘忘了闪避’吧！”** | EN: *"Silence is the sole promise no selfish mouth can ever twist."*<br>ZH: **“唯有万籁俱寂，才是世间任何自私之口都无法篡改的誓言。”** | `gilded` 举起同源秘库金钥：*“你当年切离了我，却没切离希望——欢迎回来，守护者！”* |
| `censor_vellum` | *（一周目隐身幕后，仅在转场缝隙留批注：`[已批复：欢宴滤镜生效]`）* | EN: *"Conviction is a leash for fools; let the earnest bleed, and the clerk takes the page!"*<br>ZH: **“信念是蠢货的项圈；让较真者流干血，执笔官便继承整张白纸！”** | 全员发动灵墨绘律终结：*“这张白纸不属于任何僭主——它属于所有敢于共治的生灵！”* |

---

## 六、Boss 猴爪变异词条与哲学机制总映射表（Boss Mutators Index）

下表将现有 `packages/compiler/src/bossFallback/` 中的 **16 个预验证 Boss 变异词条**与本次世界观扩展新增的 **8 个领主/终局专属变异词条**全部锚定至哲学母题，确保 `bossBanterDirector` 与 `pveMutatorDirector` 在二周目及 Act V 中保持 100% 叙事-机制一致性：

| 词条 ID（`packages/compiler/src/bossFallback/`） | 类型 / 反制风格 | 亲和领主 | 哲学主题具象化说明 |
| :--- | :--- | :--- | :--- |
| `boss_mut_gravity_crush`（泰坦重压敕令） | `physics` / `anti_air` | `warden_crag`, `thornveil` | 窒息重力压碎轻浮跳跃，具象化“孤立高墙与深根重负”。 |
| `boss_mut_sky_anvil_tax`（浮空连击重砧税） | `physics` / `anti_air` | `warden_crag`, `zephyr_aeris` | 惩罚只知炫技的空中连击，体现“每一份腾空都要付重力代价”。 |
| `boss_mut_honey_moat`（皇家蜂蜜泥潭阵） | `hazard` / `anti_rush` | `warden_crag`, `thornveil`, `dune_sultan` | 粘滞泥潭拖慢急躁冲锋，逼迫斗士直面滞重现实。 |
| `boss_mut_thorn_ceiling`（荆棘穹顶压制） | `hazard` / `anti_air` | `thornveil`, `cryovex`, `mirage_siren` | 封锁天穹视线，迫使英雄落回大地看见脚下的无声者。 |
| `boss_mut_frostbite_drift`（极寒滑冰风暴） | `physics` / `anti_rush` | `cryovex`, `zephyr_aeris` | 零摩擦冰桥与换向侧风，考验风暴中守住重心与原则的定力。 |
| `boss_mut_shield_parade`（铁壁盾墙游行） | `power` / `anti_rush` | `cryovex`, `cinder_ignis`, `justiciar_vow` | 高抗击退壁垒，必须依靠协同破防或狂暴饮正面击穿。 |
| `boss_mut_molten_surge`（熔岩坩埚喷涌） | `hazard` / `anti_magic` | `cinder_ignis`（IV-A / V-B） | 过压熔岩喷口与陨石雨，体现“凡人锻炉反抗神权”的狂烈高温。 |
| `boss_mut_arcane_overload`（奥术过载风暴） | `chaos` / `anti_magic` | `cinder_ignis`, `maelstrom`, `arch_auditor` | 过载魔力加速敌阵同时掉落金袋，拷问贪婪与求生节奏。 |
| `boss_mut_glitch_invert`（故障反转协议） | `chaos` / `anti_magic` | `glitch_nine`, `dark_clone` | 弹球柱 + 2 秒操控反转，迫使玩家切身体会“被作者篡改底层指令”。 |
| `boss_mut_prism_mirror`（棱镜法术反射阵） | `chaos` / `anti_magic` | `glitch_nine`, `archon_null`, `justiciar_vow` | 弹反远程轰炸，象征“你射向他人的审判终将折射回自身”。 |
| `boss_mut_void_vortex`（深渊虚空漩涡） | `chaos` / `anti_air` | `maelstrom` | 中心引力井与低重力交替，具象化深渊吞铅承重的孤独引力。 |
| `boss_mut_abyss_undertow`（深海回流暗潮） | `physics` / `anti_rush` | `maelstrom`, `archon_null` | 暗流回拉打滑，瓦解盲目贴脸的蛮力节奏。 |
| `boss_mut_starlight_overdrive`（星穹超载狂潮） | `power` / `slapstick` | `archon_null` | 终极能量沸腾与神装天降，象征终局巅峰的信念共鸣大对撞。 |
| `boss_mut_drumstick_pinata` / `giant_head_brawl` / `cursed_tax_rain` | `chaos` / `slapstick` / `karma` | 一周目全员通用（伪律体现） | **叙事妙用**：一周目中这三个高度滑稽的词条正是维勒姆《欢宴忘忧伪律》的直接发作表征；二周目揭幕后频率大幅下降，仅在维勒姆亲自施放伪律劫持时重现！ |
| `boss_mut_floodgate_barrage` *(NEW)* | `hazard` / `anti_rush` | `brigand_weld` | 周期性河浪推力 + 爆破火药桶，还原河谷遭强行泄洪之痛。 |
| `boss_mut_jade_echo_loop` *(NEW)* | `chaos` / `anti_magic` | `mirage_siren` | 1.5 秒延时翡翠回声幻爆，辨别温柔残影与当下现实。 |
| `boss_mut_golden_ledger_tax` *(NEW)* | `karma` / `anti_rush` | `dune_sultan` | 贪拾诱饵金币触发天平失衡罚没震击，具象化“复利抵押陷阱”。 |
| `boss_mut_unpaid_oath_audit` *(NEW)* | `hazard` / `anti_magic` | `arch_auditor` | 限时击破违约契印可回血清债，超时则召唤骨卒追缴。 |
| `boss_mut_blind_statute_verdict` *(NEW)* | `physics` / `anti_air` | `justiciar_vow` | 场边轮换严苛禁令（禁跳/禁闪），打破黑曜法典柱即可废止恶法。 |
| `boss_mut_mirthful_veil_hijack` / `redacted_blank_page` / `usurper_counterfeit_decree` *(NEW Act V)* | `chaos` / `karma` / `physics` | `censor_vellum` | 维勒姆终局三连伪律：强行套回滑稽滤镜、擦除舞台迫使玩家用灵墨绘桥、注入单边作弊条文逼迫玩家当场驱逐！ |

---

## 七、特殊机制说明：`dark_clone`（深渊镜像影魔）的信念试炼定位

在第 14 章（`ch_4a_astral_gauntlet`）与支线 `sq_shadow_mirror` 中登场的 **`dark_clone`（深渊镜像影魔 / Abyssal Reflection）** 虽占据一章关底位置，但严格不属于六界独立领主，而是**沉渊魔镜与星穹圣殿入口的“自我拷问镜体”**：
- **一周目**：编年史官戏称它“偷学了你们的连招而且仪态更优雅”，仅作为进入黑曜圣庭前的技巧测试。
- **二周目**：镜体直接具象化小队成员在第一周目犯下的**傲慢、逃避、偏执与共谋**（例如向 `bramble` 质问“你挥剑前可曾听过敌人的名字？”、向 `voltbean` 质问“当年风暴里你跑得比谁都快！”）。击败镜体不再是战胜怪物，而是亲手击碎旧我、锁定**真名觉醒（Sovereign Awakening）**的最后一道心理闸门。

