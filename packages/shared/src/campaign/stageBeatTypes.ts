import { z } from 'zod';

// ---------------------------------------------------------------------------
// Story Dialogue Line Schema & 60fps In-Engine Stage Beat Cutscene Contracts
// ---------------------------------------------------------------------------

export const StoryDialogueLineSchema = z
  .object({
    speaker: z.string().min(1).max(48),
    speakerZh: z.string().min(1).max(48),
    portraitId: z.string().min(1).max(64),
    text: z.string().min(1).max(240),
    textZh: z.string().min(1).max(240),
    audioClipId: z.string().min(1).max(64).optional(),
  })
  .strict();

export type StoryDialogueLine = z.infer<typeof StoryDialogueLineSchema>;

export const STAGE_BEAT_MODES = [
  'non_blocking_overlay',
  'playable_setpiece',
  'micro_cutscene',
] as const;
export type StageBeatMode = (typeof STAGE_BEAT_MODES)[number];
export const StageBeatModeSchema = z.enum(STAGE_BEAT_MODES);

export const STAGE_TRANSFORM_KINDS = [
  'keep_gate_weld',
  'canopy_sap_purge',
  'citadel_bridge_sever',
  'glacier_oracle_thaw',
  'worldline_seam_glitch',
  'veil_strip_wipe',
  'twenty_tick_freeze',
  'epochal_rewind_field',
] as const;
export type StageTransformKind = (typeof STAGE_TRANSFORM_KINDS)[number];
export const StageTransformKindSchema = z.enum(STAGE_TRANSFORM_KINDS);

export const STAGE_BEAT_TRIGGERS = [
  'stage_enter',
  'wave_intro',
  'camp_rescue',
  'boss_intro',
  'boss_enrage',
  'clash_lock',
  'boss_clear',
] as const;
export type StageBeatTrigger = (typeof STAGE_BEAT_TRIGGERS)[number];
export const StageBeatTriggerSchema = z.enum(STAGE_BEAT_TRIGGERS);

export const STAGE_BEAT_ACTOR_POSES = [
  'idle',
  'guard',
  'taunt',
  'kneel',
  'clash_lock',
  'shatter_stagger',
  'awaken_float',
] as const;
export type StageBeatActorPose = (typeof STAGE_BEAT_ACTOR_POSES)[number];
export const StageBeatActorPoseSchema = z.enum(STAGE_BEAT_ACTOR_POSES);

export const STAGE_BEAT_CAMERA_OPS = [
  'pan',
  'zoom',
  'focusActor',
  'splitFrame',
  'shake',
  'letterbox',
  'reset',
] as const;
export type StageBeatCameraOp = (typeof STAGE_BEAT_CAMERA_OPS)[number];

export const STAGE_BEAT_ACTOR_OPS = [
  'moveTo',
  'face',
  'pose',
  'emote',
  'clashLock',
  'convictionCrack',
  'awakenBurst',
] as const;
export type StageBeatActorOp = (typeof STAGE_BEAT_ACTOR_OPS)[number];

export const STAGE_BEAT_EMOTES = [
  '!',
  '?',
  'sweat',
  'spark',
  'crown_fracture',
  'tea_steam',
] as const;
export type StageBeatEmote = (typeof STAGE_BEAT_EMOTES)[number];

export const STAGE_BEAT_BALLOON_STYLES = ['hero', 'boss', 'referee', 'awakening_shout'] as const;
export type StageBeatBalloonStyle = (typeof STAGE_BEAT_BALLOON_STYLES)[number];

export const STAGE_BEAT_CYCLE_CONDITIONS = [
  'cycle1_only',
  'cycle2_only',
  'act5_only',
  'both',
] as const;
export type StageBeatCycleCondition = (typeof STAGE_BEAT_CYCLE_CONDITIONS)[number];

export const StageBeatCueSchema = z
  .object({
    atTick: z.number().int().nonnegative(),
    camera: z
      .object({
        op: z.enum(STAGE_BEAT_CAMERA_OPS),
        targetX: z.number().finite().optional(),
        targetY: z.number().finite().optional(),
        scale: z.number().finite().min(0.75).max(1.65).optional(),
        actorId: z.string().min(1).max(48).optional(),
        secondaryActorId: z.string().min(1).max(48).optional(),
        intensity: z.number().finite().min(0).max(24).optional(),
        durationTicks: z.number().int().positive().max(300).optional(),
      })
      .strict()
      .optional(),
    actor: z
      .object({
        actorId: z.string().min(1).max(48),
        op: z.enum(STAGE_BEAT_ACTOR_OPS),
        x: z.number().finite().optional(),
        z: z.number().finite().optional(),
        pose: StageBeatActorPoseSchema.optional(),
        emote: z.enum(STAGE_BEAT_EMOTES).optional(),
      })
      .strict()
      .optional(),
    stageTransform: z
      .object({
        kind: StageTransformKindSchema,
        originX: z.number().finite().optional(),
        durationTicks: z.number().int().min(6).max(450),
      })
      .strict()
      .optional(),
    balloon: z
      .object({
        speakerActorId: z.string().min(1).max(48),
        line: StoryDialogueLineSchema,
        style: z.enum(STAGE_BEAT_BALLOON_STYLES),
        holdTicks: z.number().int().min(30).max(240),
      })
      .strict()
      .optional(),
  })
  .strict();

export type StageBeatCue = z.infer<typeof StageBeatCueSchema>;

export const StageBeatScriptSchema = z
  .object({
    id: z.string().min(1).max(64),
    trigger: StageBeatTriggerSchema,
    cycleCondition: z.enum(STAGE_BEAT_CYCLE_CONDITIONS).optional(),
    mode: StageBeatModeSchema,
    totalTicks: z.number().int().min(30).max(1800),
    skippable: z.boolean().default(true),
    cues: z.array(StageBeatCueSchema).min(1).max(48),
  })
  .strict();

export type StageBeatScript = z.infer<typeof StageBeatScriptSchema>;
