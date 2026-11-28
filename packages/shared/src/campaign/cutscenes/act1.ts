import type { StageBeatScript } from '../stageBeatTypes.js';
import { dlg, say } from './helpers.js';

// ---------------------------------------------------------------------------
// Act I Live 60fps StageBeatScripts (Chapters 1–3: Crownlands & Emerald Wilds)
// ---------------------------------------------------------------------------

export const ACT1_CUTSCENES: Readonly<Record<string, readonly StageBeatScript[]>> = {
  ch1_crownhold_keep: [
    {
      id: 'beat_ch1_c1_gate_weld',
      trigger: 'boss_intro',
      cycleCondition: 'cycle1_only',
      mode: 'micro_cutscene',
      totalTicks: 165,
      skippable: true,
      cues: [
        {
          atTick: 0,
          camera: { op: 'zoom', scale: 1.25, durationTicks: 45 },
          stageTransform: { kind: 'keep_gate_weld', originX: 7850, durationTicks: 90 },
        },
        say(
          20,
          'warden_crag',
          dlg(
            'Warden Crag',
            '岩壁典狱长·克拉格',
            'warden_crag',
            'No entry! The Crown promised full dental if I keep this door bolted!',
            '闲人免进！上面答应只要焊死这扇门，牙科保险全额报销！',
          ),
          'boss',
          110,
          { actor: { actorId: 'warden_crag', op: 'pose', pose: 'taunt', emote: '!' } },
        ),
        { atTick: 140, camera: { op: 'reset', durationTicks: 25 } },
      ],
    },
    {
      id: 'beat_ch1_c2_forged_writ_tear',
      trigger: 'stage_enter',
      cycleCondition: 'cycle2_only',
      mode: 'playable_setpiece',
      totalTicks: 210,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'veil_strip_wipe', originX: 720, durationTicks: 75 },
          camera: { op: 'pan', targetX: 1120, durationTicks: 60 },
        },
        say(
          30,
          'elder_rowan',
          dlg(
            'Elder Rowan',
            '罗文长老',
            'elder_rowan',
            "Vellum's ink-glamour is stripped! Look—Crag welded the gate from inside!",
            '宪章院的篡改墨障剥落了！看仔细——克拉格是从内侧把门焊死的！',
          ),
          'hero',
          120,
          { stageTransform: { kind: 'keep_gate_weld', originX: 1280, durationTicks: 70 } },
        ),
        { atTick: 180, camera: { op: 'reset', durationTicks: 30 } },
      ],
    },
    {
      id: 'beat_ch1_c2_crag_socratic',
      trigger: 'clash_lock',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 330,
      skippable: true,
      cues: [
        say(
          0,
          'aubergoliath',
          dlg(
            'Aubergoliath',
            '茄巨霸',
            'aubergoliath',
            'Hey, big guy! Knocking down walls is my job—why cage yourself in rot?',
            '喂，大块头！破门才是我的老本行——你干嘛把自己关在毒雾里？',
          ),
          'hero',
          95,
          { camera: { op: 'focusActor', actorId: 'aubergoliath', scale: 1.25, durationTicks: 40 } },
        ),
        say(
          95,
          'warden_crag',
          dlg(
            'Warden Crag',
            '岩壁典狱长·克拉格',
            'warden_crag',
            'A wall never asks who knocks. Let one blight drop leak, and the valley dies.',
            '高墙从不问来者是谁。只要门缝漏出一滴毒墨，整片山谷都会陪葬。',
          ),
          'boss',
          105,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'aubergoliath',
              secondaryActorId: 'warden_crag',
              scale: 1.4,
              durationTicks: 105,
            },
            actor: { actorId: 'aubergoliath', op: 'convictionCrack', emote: 'crown_fracture' },
          },
        ),
        say(
          210,
          'aubergoliath',
          dlg(
            'Aubergoliath',
            '茄巨霸',
            'aubergoliath',
            "Strength isn't for wrecking doors—it's for holding the roof while you breathe!",
            '力量从来不是用来炫耀破门的——是替你顶住塌下来的天，让你喘口气！',
          ),
          'awakening_shout',
          105,
          {
            actor: { actorId: 'aubergoliath', op: 'clashLock', pose: 'clash_lock', emote: 'spark' },
          },
        ),
        { atTick: 310, camera: { op: 'reset', durationTicks: 20 } },
      ],
    },
  ],

  ch_1b_river_rapids: [
    {
      id: 'beat_ch2_c1_kraggor_raft',
      trigger: 'boss_intro',
      cycleCondition: 'cycle1_only',
      mode: 'non_blocking_overlay',
      totalTicks: 150,
      skippable: true,
      cues: [
        say(
          0,
          'brigand_weld',
          dlg(
            'Corsair Kraggor',
            '铁筏劫江王·克拉戈',
            'brigand_weld',
            "Fifty gold river toll! Law is just the castle's receipt after stealing our valley!",
            '五十金币过江税！律法不过是城堡抢走整条河后，顺手写给河谷的一张破收据！',
          ),
          'boss',
          120,
          { camera: { op: 'shake', intensity: 6, durationTicks: 30 } },
        ),
      ],
    },
    {
      id: 'beat_ch2_c2_sluice_fracture',
      trigger: 'boss_enrage',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 210,
      skippable: true,
      cues: [
        say(
          0,
          'brigand_weld',
          dlg(
            'Corsair Kraggor',
            '铁筏劫江王·克拉戈',
            'brigand_weld',
            'You broke the sluice to save the moat—and drowned thirty valley hearths!',
            '你们砸开水闸只为保住城堡护城河——一锤淹死了河谷三十户灶火！',
          ),
          'boss',
          105,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'aubergoliath',
              secondaryActorId: 'brigand_weld',
              scale: 1.4,
              durationTicks: 105,
            },
            actor: { actorId: 'aubergoliath', op: 'convictionCrack', pose: 'shatter_stagger' },
          },
        ),
        say(
          110,
          'aubergoliath',
          dlg(
            'Aubergoliath',
            '茄巨霸',
            'aubergoliath',
            'Everyone cleared the northern tunnel first—the roofs fell, not one life!',
            '全村老幼都先撤进北崖暗道了——塌的是空屋，一个活人都没少！',
          ),
          'hero',
          90,
        ),
        { atTick: 195, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch2_emerald_canopy: [
    {
      id: 'beat_ch3_canopy_purge',
      trigger: 'boss_clear',
      cycleCondition: 'both',
      mode: 'non_blocking_overlay',
      totalTicks: 180,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'canopy_sap_purge', originX: 8500, durationTicks: 120 },
          camera: { op: 'zoom', scale: 1.15, durationTicks: 60 },
        },
        say(
          25,
          'thornveil',
          dlg(
            'Matriarch Thornveil',
            '荆棘主母·索恩维尔',
            'thornveil',
            'The taller a canopy climbs for praise, the deeper its roots drink blood.',
            '树冠攀向赞美越高，根系吮吸无声者的血越深。',
          ),
          'boss',
          115,
        ),
        { atTick: 155, camera: { op: 'reset', durationTicks: 25 } },
      ],
    },
  ],
};
