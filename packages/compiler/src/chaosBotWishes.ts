import { hash32 } from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// 28 Hilarious Local AI Chaos Bot Wishes (Crownhold Mega-Stages)
// ---------------------------------------------------------------------------

export const CHAOS_BOT_WISHES: readonly string[] = [
  'Turn on Moon-Jump Chaos with super low gravity and bouncy balconies!',
  'Rain heavy cartoon anvils from the sky to smash straight through the Royal Bridge!',
  'Fill the mid-stage with jumbo pinball bumpers and super-bouncy ricochet chaos!',
  'Crank up Meteor Spike Mania so every Down-Air slams foes straight into the vault!',
  'Blast a howling Hurricane Crosswind across every tower that flips every few seconds!',
  'Freeze the entire courtyard into a super slippery glacial ice rink with turbo speed!',
  'Make hammers, bombs, and healing peaches rain nonstop across every balcony!',
  'Turn on Spicy Damage Roulette so every punch heals the striker and burns foes!',
  'Line the main courtyard with giant spring trampolines for sky-high aerial combos!',
  'Summon a squadron of honking airborne karma ducks chasing whoever is winning!',
  'Trigger a demolition derby where every heavy Smash blasts nearby exploding barrels!',
  'Drop bridge-shattering meteors from the sky that blast open the secret underground vault!',
  'Turn every fighter clash into a radial shockwave that shatters breakable walls and crates!',
  'Shrink everyone into hyper-fast tiny gremlins with triple-height hops across towers!',
  'Inflate every fighter into giant parade balloons that bounce off breakable pillars!',
  'Drop slippery banana peels behind anyone who uses Air-Dodge or Up-Special!',
  'Spawn a swirling zero-gravity vortex right in the middle of the courtyard!',
  'Make every Smash hit unleash a fireworks shockwave and dramatic screen shake!',
  'Flip everyone controls like a Reverse fortune card every few seconds!',
  'Crank gravity up to heavy Jupiter Crush mode with bone-rattling ground slams!',
  'Give everyone a slime blaster shower and sticky honey traps on the high balconies!',
  'Swap two random fighters mid-air whenever someone lands a heavy hit!',
  'Start everyone at 50% spicy damage with extra healing peaches raining from above!',
  'Spawn mischievous bouncing bowling balls rolling down the courtyard and bridges!',
  'Give the match leader a glowing crown badge and extra knockback vulnerability!',
  'Make every Stock KO trigger celebratory confetti cannons and speed boosts!',
  'Add floating spring mines near the outer ledges to make edge-guarding hilarious!',
  'Every time someone dashes, unleash a tiny shockwave pulse that rattles nearby barrels!',
];

// ---------------------------------------------------------------------------
// 28 Simplified Chinese Counterparts (1-to-1 with CHAOS_BOT_WISHES)
// ---------------------------------------------------------------------------

export const CHAOS_BOT_WISHES_ZH: readonly string[] = [
  '开启月球弹跳狂潮，超低重力配弹力阳台，全员起飞！',
  '天空狂下重型卡通铁砧雨，直接砸穿皇家石桥！',
  '在中场摆满空中巨型弹球碰碰柱，把整座舞台变成超弹力反弹弹球台！',
  '拉满陨星扣杀狂潮，每次空中下砸都把对手直接轰进地下密室！',
  '让狂暴飓风侧向横扫每座高塔，每隔几秒还突然反转风向！',
  '把整个中庭冻成零摩擦极地滑冰场，再给全员穿上涡轮加速靴！',
  '让碎冠重锤、爆裂炸弹、回复蜜桃和高阶武器在每层阳台下不停！',
  '开启魔鬼辣椒轮盘，每记命中既能炙烤对手又能为攻击者回血！',
  '在主舞台中庭铺满巨型弹簧蹦床，开启冲天空中连招派对！',
  '召唤一支嘎嘎大叫的浮空因果鸭子中队，死追全场领先者！',
  '开启爆破拆迁大战，每次蓄力重击都引爆附近的炸药桶！',
  '从高空降下裂桥陨石雨，直接轰开神秘地下金库！',
  '让每次斗士对撞都迸发环形冲击波，震碎可破坏墙壁和补给箱！',
  '把所有斗士缩小成超高速迷你小精灵，三段高跳飞跃全场高塔！',
  '把所有斗士充气成巨型游行气球，在可破坏石柱间疯狂反弹！',
  '只要有人使用空中闪避或上必杀，就在原地留下一块超滑香蕉皮！',
  '在中庭正中央召唤一座旋转零重力漩涡，把所有人吸向半空！',
  '让每次蓄力重击命中都炸开绚丽烟花冲击波和剧烈震屏！',
  '每隔几秒就像打出幸运反转卡一样，把全员的方向控制左右颠倒！',
  '把重力拉满进入木星重压模式，每记下砸落地都震天动地！',
  '全场狂撒史莱姆射线枪，再在高空阳台铺满黏糊糊的蜂蜜陷阱！',
  '只要有人打出重击命中，就随机让两名斗士在半空中互换位置！',
  '全员开局自带 50% 辣椒伤害，同时头顶不断降落额外回复蜜桃！',
  '在主舞台中庭和石桥上放出调皮弹跳的保龄球到处乱滚！',
  '给当前比分领先者戴上闪耀王冠徽章，同时附加更高的受击飞倍率！',
  '每次淘汰击飞都触发全场礼花加农炮和全员加速冲刺！',
  '在外侧悬崖边布置悬浮弹簧地雷，让守边大战笑料百出！',
  '每次有人冲刺或闪避时，都震出一道小冲击波引爆附近的炸药桶！',
];

/**
 * Deterministically selects a comedic AI Chaos Bot wish for `(matchSeed, round)`,
 * avoiding previously used wishes in `excludeWishes` when alternatives remain.
 */
export function pickChaosBotWish(
  matchSeed: number,
  round: number,
  excludeWishes?: ReadonlySet<string> | readonly string[],
): string {
  const excluded =
    excludeWishes === undefined
      ? null
      : excludeWishes instanceof Set
        ? excludeWishes
        : new Set<string>(excludeWishes);

  const pool =
    excluded && excluded.size > 0
      ? CHAOS_BOT_WISHES.filter((wish) => !excluded.has(wish))
      : CHAOS_BOT_WISHES;

  const activePool = pool.length > 0 ? pool : CHAOS_BOT_WISHES;
  const idx = hash32(matchSeed, round, 'chaos_bot_wish') % activePool.length;
  return activePool[idx]!;
}
