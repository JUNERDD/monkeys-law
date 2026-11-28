import type { ChallengerFighterId } from '@monkeys-law/shared';
import type { FighterTranslation } from '../../types.js';

export const ZH_CN_CHALLENGER_FIGHTERS: Readonly<Record<ChallengerFighterId, FighterTranslation>> =
  {
    aeris_playable: {
      name: '苍穹疾风·艾瑞丝',
      title: '断桥苍穹女武神',
      specialName: '疾风穿云刺',
      upSpecialName: '狂岚羽翼升',
      upSpecialDesc: '展开双翼风暴涡轮螺旋升空，沿高速气流斩裂空中强敌并稳健回场。',
      specialDesc: '携超音速雷电骑枪疾风突刺，瞬间跨越平台缝隙并贯穿敌方护盾。',
      downSpecialName: '云端截击阵',
      downSpecialDesc: '布设高空风壁截击阵，偏转来袭弹幕并反掀俯冲对手。',
      ultimateName: '女武神星桥贯岚',
      ultimateDesc: '凌空织就璀璨黄金星桥，随后化作贯空雷岚发动横扫全场的俯冲终结。',
    },
    glitch_playable: {
      name: '灵墨骇客·九号',
      title: '廿帧觉醒残魂',
      specialName: '语法飞镖',
      upSpecialName: '回滚折跃',
      upSpecialDesc: '沿青色线框残影向上回滚 20 帧折跃升空，轻松摆脱场外封锁。',
      specialDesc: '连发灵墨语法飞镖，命中目标触发短暂的干跑微定格压制。',
      downSpecialName: '沙盒微律框',
      downSpecialDesc: '在身前投影受控沙盒微律框，令踏入其中的对手陷入短暂帧冻结。',
      ultimateName: '廿帧真相铁证',
      ultimateDesc: '以 20 帧审计网格定格战场，唤出所有留存残影齐鸣引爆真相重击。',
    },
    solenne_playable: {
      name: '断链剑圣·索蕾恩',
      title: '断链破盲剑圣',
      specialName: '断律居合',
      upSpecialName: '断链升空斩',
      upSpecialDesc: '踏碎黑曜断链凌空跃起，挥出凌厉的纵斩裁决破开上方防线。',
      specialDesc: '瞬步拔刀发动精准居合突斩，干脆利落地劈碎护盾与伪造法令。',
      downSpecialName: '明目剑势',
      downSpecialDesc: '睁目看破来招的架势反击，招架攻击后立即回敬带霸体的破防反斩。',
      ultimateName: '睁目终裁一剑',
      ultimateDesc: '金曜双光震碎一切虚假封印，以双尺裁决巨刃劈出贯穿舞台的终裁一剑。',
    },
    vesper_playable: {
      name: '星灯墨徒·薇丝帕',
      title: '星灯灵墨书徒',
      specialName: '灵墨飞白斩',
      upSpecialName: '凌空勾台',
      upSpecialDesc: '在半空提笔勾勒浮空灵墨阶梯并借力跃升，绽放星灯墨花。',
      specialDesc: '挥洒大幅灵墨飞白丝带横扫对手，流畅衔接连段并压制身位。',
      downSpecialName: '星灯竖壁',
      downSpecialDesc: '挥毫立起星灯灵墨护壁阻挡飞行道具，并与剥墙引墨 -25% 折扣天然契合。',
      ultimateName: '万象新卷泼墨',
      ultimateDesc: '凌空展开巨幅璀璨灵墨长卷，以滚滚黄金墨浪席卷全场重塑战局。',
    },
  };
