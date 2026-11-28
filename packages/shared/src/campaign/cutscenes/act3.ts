import type { StageBeatScript } from '../stageBeatTypes.js';
import { dlg, say } from './helpers.js';

// ---------------------------------------------------------------------------
// Act III Live 60fps StageBeatScripts (Chapters 9–12: Ironcrypt & Brassharbor)
// ---------------------------------------------------------------------------

export const ACT3_CUTSCENES: Readonly<Record<string, readonly StageBeatScript[]>> = {
  ch5_magma_foundry: [
    {
      id: 'beat_ch9_c2_crucible_crack',
      trigger: 'boss_enrage',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 230,
      skippable: true,
      cues: [
        say(
          0,
          'cinder_ignis',
          dlg(
            'Forgemaster Ignis (IV-A)',
            '余烬锻炉主·伊格尼斯',
            'cinder_ignis',
            "If heaven's anvil strikes crooked, mortals must hammer their own crown!",
            '若天穹的铁砧敲歪了，凡人就该亲手锤出自己的王冠！',
          ),
          'boss',
          100,
          {
            stageTransform: { kind: 'worldline_seam_glitch', originX: 10200, durationTicks: 75 },
            actor: { actorId: 'zestlock', op: 'convictionCrack', emote: 'crown_fracture' },
          },
        ),
        say(
          110,
          'zestlock',
          dlg(
            'Zestlock',
            '青柠爆客',
            'zestlock',
            'My zero-error coolant cracked your furnace… I own every consequence now!',
            '是我自负的零误差冷却公式震裂了大坩埚……今后所有后果由我亲手承担！',
          ),
          'awakening_shout',
          105,
          {
            actor: { actorId: 'zestlock', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' },
          },
        ),
      ],
    },
  ],

  ch6_neon_arcade: [
    {
      id: 'beat_ch10_c2_twenty_tick_freeze',
      trigger: 'boss_enrage',
      cycleCondition: 'cycle2_only',
      mode: 'playable_setpiece',
      totalTicks: 330,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'twenty_tick_freeze', originX: 10400, durationTicks: 120 },
          camera: { op: 'zoom', scale: 1.2, durationTicks: 40 },
        },
        say(
          15,
          'voltbean',
          dlg(
            'Volt Bean',
            '电光豆',
            'voltbean',
            "Wait—those wireframe echoes aren't bots! That kid from Undercity is here!",
            '等等——那些青色线框不是程序幽灵！熔炉下城的比特四号就在里面！',
          ),
          'hero',
          95,
        ),
        say(
          115,
          'glitch_nine',
          dlg(
            'Glitch Nine',
            '故障九号·格利奇',
            'glitch_nine',
            'Twenty ticks of breath is still a life. Who gave the author license to reset?',
            '二十帧的呼吸也是货真价实的生命。是谁授权你们随手按下重置键的？',
          ),
          'boss',
          100,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'gilded',
              secondaryActorId: 'glitch_nine',
              scale: 1.4,
              durationTicks: 100,
            },
          },
        ),
        say(
          220,
          'gilded',
          dlg(
            'Gilded',
            '镀金锁爵',
            'gilded',
            'No—my vault keeps what heaven erases. Hand me the audit core, Nine!',
            '不——我的秘库专门铭记天穹抹去的债。把审计核心交给我，九号！',
          ),
          'hero',
          95,
          { actor: { actorId: 'gilded', op: 'clashLock', pose: 'clash_lock', emote: 'spark' } },
        ),
        { atTick: 315, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
    {
      id: 'beat_ch10_c1_seam_tear',
      trigger: 'boss_clear',
      cycleCondition: 'cycle1_only',
      mode: 'non_blocking_overlay',
      totalTicks: 150,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'worldline_seam_glitch', originX: 10600, durationTicks: 90 },
        },
        say(
          20,
          'referee',
          dlg(
            'Arena Referee',
            '竞技场裁判',
            'referee',
            'Wait—that 20-tick overflow tore a live Rift Seam straight into Brass Harbor!',
            '等等——刚才那次 20 帧溢出撕开了一条活体裂隙接缝，直通黄铜锚港！',
          ),
          'referee',
          110,
        ),
      ],
    },
  ],

  ch_3c_clockwork_docks: [
    {
      id: 'beat_ch11_c2_dual_ignis_seam',
      trigger: 'boss_intro',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 300,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'worldline_seam_glitch', originX: 10800, durationTicks: 90 },
        },
        say(
          10,
          'smith_gorim',
          dlg(
            'Master Gorim',
            '戈林铁匠宗师',
            'smith_gorim',
            "Hold fire! That's not our Crucible Ignis—his armor bears a sunken sea crest!",
            '住手！那不是咱们的熔炉伊格尼斯——他护甲上刻着沉没海界的舰徽！',
          ),
          'hero',
          90,
        ),
        say(
          100,
          'cinder_ignis',
          dlg(
            'Admiral Ignis (V-B)',
            '蒸汽提督·伊格尼斯',
            'cinder_ignis',
            'When two seas are stitched crooked, a captain hauls the living—call it theft!',
            '当两片海被硬生生缝歪，船长只管抢运活人——你们爱叫走私就叫吧！',
          ),
          'boss',
          95,
          { camera: { op: 'zoom', scale: 1.25, durationTicks: 40 } },
        ),
        say(
          195,
          'zestlock',
          dlg(
            'Zestlock',
            '青柠爆客',
            'zestlock',
            'Guide the civilian arks deep—I will stabilize your flagship boilers, Admiral!',
            '护送平民方舟驶入深水航道——提督，让我替你稳住旗舰锅炉！',
          ),
          'hero',
          95,
        ),
        { atTick: 285, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch_3b_necromancer_crypt: [
    {
      id: 'beat_ch12_malledger_vault07',
      trigger: 'boss_intro',
      cycleCondition: 'both',
      mode: 'non_blocking_overlay',
      totalTicks: 160,
      skippable: true,
      cues: [
        say(
          0,
          'arch_auditor',
          dlg(
            'Arch-Lich Malledger',
            '亡契总审计官·马尔莱杰',
            'arch_auditor',
            'Flesh decays; an unredeemed royal promise walks until judgment day!',
            '血肉会腐朽；唯有君王未偿的誓约，将逼着亡者行军直至终审之日！',
          ),
          'boss',
          120,
          { actor: { actorId: 'gilded', op: 'emote', emote: '!' } },
        ),
      ],
    },
  ],
};
