import { z } from 'zod';
import type { MapPickupKind } from '../maps/types.js';
import type { LocalizedText } from '../providers/types.js';

// ---------------------------------------------------------------------------
// Ink Forge (Sketchcraft) Constants, Enums & Wire Schemas
// ---------------------------------------------------------------------------

export const SKETCH_CHALK_MAX = 100;
export const SKETCH_CHALK_INITIAL = 65;
export const SKETCH_CHALK_REGEN_PER_SEC = 7.5;
export const SKETCH_CHALK_HIT_REFUND = 6;
export const SKETCH_CHALK_SHATTER_REFUND = 16;
export const SKETCH_WALL_DISCOUNT_MULT = 0.75;
export const SKETCH_WALL_PROXIMITY_PX = 96;

export const SKETCH_MAX_POINTS_PER_STROKE = 32;
export const SKETCH_MAX_TOTAL_POINTS = 40;
export const SKETCH_MAX_STROKES = 2;
export const SKETCH_MAX_CONSTRUCTS_PER_PLAYER = 3;
export const SKETCH_MAX_ROOM_CONSTRUCTS = 14;
export const SKETCH_MAX_ROOM_DEFINITIONS = 32;
export const SKETCH_COOLDOWN_TICKS = 14;
export const SKETCH_INTERRUPT_COOLDOWN_TICKS = 24;
export const SKETCH_SHIELD_TICKS = 16;
export const SKETCH_MIN_SPAN_PX = 22;
export const SKETCH_MAX_WORLD_COORD = 5000;
export const SKETCH_MAX_COMMIT_DISTANCE_PX = 440;

export const SKETCH_DISPLAY_MODES = ['stylized', 'raw'] as const;
export type SketchDisplayMode = (typeof SKETCH_DISPLAY_MODES)[number];
export const SketchDisplayModeSchema = z.enum(SKETCH_DISPLAY_MODES);

export const SKETCH_KINDS = ['platform', 'wall', 'spring', 'melee', 'ranged', 'explosive'] as const;
export type SketchKind = (typeof SKETCH_KINDS)[number];
export const SketchKindSchema = z.enum(SKETCH_KINDS);

export const SKETCH_ATTACHMENTS = ['none', 'scope', 'heavy_head', 'fuse_mine'] as const;
export type SketchAttachment = (typeof SKETCH_ATTACHMENTS)[number];
export const SketchAttachmentSchema = z.enum(SKETCH_ATTACHMENTS);

export interface ChalkSwatch {
  readonly color: string;
  readonly accent: string;
}

export const CHALK_PALETTE: readonly ChalkSwatch[] = [
  { color: '#F8FAFC', accent: '#38BDF8' },
  { color: '#FDE047', accent: '#F97316' },
  { color: '#67E8F9', accent: '#0EA5E9' },
  { color: '#FDA4AF', accent: '#F43F5E' },
  { color: '#86EFAC', accent: '#10B981' },
  { color: '#DDD6FE', accent: '#8B5CF6' },
] as const;

export const SKETCH_KIND_LABELS: Readonly<Record<SketchKind, LocalizedText>> = {
  platform: { en: 'Ink Ledge', 'zh-CN': '灵墨平台' },
  wall: { en: 'Ink Barrier', 'zh-CN': '灵墨屏障' },
  spring: { en: 'Ink Spring', 'zh-CN': '灵墨弹板' },
  melee: { en: 'Ink Blade', 'zh-CN': '灵墨战刃' },
  ranged: { en: 'Ink Blaster', 'zh-CN': '灵墨射线' },
  explosive: { en: 'Ink Bomb', 'zh-CN': '灵墨爆弹' },
};

export const SKETCH_ATTACHMENT_LABELS: Readonly<Record<SketchAttachment, LocalizedText>> = {
  none: { en: '', 'zh-CN': '' },
  scope: { en: 'Scoped', 'zh-CN': '瞄准镜' },
  heavy_head: { en: 'Heavy Head', 'zh-CN': '重锤头' },
  fuse_mine: { en: 'Snap Mine', 'zh-CN': '感应雷' },
};

export function isSketchConstructKind(kind: SketchKind): boolean {
  return kind === 'platform' || kind === 'wall' || kind === 'spring';
}

export const SketchPointSchema = z
  .object({
    x: z.number().finite().min(-SKETCH_MAX_WORLD_COORD).max(SKETCH_MAX_WORLD_COORD),
    y: z.number().finite().min(-SKETCH_MAX_WORLD_COORD).max(SKETCH_MAX_WORLD_COORD),
  })
  .strict();

export type SketchPoint = z.infer<typeof SketchPointSchema>;

export const SketchNormalizedPointSchema = z
  .object({
    x: z.number().finite().min(-1).max(1),
    y: z.number().finite().min(-1).max(1),
  })
  .strict();

export const SketchStrokeSchema = z
  .array(SketchPointSchema)
  .min(2)
  .max(SKETCH_MAX_POINTS_PER_STROKE);

export type SketchStroke = z.infer<typeof SketchStrokeSchema>;

export const SketchNormalizedStrokeSchema = z
  .array(SketchNormalizedPointSchema)
  .min(2)
  .max(SKETCH_MAX_POINTS_PER_STROKE)
  .readonly();

export const SketchStrokesSchema = z
  .array(SketchStrokeSchema)
  .min(1)
  .max(SKETCH_MAX_STROKES)
  .refine((strokes) => strokes.reduce((sum, s) => sum + s.length, 0) <= SKETCH_MAX_TOTAL_POINTS, {
    message: `COMMIT_SKETCH strokes exceed maximum ${SKETCH_MAX_TOTAL_POINTS} total points`,
  });

export const SketchGamepadPresetSchema = z
  .object({
    kind: SketchKindSchema,
    sizeRatio: z.number().finite().min(0).max(1),
    angleRad: z.number().finite().min(-Math.PI).max(Math.PI),
    attachment: SketchAttachmentSchema.optional(),
    offsetX: z
      .number()
      .finite()
      .min(-SKETCH_MAX_COMMIT_DISTANCE_PX)
      .max(SKETCH_MAX_COMMIT_DISTANCE_PX)
      .optional(),
    offsetY: z
      .number()
      .finite()
      .min(-SKETCH_MAX_COMMIT_DISTANCE_PX)
      .max(SKETCH_MAX_COMMIT_DISTANCE_PX)
      .optional(),
  })
  .strict();

export type SketchGamepadPreset = z.infer<typeof SketchGamepadPresetSchema>;

export const SketchCommitPayloadSchema = z
  .object({
    strokes: SketchStrokesSchema.optional(),
    gamepadPreset: SketchGamepadPresetSchema.optional(),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
  })
  .strict()
  .refine((val) => val.strokes !== undefined || val.gamepadPreset !== undefined, {
    message: 'COMMIT_SKETCH requires strokes or gamepadPreset',
  });

export type SketchCommitPayload = z.infer<typeof SketchCommitPayloadSchema>;

export const SketchVectorDefSchema = z
  .object({
    id: z.string().min(1).max(32),
    ownerId: z.string().min(1).max(64),
    kind: SketchKindSchema,
    attachment: SketchAttachmentSchema,
    weaponKind: z
      .enum(['hammer', 'katana', 'greatsword', 'slime_blaster', 'railgun', 'bomb', 'spring_mine'])
      .nullable(),
    color: z.string().min(4).max(16),
    accentColor: z.string().min(4).max(16),
    sizeRatio: z.number().finite().min(0).max(1),
    aspectRatio: z.number().finite().min(0.1).max(10),
    peeledFromWall: z.boolean(),
    strokes: z.array(SketchNormalizedStrokeSchema).min(1).max(SKETCH_MAX_STROKES).readonly(),
  })
  .strict();

export type SketchVectorDef = z.infer<typeof SketchVectorDefSchema>;

export interface SketchBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export interface SketchRecognitionResult {
  readonly kind: SketchKind;
  readonly attachment: SketchAttachment;
  readonly weaponKind: MapPickupKind | null;
  readonly confidence: number;
  readonly bounds: SketchBounds;
  readonly aspectRatio: number;
  readonly sizeRatio: number;
  readonly angleRad: number;
  readonly curvature: number;
  readonly closedRatio: number;
}

export interface SketchConstructSpec {
  readonly platformW: number;
  readonly platformH: number;
  readonly hp: number;
  readonly ttlSec: number;
  readonly bounceMult: number;
  readonly canReflect: boolean;
}

export interface SketchWeaponModSpec {
  readonly weaponKind: MapPickupKind;
  readonly damageMult: number;
  readonly kbMult: number;
  readonly rangeMult: number;
  readonly speedPenaltyMult: number;
  readonly projectileSpeedMult: number;
  readonly blastRadiusMult: number;
  readonly uses: number;
  readonly scopedLaser: boolean;
}

export interface SketchResolvedStats {
  readonly kind: SketchKind;
  readonly attachment: SketchAttachment;
  readonly weaponKind: MapPickupKind | null;
  readonly chalkCost: number;
  readonly baseChalkCost: number;
  readonly peeledFromWall: boolean;
  readonly sizeRatio: number;
  readonly aspectRatio: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly angleRad: number;
  readonly construct?: SketchConstructSpec;
  readonly weapon?: SketchWeaponModSpec;
}
