import {
  getCrossroadsEncounter,
  hash32,
  sanitizeText,
  type CrossroadsEncounterId,
  type EnemyArchetypeId,
  type OracleProphecySnapshot,
} from '@monkeys-law/shared';
import type { BossBanterInput, CrossroadsResolutionInput } from '../state/types.js';
import { selectCuratedPvpRule } from './curatedModRuntime.js';
import { toCompiledSoloRule } from './types.js';

const SOLO_BOT_WISHES: readonly string[] = [
  'Launch Moon-Jump Meteors with low gravity across the whole arena!',
  'Fill the stage with Pinball Bumper Riot and giant mid-stage bouncing bumpers!',
  'Rain heavy Falling Anvil storms straight through the bridges!',
  'Freeze the floor into a Glacial Turbo Rink with slippery dashes!',
  'Blast Hurricane Crosswind gusts that flip direction mid-fight!',
  'Line the decks with Sky Trampoline pads for airborne brawls!',
  'Supercharge every heavy hit into a Fireworks Slugfest shockwave!',
  'Crown the match leader with Karma Crown Bounty vulnerability!',
];

export function pickSoloChaosBotWish(
  matchSeed: number,
  round: number,
  slotIndex: number,
  usedWishes: ReadonlySet<string>,
): string {
  const unused = SOLO_BOT_WISHES.filter((w) => !usedWishes.has(w));
  const pool = unused.length > 0 ? unused : SOLO_BOT_WISHES;
  return pool[hash32(matchSeed, round, slotIndex, 'solo_bot_wish') % pool.length]!;
}

type BossBanterTrigger = 'intro' | 'enrage' | 'high_combo' | 'hero_down';
type BossBanterTone = 'taunt' | 'panic' | 'chronicler';

interface SoloBanterEntry {
  readonly bossId: EnemyArchetypeId | 'any';
  readonly trigger: BossBanterTrigger;
  readonly tone: BossBanterTone;
  readonly text: string;
  readonly textZh: string;
}

const SOLO_BOSS_BANTER_BANK: readonly SoloBanterEntry[] = [
  {
    bossId: 'warden_crag',
    trigger: 'intro',
    tone: 'taunt',
    text: 'No gate pass, no mercy—taste Crownhold cobblestones!',
    textZh: '没通行证还敢闯关？尝尝冠堡铁拳！',
  },
  {
    bossId: 'thornveil',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Muddy boots in my briar court? Fresh fertilizer!',
    textZh: '泥靴踏进荆棘庭院？正好当花肥！',
  },
  {
    bossId: 'zephyr_aeris',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Sky lanes are closed—enjoy your express descent!',
    textZh: '高空航道已封锁，送你一趟直降特快！',
  },
  {
    bossId: 'cryovex',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Hope you packed mittens—these punches arrive on ice!',
    textZh: '带好手套了吗？我的重拳全都加冰！',
  },
  {
    bossId: 'cinder_ignis',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Fresh ore for the crucible! Time to turn up the heat!',
    textZh: '新来的熔炉原料！这就把炉温拉满！',
  },
  {
    bossId: 'glitch_nine',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Frame data scrambled—good luck reading my next move!',
    textZh: '帧数已被打乱，看你如何预判下一招！',
  },
  {
    bossId: 'maelstrom',
    trigger: 'intro',
    tone: 'taunt',
    text: 'The abyssal tide rises—hold your breath, surface dwellers!',
    textZh: '深渊巨浪来袭，陆地来客屏住呼吸吧！',
  },
  {
    bossId: 'archon_null',
    trigger: 'intro',
    tone: 'chronicler',
    text: 'Every wish has a price, and the Crownhold ledger comes due!',
    textZh: '每个愿望皆有代价，冠堡法则的账单已到！',
  },
  {
    bossId: 'brigand_weld',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Steel rafts never yield—step aboard and eat hot rivets!',
    textZh: '铁筏绝不退让——登船尝尝滚烫铆钉的滋味！',
  },
  {
    bossId: 'mirage_siren',
    trigger: 'intro',
    tone: 'chronicler',
    text: 'Listen closely to the jade flute—half these lanterns are echoes.',
    textZh: '细听玉笛回声——这片竹海半数灯火皆是幻影。',
  },
  {
    bossId: 'dune_sultan',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Pay the golden toll on my scales or stay buried in the dunes!',
    textZh: '在我金秤上缴足过路税，否则就长眠沙海吧！',
  },
  {
    bossId: 'arch_auditor',
    trigger: 'intro',
    tone: 'chronicler',
    text: 'Unpaid oaths are due with interest—present your seals!',
    textZh: '未偿誓约连本带利到期——交出你们的封印！',
  },
  {
    bossId: 'justiciar_vow',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Obsidian law requires no eyes—prove your stance against my blade!',
    textZh: '黑曜律法无需双目——用剑势证明你们的清白！',
  },
  {
    bossId: 'censor_vellum',
    trigger: 'intro',
    tone: 'chronicler',
    text: 'Scratch out the noisy clauses—only a blank Crown keeps the peace!',
    textZh: '抹去喧闹的杂乱条文——唯有空白圣冠能换来永恒和平！',
  },
  {
    bossId: 'any',
    trigger: 'intro',
    tone: 'taunt',
    text: 'Step onto my stage and test the weight of the Paw!',
    textZh: '踏上我的舞台，见识猴爪法则的分量吧！',
  },
  {
    bossId: 'any',
    trigger: 'enrage',
    tone: 'taunt',
    text: 'Enough warm-up! Rewriting the arena laws right now!',
    textZh: '热身结束！现在就改写整座战场的法则！',
  },
  {
    bossId: 'any',
    trigger: 'high_combo',
    tone: 'panic',
    text: 'Hey! Put me down—stop juggling me like a bowling pin!',
    textZh: '喂！放我下来——别把我当保龄球颠来颠去！',
  },
  {
    bossId: 'any',
    trigger: 'hero_down',
    tone: 'taunt',
    text: 'Down goes a challenger! Somebody toss a healing peach!',
    textZh: '挑战者倒地！快有人扔颗回复蜜桃急救！',
  },
];

export function buildSoloBossBanter(params: {
  readonly bossId: EnemyArchetypeId;
  readonly bossActorId: string;
  readonly trigger: BossBanterTrigger;
  readonly epoch: string;
}): BossBanterInput {
  const exact = SOLO_BOSS_BANTER_BANK.filter(
    (e) => e.bossId === params.bossId && e.trigger === params.trigger,
  );
  const generic = SOLO_BOSS_BANTER_BANK.filter(
    (e) => e.bossId === 'any' && e.trigger === params.trigger,
  );
  const pool = exact.length > 0 ? exact : generic.length > 0 ? generic : SOLO_BOSS_BANTER_BANK;
  const picked =
    pool[hash32(params.bossId, params.trigger, params.epoch, 'solo_banter') % pool.length]!;
  return {
    bossActorId: params.bossActorId,
    text: picked.text,
    textZh: picked.textZh,
    tone: picked.tone,
    source: 'fallback',
  };
}

export function buildSoloCrossroadsResolution(params: {
  readonly encounterId: CrossroadsEncounterId;
  readonly choiceId?: string;
  readonly customWishText?: string;
  readonly epoch: string;
  readonly hostPlayerId: string;
  readonly nextRuleId: (prefix: string) => string;
  readonly usedRuleIds: ReadonlySet<string>;
}): { readonly input: CrossroadsResolutionInput; readonly ruleIdUsed?: string } {
  const encounter = getCrossroadsEncounter(params.encounterId);
  if (params.choiceId) {
    const matched = encounter.choices.find((c) => c.id === params.choiceId);
    if (matched) {
      const fb = matched.fallbackOutcome;
      return {
        input: {
          resolution: {
            summary: fb.summary,
            summaryZh: fb.summaryZh,
            goldDelta: fb.goldDelta,
            ...(fb.waveTwist !== 'none' ? { waveTwist: fb.waveTwist } : {}),
            ...(fb.forgedGear ? { forgedGear: fb.forgedGear } : {}),
            source: 'fallback',
          },
          ...(fb.potionsDelta !== undefined ? { potionsDelta: fb.potionsDelta } : {}),
          ...(fb.tonicsDelta !== undefined ? { tonicsDelta: fb.tonicsDelta } : {}),
        },
      };
    }
  }

  const fb = encounter.defaultCustomFallbackOutcome;
  const wish = params.customWishText ? sanitizeText(params.customWishText, 80) : '';
  const ruleDef = selectCuratedPvpRule(
    `${params.encounterId}:${params.epoch}`,
    wish,
    params.usedRuleIds,
  );
  const compiledMutator = toCompiledSoloRule(ruleDef, {
    ruleId: params.nextRuleId('solo_xroad'),
    authorId: params.hostPlayerId,
    authorName: 'Cursed Paw Chronicler',
    ...(wish.length > 0 ? { wishText: wish } : {}),
  });

  const summary = sanitizeText(`${fb.summary} Next battle invokes ${ruleDef.title}!`, 240);
  const summaryZh = sanitizeText(`${fb.summaryZh} 下一战将触发「${ruleDef.titleZh}」！`, 240);

  return {
    ruleIdUsed: ruleDef.id,
    input: {
      resolution: {
        summary: summary || fb.summary,
        summaryZh: summaryZh || fb.summaryZh,
        goldDelta: fb.goldDelta,
        ...(fb.waveTwist !== 'none' ? { waveTwist: fb.waveTwist } : {}),
        ...(fb.forgedGear ? { forgedGear: fb.forgedGear } : {}),
        source: 'fallback',
      },
      compiledMutator,
      ...(fb.potionsDelta !== undefined ? { potionsDelta: fb.potionsDelta } : {}),
      ...(fb.tonicsDelta !== undefined ? { tonicsDelta: fb.tonicsDelta } : {}),
    },
  };
}

export function buildSoloOracleProphecy(missionId: string, epoch: string): OracleProphecySnapshot {
  const variants: readonly Omit<OracleProphecySnapshot, 'source'>[] = [
    {
      title: 'Chronicle of the Bending Paw',
      titleZh: '猴爪秘录预言',
      text: 'Strike the gilded sky vaults before the boss awakens to tip the scales of Crownhold.',
      textZh: '在首领觉醒前击破秘藏机关，即可撬动冠堡战局的天平。',
    },
    {
      title: 'Whisper of the Amber Lantern',
      titleZh: '琥珀提灯密语',
      text: 'Patience and clean parries fracture even the heaviest warden armor in a single breath.',
      textZh: '冷静格挡与反击，只需一瞬便能震裂最厚重的守卫重甲。',
    },
  ];
  const picked = variants[hash32(missionId, epoch, 'solo_oracle') % variants.length]!;
  return { ...picked, source: 'fallback' };
}
