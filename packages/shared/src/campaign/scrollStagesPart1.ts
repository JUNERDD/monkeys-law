import type { PveScrollStageSpec } from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Specs — Part 1 (Chapters 1–4)
// ---------------------------------------------------------------------------

export const PVE_SCROLL_STAGES_PART1: readonly PveScrollStageSpec[] = [
  {
    missionId: 'ch1_crownhold_keep',
    stageWidth: 5400,
    biomeTheme: 'keep',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 900,
        lockMinX: 400,
        lockMaxX: 1650,
        kind: 'ambush',
        props: [
          { kind: 'crate', x: 1120, z: -60 },
          { kind: 'treasure_chest', x: 1480, z: 75 },
        ],
        mounts: [{ kind: 'war_boar', x: 760, z: 40 }],
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1, delaySec: 3 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2550,
        lockMinX: 2050,
        lockMaxX: 3350,
        kind: 'gate_breach',
        gateX: 3260,
        props: [
          { kind: 'castle_gate', x: 3260, z: 0 },
          { kind: 'barrel', x: 2680, z: -50 },
          { kind: 'crystal', x: 2940, z: 60, corrupted: true },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'bastion_knight', role: 'elite', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 4 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 4450,
        lockMinX: 3950,
        lockMaxX: 5300,
        kind: 'boss_arena',
        props: [
          { kind: 'treasure_chest', x: 4180, z: -90 },
          { kind: 'barrel', x: 4860, z: 80 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'warden_crag', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
  {
    missionId: 'ch_1b_river_rapids',
    stageWidth: 5600,
    biomeTheme: 'river',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'river' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 950,
        lockMinX: 450,
        lockMaxX: 1750,
        kind: 'ambush',
        hazard: 'rapid_current',
        props: [
          { kind: 'crate', x: 1180, z: 45 },
          { kind: 'barrel', x: 1520, z: -70 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2700,
        lockMinX: 2200,
        lockMaxX: 3500,
        kind: 'siege_gauntlet',
        hazard: 'rolling_barrels',
        props: [
          { kind: 'treasure_chest', x: 2560, z: -80 },
          { kind: 'barrel', x: 3120, z: 65 },
        ],
        mounts: [{ kind: 'war_boar', x: 2380, z: 70 }],
        spawns: [
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'bastion_knight', role: 'elite', count: 1, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 2, side: -1, delaySec: 4 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 4650,
        lockMinX: 4150,
        lockMaxX: 5500,
        kind: 'boss_arena',
        hazard: 'rapid_current',
        props: [
          { kind: 'treasure_chest', x: 4320, z: 85 },
          { kind: 'crate', x: 5040, z: -60 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'siege_brute', role: 'boss', count: 1, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 5 },
        ],
      },
    ],
  },
  {
    missionId: 'ch2_emerald_canopy',
    stageWidth: 6000,
    biomeTheme: 'canopy',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'canopy' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 980,
        lockMinX: 480,
        lockMaxX: 1780,
        kind: 'ambush',
        props: [
          { kind: 'crate', x: 1240, z: -65 },
          { kind: 'treasure_chest', x: 1580, z: 80 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'vine_stalker', role: 'minion', count: 4, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 2, side: -1, delaySec: 3 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2550,
        lockMinX: 2050,
        lockMaxX: 3350,
        kind: 'siege_gauntlet',
        props: [
          { kind: 'crystal', x: 2640, z: 0, corrupted: true },
          { kind: 'pillar', x: 3060, z: -50 },
        ],
        mounts: [{ kind: 'war_boar', x: 2280, z: 75 }],
        spawns: [
          { archetypeId: 'vine_stalker', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 3950,
        lockMinX: 3450,
        lockMaxX: 4750,
        kind: 'miniboss_lock',
        props: [{ kind: 'treasure_chest', x: 4460, z: -70 }],
        mounts: [],
        spawns: [
          { archetypeId: 'vine_stalker', role: 'miniboss', count: 1, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 3,
        triggerX: 5050,
        lockMinX: 4600,
        lockMaxX: 5920,
        kind: 'boss_arena',
        props: [
          { kind: 'crate', x: 4860, z: 85 },
          { kind: 'crystal', x: 5420, z: -75 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'thornveil', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
  {
    missionId: 'ch3_sky_citadel',
    stageWidth: 6200,
    biomeTheme: 'citadel',
    beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'citadel' },
    zones: [
      {
        zoneIndex: 0,
        triggerX: 1000,
        lockMinX: 500,
        lockMaxX: 1800,
        kind: 'ambush',
        props: [
          { kind: 'pillar', x: 1320, z: -60 },
          { kind: 'treasure_chest', x: 1640, z: 75 },
        ],
        mounts: [],
        spawns: [
          { archetypeId: 'ironpaw_raider', role: 'minion', count: 3, side: 1 },
          { archetypeId: 'vine_stalker', role: 'minion', count: 2, side: -1 },
        ],
      },
      {
        zoneIndex: 1,
        triggerX: 2800,
        lockMinX: 2300,
        lockMaxX: 3650,
        kind: 'siege_gauntlet',
        props: [
          { kind: 'crystal', x: 2780, z: -55, corrupted: true },
          { kind: 'crystal', x: 3260, z: 55, corrupted: true },
        ],
        mounts: [{ kind: 'flame_ostrich', x: 2480, z: 60 }],
        spawns: [
          { archetypeId: 'frost_sentinel', role: 'elite', count: 2, side: 1 },
          { archetypeId: 'bomb_goblin', role: 'minion', count: 3, side: -1 },
        ],
      },
      {
        zoneIndex: 2,
        triggerX: 5150,
        lockMinX: 4700,
        lockMaxX: 6100,
        kind: 'boss_arena',
        props: [
          { kind: 'treasure_chest', x: 4920, z: -85 },
          { kind: 'pillar', x: 5640, z: 65 },
        ],
        mounts: [],
        spawns: [{ archetypeId: 'zephyr_aeris', role: 'boss', count: 1, side: 1 }],
      },
    ],
  },
] as const;
