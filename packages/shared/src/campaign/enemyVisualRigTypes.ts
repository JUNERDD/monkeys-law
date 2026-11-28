import { z } from 'zod';

// ---------------------------------------------------------------------------
// 3-Tier Hand-Inked 2D Cel-Vector Procedural Rig Contracts
// ---------------------------------------------------------------------------

export const ENEMY_VISUAL_TIERS = [
  'minion_compact',
  'elite_asymmetric',
  'boss_bespoke_rig',
] as const;
export type EnemyVisualTier = (typeof ENEMY_VISUAL_TIERS)[number];
export const EnemyVisualTierSchema = z.enum(ENEMY_VISUAL_TIERS);

export const BOSS_SILHOUETTE_ARCHETYPES = [
  'iron_gate_colossus',
  'river_barge_warlord',
  'briar_canopy_sovereign',
  'bamboo_loom_weaver',
  'gale_valkyrie_wingframe',
  'glacier_monolith_titan',
  'golden_scale_vizier',
  'furnace_anvil_admiral',
  'pixel_wireframe_phantom',
  'ossuary_ledger_lich',
  'abyssal_vortex_leviathan',
  'obsidian_blind_swordmaster',
  'astral_halo_archon',
  'unwritten_quill_usurper',
] as const;
export type BossSilhouetteArchetype = (typeof BOSS_SILHOUETTE_ARCHETYPES)[number];
export const BossSilhouetteArchetypeSchema = z.enum(BOSS_SILHOUETTE_ARCHETYPES);

export const PROCEDURAL_RIG_PART_LAYERS = [
  'back_cape',
  'torso_core',
  'limb_back',
  'head_crest',
  'limb_front',
  'floating_orbit',
] as const;
export type ProceduralRigPartLayer = (typeof PROCEDURAL_RIG_PART_LAYERS)[number];
export const ProceduralRigPartLayerSchema = z.enum(PROCEDURAL_RIG_PART_LAYERS);

export const ProceduralRigPartSpecSchema = z
  .object({
    partId: z.string().min(1).max(32),
    layer: ProceduralRigPartLayerSchema,
    springStiffness: z.number().finite().min(0).max(40),
    phaseUnlock: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    offscreenCacheable: z.boolean(),
  })
  .strict();

export type ProceduralRigPartSpec = z.infer<typeof ProceduralRigPartSpecSchema>;

export const EnemyVisualRigSpecSchema = z
  .object({
    tier: EnemyVisualTierSchema,
    silhouetteId: z.string().min(1).max(48),
    contourWidthPx: z.number().finite().min(2.6).max(3.6),
    groundShadowScaleX: z.number().finite().min(0.6).max(2.6),
    parts: z.array(ProceduralRigPartSpecSchema).min(1).max(8),
  })
  .strict();

export type EnemyVisualRigSpec = z.infer<typeof EnemyVisualRigSpecSchema>;

export function rigPart(
  partId: string,
  layer: ProceduralRigPartLayer,
  springStiffness: number,
  offscreenCacheable: boolean,
  phaseUnlock?: 1 | 2 | 3,
): ProceduralRigPartSpec {
  return phaseUnlock !== undefined
    ? { partId, layer, springStiffness, phaseUnlock, offscreenCacheable }
    : { partId, layer, springStiffness, offscreenCacheable };
}
