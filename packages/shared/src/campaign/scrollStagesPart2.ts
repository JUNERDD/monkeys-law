import type { PveScrollStageSpec } from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Specs — Part 2 (Chapters 5–8)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES_PART2: readonly PveScrollStageSpec[] = [
  {
    missionId: 'ch_2b_goblin_siege',
    stageWidth: 6600,
    biomeTheme: 'siege',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'siege' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 1050,
        lockMinX: 520,
        lockMaxX: 1850,
        kind: 'ambush',
        hazard: 'catapult_barrage',
        props: [
          { kind: 'catapult', x: 1620, z: -50 },
          { kind: 'barrel', x: 1280, z: 65 },
        ],
        mounts: [{ kind: 'ram_beetle', x: 820, z: 50 }],
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2700,
        lockMinX: 2200,
        lockMaxX: 3550,
        kind: 'gate_breach',
        gateX: 3440,
        hazard: 'catapult_barrage',
        props: [
          { kind: 'castle_gate', x: 3440, z: 0 },
          { kind: 'catapult', x: 3020, z: 75 },
          { kind: 'treasure_chest', x: 2560, z: -85 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 4, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: -1, delaySec: 4 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 4300,
        lockMinX: 3820,
        lockMaxX: 5100,
        kind: 'miniboss_lock',
        props: [
          { kind: 'barrel', x: 4460, z: -40 },
          { kind: 'crate', x: 4820, z: 70 },
        ],
        mounts: [{ kind: 'war_boar', x: 4040, z: -60 }],
        spawns: [
          { archetypeId: 'bastion_knight', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 3,
        triggerX: 5580,
        lockMinX: 5120,
        lockMaxX: 6500,
        kind: 'boss_arena',
        hazard: 'catapult_barrage',
        props: [
          { kind: 'catapult', x: 6180, z: -85 },
          { kind: 'treasure_chest', x: 5340, z: 85 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'siege_brute', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
  {
    missionId: 'ch4_frostpeak_glacier',
    stageWidth: 6600,
    biomeTheme: 'glacier',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'glacier' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 1050,
        lockMinX: 550,
        lockMaxX: 1850,
        kind: 'ambush',
        hazard: 'ice_gust',
        props: [
          { kind: 'crystal', x: 1380, z: -70 },
          { kind: 'treasure_chest', x: 1680, z: 80 },
        ],
        mounts: [{ kind: 'frost_yak', x: 840, z: 45 }],
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 1, side: -1, delaySec: 4 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2950,
        lockMinX: 2450,
        lockMaxX: 3800,
        kind: 'miniboss_lock',
        hazard: 'ice_gust',
        props: [
          { kind: 'treasure_chest', x: 3100, z: 0 },
          { kind: 'pillar', x: 3480, z: -65 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'treasure_mimic', role: 'elite', count: 1, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 5550,
        lockMinX: 5100,
        lockMaxX: 6500,
        kind: 'boss_arena',
        hazard: 'ice_gust',
        props: [
          { kind: 'crystal', x: 5400, z: -85 },
          { kind: 'treasure_chest', x: 5980, z: 85 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'cryovex', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
  {
    missionId: 'ch5_magma_foundry',
    stageWidth: 6800,
    biomeTheme: 'foundry',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'foundry' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 1050,
        lockMinX: 550,
        lockMaxX: 1880,
        kind: 'ambush',
        hazard: 'lava_plumes',
        props: [
          { kind: 'barrel', x: 1260, z: -60 },
          { kind: 'barrel', x: 1640, z: 65 },
        ],
        mounts: [{ kind: 'flame_ostrich', x: 820, z: 50 }],
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2800,
        lockMinX: 2300,
        lockMaxX: 3650,
        kind: 'gate_breach',
        gateX: 3540,
        hazard: 'lava_plumes',
        props: [
          { kind: 'castle_gate', x: 3540, z: 0 },
          { kind: 'crystal', x: 2820, z: -70, corrupted: true },
          { kind: 'barrel', x: 3180, z: 60 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'abyss_shade', role: 'minion', count: 2, side: -1, delaySec: 4 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 4350,
        lockMinX: 3880,
        lockMaxX: 5150,
        kind: 'miniboss_lock',
        props: [{ kind: 'treasure_chest', x: 4680, z: -80 }],
        mounts: [],
        spawns: [
          { archetypeId: 'siege_brute', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 3,
        triggerX: 5750,
        lockMinX: 5280,
        lockMaxX: 6700,
        kind: 'boss_arena',
        hazard: 'lava_plumes',
        props: [
          { kind: 'barrel', x: 5620, z: -75 },
          { kind: 'treasure_chest', x: 6320, z: 80 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'cinder_ignis', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
  {
    missionId: 'ch6_neon_arcade',
    stageWidth: 6800,
    biomeTheme: 'arcade',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'arcade' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 1080,
        lockMinX: 560,
        lockMaxX: 1900,
        kind: 'ambush',
        props: [
          { kind: 'crate', x: 1320, z: -55 },
          { kind: 'treasure_chest', x: 1680, z: 75 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'abyss_shade', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2950,
        lockMinX: 2450,
        lockMaxX: 3820,
        kind: 'siege_gauntlet',
        hazard: 'void_beams',
        props: [
          { kind: 'crystal', x: 2940, z: 0, corrupted: true },
          { kind: 'pillar', x: 3420, z: -70 },
        ],
        mounts: [{ kind: 'flame_ostrich', x: 2640, z: 70 }],
        spawns: [
          { archetypeId: 'abyss_shade', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: -1, delaySec: 5 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 5750,
        lockMinX: 5280,
        lockMaxX: 6700,
        kind: 'boss_arena',
        hazard: 'void_beams',
        props: [
          { kind: 'treasure_chest', x: 5520, z: -85 },
          { kind: 'crystal', x: 6260, z: 75 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'glitch_nine', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
] as const;
