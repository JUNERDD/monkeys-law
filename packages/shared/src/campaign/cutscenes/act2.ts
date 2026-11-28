import type { StageBeatScript } from '../stageBeatTypes.js';
import { dlg, say } from './helpers.js';

// ---------------------------------------------------------------------------
// Act II Live 60fps StageBeatScripts (Chapters 4–8: Highpeaks & Sunspire)
// ---------------------------------------------------------------------------

export const ACT2_CUTSCENES: Readonly<Record<string, readonly StageBeatScript[]>> = {
  ch3_sky_citadel: [
    {
      id: 'beat_ch4_c1_bridge_sever',
      trigger: 'boss_intro',
      cycleCondition: 'cycle1_only',
      mode: 'micro_cutscene',
      totalTicks: 160,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'citadel_bridge_sever', originX: 8650, durationTicks: 90 },
          camera: { op: 'shake', intensity: 7, durationTicks: 40 },
        },
        say(
          20,
          'zephyr_aeris',
          dlg(
            'Zephyr Aeris',
            '苍穹女武神·艾瑞丝',
            'zephyr_aeris',
            'VIP airspace only! Cut the bridge before fire crosses—even if kin fall!',
            '领空实行 VIP 禁飞！烈火过峡前必须亲手断桥——哪怕连同族坠落！',
          ),
          'boss',
          115,
        ),
        { atTick: 140, camera: { op: 'reset', durationTicks: 20 } },
      ],
    },
    {
      id: 'beat_ch4_c2_volt_awakening',
      trigger: 'clash_lock',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 340,
      skippable: true,
      cues: [
        say(
          0,
          'voltbean',
          dlg(
            'Volt Bean',
            '电光豆',
            'voltbean',
            'No… my spark deflected the shard into your spear! I started all this?!',
            '不……是我的电弧把碎冠偏折进了你的矛尖！酿成大祸的居然是我？！',
          ),
          'hero',
          100,
          {
            stageTransform: { kind: 'citadel_bridge_sever', originX: 8650, durationTicks: 90 },
            actor: { actorId: 'voltbean', op: 'convictionCrack', pose: 'shatter_stagger' },
          },
        ),
        say(
          105,
          'zephyr_aeris',
          dlg(
            'Zephyr Aeris',
            '苍穹女武神·艾瑞丝',
            'zephyr_aeris',
            'Speed without weight only spreads poison faster. Can you hold a falling sky?',
            '没有重量的极速只会把毒火传得更快。陌生人，你背得动崩塌的天空吗？',
          ),
          'boss',
          110,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'voltbean',
              secondaryActorId: 'zephyr_aeris',
              scale: 1.45,
              durationTicks: 110,
            },
          },
        ),
        say(
          220,
          'voltbean',
          dlg(
            'Volt Bean',
            '电光豆',
            'voltbean',
            "Then I won't outrun the storm—I'll BE the bridge that carries every world!",
            '那我不再逃避风暴——由我化作闪电之桥，背起每一座失联的界域！',
          ),
          'awakening_shout',
          105,
          {
            actor: { actorId: 'voltbean', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' },
          },
        ),
        { atTick: 325, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch_2b_goblin_siege: [
    {
      id: 'beat_ch5_c2_atlas_bulwark',
      trigger: 'clash_lock',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 240,
      skippable: true,
      cues: [
        say(
          0,
          'brigand_weld',
          dlg(
            'Corsair Kraggor',
            '铁筏劫江王·克拉戈',
            'brigand_weld',
            'Every wall falls under your fists—what has your strength ever kept standing?',
            '当你拳头底下每堵墙都在倒塌，大块头你告诉我——你的巨力究竟撑住过什么？',
          ),
          'boss',
          105,
          { camera: { op: 'focusActor', actorId: 'aubergoliath', scale: 1.3, durationTicks: 60 } },
        ),
        say(
          115,
          'aubergoliath',
          dlg(
            'Aubergoliath',
            '茄巨霸',
            'aubergoliath',
            'Take your kids through the gate—these shoulders stay until the mountain falls!',
            '带孩子们进闸门——从今天起，我这副肩膀就扛在这儿，山塌了也不退半步！',
          ),
          'awakening_shout',
          110,
          {
            actor: { actorId: 'aubergoliath', op: 'awakenBurst', pose: 'guard', emote: 'spark' },
            camera: { op: 'shake', intensity: 6, durationTicks: 30 },
          },
        ),
        { atTick: 225, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],

  ch4_frostpeak_glacier: [
    {
      id: 'beat_ch6_oracle_thaw',
      trigger: 'boss_clear',
      cycleCondition: 'both',
      mode: 'micro_cutscene',
      totalTicks: 240,
      skippable: true,
      cues: [
        {
          atTick: 0,
          stageTransform: { kind: 'glacier_oracle_thaw', originX: 9500, durationTicks: 110 },
          camera: { op: 'zoom', scale: 1.25, durationTicks: 60 },
        },
        say(
          45,
          'oracle',
          dlg(
            'Oracle Monolith',
            '星象神谕碑',
            'oracle',
            'Before the Referee hid the Golden Paw, the key-bearer struck down the first shard.',
            '在裁判藏起原初黄金猴爪之前，正是持金钥之人亲手击落了第一枚残片。',
          ),
          'referee',
          145,
        ),
        { atTick: 215, camera: { op: 'reset', durationTicks: 25 } },
      ],
    },
  ],

  ch_2c_sunspire_caravan: [
    {
      id: 'beat_ch7_qasim_scale',
      trigger: 'boss_intro',
      cycleCondition: 'both',
      mode: 'non_blocking_overlay',
      totalTicks: 150,
      skippable: true,
      cues: [
        say(
          0,
          'dune_sultan',
          dlg(
            'Vizier Qasim',
            '金秤宰相·卡西姆',
            'dune_sultan',
            "Mercy without collateral is just tomorrow's whip changing hands!",
            '没有抵押物的慈悲，不过是明天的鞭子换了一只手握！',
          ),
          'boss',
          120,
          { actor: { actorId: 'dune_sultan', op: 'pose', pose: 'taunt', emote: '!' } },
        ),
      ],
    },
  ],

  ch_2d_mirage_citadel: [
    {
      id: 'beat_ch8_c2_peachy_awakening',
      trigger: 'clash_lock',
      cycleCondition: 'cycle2_only',
      mode: 'micro_cutscene',
      totalTicks: 240,
      skippable: true,
      cues: [
        say(
          0,
          'mirage_siren',
          dlg(
            'Lady Sheng',
            '听风竹主·笙夫人',
            'mirage_siren',
            'If truth outside is scorching desert ash, is a gentle mirage not the last mercy?',
            '若外面的真相全是炙烤人骨的沙灰，一场温柔幻梦难道不是最后的慈悲？',
          ),
          'boss',
          105,
          {
            camera: {
              op: 'splitFrame',
              actorId: 'peachy',
              secondaryActorId: 'mirage_siren',
              scale: 1.4,
              durationTicks: 105,
            },
            actor: { actorId: 'peachy', op: 'convictionCrack', emote: 'crown_fracture' },
          },
        ),
        say(
          115,
          'peachy',
          dlg(
            'Peachy',
            '蜜桃舞姬',
            'peachy',
            'A dream that drinks our breath is softer ash—true compassion grows thorns!',
            '吸干呼吸的美梦不过是更柔软的骨灰——真正的慈悲会长出荆棘杀出风暴！',
          ),
          'awakening_shout',
          110,
          { actor: { actorId: 'peachy', op: 'awakenBurst', pose: 'awaken_float', emote: 'spark' } },
        ),
        { atTick: 225, camera: { op: 'reset', durationTicks: 15 } },
      ],
    },
  ],
};
