import { buildScrollStage, mt, plat, pr, reinf, sp } from './scrollStageHelpers.js';
import type { PveScrollStageSpec } from './scrollStageTypes.js';

// ---------------------------------------------------------------------------
// 2.5D Belt-Scroll Stage Specs for the 4 Cycle 2 Rift Side Quests (sq2_*)
// ---------------------------------------------------------------------------

export const CYCLE2_SIDE_QUEST_SCROLL_STAGES: readonly PveScrollStageSpec[] = [
  buildScrollStage('sq2_ink_apprentice', 7200, 'keep', [
    {
      triggerX: 1100,
      lockMinX: 460,
      lockMaxX: 1960,
      kind: 'ambush',
      props: [pr('crate', 1240, -60), pr('treasure_chest', 1620, 75)],
      elevatedPlatforms: [plat(1120, 88, 240)],
      spawns: [sp('chancellery_bailiff', 'elite', 2, 1), sp('ironpaw_raider', 'minion', 3, -1)],
      reinforcementWaves: [reinf(7, [sp('chancellery_bailiff', 'elite', 1, 1)])],
    },
    {
      triggerX: 3360,
      lockMinX: 2700,
      lockMaxX: 4320,
      kind: 'outpost_defense',
      holdoutSeconds: 18,
      props: [pr('pillar', 3220, -60), pr('crystal', 3760, 55, true)],
      elevatedPlatforms: [plat(3160, 82, 260), plat(3720, 52, 220)],
      spawns: [sp('chancellery_bailiff', 'elite', 2, 1), sp('abyss_shade', 'minion', 3, -1)],
      reinforcementWaves: [
        reinf(6, [sp('chancellery_bailiff', 'elite', 1, -1)]),
        reinf(12, [sp('ironpaw_raider', 'elite', 2, 1)]),
      ],
    },
    {
      triggerX: 5900,
      lockMinX: 5260,
      lockMaxX: 7060,
      kind: 'boss_arena',
      props: [pr('treasure_chest', 5540, -80), pr('barrel', 6540, 75)],
      elevatedPlatforms: [plat(5720, 78, 240), plat(6420, 78, 240)],
      spawns: [sp('chancellery_bailiff', 'boss', 1, 1), sp('abyss_shade', 'elite', 2, -1, 5)],
    },
  ]),

  buildScrollStage('sq2_sky_relay', 7600, 'citadel', [
    {
      triggerX: 1120,
      lockMinX: 480,
      lockMaxX: 2020,
      kind: 'ambush',
      hazard: 'ice_gust',
      props: [pr('pillar', 1360, -65), pr('treasure_chest', 1740, 75)],
      elevatedPlatforms: [plat(1140, 86, 260), plat(1620, 48, 220)],
      spawns: [sp('sky_relay_interceptor', 'elite', 2, 1), sp('frost_sentinel', 'minion', 3, -1)],
      reinforcementWaves: [reinf(7, [sp('sky_relay_interceptor', 'elite', 2, -1)])],
    },
    {
      triggerX: 3560,
      lockMinX: 2880,
      lockMaxX: 4540,
      kind: 'siege_gauntlet',
      hazard: 'void_beams',
      props: [pr('crystal', 3480, -60, true), pr('pillar', 4020, 60)],
      mounts: [mt('flame_ostrich', 3120, 50)],
      elevatedPlatforms: [plat(3460, 72, 280)],
      spawns: [
        sp('sky_relay_interceptor', 'elite', 3, 1),
        sp('chancellery_bailiff', 'elite', 2, -1),
      ],
    },
    {
      triggerX: 6260,
      lockMinX: 5600,
      lockMaxX: 7460,
      kind: 'boss_arena',
      props: [pr('treasure_chest', 5860, -80), pr('pillar', 6940, 70)],
      elevatedPlatforms: [plat(6040, 72, 260), plat(6780, 72, 260)],
      spawns: [
        sp('sky_relay_interceptor', 'boss', 1, 1),
        sp('chancellery_bailiff', 'elite', 2, -1, 6),
      ],
    },
  ]),

  buildScrollStage('sq2_tick_sanctuary', 7600, 'arcade', [
    {
      triggerX: 1120,
      lockMinX: 480,
      lockMaxX: 2020,
      kind: 'ambush',
      hazard: 'void_beams',
      props: [pr('crystal', 1420, -60, true), pr('treasure_chest', 1760, 75)],
      elevatedPlatforms: [plat(1160, 84, 260)],
      spawns: [sp('pixel_drone', 'minion', 4, 1), sp('chancellery_bailiff', 'elite', 2, -1)],
      reinforcementWaves: [reinf(6, [sp('pixel_drone', 'minion', 3, 1)])],
    },
    {
      triggerX: 3560,
      lockMinX: 2880,
      lockMaxX: 4540,
      kind: 'outpost_defense',
      hazard: 'void_beams',
      holdoutSeconds: 20,
      props: [pr('crystal', 3480, 60, true), pr('pillar', 4020, -60)],
      elevatedPlatforms: [plat(3440, 76, 260), plat(4000, 48, 240)],
      spawns: [sp('pixel_drone', 'minion', 4, 1), sp('abyss_shade', 'elite', 2, -1)],
      reinforcementWaves: [
        reinf(7, [sp('chancellery_bailiff', 'elite', 2, 1)]),
        reinf(14, [sp('pixel_drone', 'minion', 4, -1)]),
      ],
    },
    {
      triggerX: 6260,
      lockMinX: 5600,
      lockMaxX: 7460,
      kind: 'boss_arena',
      hazard: 'void_beams',
      props: [pr('treasure_chest', 5880, -80), pr('crystal', 6940, 75)],
      elevatedPlatforms: [plat(6040, 74, 260), plat(6780, 74, 260)],
      spawns: [sp('chancellery_bailiff', 'boss', 1, 1), sp('pixel_drone', 'minion', 3, -1, 5)],
    },
  ]),

  buildScrollStage('sq2_twin_crucible', 8000, 'harbor', [
    {
      triggerX: 1160,
      lockMinX: 500,
      lockMaxX: 2080,
      kind: 'ambush',
      hazard: 'lava_plumes',
      props: [pr('barrel', 1380, -60), pr('treasure_chest', 1800, 75)],
      mounts: [mt('ram_beetle', 820, 45)],
      elevatedPlatforms: [plat(1200, 84, 260)],
      spawns: [sp('foundry_riveter', 'minion', 3, 1), sp('cinder_boiler_guard', 'elite', 2, -1)],
      reinforcementWaves: [reinf(7, [sp('foundry_riveter', 'minion', 3, 1)])],
    },
    {
      triggerX: 3760,
      lockMinX: 3060,
      lockMaxX: 4780,
      kind: 'outpost_defense',
      hazard: 'rapid_current',
      holdoutSeconds: 22,
      props: [pr('barrel', 3620, 60), pr('crystal', 4220, -60, true)],
      elevatedPlatforms: [plat(3580, 76, 260), plat(4180, 48, 240)],
      spawns: [sp('cinder_boiler_guard', 'elite', 2, 1), sp('chancellery_bailiff', 'elite', 2, -1)],
      reinforcementWaves: [
        reinf(8, [sp('foundry_riveter', 'minion', 3, 1)]),
        reinf(15, [sp('cinder_boiler_guard', 'elite', 2, -1)]),
      ],
    },
    {
      triggerX: 6620,
      lockMinX: 5940,
      lockMaxX: 7860,
      kind: 'boss_arena',
      hazard: 'lava_plumes',
      props: [pr('barrel', 6240, -80), pr('treasure_chest', 7340, 80)],
      elevatedPlatforms: [plat(6400, 74, 260), plat(7160, 74, 260)],
      spawns: [
        sp('cinder_boiler_guard', 'boss', 1, 1),
        sp('chancellery_bailiff', 'elite', 2, -1, 6),
      ],
    },
  ]),
] as const;
