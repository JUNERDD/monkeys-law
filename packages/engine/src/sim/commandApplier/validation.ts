import {
  ENTITY_VISUAL_KINDS,
  MAP_PICKUP_KINDS,
  MOD_ANNOUNCE_TONES,
  MOD_SFX_IDS,
  PARTICLE_PRESETS,
  PLAYER_MOD_BADGE_MAX_GRAPHEMES,
  PLAYER_MOD_KEYS,
  PLAYER_MOD_NUMERIC_CLAMPS,
  VISUAL_PHASES,
  VISUAL_SHAPES,
  ZONE_EFFECTS,
  ZONE_VISUAL_KINDS,
  clamp,
  clampVector2D,
  isFiniteNumber,
  isSafeEmoji,
  sanitizeEmoji,
  sanitizeText,
} from '@monkeys-law/shared';
import type {
  PlayerModKey,
  PlayerModValue,
  VisualPhase,
  VisualShape,
  ZoneEffect,
} from '@monkeys-law/shared';
import {
  ENGINE_OWNER_MOD_ID,
  MAP_OWNER_MOD_ID,
  recomputePlayerModifiers,
  trackModInRegistry,
  type PlayerState,
  type WorldState,
} from '../world.js';

export const VALID_MOD_SFX_SET = new Set<string>(MOD_SFX_IDS);
export const VALID_PARTICLE_PRESET_SET = new Set<string>(PARTICLE_PRESETS);
export const VALID_ANNOUNCE_TONE_SET = new Set<string>(MOD_ANNOUNCE_TONES);
export const VALID_ZONE_EFFECT_SET = new Set<string>(ZONE_EFFECTS);
export const VALID_PLAYER_MOD_KEY_SET = new Set<string>(PLAYER_MOD_KEYS);
export const VALID_MAP_PICKUP_KIND_SET = new Set<string>(MAP_PICKUP_KINDS);
export const VALID_VISUAL_SHAPE_SET = new Set<string>(VISUAL_SHAPES);
export const VALID_VISUAL_PHASE_SET = new Set<string>(VISUAL_PHASES);
export const VALID_ENTITY_VISUAL_KIND_SET = new Set<string>(ENTITY_VISUAL_KINDS);
export const VALID_ZONE_VISUAL_KIND_SET = new Set<string>(ZONE_VISUAL_KINDS);

type NumericPlayerModKey = keyof typeof PLAYER_MOD_NUMERIC_CLAMPS;

const NUMERIC_PLAYER_MOD_KEYS = new Set<string>(Object.keys(PLAYER_MOD_NUMERIC_CLAMPS));

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function defaultZoneColor(effect: ZoneEffect): string {
  switch (effect) {
    case 'ice':
      return '#38BDF8';
    case 'sticky':
      return '#F59E0B';
    case 'bouncy':
      return '#EC4899';
    case 'gravity':
      return '#8B5CF6';
    case 'repel':
      return '#EF4444';
    case 'speed':
      return '#22C55E';
    case 'custom':
      return '#94A3B8';
  }
}

export function sanitizeOptionalEmoji(raw: unknown): { ok: boolean; value: string | null } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, value: null };
  }
  if (raw.length === 0) {
    return { ok: true, value: null };
  }
  const clean = sanitizeEmoji(raw, '', PLAYER_MOD_BADGE_MAX_GRAPHEMES);
  if (clean.length > 0 && isSafeEmoji(clean, PLAYER_MOD_BADGE_MAX_GRAPHEMES)) {
    return { ok: true, value: clean };
  }
  return { ok: false, value: null };
}

export function clampEntityVelocity(
  vx: number,
  vy: number,
  maxSpeed: number,
): { vx: number; vy: number } {
  const clamped = clampVector2D(vx, vy, maxSpeed);
  return { vx: clamped.x, vy: clamped.y };
}

export interface SanitizedVisualMeta<TVisualKind extends string> {
  visualKind?: TVisualKind;
  shape?: VisualShape;
  w?: number;
  h?: number;
  rotation?: number;
  phase?: VisualPhase;
  telegraphProgress?: number;
  dirX?: number;
  dirY?: number;
  label?: string;
  labelZh?: string;
}

export type ParseVisualMetaResult<TVisualKind extends string> =
  | {
      readonly ok: true;
      readonly fields: SanitizedVisualMeta<TVisualKind>;
      readonly clearLabel: boolean;
      readonly clearLabelZh: boolean;
    }
  | { readonly ok: false };

/**
 * Shared finite/clamp/enum sanitizer for entity and zone visual metadata
 * (reused across `spawnEntity`, `updateEntity`, and `spawnZone`).
 */
export function parseVisualMeta<TVisualKind extends string>(
  src: Record<string, unknown>,
  bounds: {
    readonly validVisualKinds: ReadonlySet<string>;
    readonly wMin: number;
    readonly wMax: number;
    readonly hMin: number;
    readonly hMax: number;
  },
): ParseVisualMetaResult<TVisualKind> {
  if (
    (src['w'] !== undefined && !isFiniteNumber(src['w'])) ||
    (src['h'] !== undefined && !isFiniteNumber(src['h'])) ||
    (src['rotation'] !== undefined && !isFiniteNumber(src['rotation'])) ||
    (src['telegraphProgress'] !== undefined && !isFiniteNumber(src['telegraphProgress'])) ||
    (src['dirX'] !== undefined && !isFiniteNumber(src['dirX'])) ||
    (src['dirY'] !== undefined && !isFiniteNumber(src['dirY'])) ||
    (src['visualKind'] !== undefined &&
      (typeof src['visualKind'] !== 'string' || !bounds.validVisualKinds.has(src['visualKind']))) ||
    (src['shape'] !== undefined &&
      (typeof src['shape'] !== 'string' || !VALID_VISUAL_SHAPE_SET.has(src['shape']))) ||
    (src['phase'] !== undefined &&
      (typeof src['phase'] !== 'string' || !VALID_VISUAL_PHASE_SET.has(src['phase'])))
  ) {
    return { ok: false };
  }

  const fields: SanitizedVisualMeta<TVisualKind> = {};
  if (src['visualKind'] !== undefined) {
    fields.visualKind = src['visualKind'] as TVisualKind;
  }
  if (src['shape'] !== undefined) {
    fields.shape = src['shape'] as VisualShape;
  }
  if (src['w'] !== undefined) {
    fields.w = clamp(src['w'] as number, bounds.wMin, bounds.wMax);
  }
  if (src['h'] !== undefined) {
    fields.h = clamp(src['h'] as number, bounds.hMin, bounds.hMax);
  }
  if (src['rotation'] !== undefined) {
    fields.rotation = src['rotation'] as number;
  }
  if (src['phase'] !== undefined) {
    fields.phase = src['phase'] as VisualPhase;
  }
  if (src['telegraphProgress'] !== undefined) {
    fields.telegraphProgress = clamp(src['telegraphProgress'] as number, 0, 1);
  }
  if (src['dirX'] !== undefined) {
    fields.dirX = clamp(src['dirX'] as number, -1, 1);
  }
  if (src['dirY'] !== undefined) {
    fields.dirY = clamp(src['dirY'] as number, -1, 1);
  }

  let clearLabel = false;
  if (src['label'] === null) {
    clearLabel = true;
  } else if (typeof src['label'] === 'string') {
    const cleanLabel = sanitizeText(src['label'], 32);
    if (cleanLabel.length > 0) {
      fields.label = cleanLabel;
    } else {
      clearLabel = true;
    }
  }

  let clearLabelZh = false;
  if (src['labelZh'] === null) {
    clearLabelZh = true;
  } else if (typeof src['labelZh'] === 'string') {
    const cleanLabelZh = sanitizeText(src['labelZh'], 32);
    if (cleanLabelZh.length > 0) {
      fields.labelZh = cleanLabelZh;
    } else {
      clearLabelZh = true;
    }
  }

  return { ok: true, fields, clearLabel, clearLabelZh };
}

export function hasForeignPlayerMod(
  world: WorldState,
  callerModId: string,
  playerId: string,
  key?: PlayerModKey,
): boolean {
  for (const [ownerModId, byPlayer] of world.modifiers.playerMods) {
    if (
      ownerModId === callerModId ||
      ownerModId === MAP_OWNER_MOD_ID ||
      ownerModId === ENGINE_OWNER_MOD_ID
    ) {
      continue;
    }
    const byKey = byPlayer.get(playerId);
    if (!byKey || byKey.size === 0) {
      continue;
    }
    if (key === undefined || byKey.has(key)) {
      return true;
    }
  }
  return false;
}

export function validateAndSanitizePlayerModValue(
  key: PlayerModKey,
  rawValue: unknown,
): { ok: true; value: PlayerModValue } | { ok: false } {
  if (NUMERIC_PLAYER_MOD_KEYS.has(key)) {
    if (!isFiniteNumber(rawValue)) {
      return { ok: false };
    }
    const clampCfg = PLAYER_MOD_NUMERIC_CLAMPS[key as NumericPlayerModKey];
    return { ok: true, value: clamp(rawValue, clampCfg.perMod.min, clampCfg.perMod.max) };
  }

  if (key === 'invertControls' || key === 'slippery') {
    if (typeof rawValue !== 'boolean') {
      return { ok: false };
    }
    return { ok: true, value: rawValue };
  }

  // badgeEmoji
  const emojiRes = sanitizeOptionalEmoji(rawValue);
  if (!emojiRes.ok) {
    return { ok: false };
  }
  return { ok: true, value: emojiRes.value };
}

export function setModPlayerModifier(
  world: WorldState,
  modId: string,
  player: PlayerState,
  key: PlayerModKey,
  value: PlayerModValue,
  expiresAtTime: number | null,
): void {
  trackModInRegistry(world.modifiers, modId);
  let byPlayer = world.modifiers.playerMods.get(modId);
  if (!byPlayer) {
    byPlayer = new Map();
    world.modifiers.playerMods.set(modId, byPlayer);
  }
  let byKey = byPlayer.get(player.id);
  if (!byKey) {
    byKey = new Map();
    byPlayer.set(player.id, byKey);
  }
  byKey.set(key, {
    modId,
    key,
    value,
    expiresAtTime,
  });
  recomputePlayerModifiers(world, player);
}
