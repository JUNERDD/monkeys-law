import { ENEMY_ARCHETYPES } from '@monkeys-law/shared';
import type { BossSilhouetteArchetype, EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import {
  resolveBossPhase,
  resolveEffectivePartMask,
  type BossRigDrawParams,
  type RigRenderContext,
} from './bossRigCache.js';
import { drawBrigandWeldRig, drawThornveilRig, drawWardenCragRig } from './celBossRigsAct1.js';
import {
  drawCryovexRig,
  drawDuneSultanRig,
  drawMirageSirenRig,
  drawZephyrAerisRig,
} from './celBossRigsAct2.js';
import { drawArchAuditorRig, drawCinderIgnisRig, drawGlitchNineRig } from './celBossRigsAct3.js';
import { drawArchonNullRig, drawJusticiarVowRig, drawMaelstromRig } from './celBossRigsAct4.js';
import { drawCensorVellumRig } from './celBossRigVellum.js';

export type BespokeBossEnemyId =
  | 'warden_crag'
  | 'brigand_weld'
  | 'thornveil'
  | 'mirage_siren'
  | 'zephyr_aeris'
  | 'cryovex'
  | 'dune_sultan'
  | 'cinder_ignis'
  | 'glitch_nine'
  | 'arch_auditor'
  | 'maelstrom'
  | 'justiciar_vow'
  | 'archon_null'
  | 'censor_vellum';

type BossDrawer = (params: BossRigDrawParams) => void;

const BOSS_DRAWER_BY_ARCHETYPE: Readonly<Record<BossSilhouetteArchetype, BossDrawer>> = {
  iron_gate_colossus: drawWardenCragRig,
  river_barge_warlord: drawBrigandWeldRig,
  briar_canopy_sovereign: drawThornveilRig,
  bamboo_loom_weaver: drawMirageSirenRig,
  gale_valkyrie_wingframe: drawZephyrAerisRig,
  glacier_monolith_titan: drawCryovexRig,
  golden_scale_vizier: drawDuneSultanRig,
  furnace_anvil_admiral: drawCinderIgnisRig,
  pixel_wireframe_phantom: drawGlitchNineRig,
  ossuary_ledger_lich: drawArchAuditorRig,
  abyssal_vortex_leviathan: drawMaelstromRig,
  obsidian_blind_swordmaster: drawJusticiarVowRig,
  astral_halo_archon: drawArchonNullRig,
  unwritten_quill_usurper: drawCensorVellumRig,
};

export const BOSS_ARCHETYPE_BY_ENEMY: Readonly<
  Record<BespokeBossEnemyId, BossSilhouetteArchetype>
> = {
  warden_crag: 'iron_gate_colossus',
  brigand_weld: 'river_barge_warlord',
  thornveil: 'briar_canopy_sovereign',
  mirage_siren: 'bamboo_loom_weaver',
  zephyr_aeris: 'gale_valkyrie_wingframe',
  cryovex: 'glacier_monolith_titan',
  dune_sultan: 'golden_scale_vizier',
  cinder_ignis: 'furnace_anvil_admiral',
  glitch_nine: 'pixel_wireframe_phantom',
  arch_auditor: 'ossuary_ledger_lich',
  maelstrom: 'abyssal_vortex_leviathan',
  justiciar_vow: 'obsidian_blind_swordmaster',
  archon_null: 'astral_halo_archon',
  censor_vellum: 'unwritten_quill_usurper',
};

export function isBespokeBossEnemy(kind: EnemyArchetypeId): kind is BespokeBossEnemyId {
  return kind in BOSS_ARCHETYPE_BY_ENEMY;
}

export function getBossSilhouetteForEnemy(
  kind: EnemyArchetypeId,
): BossSilhouetteArchetype | undefined {
  if (isBespokeBossEnemy(kind)) {
    return BOSS_ARCHETYPE_BY_ENEMY[kind];
  }
  const rigId = ENEMY_ARCHETYPES[kind]?.visualRig.silhouetteId;
  if (rigId && rigId in BOSS_DRAWER_BY_ARCHETYPE) {
    return rigId as BossSilhouetteArchetype;
  }
  return undefined;
}

export function drawBespokeBossRig(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  kind: BespokeBossEnemyId,
  r: number,
  time: number,
  deadEyes: boolean,
  renderCtx?: RigRenderContext,
): void {
  const archetype = BOSS_ARCHETYPE_BY_ENEMY[kind];
  const drawer = BOSS_DRAWER_BY_ARCHETYPE[archetype];
  drawer({
    ctx,
    p,
    r,
    time,
    phase: resolveBossPhase(p),
    partMask: resolveEffectivePartMask(p),
    isCycle2: renderCtx?.isCycle2 === true,
    deadEyes,
    mapId: renderCtx?.mapId,
    maxSpriteScale: renderCtx?.maxSpriteScale,
  });
}

export function drawBossRigBySilhouette(
  ctx: CanvasRenderingContext2D,
  archetype: BossSilhouetteArchetype,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes = false,
  renderCtx?: RigRenderContext,
): void {
  const drawer = BOSS_DRAWER_BY_ARCHETYPE[archetype];
  drawer({
    ctx,
    p,
    r,
    time,
    phase: resolveBossPhase(p),
    partMask: resolveEffectivePartMask(p),
    isCycle2: renderCtx?.isCycle2 === true,
    deadEyes,
    mapId: renderCtx?.mapId,
    maxSpriteScale: renderCtx?.maxSpriteScale,
  });
}
