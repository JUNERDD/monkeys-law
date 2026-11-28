# 08 — 可探索庇护镇、实体 NPC 与物理道具系统设计圣经

> **Document Scope:** Walkable Sanctuary Town Hub Architecture, Physical Cel-Vector NPCs & Living Routines, Interactive Physical Props, Tangible Key Quest Items & Visual Progression (`《猿猴法则：碎冕纪元》 / Monkey's Law: Chronicles of the Shattered Crown`)
> **Primary Pain Point Solved:** 彻底将当前基于静态 WebP 底图与四标签表单弹窗的 `apps/web/src/ui/town/TownHubOverlay.tsx` 升级为 **真实可走、可跳、可物理互动、支持 1–6 人联机同屏漫游的 2D/2.5D 手绘赛璐珞矢量庇护镇箱庭舞台**，让每个 NPC、锻造铁砧、炉火大锅、星灯灵宠树、练功木桩与传送裂隙都成为有生命、有触感的实体场景物件。

---

## 1. 架构转型：从“菜单弹窗”到“真实可探索庇护镇舞台”

### 1.1 现状痛点诊断与设计宣言

在既有代码实现中，`apps/web/src/ui/town/TownHubOverlay.tsx`（`data-testid="pve-town-hub-overlay"`）通过全屏模态对话框（`role="dialog"`）彻底遮盖了游戏 Canvas，将整个城镇抽象为一张静态图片加 4 个平面标签页（`npcs` / `inn` / `bounties` / `market`）。这造成了三重核心体验断层：

1. **操作手感骤断**：玩家刚在 60fps 2.5D 横版战道完成爽快连招，一进镇英雄角色、武器与灵宠瞬间消失，被迫切换成网页后台式点选菜单。
2. **城镇与 NPC 缺乏实体锚点**：6 位星灯旅途同盟 NPC（`elder_rowan` 等）在各镇仅以相同静态卡片头像复现，缺少站位、身材剪影、日常动作与跨界迁徙逻辑。
3. **道具与功能失去物理乐趣**：武器强化、酒馆增益、灵宠出战、悬赏接取与奇珍采购全部退化为冷冰冰的按钮扣钱，白白浪费了平台格斗与 2.5D 横版物理引擎的强交互表现力。

**核心设计宣言**：每座庇护镇都是一张运行于 `@monkeys-law/engine`（30Hz 确定性模拟）与 `arenaRenderer.ts`（60fps Canvas 2D 渲染）之上的 **安全箱庭舞台 (`PveTownStageSpec`)**。玩家操作自己的英雄自由奔跑、二段跳登上屋檐与阁楼、步入剖面透视酒馆、**用真实攻击敲打戈林的铁砧、跃起接住米拉抛出的热腾腾餐盘、在灵灯树下逗弄所有已孵化的灵宠**，最后并肩步行踏入东侧的星灯裂隙门直接出征！

### 1.2 核心空间、联机相机与 60fps 渲染不变量

| 维度 | 工程与体验硬规格 | 代码锚点与硬性约束 |
| :--- | :--- | :--- |
| **紧凑高密度尺度** | 舞台总宽 `3200px–4400px`（英雄全速单程穿越仅需 `8–12s`，每 `400–600px` 必有一个核心视觉地标与互动道具，杜绝空旷跑图）。纵深沿用 2.5D 街道平面 `minZ: -55 .. maxZ: +75`，纵向提供 **3–4 层可攀爬高度**（地下暗渠/地窖、主街大道、二层木廊/弹性凉棚、屋顶钟楼/秘密暗格）。 | 复用 `PveBeltPlaneSpec`、`PveScrollElevatedPlatform` (`packages/shared/src/campaign/scrollStageTypes.ts`) |
| **剖面透视建筑 (`Open-Cutaway`)** | **零黑屏切图进屋**。酒馆、锻坊、书馆与茶食堂定义 `cutawayZone: { x, y, w, h }`；本地玩家踏入门廊时，建筑外墙赛璐珞图层在 `180ms` 内平滑淡出（`alpha 1.0 → 0.12`），自然展现暖光壁炉、挂锅、书架与室内忙碌的 NPC。 | 纯本地渲染插值驱动，零额外网络包开销 |
| **统一手绘赛璐珞媒介** | 100% 遵循 `apps/web/src/render/mascot/celArtStyle.ts`：`CEL_INK = '#181412'` 暖黑圆角外描边（`getContourWidth(r)` = `2.6–3.6px`）、平面双色调赛璐珞阴影、严格正交 2D 侧视几何（禁止混入 3D 等距图块或独立 AI 光栅道具贴图）、统一柔和深色椭圆接地阴影 (`CEL_GROUND_SHADOW`)。 | 遵循 `AGENTS.md` Visual Direction & Art Consistency 铁律 |
| **60fps 预烘焙分层** | 4 层视差预烘焙至 `OffscreenCanvas`：L0 远景界域天幕与巨构 (`0.15x`) → L1 中景地标山峦/星盘/巨树 (`0.45x`) → L2 静态街面与建筑内景 (`1.0x`) → L3 前景檐角/吊灯剪影 (`1.18x`)。运行热路径零 per-frame 对象分配。 | 遵循 60fps 渲染预算与 `OffscreenCanvas` 静态缓存策略 |
| **联机独立漫游相机** | 不同于战斗关卡的“全队共享镜头”，庇护镇内 **1–6 名玩家 (`MAX_PLAYERS = 6`) 各自拥有独立跟随本地英雄的平滑相机**！队友在屏幕外购物或打木桩时，屏幕边缘显示带角色头像与距离箭头的轻量指引标，彻底消除联机逛街互相拉扯卡边的问题。 | 服务端同步全镇玩家位置与道具状态，客户端按 `localPlayerId` 独立取景 |
| **无友伤物理互动规则** | 镇内关闭玩家间伤害与击飞，但**全额保留所有普攻、蓄力重击、特殊技、跳跃与冲刺对物理场景道具的受击判定**（敲铁砧、打木桩、撞屋顶铜钟、踢许愿井水桶、拍飞庆典气球、灵墨墙练习绘画）。 | 攻击道具即交互，按 `E` 呼出轻量旁置抽屉（不遮挡舞台中心） |
| **三态时空外观层** | 每座城镇共享同一套地形碰撞骨架，按周目动态切换 `cycleLayer` 装饰与 NPC 编排：<br>• **`cycle1_veiled`（一周目·欢宴伪律）**：`T_shatter` 后维勒姆植入的滑稽庆典彩旗、笑脸涂鸦牌与荒诞告示，粉饰太平。<br>• **`cycle2_crisis`（二周目·`T_-7d` 大交汇前夕）**：欢宴伪律尚未植入前的真实危机——难民帐篷、未断的云桥、维勒姆刚张贴的宪章院伪造征令与篡改墨障、以及盲点暗格。<br>• **`act5_convergence`（第五幕·`T_apex+` 六界集结）**：六界幡旗共悬、和解君王的斥候进驻、终局出征盛景。 | 地形碰撞不变，仅切换静态挂件缓存层与实体脚本 |

### 1.3 `PveTownStageSpec` 核心数据结构契约

```ts
export type TownCycleLayer = 'cycle1_veiled' | 'cycle2_crisis' | 'act5_convergence';

export interface TownCutawayZone {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly facadeStyle: 'timber_inn' | 'stone_hall' | 'silk_teahouse' | 'boiler_shop' | 'harbor_tavern' | 'astral_refectory';
}

export interface TownPropPlacement {
  readonly propId: string;
  readonly kind:
    | 'anvil'
    | 'cauldron'
    | 'lantern_tree'
    | 'bounty_board'
    | 'dummy_yard'
    | 'ink_wall'
    | 'curio_cart'
    | 'wishing_well'
    | 'chronicle_stele'
    | 'rift_gate'
    | 'secret_alcove';
  readonly x: number;
  readonly z: number;
  readonly elevationTier: 0 | 1 | 2 | 3;
  readonly cycleMask?: readonly TownCycleLayer[];
}

export interface PveTownStageSpec {
  readonly townId: PveTownId;
  readonly kingdomId: PveKingdomId;
  readonly stageWidth: number; // 3200..4400
  readonly gravityMult: number; // 默认 1.0；town_starlight_cloister 为 0.88
  readonly beltPlane: PveBeltPlaneSpec;
  readonly platforms: readonly PveScrollElevatedPlatform[];
  readonly cutaways: readonly TownCutawayZone[];
  readonly props: readonly TownPropPlacement[];
  readonly caravanDockX: number; // 星灯旅途同盟车队/驳船停靠锚点
  readonly spawnX: number;
  readonly ambientAudioKey: string;
}
```

```mermaid
flowchart LR
    subgraph Engine["@monkeys-law/engine (30Hz 确定性箱庭模拟)"]
        A["PveTownStageSpec · 3200px-4400px 地形/平台/暗格"] --> B["TownActorSim · 1-6英雄 + 实体NPC作息 + 漫游灵宠"]
        B --> C["TownPropSim · 铁砧节拍/炖锅抛盘/木桩DPS/许愿井/裂隙门"]
    end
    subgraph Renderer["arenaRenderer.ts (60fps Cel-Vector)"]
        D["OffscreenCanvas 4层视差预烘焙"] --> E["Cutaway 建筑外墙180ms平滑淡出"]
        E --> F["CEL_INK #181412 实体英雄/NPC/灵宠/道具层"]
        F --> G["本地独立相机 + 世界漫画气泡 + 轻量旁置抽屉"]
    end
    C -->|"PackedPveState + TownPropDelta"| F
```

---

## 2. 六大平行界域庇护镇全景空间蓝图

为彻底补齐旧版第四界域 (`ironcrypt`) 与第六界域 (`astralrealm`) 无城镇的结构缺口，全游戏确立 **6 座风格迥异、一界一镇的可探索庇护镇**（4 座全面重构 + 2 座全新扩充）：

| # | `townId` | 城镇名称 (`en` / `zh-CN`) | 所属界域 (`kingdomId`) | 宽度 | 垂直层数 | 主题色 | 同盟停泊载具 | 常驻本地居民 (`NEW`) |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| I | `town_oakhaven` | **Oakhaven Frontier** / 橡港边境镇 | `crownlands` | `3400px` | 3 层 + 地下闸室 | `#22C55E` | 星灯橡木蓬车 | `npc_oakhaven_maren` (闸门老匠·马伦) |
| II | `town_frosthearth` | **Frosthearth Refuge** / 霜炉避风镇 | `highpeaks` | `3600px` | 4 层悬崖阶梯 | `#38BDF8` | 高山雪橇缆车 | `npc_frosthearth_tova` (雪风信鸽手·托娃) |
| III | `town_sunspire_oasis` | **Sunspire Oasis** / 日尖绿洲镇 | `sunspire` | `3800px` | 3 层 + 地下古渠 | `#F59E0B` | 彩绸风帆沙舟 | `npc_sunspire_nadir` (沙晶吹匠·纳迪尔) |
| IV | **`town_cinder_undercity`** | **Crucible Undercity** / 熔炉下城·霓虹集 *(NEW)* | `ironcrypt` | `4000px` | 4 层垂直立体 | `#F97316` | 岩浆运河铁驳 | `npc_undercity_bit` (残帧检修童·比特四号) |
| V | `town_brass_anchorage` | **Brass Anchorage** / 黄铜锚港镇 | `brassharbor` | `4200px` | 3 层 + 船坞底舱 | `#14B8A6` | 黄铜蒸汽拖轮 | `npc_harbor_brine` (锈锚舵手·布莱恩) |
| VI | **`town_starlight_cloister`** | **Starlight Cloister** / 星辉回廊圣驿 *(NEW)* | `astralrealm` | `4400px` | 4 层微低重力 | `#A855F7` | 星灯浮空圣船 | `npc_cloister_vesper` (星灯墨徒·薇丝帕) |

---

### 2.1 `town_oakhaven` — 橡港边境镇 (`Oakhaven Frontier`, `3400px`)

> **界域风貌与听觉基调**：王冠堡垒 (`crownhold_keep`) 南麓的河畔橡木边境镇。远景可见云雾中的堡垒主塔与横截山谷的巨型王室大坝；背景音是轻快的木琴小调、铁锤叮当与东码头潺潺水闸声。

```text
[x:0]                                                                                               [x:3400]
层3 (屋顶/钟楼):                     [秘密阁楼:旧大坝施工图]                [铁匠屋顶铜钟(上挑撞钟落币)]
                                           |                                        |
层2 (木廊/平台):  [哨塔瞭望台]──────[酒馆二层露台(灵宠小栖木)]      [铁匠阁楼架]────────[河岸星灯塔台]
                     |                 |        |                      |                   |
层1 (主街大道):  [西门&凯尔校场]══[罗文编年碑]══[炉火酒馆(剖面)]══[戈林露天铁砧]══[皮普货车]══[东河码头/裂隙门]
                 (悬赏+3木桩)    (诅咒许愿井)   (米拉炖锅)        (实打锻造)     (马伦闸口)   (Ch1/支线/PvP)
                 [同盟橡木蓬车]                                                             |
层0 (地下闸室):                                                                     [暗格:淹没河谷排水闸室]
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–760` | 西门校场与同盟驿站 | `warden_kael`、火漆悬赏榜、3 型练功木桩、基础灵墨练习墙、星灯橡木蓬车 | 栅栏边堆着受损的盾牌与未拆封的边境急报箱。 |
| `760–1420` | 橡心编年广场 | `elder_rowan`、罗文编年石碑、城镇诅咒许愿井 | 广场老橡树干上刻着六界通商旧年号，顶部数行字迹被人刻意刮花。 |
| `1420–2140` | 炉火酒馆 (`Open-Cutaway`) | `innkeeper_mira`、米拉炉火大锅、二层灵宠栖木、屋顶阁楼暗格 | 屋檐挂着调谐星灯；屋顶暗格里藏着被撕半截的**王室大坝蓄水蓝图**（伏笔 `brigand_weld`）。 |
| `2140–2840` | 戈林铸坊与商坡 | `smith_gorim`、实打锻造铁砧、屋顶铜钟、`peddler_pip` 奇珍货车 | 炉壁挂着两枚一模一样的师门铜徽，其中一枚被炭火熏黑并裂开（伏笔 `cinder_ignis`）。 |
| `2840–3400` | 东河闸口与星灯渡门 | `npc_oakhaven_maren`、地下排水闸室暗格、步入式星灯裂隙门 | 河水中不时漂过印着哥布林工坊徽记的断裂木筏碎块。 |

- **双周目视觉与交互蜕变**：
  - **一周目 (`cycle1_veiled`)**：满街彩旗飘扬，木牌写着*“王冠堡垒牙科保险全额补贴！”*、*“盗贼急流漂筏水上乐园！”*，木桩头戴纸折滑稽皇冠；镇民谈起堡垒封锁竟忍俊不禁。
  - **二周目 (`cycle2_crisis · T_-7d`)**：欢宴伪律尚未降临（无任何庆典彩旗），河谷笼罩大交汇第一日的琥珀暮色；码头挤满多年前被旧大坝蓄水淹没家园的河谷流民与哥布林工匠；广场石碑贴着墨迹未干的**维勒姆宪章院伪造征令**；地下排水闸室解锁盲点拾取——可找到 `brigand_weld` 遗落的工程怀表与旧村地契！

---

### 2.2 `town_frosthearth` — 霜炉避风镇 (`Frosthearth Refuge`, `3600px`)

> **界域风貌与听觉基调**：嵌入雪峰绝壁的四层石砌高山避风镇，坐落于 `sky_citadel` 云海与 `frostpeak_glacier` 永冻冰川之间。漫天斜飞的赛璐珞雪片遇巨型青铜火盆热浪打旋上升；配乐为冷冽竖琴、铜炉噼啪声与高空疾风哨音。

```text
[x:0]                                                                                               [x:3600]
层4 (云端残桥):                                              [秘密暗格:天空断桥锚桩(星轨风流)]
                                                                       |
层3 (风道悬廊):  [缆车悬顶棚]────────[疾风滑索练习道]────────────[冰晶灵灯雪松(莱拉灵宠树)]
                     |                    |                            |
层2 (暖炉高台):  [悬崖缆车站]══[托娃信鸽亭]══[青铜火盆广场]══[石穹炉火厅(剖面)]══[冰岩锻棚]══[东观星台/裂隙门]
                 (同盟雪橇车)  (信使驿牌)   (凯尔榜+木桩)  (米拉炖锅+皮普)     (戈林铁砧)   (遥望神谕碑东峰)
                                              |
层1 (热泉岩洞):                        [暗格:火盆基座地热溶洞]
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–820` | 绝壁缆车站与信鸽亭 | `npc_frosthearth_tova`、同盟高山雪橇缆车、信使速度告示板 | 驿站打卡板上最顶端刻着 `AERIS — 01:14`，下方涂鸦着歪斜的 `VOLT BEAN — 差点破纪录！`。 |
| `820–1620` | 青铜火盆广场 | `warden_kael`、悬赏榜、练功木桩、诅咒许愿井、下方热泉溶洞暗格 | 巨型火盆旁冻着一尊半融的冰雕信使；热泉溶洞内藏有焦黑的云端截获战报。 |
| `1620–2480` | 石穹炉火厅与灵灯雪松 | `innkeeper_mira`、`peddler_pip`、`mystic_lyra`（首次城镇常驻）、冰晶灵灯雪松 | 灵宠们会在雪松上用爪子拍打飘落的冰晶灯蛾，哈出白色赛璐珞小雾团。 |
| `2480–3600` | 冰岩锻坊与东观星台 | `smith_gorim`、冰岩淬火铁砧、云端断桥锚桩暗格、东侧裂隙门 | 站在东观星台可直接望见远景冰川东峰微弱脉动的**星象神谕碑**青光。 |

- **双周目视觉与交互蜕变**：
  - **一周目 (`cycle1_veiled`)**：火盆旁竖着“克里奥维克斯免费刨冰节”纸板与“天空圣殿 VIP 航班延误赔付处”玩笑牌；远景天际的黄金云桥已断成碎云。
  - **二周目 (`cycle2_crisis · T_-6d..T_-5d`)**：**远景天空圣殿的黄金云桥完好无损地横跨苍穹！** 信鸽亭满是往来疾飞的苍穹信使，老教官 `npc_frosthearth_tova` 正焦灼地试图辨认一封火漆异常的“紧急开战令”；受**溯时无名纱 (`INV-3`)** 遮蔽，托娃不会认出电光豆的真实姓名，只觉眼前蒙面电光旅人的身法与护目镜似曾相识。

---

### 2.3 `town_sunspire_oasis` — 日尖绿洲镇 (`Sunspire Oasis`, `3800px`)

> **界域风貌与听觉基调**：金沙大漠与听风翠竹交界处的碧泉绿洲广场。高饱和度彩绸遮阳篷兼具**物理弹性蹦床**功能，踩上会发出饱满鼓点并弹向高空走索；背景是清脆竹风铃、驼铃与泉水叮咚。

```text
[x:0]                                                                                               [x:3800]
层3 (高空丝绸索):                        [秘密暗格:彩绸风帆高空走索(藏红花密匣)]
                                                    |
层2 (弹性彩绸棚): [商队拱门顶]──[皮普香料篷]──[碧泉凉亭顶]──[翠竹听风阁(莱拉)]──[沙晶玻璃棚]
                     |             |             |               |                  |
层1 (绿洲石道):  [西商队拱门]══[香料市集]══[碧泉广场&许愿池]══[丝幕茶坊(剖面)]══[沙炉锻坊]══[东沙墙/金秤裂隙]
                 (同盟沙舟)   (皮普+凯尔)  (罗文碑+纳迪尔)     (米拉炖锅)       (戈林铁砧)   (通往日尖/竹境)
                                                 |
层0 (地下古渠):                           [暗格:碧泉地下古水渠(奴隶自由刻痕)]
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–900` | 西商队拱门与香料集 | `peddler_pip`（藏红花特供货车）、`warden_kael`、练功木桩、同盟风帆沙舟 | 成排的香料麻袋贴着“沙海通行税已缴 300%”的层层印章。 |
| `900–1900` | 碧泉广场与古水渠 | `elder_rowan`、碧泉许愿池、`npc_sunspire_nadir`、地下古水渠暗格 | 跳入碧泉瀑布后进入暗渠，石壁刻着多年前被解放奴隶留下的誓言与一枚残缺金秤徽记。 |
| `1900–2900` | 丝幕茶坊与翠竹阁 | `innkeeper_mira`（剖面茶坊）、`mystic_lyra`（二层翠竹灵灯树）、高空风帆走索 | 竹风铃的音高随英雄跑动速度动态变化；`peachy` 经过竹阁时飘落专属桃瓣。 |
| `2900–3800` | 沙炉锻坊与金秤东门 | `smith_gorim`（沙晶淬火铁砧）、步入式星灯裂隙门 | 东城墙外沙漠海市蜃楼中，隐约浮现听风竹林的翡翠灯影。 |

- **双周目视觉与交互蜕变**：
  - **一周目 (`cycle1_veiled`)**：挂满“胡椒炸弹狂欢节”彩旗，把残酷的商道重税与令人沉溺忘忧的竹林幻境渲染成热闹旅游集市。
  - **二周目 (`cycle2_crisis · T_-7d`)**：东城墙正被刚推翻旧商阀的起义者们架起**第一座绝对等价黄铜金秤**；绿洲边缘坐着数名从听风竹林踉跄逃出、呢喃“再给我看一眼亡儿笑容”的恍惚旅人；`npc_sunspire_nadir` 在暗渠悄悄递出看破幻境的**无色沙晶棱镜**。

---

### 2.4 `town_cinder_undercity` — 熔炉下城·霓虹集 (`Crucible Undercity`, `4000px` · NEW)

> **界域风貌与听觉基调**：全新补齐第四界域 (`ironcrypt`) 的垂直双层奇观小镇！下两层紧贴 `magma_foundry` 冷却岩浆运河与红铜锅炉，上两层托举着 `neon_arcade` 的青紫霓虹脚手架与像素广告牌。背景音是节奏感十足的合成器低音、蒸汽泄压声与锻锤交响。

```text
[x:0]                                                                                               [x:4000]
层4 (霓虹悬架):                                    [霓虹终端天台(比特四号+20帧观测窗)]──[秘密暗格:0x00废弃试炼机柜]
                                                                 | (实体蒸汽配重货梯)
层3 (管道栈桥):   [吊桥滑轨]────[皮普黑市霓虹摊]──────────[光纤灵灯树(莱拉)]───────────────[数据防洪闸顶]
                      |                |                         |                               |
层2 (炉渣夹层):   [岩浆渡船坞]══[锅炉面馆(剖面)]══[凯尔防爆岗&钢桩]══[旧徒双铁砧作坊(剖面)]══[东核心裂隙门]
                  (同盟铁驳)    (米拉大灶)       (3钢桩+灵墨墙)    (戈林+伊格尼斯裂砧)     (通往锻炉/街机)
                      |                                                  |
层1 (排渣暗道):   [暗格:废弃冷却管走私通道(青柠爆客旧公式草稿)]──────────┘
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–1000` | 岩浆渡口与锅炉面馆 | 同盟铁驳船、`innkeeper_mira`（蒸汽压力锅大灶）、下方排渣冷却管暗格 | 冷却管暗格中贴着一份被泼了酸液的**“大锻炉最优冷却公式 v0.9”**，署名赫然是 `ZESTLOCK`（直接触发青柠爆客二周目自责线！）。 |
| `1000–2100` | 防爆校场与蒸汽货梯 | `warden_kael`、重钢练功桩、霓虹灵墨练习墙、**实体可操控蒸汽配重货梯**、`peddler_pip`（三层黑市摊） | 拉动货梯青铜扳手，配重铁块哐当下降、载着全队轰鸣升上霓虹天台！ |
| `2100–3200` | 旧徒双铁砧作坊 & 霓虹天台 | `smith_gorim`（双铁砧作坊）、`mystic_lyra`（三层光纤灵灯树）、`npc_undercity_bit`（四层观测窗）、`0x00` 废弃试炼机柜 | 双铁砧左刻“戈林”、右刻被熔岩劈裂的“伊格尼斯”；四层玻璃窗内漂浮着不断生成又在 0.67 秒后归零的微型代码火花。 |
| `3200–4000` | 核心防洪闸与裂隙门 | `elder_rowan`（临时档案台）、诅咒许愿井（霓虹投币机版）、东核心裂隙门 | 城墙砖缝中偶尔闪过一道水平赛璐珞错帧线，短暂映出第五界域锚港的蒸汽烟囱。 |

- **双周目视觉与交互蜕变**：
  - **一周目 (`cycle1_veiled`)**：全城霓虹灯牌滚播“2000°C 熔岩铁板烧大酬宾”、“街机厅老板跑路全场一折”，把熔炉危机与删档悲剧遮掩成赛博嘉年华。
  - **二周目 (`cycle2_crisis · T_-7d`)**：熔炉层压力表爆红鸣笛，冷却管正不断冒出白烟；霓虹观测窗玻璃上贴满无数半透明青色线框手印（即将被删除的 `20-tick` 模拟体）；`npc_undercity_bit` 怀抱一颗勉强维持自身存在的旧黄铜灯，把一盘加密频段交给小队去唤醒 `glitch_nine`。

---

### 2.5 `town_brass_anchorage` — 黄铜锚港镇 (`Brass Anchorage`, `4200px`)

> **界域风貌与听觉基调**：第五界域 (`brassharbor`) 笼罩在咸湿海雾与巨大转动黄铜齿轮之下的机枢海港广场。中景高耸着缓慢旋转的**巨型黄铜星盘 (`Brass Astrolabe`)**，玩家可沿蒸汽喷口跳上星盘齿轮；背景音是厚重汽笛、手风琴港湾曲与齿轮咔嗒声。

```text
[x:0]                                                                                               [x:4200]
层3 (星盘齿轮层):                           [秘密暗格:黄铜星盘主轴齿轮阁]                [灯塔时计顶层]
                                                        |                                      |
层2 (栈桥吊臂):   [蒸汽起重机吊臂]──────[港口酒馆二层]──────[契债审计廊(罗文碑)]──────[液压锻造上廊]
                       |                    |                     |                        |
层1 (青铜码头):   [西干船坞(布莱恩)]══[海港酒馆(剖面)]══[星盘广场&许愿井]══[戈林液压铁砧]══[地窖降笼/裂隙门]
                  (双界断裂铁甲舰)   (米拉+皮普)       (凯尔榜+莱拉灯树)    (青铜活塞锻造)  (下亡骸窖/上星穹)
                  [同盟蒸汽拖轮]                                                            |
层0 (防波堤底舱): [暗格:藤壶密舱(双界航运舱单)]
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–1050` | 西干船坞与藤壶密舱 | `npc_harbor_brine`、同盟蒸汽拖轮、半截断裂铁甲舰、地下藤壶密舱暗格 | 断裂船体左舷刻着 `FORGE-IV-A`，右舷却自然焊接着 `ARK-V-B`——**亲眼可见的平行世界线缝合铁证**！ |
| `1050–2150` | 海港酒馆与星盘广场 | `innkeeper_mira`、`peddler_pip`、`warden_kael`、练功木桩、诅咒许愿井、`mystic_lyra`（铜枝灵灯树） | 广场地砖镶嵌着巨型黄铜潮汐刻度盘，每次潮声响起，星盘齿轮同步转过一格。 |
| `2150–3250` | 契债审计廊与齿轮阁 | `elder_rowan`、编年石碑、经蒸汽喷口跳上的星盘主轴齿轮阁暗格 | 审计廊石柱钉满泛黄的**王室逾期未还军饷契约**（直接呼应 Ch 12 亡契审计官 `arch_auditor` 的悲剧根源）。 |
| `3250–4200` | 液压锻坊与灯塔裂隙门 | `smith_gorim`（液压青铜活塞铁砧）、灯塔时计顶层、双通道裂隙门 | 裂隙门旁并立向下潜入地窖的铁链升降笼与向上通往星穹的星灯锚桥。 |

- **双周目视觉与交互蜕变**：
  - **一周目 (`cycle1_veiled`)**：码头挂着画了搞笑大胡子的“走私船长伊格尼斯通缉令”和“亡灵加班免税申报表”，手风琴奏着轻快滑稽的调子。
  - **二周目 (`cycle2_crisis · T_-2d`)**：海面雾墙撕开一道淡金色平行裂隙（源自 `T_-3d` 熔炉震荡切裂 `IV-A / V-B` 界缝），**世界线 `V-B` 的平民方舟船队**正顶着巨浪驶入深水避难航道，而**海军提督伊格尼斯本人仍留守旗舰镇守海闸**（完整保留一周目 Ch 11 历史观察！）。岸边亡契审计官的苍白灯笼封锁着街口，揭示出所谓“走私赃物”实为跨界大撤离！

---

### 2.6 `town_starlight_cloister` — 星辉回廊圣驿 (`Starlight Cloister`, `4400px` · NEW)

> **界域风貌与听觉基调**：全新补齐第六界域 (`astralrealm`) 的终局云端圣驿！凌空悬浮在 `sunken_abyss` 上升水雾柱与 `astral_colosseum` 星穹石柱之间，黑曜石地面镶嵌发光灵墨星轨，全镇享受 **`0.88x` 轻盈微低重力**。配乐由空灵合唱、星晶风铃与庄严大提琴交织。

```text
[x:0]                                                                                               [x:4400]
层4 (云端茶室):                                                                 [秘密暗格:裁判的秘密乌龙茶室]
                                                                                           |
层3 (星辉浮阶):   [深渊倒影水镜台]──────[灵墨自由绘板墙(薇丝帕)]──────[星穹灵灯古树(莱拉)]──[宪章官侧廊(暗格)]
                        |                         |                         |                    |
层2 (黑曜圣廊):   [西水雾升降港]══[星光茶食堂(剖面)]══[终裁编年祭坛(6秘印静默潜槽)]══[圣铸铁砧&零重力木桩]══[六界总星门]
                  (同盟浮空船)   (米拉+皮普终局货)    (罗文+双神谕副碑)            (戈林+凯尔)        (Ch14-20/全PvP)
```

| 区间 (`x`) | 分区名 | 核心交互道具与常驻角色 | 静默环境叙事细节 |
| :--- | :--- | :--- | :--- |
| `0–1100` | 水雾升降港与茶食堂 | 同盟星灯浮空船、深渊倒影水镜台（站上去会照出角色觉醒态剪影）、`innkeeper_mira`、`peddler_pip` | 水镜中映出的 `gilded` 倒影胸口散发与 `archon_null` 同源的暗金星辉（视觉直给伏笔！）。 |
| `1100–2400` | 灵墨绘板廊与终裁祭坛 | `npc_cloister_vesper`（灵墨自由绘板墙）、`elder_rowan`、**终裁编年祭坛（盲点帷幕下的 6 枚秘印潜槽）**、双神谕副碑 | **严格遵守 `INV-4` 盲点静默律**：二周目 (`T_-7d .. T_shatter`) 期间，嵌入祭坛盲点暗室的 6 枚秘印 (`seal_*`) 始终保持**静默无光的灵墨潜印状态**（零外泄光柱，绝不让维勒姆提前察觉）；**唯有在 `T_apex + ε` 维勒姆触碰圣冠的瞬间，六道星轨天柱方才齐鸣点燃**！ |
| `2400–3500` | 星穹灯树与圣铸校场 | `mystic_lyra`（全游戏最大星穹灵灯树）、`smith_gorim`（圣铸星辉铁砧）、`warden_kael`（零重力浮空练功桩） | 零重力浮空木桩非常适合练习空中连击与终结技派生；二层右侧为锁死的**宪章官侧廊**。 |
| `3500–4400` | 秘密茶室与六界总星门 | 屋顶暗格**裁判的秘密乌龙茶室** (`easter_referee_tearoom` 实景化)、加冕星阶与六界总裂隙门 | 破开顶部裂柱可撞见竞技场裁判正淡定沏乌龙茶，顺手送全队一壶临时增幅茶汤。 |

- **三态时空蜕变（一周目 → 二周目 → 第五幕）**：
  - **一周目 (`cycle1_veiled`)**：沿廊庄严的黑曜雕像脸上被诡异地贴着微笑庆典面具，寂静无声；宪章官侧廊紧锁。
  - **二周目 (`cycle2_crisis · T_-7d`)**：正值三百年一度的大交汇请愿盛典！回廊中挤满六界使节剪影，维勒姆的细长黑袍身影在背景柱廊间闪过掉包文书；用 `key_rowan_quill` 破开宪章官侧廊即可取得铁证 **`key_vellum_redline`**。
  - **第五幕 (`act5_convergence · T_apex+`)**：假面尽碎，六界君王旗帜并立于回廊！**复原的星穹守护者·努尔 (`Guardian Null`)** 的星光投影立于祭坛右侧，与全员觉醒斗士一同迎接 `Ch 17–20` 终局之战！

---

## 3. 实体 NPC 阵营、赛璐珞剪影规格与动态生活作息

### 3.1 星灯旅途同盟 (`Lantern-Road Wayfarer Guild`) 的跨界逻辑

6 位核心同盟 NPC 绝非“凭空克隆瞬移”。他们共同隶属 **星灯旅途同盟**，依靠 `innkeeper_mira` 世代调谐的**黄铜路标信标载具**（橡木蓬车 → 高山雪橇 → 彩绸沙舟 → 岩浆铁驳 → 蒸汽拖轮 → 星灯浮空船）沿大交汇界桥随小队逐域推进。每座城镇入口都实体停泊着该界域的同盟载具，而 16 章主线中段的 `PveScrollCampEncounter` 旅人营地正是同盟派往前线的轻装补给帐篷！

### 3.2 六大核心同盟 NPC（深化身世、赛璐珞规格与双周目弧光）

| `id` | 名称 (`en` / `zh-CN`) | 深化身世与主线暗线 | 赛璐珞剪影 & 色板 (`CEL_INK #181412`) | 镇内动态作息 & 玩家互动反应 | Cycle 1 vs. Cycle 2 对白基调对比 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `elder_rowan` | **Elder Rowan** / 罗文长老 | **核心暗线：大宪章官 `censor_vellum` 昔日的黑曜大宪章厅副执笔官（老部下）！** `T_split` 前发现上司暗改六界请愿书却遭构陷流放，从此背负卷轴筒以编年书记官身份隐姓埋名留存真相。 | 略驼背的修长斗篷轮廓，背负双层青铜卷轴筒，手旁悬浮发光鹅毛笔；苔绿 `#84CC16` 披肩 + 暖金镜片反光，高 `56px`。 | 定期擦拭编年碑、低头记笔记、偶发轻咳；玩家在其旁挥舞武器时护住卷轴缩肩，递交秘印时双手颤抖高举细看。 | **C1**: *"Before Null hoarded the shards, all six realms traded freely."* / “努尔夺走碎片前，六界曾自由通商。”<br>**C2**: *"Take my Counter-Quill—stop my former superior before he signs the blank Crown!"* / “收下破封反笔——在我昔日上司替空白圣冠落笔前阻止他！” |
| `warden_kael` | **Warden Kael** / 凯尔巡防官 | 前**绯红荆棘骑士团**巡逻队长，曾与 `bramble` 同效命于盲眼审判长 `justiciar_vow`（索蕾恩）。因厌倦骑士团盲从死板法条而卸甲护边，始终自责未能劝醒旧主。 | 宽肩重披风倒三角轮廓，斜挎火漆悬赏袋，右眼一道旧疤；琥珀 `#D97706` 护胸 + 暗红战巾，高 `58px`。 | 巡视悬赏榜、用长矛敲击木桩演示破盾；玩家在木桩打出 `15+` 连击时鼓掌喝彩，头上冒出金色 `spark` 符号。 | **C1**: *"Pick up to four wax-sealed contracts before marching out."* / “出发前最多可同时揭下四份火漆悬赏。”<br>**C2**: *"Solenne blinded herself for dead ink. Help me hand her back her eyes."* / “索蕾恩为死墨蒙蔽了双眼。帮我把清明还给她。” |
| `innkeeper_mira` | **Innkeeper Mira** / 米拉老板娘 | **古代星灯路标守火人**传人。她悬在每座酒馆门口的黄铜炉灯，其实是初代谐律圣冠锻造时分出的微型星轨锚点——唯一能在局部削弱“欢宴忘忧伪律”精神麻痹的暖火。 | 圆润温暖的围裙轮廓，珊瑚红头巾，手持比身高还长的铜汤勺；暖红 `#FB7185` 围裙 + 白色蒸汽飘环，高 `52px`。 | 剖面酒馆内搅锅、颠勺抛飞盘、偷喂路过灵宠肉丁；残血英雄走近时主动冒出红心关切气泡招手。 | **C1**: *"One hot town meal lasts the whole next expedition!"* / “一顿热乎大餐能撑完整场远征！”<br>**C2**: *"My brass lanterns don't just ward off raiders—they keep our memories awake."* / “黄铜灯驱赶的不止是劫匪——它守着我们清醒的记忆。” |
| `smith_gorim` | **Master Gorim** / 戈林铁匠宗师 | 与第四界域君王 **`cinder_ignis`（伊格尼斯）在熔岩大锻炉同门学艺的师兄**。当年因反对师弟“自铸仿冠抗衡天庭”的决绝之道而决裂，随身佩戴着裂成两半的师门铜徽。 | 矮壮宽阔的倒梯形轮廓，厚皮围裙、鼓风胡须、单臂扛方头巨锤；炽橙 `#F97316` 炉火高光 + 炭灰护腕，高 `50px`。 | 节奏感十足地敲胚（火星四溅）、擦汗喝茶；玩家上砧敲打武器时高喊号子并同步挥锤触发三重共振！ | **C1**: *"Ignis and I apprenticed at the Crucible. Knock sense back into him!"* / “我与伊格尼斯曾同门学艺。替我敲醒那倔家伙！”<br>**C2**: *"That cracked anvil is half mine. Let's forge a crown-frame that won't burn him."* / “那裂开的铁砧有我一半的错。咱们替他铸个不会灼伤他的冠座。” |
| `mystic_lyra` | **Mystic Lyra** / 莱拉灵语者 | 初代谐律圣冠锻造余烬（**星灯灵宠**）的灵脉倾听者，师承听风竹境古灵铃一脉。能借灵宠的羽毛震颤感知平行世界线的缝合裂痕与被删模拟魂的悲鸣。 | 轻盈悬浮星纱披风轮廓，头顶两盏慢旋微光星灯，脚离地 `4px` 轻浮；星紫 `#A855F7` 长裙 + 月白铃铛，高 `55px`。 | 轻摇灵铃逗弄树梢灵宠、轻抚蛋巢注灵；玩家携灵宠经过时蹲身额头轻碰，爆出温柔金色星尘。 | **C1**: *"Spirit companions are stray sparks from the first harmonious Crown."* / “灵宠伙伴是初铸和谐圣冠时散落人间的星辉余烬。”<br>**C2**: *"Hear the bells weeping? Even deleted twenty-tick sparks cry out to live."* / “听见灵铃在哭吗？哪怕只有二十帧的余烬，也渴望活下去。” |
| `peddler_pip` | **Peddler Pip** / 皮普奇珍商 | 穿梭六界的机敏行商，表哥经营着日尖藏红花商队 (`sq_caravan_escort`)。嘴上满是利润差价，暗地却用走私暗格帮六界灾民偷运救命药材与避难船票。 | 娇小圆帽配超高折叠多层货箱背包（走路摇晃），手摇黄铜招客铃；青蓝 `#06B6D4` 马甲 + 叮当挂饰，高 `44px`。 | 擦亮秘典、摇铃揽客、清点金币袋；玩家踢翻其空木箱会气急败坏跳脚，下单时秒变笑脸抛货。 | **C1**: *"If a deal smells cursed, that's the Chronicler—I just charge a fair markup!"* / “带诅咒味的是编年史官——我顶多加点良心差价！”<br>**C2**: *"Check the bottom drawer—on the house. Vellum's smuggling receipts are inside!"* / “翻最底层抽屉——算我送的。维勒姆偷运假公文的货单全在里面！” |

### 3.3 六大新增本地常驻居民 NPC（完整双语台词与叙事锚点）

| `id` | 名称 (`en` / `zh-CN`) | 所属城镇 | 赛璐珞剪影特征 | 代表性双语对白 (`en` / `zh-CN` · 严格 ≤120 EN / ≤72 ZH) |
| :--- | :--- | :--- | :--- | :--- |
| `npc_oakhaven_maren` | **Sluice-Keeper Maren** / 闸门老匠·马伦 | `town_oakhaven` | 披油布蓑衣、肩扛巨型青铜扳手的佝偻老工匠（青灰 `#64748B`）。 | **C1**: *"Funny how the dam burst right when the party started, eh?"* / “真巧，城堡刚开宴会，下游大坝就蓄满水了，哈？”<br>**C2**: *"Kraggor begged the Keep to open the sluice. The castle answered with spears."* / “克拉戈跪求堡垒开闸救村。高墙回给他的只有长矛。” |
| `npc_frosthearth_tova` | **Relay-Scout Tova** / 雪风信鸽手·托娃 | `town_frosthearth` | 戴护目风镜、肩停白羽机械信隼的银发退役教官（冰蓝 `#0284C7`）。 | **C1**: *"Fastest courier in the clouds, grounded by one bad memo."* / “云端最快的信使，竟栽在一封破公文上。”<br>**C2**: *"Masked spark-kid, stop trembling—Aeris cut the bridge to block a poisoned dispatch!"* / “蒙面电光小子，别发抖了——艾瑞丝断桥是为了拦下害死信使的假急报！” |
| `npc_sunspire_nadir` | **Glassblower Nadir** / 沙晶吹匠·纳迪尔 | `town_sunspire_oasis` | 缠赭红头巾、手托炽红吹管与琥珀透镜的瘦高匠人（暖金 `#D97706`）。 | **C1**: *"Desert heat makes everyone see extra gold on the scale!"* / “大漠热浪太重，连秤上的金子都看着重影啦！”<br>**C2**: *"Qasim broke our chains, then forged heavier ones. Take this lens into the bamboo."* / “卡西姆砸断了奴隶枷锁，却铸了更重的秤。拿这块棱镜去竹林吧。” |
| `npc_undercity_bit` | **Debugger Bit-04** / 残帧检修童·比特四号 | `town_cinder_undercity` | 轮廓带青紫扫描线微微闪烁、紧抱旧黄铜灯的赛璐珞孩童（霓虹青 `#22D3EE`）。 | **C1**: *"Don't blink! If I freeze for twenty frames, I'll forget my name!"* / “别眨眼！如果我卡住二十帧，就会忘掉自己的名字啦！”<br>**C2**: *"Nine kept the lantern burning for us. Please—tell the Crown we aren't bugs!"* / “九号一直替我们守着这盏灯。求你们——告诉圣冠，我们不是漏洞！” |
| `npc_harbor_brine` | **Quartermaster Brine** / 锈锚舵手·布莱恩 | `town_brass_anchorage` | 独腿铜义肢、叼熄灭烟斗、倚靠断船龙骨的老舵手（海青 `#0F766E`）。 | **C1**: *"Two ship names on one hull? Must be a typo from the paint boys!"* / “一条船身刻着俩船名？肯定是油漆工喝醉写串行啦！”<br>**C2**: *"This bow belongs to a drowning sea that ain't ours. Ignis wasn't stealing—he was evacuating!"* / “这船头来自另一片正在沉没的海。伊格尼斯不是走私——他在大撤离！” |
| `npc_cloister_vesper` | **Apprentice Vespera** / 星灯墨徒·薇丝帕 | `town_starlight_cloister` | 戴星轨兜帽、腰悬双色灵墨瓶、扛巨型书法毛笔的学徒（靛紫 `#818CF8`）。一周目常驻星辉回廊，二周目经 `II-1` 后支线 `sq2_ink_apprentice` 或完成 5 场 `sketch_brawl` PvP 解锁为可选斗士 `vesper_playable`。 | **C1**: *"Rowan taught me to sketch stairs from wall-ink. Care to test your brush?"* / “罗文老师教我从墙面剥取灵墨画阶梯。要来试一笔吗？”<br>**C2**: *"The red ink on Vellum's edicts isn't Crown ink—let's cross it out together!"* / “维勒姆法令上的红墨根本不是圣冠灵墨——咱们一起亲手划掉它！” |

### 3.4 全六镇 NPC 驻扎分布矩阵

| NPC ID | `oakhaven` | `frosthearth` | `sunspire` | `cinder_undercity` | `brass_anchorage` | `starlight_cloister` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `elder_rowan` | ✓ (广场碑) | — (先遣营地) | ✓ (碧泉碑) | ✓ (临时档案台) | ✓ (审计廊) | ✓ (终裁祭坛) |
| `warden_kael` | ✓ (西校场) | ✓ (火盆广场) | ✓ (西市集) | ✓ (防爆校场) | ✓ (星盘广场) | ✓ (零重力校场) |
| `innkeeper_mira` | ✓ (炉火酒馆) | ✓ (石穹炉厅) | ✓ (丝幕茶坊) | ✓ (锅炉面馆) | ✓ (海港酒馆) | ✓ (星光茶食堂) |
| `smith_gorim` | ✓ (露天铁砧) | ✓ (冰岩锻棚) | ✓ (沙炉锻坊) | ✓ (双铁砧作坊) | ✓ (液压锻坊) | ✓ (圣铸铁砧) |
| `mystic_lyra` | — (二周目访客) | ✓ (灵灯雪松) | ✓ (翠竹阁) | ✓ (光纤灯树) | ✓ (铜枝灯树) | ✓ (星穹古树) |
| `peddler_pip` | ✓ (商坡货车) | ✓ (炉厅门外) | ✓ (西香料篷) | ✓ (三层黑市) | ✓ (码头货栈) | ✓ (茶食堂侧) |
| **本地常驻居民** | `maren` | `tova` | `nadir` | `bit` | `brine` | `vesper` |

---

## 4. 物理交互场景道具与触感循环系统

每个核心城镇功能均被重构为**带碰撞盒、赛璐珞动画、联机协作反馈与无障碍回退抽屉的实体场景物件**。

### 4.1 戈林的实打锻造铁砧 (`prop_town_anvil`)

- **物理机制**：走近按 `E` 呼出轻量武器架，购入或切换军械库神兵 (`PVE_ARMORY_WEAPONS`)，武器随即**实体炽红显形于铁砧正中**。戈林高喊拍子并亮起 `3` 拍橙金共振环——玩家（或任意联机队友协同！）直接用英雄的**普攻、蓄力重击或特殊技**击打铁砧！
- **技能元素联动视觉**：物理重锤溅射炽橙铁花；`voltbean` 电弧触发蓝白电浆淬火；`zestlock` 酸液瓶激起翡翠炼金蒸汽；`gilded` 时停印让漫天火花定格 `0.3s` 后轰然绽放！
- **确定性收益**：3 拍精准敲击赋予下一场战斗前 30 秒生效的 **锋芒淬光 (`Anvil Temper`: `+8%` 破盾效率 + 专属武器赛璐珞流光拖尾)**，绝不破坏经济与数值上限。

### 4.2 米拉的炉火大锅与飞盘抛接 (`prop_town_cauldron`)

- **物理机制**：在剖面酒馆大锅旁点选 4 款经典大餐（`hearth_stew`、`stormbrew_tea`、`ember_roast`、`fortune_dumplings`），也可把地上或包里多余的苹果、烤鸡腿、藏红花**直接按键投入沸腾锅中**溅起滑稽汤柱。
- **联机飞盘仪式**：支付金币后，米拉挥舞巨型铜勺把与全队人数相等的**热气腾腾瓷盘抛向酒馆半空**！队友们各自二段跳、空中冲刺接住餐盘并冒出大口咀嚼动画与对应增益光环（漏接的盘子只会弹落木桌滚两圈，走近弯腰拾起同样生效，零挫败感）。

### 4.3 莱拉的星灯灵宠树与伙伴游乐场 (`prop_town_lantern_tree`)

- **物理机制**：所有已解锁的 **8 种星灯灵宠**（`pippin_jay`、`iron_badger`、`fang_moth`、`glint_fox`、`frost_lynx`、`truffle_pup`、`spark_owl`、`golden_paw`）以及十字路口锻造灵宠均在树冠与树根草坪**实体漫游**：`pippin_jay` 叼果子戏弄 `truffle_pup`、`frost_lynx` 在树荫打盹、`spark_owl` 围着星灯转圈。
- **实体孵蛋与吹哨换宠**：背包获得 `companion_egg` 后，树根暖巢会出现实体花纹灵宠蛋，轻拍 (`E`) 即可现场观看蛋壳裂开与雏宠首飞动画！对着任意漫游灵宠按 `E` 吹哨，它便划出一道金色星轨飞落肩头切换出战 (`equippedCompanionId`)。

### 4.4 凯尔的火漆悬赏榜、实时练功木桩场与灵墨练习墙

- **火漆悬赏榜 (`prop_town_bounty_board`)**：挂满随微风飘动的各王国火漆羊皮纸；接取悬赏 (`activeBounties ≤ 4`) 时英雄物理伸手撕纸，完成回镇时凯尔哐当盖上金色大印并从榜顶喷出金币袋！
- **三型实时练功木桩 (`prop_town_dummy_yard`)**：
  1. **稻草轻桩 (`dummy_light`)**：模拟低重量目标，用于练习浮空连段与空中追击。
  2. **铁盾重桩 (`dummy_heavy`)**：模拟高韧性/持盾精英，验证破防与蓄力重击收益。
  3. **滑轮飞靶 (`dummy_aerial`)**：沿绳索往复滑行，练习远程弹道与对空回场技。
  - 击打瞬间实时在木桩上方绘制**手绘连击数、单套总伤、击飞预测虚线轨迹与 DPS 刻度条**。
- **灵墨练习墙 (`prop_town_ink_wall`)**：绘有半透明粉笔网格的石墙，供玩家零消耗练习 `sketch_brawl` 的**剥墙省墨 `-25%` 绘械操作**（画平台、弹板、盾墙、战刃），在进入裂隙竞技场前随手热身！

### 4.5 皮普的折叠奇珍货车、诅咒许愿井与罗文编年石碑

- **皮普奇珍车 (`prop_town_curio_cart`)**：双层货架实体陈列 6 件奇珍（`curio_field_rations` 至 `curio_wayfarer_charm`）的迷你模型；敲响车头铜铃展开雨篷；购买 `curio_mystery_relic` 时皮普把火漆遗物匣高高抛起摔开，现场爆出遗物光柱供全队拾取！
- **城镇诅咒许愿井 (`prop_town_wishing_well`)**：投 `10G` 后摇把吱呀自动摇起水桶，随机产出三类轻量惊喜：① 平行世界线残纸（世界观碎片）；② 本镇限定的搞笑庆典气球帽/星尘脚印；③ 蹦出一只戴假发的**因果鸭 (`Karma Duck`)** 嘎嘎追咬投币者 3 秒后跳回井里！
- **罗文编年石碑 (`prop_town_chronicle_stele`)**：表面镂刻 8 枚碎冠残片槽与 6 枚彩蛋徽记。走过时已收集槽位按音阶顺序泛金光；按 `E` 展开编年图鉴，二周目化作**因果证据红线墙**。

### 4.6 步入式星灯裂隙门 (`prop_town_rift_gate`)

位于每座城镇东侧或高台的巨型星轨拱门，彻底替代冰冷的“出发按钮”：
- **三态星轨拨盘**（门侧物理拉杆，房主可拨动切换）：① **翡翠/金辉旋涡**（下一主线章节）；② **星紫试炼符文**（已解锁的本界域支线神龛 `sq_*`）；③ **猩红/青蓝双刃拱标**（直连 **裂隙坩埚 PvP 切磋** `standard` / `sketch_brawl` / `deck`！）。
- **全队物理集结**：英雄们步行踏入门前发光星环，人数齐备后脚下星轨 `3-2-1` 高速旋转，全队摆出冲锋跃起姿态一头扎进旋涡无缝切入战斗舞台！

### 4.7 物理交互道具状态机与联机并发规格表

| `propKind` | 触发方式 | 单次动画时长 (`30Hz` tick) | 联机多人并发策略 | 轻量化无障碍回退 |
| :--- | :--- | :---: | :--- | :--- |
| `anvil` | `E` 选武 + 攻击键敲击 ×3 | `90 ticks` (`3.0s`) | 全队可同打同一铁砧累加共振火花 | 旁置抽屉保留“一键锻造”快捷按钮 |
| `cauldron` | `E` 点餐 / 投掷食材 + 跳跃接盘 | `75 ticks` (`2.5s`) | 服务端为每位在线玩家生成独立飞盘 | 漏接 3 秒后自动落桌或自动入腹 |
| `lantern_tree` | `E` 孵蛋 / 吹哨指定漫游灵宠 | `45 ticks` (`1.5s`) | 每位玩家独立绑定各自肩头灵宠 | 旁置灵宠花名册快速切换 |
| `bounty_board` | `E` 撕榜 / 交榜盖章 | `30 ticks` (`1.0s`) | 悬赏进度全队共享，任意成员可揭榜 | 悬浮紧凑悬赏清单卡片 |
| `dummy_yard` | 任意普攻/特技/终结技 | 实时受击弹性衰减 | 支持多人合击同一木桩累计联机连招 | 无弹窗，纯 Canvas 浮动仪表 |
| `curio_cart` | 攻击摇铃 / `E` 挑选奇珍 | `40 ticks` (`1.3s`) | 全队金币池购买，遗物匣爆开全队共享 | 货架上方紧凑标签价格牌 |
| `wishing_well` | `E` 投币 (`10G`) / 攻击踢桶 | `60 ticks` (`2.0s`) | 冷却 `4s` 防刷屏，搞笑效果全队可见 | 纯趣味实体道具，无需菜单 |
| `rift_gate` | 拨杆切模式 + 步入地面星环 | `90 ticks` 集结倒数 | 全员进环即启；房主长按可强制传送 | 顶部微型“快速返回大地图”角标 |

---

## 5. 实体关键剧情道具、跨轮回证物与城镇成长变化

### 5.1 六枚秘印 (`The Six Secret Sovereign Seals` — 二周目盲点核心证物)

二周目 (`T_-7d .. T_shatter`) 中，小队遵守 **固定主干律**（不破坏一周目已目击的物理历史），在观测盲点中从六大界域君王处取得以下 **6 枚实体赛璐珞世界证物 (`SovereignSealId`)**，以**静默无光的灵墨潜印态 (`INV-4`)** 封存于 `town_starlight_cloister` 盲点暗室，直到 **`T_apex + ε`** 维勒姆触碰重铸圣冠的瞬间方才齐鸣点燃六道星轨天柱，当场击碎其篡冠阴谋！

| `SovereignSealId` | 名称 (`en` / `zh-CN`) | 物理拾取时机 (Cycle 2 盲点) | 赛璐珞实体外形 | 因果与终局作用 |
| :--- | :--- | :--- | :--- | :--- |
| `seal_crownlands_quarantine` | **Crag's Welded Gate-Key** / 克拉格的焊死城门匙 | Ch 1 二周目 (`Day 1 · T_-7d`)：从铁门泄压缝中接过 `warden_crag` 递出的焦黑断匙。 | 半截熔铁焊死的厚重铁钥，钥柄缠着染紫誓约红布。 | 实证封城系自我隔离救民；于 `T_apex + ε` 锁定**誓约与生机之律**。 |
| `seal_highpeaks_bridge_oath` | **Aeris's Singed Courier Pennant** / 艾瑞丝的焦痕信使旗 | Ch 4 二周目 (`Day 2–3 · T_-6d..T_-5d`)：于断桥云下盲点截获坠落驿旗并缔结密约。 | 焦边青蓝三角疾风旗，旗角留有维勒姆假战报火漆焦痕。 | 实证断桥乃阻断伪战报的断腕之举；于 `T_apex + ε` 锁定**疾行与封存之律**。 |
| `seal_sunspire_true_ledger` | **Qasim's Zeroed Brass Weight** / 卡西姆的归零铜砝码 | Ch 7 二周目 (`Day 4 · T_-4d`)：思辨后在 `dune_sultan` 金秤归零瞬间拾取脱落中心砝码。 | 双面天平纹实心黄铜砝码，底部深藏奴隶自由刻痕。 | 斩断压迫反转闭环；于 `T_apex + ε` 锁定**等价与回响之律**。 |
| `seal_ironcrypt_20tick_audit` | **Glitch Nine's 20-Tick Audit Core** / 故障九号的20帧审计核 | Ch 10 二周目 (`Day 5 · T_-3d`)：穿越 `20-tick` 冻结残影护住 `npc_undercity_bit` 后由九号弹出。 | 悬浮旋转的青紫晶体卡带，内部跳动 `0x09` 波形脉冲。 | **铁证核心**：保留维勒姆篡改猴爪日志的不可伪造哈希，于 `T_apex + ε` 当庭揭穿黑手！ |
| `seal_brassharbor_ark_manifest` | **Admiral Ignis's Dual-Manifest Compass** / 伊格尼斯的双界船单罗盘 | Ch 11 二周目 (`Day 6 · T_-2d`)：在 `town_brass_anchorage` 护送 Worldline V-B 平民方舟入深水港后获赠（提督本人仍守旗舰）。 | 双指针黄铜罗盘，金针指北、赤针直指平行裂隙。 | 实证伊格尼斯跨界运载难民与火种而非赃物；于 `T_apex + ε` 锁定**航渡与契债之律**。 |
| `seal_astral_blindfold_shard` | **Solenne's Unwoven Blindfold Ribbon** / 索蕾恩的断纹黑曜蒙眼带 | Ch 15 二周目 (`Day 7 · T_-1d`)：斩断 `justiciar_vow` 被篡改符文的蒙眼黑带后落地拾取。 | 织满暗金伪律纹的黑丝带，断口处泛出银白真名纹。 | 象征律法不再盲从死墨条文；于 `T_apex + ε` 锁定**沉淀与终裁之律**并解锁 `solenne_playable`。 |

### 5.2 四大本源时空证物 (`Core Cosmological Proofs`)

| 道具 ID | 名称 (`en` / `zh-CN`) | 物理出现场景 | 一周目表象 vs. 二周目真义 |
| :--- | :--- | :--- | :--- |
| `key_vellum_redline` | **Vellum's Forged Petition Folio** / 维勒姆的伪造请愿书原件 | `town_starlight_cloister` 宪章官侧廊暗格（二周目破封可见）。 | **C1**：被当作封存废纸锁在门后。<br>**C2**：逐页朱批篡改六界请愿的罪证原稿，揭露 Pole C 挑唆六界与努尔死斗的全过程。 |
| `key_rowan_quill` | **Rowan's Unsealed Counter-Quill** / 罗文的破封反笔 | `town_oakhaven` 二周目开篇由 `elder_rowan` 实体递交给小队。 | **C1**：未交出，仅见罗文攥笔长叹。<br>**C2 (`T_-7d`)**：激活 `veil_strip_wipe` 能力，在 Canvas 上当场剥除维勒姆的**宪章院伪造封城封条与篡改墨障**（并在 `T_shatter` 之后同样可剥除欢宴伪律假面）！ |
| `key_chronometer_core` | **Tuned Temporal Escapement** / 校准时计擒纵轮 | 与 **`T_-12y` 循环前已由戈林与锚港工匠铸造的 `relic_brass_chronometer`**（零靴带悖论！）于二周目 `II-11` 校准共鸣。 | **C1**：港口减冷却时计遗物（若未打支线，Ch 16 战前营地戈林会递交备用公会时计外壳，确保一周目无条件触发回溯）。<br>**C2 → Act V**：结合神谕碑共鸣保存跨周目记忆；在 **`T_apex + ε`** 回溯主发条永久崩断（杜绝再循环），惰性黄铜外壳留在背包内继续提供第五幕战斗属性！ |
| `key_gilded_vault_signet` | **Seventh Vault Split-Signet** / 第七秘库裂纹印戒 | `gilded` 初始佩戴；在神谕碑与水镜台触发强烈共鸣。 | **C1**：锁爵吹嘘的“秘库战利品”。<br>**C2**：裂纹与 `archon_null` 胸甲缺口严丝合缝，证实在 `T_split` 诞生于努尔割离的共情之心。 |

### 5.3 城镇“活历史”视觉成长系统 (`Living Trophy Progression`)

随着玩家推进主线、完成 6 个支线试炼与发现 6 大彩蛋，庇护镇会留下**永久可见的物理变化**，让玩家每次回镇都有“家园越发丰满”的归属感：
- **支线传奇遗物陈列**：每完成一个支线（如 `sq_sprite_sanctuary`、`sq_forge_trials`），对应的遗物迷你雕塑便会实体摆放在广场祭坛或戈林武器架上发光。
- **彩蛋角色常驻串门**：触发 `easter_mercy_courier` 后，流浪蜜桃信使 (`peach_courier`) 会真的出现在炉火酒馆屋檐下打盹并偶尔抛下免费回血蜜桃；触发 `easter_arcade_ghost` 后，8-Bit 开发幽灵会在 `town_cinder_undercity` 角落玩一台复古街机！
- **军械库实体武器架**：戈林锻坊背后的木架不再是固定贴图，而是实时展示小队已解锁的 `PVE_ARMORY_WEAPONS` 与十字路口锻造神兵 (`ForgedPveGear`)！

---

## 6. 工程落地与 350 行单文件红线规划

为无缝对接既有 6 包无环架构并严格满足 `.oxlintrc.json` (`eslint/max-lines: 350`) 与 `apps/web/src/__tests__/i18n.test.ts` 双语校验：

1. **`@monkeys-law/shared`**：
   - 新增 `townStageTypes.ts`（≤180 行）定义 `PveTownStageSpec` 与物理道具类型；
   - 拆分为 `townStagesEarly.ts`（前 3 镇）与 `townStagesLate.ts`（后 3 镇，含 `town_cinder_undercity`、`town_starlight_cloister`），均控制在 `≤300` 行；
   - 新增 `keyItemsCatalog.ts`（≤220 行）收录 6 枚秘印与 4 大证物，扩展 `PVE_TOWN_IDS` 并同步更新 `i18n.test.ts`。
2. **`@monkeys-law/engine`**：
   - 新增 `townHubSim.ts`（≤320 行）复用现有 2.5D 物理移动、平台跳跃与攻击命中盒，驱动无友伤道具状态机（铁砧节拍/炖锅抛盘/木桩 DPS/许愿井/裂隙门集结），严守 `matchTick * DT` 虚拟时间与确定性 PRNG。
3. **`@monkeys-law/web`**：
   - 在 `apps/web/src/render/` 拆分 `townStageRenderer.ts`（4 层视差预烘焙 + 180ms `cutawayZone` 淡出）与 `townPropsDraw.ts`（赛璐珞道具与漫游灵宠绘制），全部遵循 `CEL_INK = '#181412'`；
   - 将旧 `TownHubOverlay.tsx` 重构为按需弹出的轻量侧边抽屉 `TownStationDrawer.tsx`（≤250 行），彻底解放 60fps 全屏游戏画面。
