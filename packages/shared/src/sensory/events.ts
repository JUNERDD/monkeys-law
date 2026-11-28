import { z } from 'zod';
import { CombatantRoleSchema, EnemyArchetypeIdSchema } from '../campaign/types.js';
import {
  ANNOUNCE_MAX_LEN,
  HITSTOP_MAX_MS,
  HITSTOP_MIN_MS,
  PARTICLES_COUNT_MAX,
  PARTICLES_COUNT_MIN,
  SCREEN_SHAKE_INTENSITY_MAX,
  SCREEN_SHAKE_INTENSITY_MIN,
  SCREEN_SHAKE_MAX_MS,
  SCREEN_SHAKE_MIN_MS,
} from '../constants/modLimits.js';
import { ArenaEventKindSchema } from '../events.js';
import { FighterIdSchema } from '../fighters.js';
import { AnnouncerVoiceIdSchema, SfxIdSchema } from './audioCatalog.js';

// ---------------------------------------------------------------------------
// Particle Presets & Announcement Tones
// ---------------------------------------------------------------------------

export const PARTICLE_PRESETS = [
  'confetti',
  'sparks',
  'smoke',
  'hearts',
  'stars',
  'splash',
  'ring',
  'emoji',
  'lightning',
  // Arena Combat & KO FX
  'slash',
  'shockwave',
  'ko_beam',
  'star_burst',
  'flame',
  // Environmental Destruction Debris FX
  'debris_stone',
  'debris_wood',
  'debris_metal',
  'debris_glass',
  // Elemental, Blossom & Ultimate FX
  'frost',
  'petals',
  'ultimate_aura',
  // 2.5D Belt-Scroll KO Juice, Loot, Magic & Progression FX
  'enemy_death_burst',
  'boss_explosion_chain',
  'soul_ascend',
  'armor_shatter',
  'ko_blast_cannon',
  'loot_fountain',
  'magic_cast_burst',
  'level_up_pillar',
  // Ink Forge Sketchcraft FX
  'chalk_dust',
] as const;

export type ParticlePreset = (typeof PARTICLE_PRESETS)[number];
export const ParticlePresetSchema = z.enum(PARTICLE_PRESETS);

export const KO_BURST_DEATH_STYLES = [
  'ragdoll_soul',
  'shatter',
  'boss_cataclysm',
  'blast_cannon',
] as const;
export type KoBurstDeathStyle = (typeof KO_BURST_DEATH_STYLES)[number];
export const KoBurstDeathStyleSchema = z.enum(KO_BURST_DEATH_STYLES);

export const SPEECH_BUBBLE_TONES = ['taunt', 'panic', 'chronicler'] as const;
export type SpeechBubbleTone = (typeof SPEECH_BUBBLE_TONES)[number];
export const SpeechBubbleToneSchema = z.enum(SPEECH_BUBBLE_TONES);

export const MOD_ANNOUNCE_TONES = ['referee', 'karma', 'hype', 'warning'] as const;
export type ModAnnounceTone = (typeof MOD_ANNOUNCE_TONES)[number];
export const ModAnnounceToneSchema = z.enum(MOD_ANNOUNCE_TONES);

export const ENGINE_ANNOUNCE_TONES = [...MOD_ANNOUNCE_TONES, 'ko'] as const;
export type EngineAnnounceTone = ModAnnounceTone | 'ko';
export const EngineAnnounceToneSchema = z.enum(ENGINE_ANNOUNCE_TONES);

// ---------------------------------------------------------------------------
// Sensory Events
// ---------------------------------------------------------------------------

export const SfxSensoryEventSchema = z
  .object({
    k: z.literal('sfx'),
    id: SfxIdSchema,
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
    vol: z.number().finite().min(0).max(1).optional(),
    pitch: z.number().finite().min(0.5).max(2.0).optional(),
  })
  .strict();

export const VoiceSensoryEventSchema = z
  .object({
    k: z.literal('voice'),
    id: AnnouncerVoiceIdSchema,
    vol: z.number().finite().min(0).max(1).optional(),
  })
  .strict();

export const FxSensoryEventSchema = z
  .object({
    k: z.literal('fx'),
    preset: ParticlePresetSchema,
    x: z.number().finite(),
    y: z.number().finite(),
    color: z.string().max(16).optional(),
    count: z.number().int().min(PARTICLES_COUNT_MIN).max(PARTICLES_COUNT_MAX).optional(),
    emoji: z.string().max(32).optional(),
  })
  .strict();

export const ShakeSensoryEventSchema = z
  .object({
    k: z.literal('shake'),
    intensity: z.number().finite().min(SCREEN_SHAKE_INTENSITY_MIN).max(SCREEN_SHAKE_INTENSITY_MAX),
    ms: z.number().finite().min(SCREEN_SHAKE_MIN_MS).max(SCREEN_SHAKE_MAX_MS),
  })
  .strict();

export const HitstopSensoryEventSchema = z
  .object({
    k: z.literal('hitstop'),
    ms: z.number().finite().min(HITSTOP_MIN_MS).max(HITSTOP_MAX_MS),
  })
  .strict();

export const AnnounceSensoryEventSchema = z
  .object({
    k: z.literal('announce'),
    text: z.string().min(1).max(ANNOUNCE_MAX_LEN),
    textZh: z.string().min(1).max(ANNOUNCE_MAX_LEN).optional(),
    tone: EngineAnnounceToneSchema,
    icon: z.string().max(32).optional(),
    ms: z.number().finite().positive().max(10000).optional(),
    voiceId: AnnouncerVoiceIdSchema.optional(),
    eventKind: ArenaEventKindSchema.optional(),
  })
  .strict();

export const FloatTextSensoryEventSchema = z
  .object({
    k: z.literal('float'),
    text: z.string().min(1).max(40),
    textZh: z.string().min(1).max(40).optional(),
    x: z.number().finite(),
    y: z.number().finite(),
    color: z.string().max(16).optional(),
  })
  .strict();

export const KoBurstSensoryEventSchema = z
  .object({
    k: z.literal('ko_burst'),
    x: z.number().finite(),
    y: z.number().finite(),
    vx: z.number().finite(),
    vy: z.number().finite(),
    radius: z.number().finite().positive(),
    color: z.string().min(4).max(16),
    role: CombatantRoleSchema,
    deathStyle: KoBurstDeathStyleSchema,
    fighterId: FighterIdSchema.optional(),
    enemyKind: EnemyArchetypeIdSchema.optional(),
  })
  .strict();

export const SpeechBubbleSensoryEventSchema = z
  .object({
    k: z.literal('speech_bubble'),
    speakerId: z.string().min(1).max(64),
    text: z.string().min(1).max(160),
    textZh: z.string().min(1).max(160),
    tone: SpeechBubbleToneSchema,
    durationMs: z.number().finite().positive().max(10000),
  })
  .strict();

export const SensoryEventSchema = z.discriminatedUnion('k', [
  SfxSensoryEventSchema,
  VoiceSensoryEventSchema,
  FxSensoryEventSchema,
  ShakeSensoryEventSchema,
  HitstopSensoryEventSchema,
  AnnounceSensoryEventSchema,
  FloatTextSensoryEventSchema,
  KoBurstSensoryEventSchema,
  SpeechBubbleSensoryEventSchema,
]);

export type SfxSensoryEvent = z.infer<typeof SfxSensoryEventSchema>;
export type VoiceSensoryEvent = z.infer<typeof VoiceSensoryEventSchema>;
export type FxSensoryEvent = z.infer<typeof FxSensoryEventSchema>;
export type ShakeSensoryEvent = z.infer<typeof ShakeSensoryEventSchema>;
export type HitstopSensoryEvent = z.infer<typeof HitstopSensoryEventSchema>;
export type AnnounceSensoryEvent = z.infer<typeof AnnounceSensoryEventSchema>;
export type FloatTextSensoryEvent = z.infer<typeof FloatTextSensoryEventSchema>;
export type KoBurstSensoryEvent = z.infer<typeof KoBurstSensoryEventSchema>;
export type SpeechBubbleSensoryEvent = z.infer<typeof SpeechBubbleSensoryEventSchema>;
export type SensoryEvent = z.infer<typeof SensoryEventSchema>;
