import type { StageBeatScript } from '../stageBeatTypes.js';
import { dlg, say } from './helpers.js';

// ---------------------------------------------------------------------------
// Act IV Live 60fps StageBeatScripts (Ch 13–16 incl. 15s Rewind & 6-Seal Fork)
// ---------------------------------------------------------------------------

export const ACT4_CUTSCENES: Readonly<Record<string, readonly StageBeatScript[]>> = {
  ch7_sunken_abyss: [
    {
      id: 'beat_ch13_lead_swallower',
      trigger: 'boss_intro',
      cycleCondition: 'both',
      mode: 'non_blocking_overlay',
      totalTicks: 150,
      skippable: true,
      cues: [
        say(
          0,
          'maelstrom',
          dlg(
            'Leviathan Maelstrom',
            '深海漩涡·梅尔斯特罗姆',
            'maelstrom',
            'Light floats only because someone in the dark agrees to swallow the lead.',
            '光明得以漂浮，只因深暗里总有人甘愿替你们吞下所有铅块。',
          ),
          'boss',
          120,
        ),
      ],
    },
  ],

  ch_4a_astral_gauntlet: [
    {
      id: 'beat_ch14_c2_vault_zero',
      trigger: 'boss_clear',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 195,
      skippable: true,
      cues: [
        say(
          0,
          'gilded',
          dlg(
            'Gilded',
            '镀金锁爵',
            'gilded',
            'Twelve years ago Null locked his last mercy inside Vault Seven… that was me.',
            '十二年前努尔把自己最后一点仁慈锁进第七秘库……那个人竟是我。',
          ),
          'hero',
          120,
          {
            camera: { op: 'focusActor', actorId: 'gilded', scale: 1.3, durationTicks: 60 },
            actor: { actorId: 'gilded', op: 'convictionCrack', emote: 'crown_fracture' },
          },
        ),
        { atTick: 175, camera: { op: 'reset', durationTicks: 20 } },
      ],
    },
  ],

  ch_4b_obsidian_tribunal: [
    {
      id: 'beat_ch15_c2_bramble_awakening',
      trigger: 'clash_lock',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 255,
      skippable: true,
      cues: [
        say(
          0,
          'justiciar_vow',
          dlg(
            'Justiciar Solenne',
            '黑曜盲眼审判长·索蕾恩',
            'justiciar_vow',
            'That parry stance… who taught a hooded stranger my Order’s vow? Bare ink strikes fair.',
            '这套反击剑式……谁教兜帽无名客使出骑士团绝学？唯有冰冷条文永不徇私。',
          ),
          'boss',
          115,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'bramble',
              secondaryActorId: 'justiciar_vow',
              scale: 1.45,
              durationTicks: 115,
            },
            actor: { actorId: 'bramble', op: 'convictionCrack', emote: 'crown_fracture' },
          },
        ),
        say(
          125,
          'bramble',
          dlg(
            'Bramble',
            '莓刃骑士',
            'bramble',
            'Then let dead ink shatter! My oath guards the living—never forged parchment!',
            '那就让死墨今天彻底碎掉吧！我的誓约守护活人——绝不效忠伪造羊皮纸！',
          ),
          'awakening_shout',
          115,
          {
            actor: { actorId: 'bramble', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' },
          },
        ),
        { atTick: 240, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch8_astral_colosseum: [
    {
      id: 'beat_ch16_c1_epochal_rewind',
      trigger: 'boss_clear',
      cycleCondition: 'cycle1_only',
      mode: 'playable_setpiece',
      totalTicks: 450,
      skippable: true,
      cues: [
        say(
          0,
          'censor_vellum',
          dlg(
            'High Censor Vellum',
            '大宪章官·维勒姆',
            'censor_vellum',
            'Bravo, little brawlers! You did the bleeding—now I sign the blank Crown.',
            '精彩绝伦，小斗士们！流血苦战归你们——现在，由我替空白圣冠落笔。',
          ),
          'boss',
          90,
          {
            camera: { op: 'zoom', scale: 1.28, durationTicks: 45 },
            stageTransform: { kind: 'veil_strip_wipe', originX: 12400, durationTicks: 80 },
          },
        ),
        say(
          90,
          'gilded',
          dlg(
            'Gilded',
            '镀金锁爵',
            'gilded',
            "Rowan's old Chief?! And Null—my vault signet fits the crack in your chest!",
            '罗文昔日的上司？！还有努尔——我的秘库印戒竟能嵌进你胸口的缺口！',
          ),
          'hero',
          115,
          {
            stageTransform: { kind: 'epochal_rewind_field', originX: 12400, durationTicks: 360 },
            camera: { op: 'shake', intensity: 5, durationTicks: 120 },
          },
        ),
        say(
          225,
          'referee',
          dlg(
            'Arena Referee',
            '竞技场裁判',
            'referee',
            "Counter-Balance Law invoked! Grab Gilded's anchor—rewind to Day Minus Seven!",
            '触发因果等价反制律！抓紧镀金的时停锚——全员回溯至大交汇前七日！',
          ),
          'referee',
          120,
          { camera: { op: 'zoom', scale: 0.82, durationTicks: 90 } },
        ),
        say(
          345,
          'archon_null',
          dlg(
            'Archon Null',
            '虚无执政官·努尔',
            'archon_null',
            'Find what the Veil hid, my lost half… next time, judge me with open eyes!',
            '去找回伪律遮蔽的真相吧，我失落的半身……下次相见，睁开双眼审判我！',
          ),
          'boss',
          100,
        ),
      ],
    },
    {
      id: 'beat_ch16_c2_six_seal_fork',
      trigger: 'boss_clear',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 300,
      skippable: true,
      cues: [
        say(
          0,
          'gilded',
          dlg(
            'Gilded',
            '镀金锁爵',
            'gilded',
            'If a whole crown hands six realms to a parasite, I shatter it myself—now!',
            '若完整圣冠只会把六界交给寄生虫，便由我亲手劈落首片——托付给三年后！',
          ),
          'awakening_shout',
          110,
          {
            actor: { actorId: 'gilded', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' },
            stageTransform: { kind: 'epochal_rewind_field', originX: 12400, durationTicks: 110 },
          },
        ),
        say(
          120,
          'censor_vellum',
          dlg(
            'High Censor Vellum',
            '无字僭主·维勒姆',
            'censor_vellum',
            'Six dormant seals and a 20-tick audit log?! Impossible—the mainspring snapped!',
            '六枚潜藏暗印加二十帧审计日志？！不可能——时计发条明明已经崩断！',
          ),
          'boss',
          95,
          {
            stageTransform: { kind: 'veil_strip_wipe', originX: 12400, durationTicks: 90 },
            camera: { op: 'shake', intensity: 8, durationTicks: 45 },
          },
        ),
        say(
          220,
          'referee',
          dlg(
            'Arena Referee',
            '竞技场裁判',
            'referee',
            'Fraudulent clause voided! Timeline forked at Apex—Act V Convergence begins!',
            '欺诈伪律即刻作废！顶点时间线合法分叉——第五幕无字破律篇正式开启！',
          ),
          'referee',
          75,
        ),
      ],
    },
  ],
};
