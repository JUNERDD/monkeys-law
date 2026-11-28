import type { StageBeatScript } from '../stageBeatTypes.js';
import { dlg, say } from './helpers.js';

// ---------------------------------------------------------------------------
// Act V Live 60fps StageBeatScripts (Chapters 17–20 Convergence & True Ending)
// ---------------------------------------------------------------------------

export const ACT5_CUTSCENES: Readonly<Record<string, readonly StageBeatScript[]>> = {
  ch17_shattered_chancellery: [
    {
      id: 'beat_ch17_rowan_breaks_seal',
      trigger: 'boss_intro',
      cycleCondition: 'act5_only',
      mode: 'micro_cutscene',
      totalTicks: 210,
      skippable: true,
      cues: [
        say(
          0,
          'elder_rowan',
          dlg(
            'Elder Rowan',
            '罗文长老',
            'elder_rowan',
            'History does not belong in your iron drawers, Vellum—it lives in every lantern!',
            '史书不属于你上了锁的铁抽屉，维勒姆——它活在旅人传递的每一盏星灯里！',
          ),
          'hero',
          100,
          { camera: { op: 'zoom', scale: 1.25, durationTicks: 45 } },
        ),
        say(
          105,
          'justiciar_vow',
          dlg(
            'Solenne',
            '断链剑圣·索蕾恩',
            'justiciar_vow',
            'My blindfold is ash. Together, Crimson Briar—cut his redaction chains down!',
            '黑曜眼罩已化灰烬。绯红荆棘并肩上阵——斩断他的涂黑审查锁链！',
          ),
          'awakening_shout',
          95,
          { actor: { actorId: 'justiciar_vow', op: 'pose', pose: 'clash_lock', emote: 'spark' } },
        ),
        { atTick: 195, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch18_six_realm_bridge: [
    {
      id: 'beat_ch18_sovereigns_rally',
      trigger: 'wave_intro',
      cycleCondition: 'act5_only',
      mode: 'non_blocking_overlay',
      totalTicks: 240,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'worldline_seam_glitch', originX: 7600, durationTicks: 90 },
        },
        say(
          15,
          'warden_crag',
          dlg(
            'Warden Crag',
            '岩壁典狱长·克拉格',
            'warden_crag',
            'Six realms hold these bridges together! Kraggor, fire the valley cannons!',
            '六大界域并肩守桥！克拉戈，把河谷礼炮全开火！',
          ),
          'hero',
          100,
        ),
        say(
          120,
          'cinder_ignis',
          dlg(
            'Twin Ignis (IV-A & V-B)',
            '双世伊格尼斯',
            'cinder_ignis',
            'Two anvils, one flame—no censor tears our worlds apart again!',
            '双世铁砧，一脉炉火——休想再让任何僭主撕裂我们的世界！',
          ),
          'awakening_shout',
          105,
        ),
      ],
    },
  ],

  ch19_twenty_tick_sanctuary: [
    {
      id: 'beat_ch19_reverse_jailbreak',
      trigger: 'boss_enrage',
      cycleCondition: 'act5_only',
      mode: 'playable_setpiece',
      totalTicks: 220,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'twenty_tick_freeze', originX: 11200, durationTicks: 120 },
        },
        say(
          15,
          'glitch_nine',
          dlg(
            'Patch-09',
            '灵墨骇客·九号',
            'glitch_nine',
            'Sketch bridges with Spirit Ink! Every 20-tick spark makes it to tick 21 today!',
            '用灵墨粉笔画桥！今天让每一个二十帧小灵魂都活过第二十一帧！',
          ),
          'awakening_shout',
          135,
        ),
      ],
    },
  ],

  ch20_unwritten_dawn: [
    {
      id: 'beat_ch20_six_seal_detonation',
      trigger: 'boss_intro',
      cycleCondition: 'act5_only',
      mode: 'micro_cutscene',
      totalTicks: 220,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'veil_strip_wipe', originX: 12800, durationTicks: 90 },
          camera: { op: 'zoom', scale: 1.3, durationTicks: 50 },
        },
        say(
          15,
          'censor_vellum',
          dlg(
            'High Censor Vellum',
            '无字僭主·维勒姆',
            'censor_vellum',
            'Conviction is pricey ink. Wipe the page blank, and nobody bleeds!',
            '信念不过是昂贵的墨水。把书页全部抹成空白，就没人会再流血受苦！',
          ),
          'boss',
          100,
        ),
        say(
          120,
          'bramble',
          dlg(
            'Bramble',
            '莓刃骑士',
            'bramble',
            'We swore oaths to living voices, Vellum—never to your forged ink!',
            '我们立誓守护的是活生生的呐喊，维勒姆——绝不是你笔下伪造的死墨！',
          ),
          'awakening_shout',
          90,
        ),
        { atTick: 205, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
    {
      id: 'beat_ch20_one_percent_socratic_clash',
      trigger: 'clash_lock',
      cycleCondition: 'act5_only',
      mode: 'micro_cutscene',
      totalTicks: 420,
      skippable: true,
      cues: [
        say(
          0,
          'censor_vellum',
          dlg(
            'High Censor Vellum',
            '无字僭主·维勒姆',
            'censor_vellum',
            'Shatter my throne, and six realms will wish themselves to war again!',
            '砸碎我的王座，不出三百年，六大界域又会用贪婪愿望把彼此撕成碎片！',
          ),
          'boss',
          100,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'gilded',
              secondaryActorId: 'censor_vellum',
              scale: 1.45,
              durationTicks: 100,
            },
          },
        ),
        say(
          105,
          'archon_null',
          dlg(
            'Guardian Null',
            '守护者·努尔',
            'archon_null',
            'Then no single hand shall hold the quill! Balance lives when rivals answer.',
            '那就绝不让任何一只手独占律笔！唯有彼此制衡与回应，平衡才真正活着。',
          ),
          'hero',
          100,
        ),
        say(
          210,
          'peachy',
          dlg(
            'Peachy',
            '蜜桃舞姬',
            'peachy',
            "We'd rather argue, stumble, and mend together than sleep beneath your smile!",
            '我们宁可在争执、跌倒与彼此修补中活着，也绝不在你的假笑下沉睡！',
          ),
          'awakening_shout',
          100,
          { actor: { actorId: 'gilded', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' } },
        ),
        say(
          315,
          'referee',
          dlg(
            'Arena Referee',
            '竞技场裁判',
            'referee',
            'The Crown is yours—six rule slots, fair votes, and Karma Ducks for the greedy!',
            '圣冠现已归于众生——六道律槽、公投废法，谁敢起贪念，因果鸭照追不误！',
          ),
          'referee',
          100,
          { camera: { op: 'zoom', scale: 0.8, durationTicks: 60 } },
        ),
      ],
    },
  ],
};
