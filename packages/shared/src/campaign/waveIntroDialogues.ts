import type { StoryDialogueLine } from './types.js';

// ---------------------------------------------------------------------------
// Key Wave Intro Dialogues (F5 Activation Across Chapters 1–16)
// ---------------------------------------------------------------------------

export const PVE_WAVE_INTROS = {
  ch1_w2: [
    {
      speaker: 'Bramble',
      speakerZh: '莓刃骑士',
      portraitId: 'bramble',
      text: 'Hold on—why are the iron gate rivets welded from the INSIDE? And violet ink is seeping under the threshold!',
      textZh: '等等——铁门上的防爆铆钉怎么是从内侧焊死的？门缝底下还在渗出暗紫黑墨！',
    },
  ],
  ch2_w2: [
    {
      speaker: 'Aubergoliath',
      speakerZh: '茄巨霸',
      portraitId: 'aubergoliath',
      text: 'Look beneath the murky rapids—those are submerged stone chimneys and waterwheels down there!',
      textZh: '看浑浊急流底下——河床里居然泡着半截被淹没的石屋烟囱和断掉的水车！',
    },
  ],
  ch3_w2: [
    {
      speaker: 'Peachy',
      speakerZh: '蜜桃舞姬',
      portraitId: 'peachy',
      text: 'Wait… every time the Heart-Beacon draws breath, tiny glowing sprites recoil deeper into the bark!',
      textZh: '不对……心灯塔每吸一口气，树皮缝里那些发微光的小精灵就惊恐地缩回去一寸！',
    },
  ],
  ch4_w2: [
    {
      speaker: 'Volt Bean',
      speakerZh: '电光豆',
      portraitId: 'voltbean',
      text: 'These bridge cables didn’t rust through—every single snap is a razor-clean lightning lance cut!',
      textZh: '这些云桥钢缆根本不是风化断的——每一道切口都闪着雷枪干脆利落斩断的焦蓝电痕！',
    },
  ],
  ch5_w2: [
    {
      speaker: 'Aubergoliath',
      speakerZh: '茄巨霸',
      portraitId: 'aubergoliath',
      text: 'That goblin battle banner isn’t a skull—it’s a valley dam blueprint crossed out in red paint!',
      textZh: '城楼上挂的战旗根本不是骷髅头——是一张被红漆打叉的旧河谷水坝工程图！',
    },
  ],
  ch6_w2: [
    {
      speaker: 'Zestlock',
      speakerZh: '青柠爆客',
      portraitId: 'zestlock',
      text: 'The glacier ice around the East Spire is frozen inward, like a vault protecting the Oracle Monolith!',
      textZh: '东峰的永冻冰层是朝内合拢的——简直像一只刻意保护神谕碑的巨型冰棺！',
    },
  ],
  ch6_w4_oracle: [
    {
      speaker: 'Oracle Monolith',
      speakerZh: '星象神谕碑',
      portraitId: 'oracle',
      text: 'Before the Referee hid the Golden Paw, the key-bearer among you struck down the first Crown shard.',
      textZh: '在裁判藏起原初黄金猴爪之前，正是你们之中持金钥者亲手击落了第一枚残片。',
    },
  ],
  ch7_w2: [
    {
      speaker: 'Gilded',
      speakerZh: '镀金锁爵',
      portraitId: 'gilded',
      text: 'Look beneath Qasim’s golden scale pedestal—someone hammered rusted slave shackles straight into the stone.',
      textZh: '看卡西姆那尊黄金巨秤的底座——石柱上竟缠着几副生锈的旧奴隶铁铐。',
    },
  ],
  ch8_w2: [
    {
      speaker: 'Peachy',
      speakerZh: '蜜桃舞姬',
      portraitId: 'peachy',
      text: 'Those laughing lantern silhouettes look just like my old Dawn Orchard troupe… none of them cast a shadow!',
      textZh: '青灯笼映出的团圆笑脸活像我昔日的黎明果园剧团……可他们地上连半点影子都没有！',
    },
  ],
  ch9_w2: [
    {
      speaker: 'Zestlock',
      speakerZh: '青柠爆客',
      portraitId: 'zestlock',
      text: 'Every brass replica crown rolling overhead is stamped: "If all wear a crown, no lone usurper rules."',
      textZh: '头顶吊钩运送的每顶黄铜仿冠上都刻着小字：「若人人皆有冠，便无唯一僭主。」',
    },
  ],
  ch10_w2: [
    {
      speaker: 'Volt Bean',
      speakerZh: '电光豆',
      portraitId: 'voltbean',
      text: 'The skyline billboard just flashed "TICK 01..20 -> PURGE_SOUL()" before Glitch Nine sprayed neon paint over it!',
      textZh: '霓虹大楼巨幕刚刷出「TICK 01..20 -> PURGE_SOUL()」，下一秒就被九号喷成了粉红涂鸦！',
    },
  ],
  ch11_w2: [
    {
      speaker: 'Zestlock',
      speakerZh: '青柠爆客',
      portraitId: 'zestlock',
      text: 'That cracked cargo crate wasn’t smuggling gold—it’s waterproofed "Worldline V-B Refugee Manifests" and heater cores!',
      textZh: '震开的货箱里根本不是赃宝——全是标着「世界线 V-B 撤离名单」的油布包与保温炉心！',
    },
  ],
  ch12_w2: [
    {
      speaker: 'Gilded',
      speakerZh: '镀金锁爵',
      portraitId: 'gilded',
      text: 'Whoa—my wrist signet just burned gold near that ledger stele, and the stone flashed "[VAULT_KEY_07 DETECTED]"!',
      textZh: '喂——我靠近契约石碑时手腕金印突然发烫，石碑竟弹出了「检测到第七秘库钥匙」的字样！',
    },
  ],
  ch13_w2: [
    {
      speaker: 'Peachy',
      speakerZh: '蜜桃舞姬',
      portraitId: 'peachy',
      text: 'The abyssal trench floor is piled with blackened broken wishes—and something metallic glows inside Maelstrom’s scales.',
      textZh: '海底海沟堆满了发黑的废弃残愿……而梅尔斯特罗姆鳞甲间还嵌着一枚格格不入的发光封囊。',
    },
  ],
  ch14_w2: [
    {
      speaker: 'Bramble',
      speakerZh: '莓刃骑士',
      portraitId: 'bramble',
      text: 'Every basalt statue lining this gauntlet depicts a sovereign we fought—even our shadow echoes mirror an unseen stranger.',
      textZh: '长廊两侧的雕像刻着前十三章所有首领——连镜像影魔都在模仿某种未曾谋面的步频。',
    },
  ],
  ch15_w2: [
    {
      speaker: 'Bramble',
      speakerZh: '莓刃骑士',
      portraitId: 'bramble',
      text: 'Wait—that three-beat Crimson Briar parry stance! Commander Solenne?! What made you blindfold yourself for the Tribunal?!',
      textZh: '等等——那套绯红荆棘三段反击架势！索蕾恩团长？！三年前究竟发生了什么让你蒙上双眼？！',
    },
  ],
  ch16_w2_oracle: [
    {
      speaker: 'Oracle Monolith',
      speakerZh: '星象神谕碑',
      portraitId: 'oracle',
      text: 'Twelve years past, the Astral Guardian severed his final mercy into Vault Seven—the key-bearer now stands before his twin.',
      textZh: '十二年前，星穹守护者将最后的仁慈剥离封入第七秘库——如今持钥者正立于同源半身之前。',
    },
  ],
  ch16_w4: [
    {
      speaker: 'Gilded',
      speakerZh: '镀金锁爵',
      portraitId: 'gilded',
      text: 'Check behind the Coronation Dais pillars—there is a spotless white-robed figure holding an obsidian ledger in the shadows!',
      textZh: '看加冕台石柱后面的阴影——竟站着一个披白礼服、手持黑曜石总册的无名身影！',
    },
  ],
} as const satisfies Record<string, readonly StoryDialogueLine[]>;
