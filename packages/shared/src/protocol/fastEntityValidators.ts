import { PVE_LOOT_KINDS } from '../campaign/lootDrops.js';
import { ENTITY_VISUAL_KINDS, VISUAL_PHASES, VISUAL_SHAPES, ZONE_VISUAL_KINDS } from '../events.js';
import {
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  PLATFORM_KINDS,
  PLATFORM_MATERIALS,
  PLATFORM_STATES,
  PROP_STATES,
} from '../maps/types.js';
import { ZONE_EFFECTS } from '../mod-api/worldView.js';
import { isSafeEmoji } from '../prng.js';
import { isValidFastPlayer } from './fastPlayerValidator.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isFiniteNum,
  isInSet,
  isNonNegInt,
  isNonNegNum,
  isPlainRecord,
  isPosInt,
  isPosNum,
  isStrLen,
} from './fastPrimitives.js';

export { isValidFastPlayer };

const PICKUP_KIND_SET = new Set<string>(MAP_PICKUP_KINDS);
const PLATFORM_KIND_SET = new Set<string>(PLATFORM_KINDS);
const PLATFORM_STATE_SET = new Set<string>(PLATFORM_STATES);
const PLATFORM_MATERIAL_SET = new Set<string>(PLATFORM_MATERIALS);
const PROP_KIND_SET = new Set<string>(MAP_PROP_KINDS);
const PROP_STATE_SET = new Set<string>(PROP_STATES);
const ENTITY_VISUAL_SET = new Set<string>(ENTITY_VISUAL_KINDS);
const ZONE_VISUAL_SET = new Set<string>(ZONE_VISUAL_KINDS);
const VISUAL_SHAPE_SET = new Set<string>(VISUAL_SHAPES);
const VISUAL_PHASE_SET = new Set<string>(VISUAL_PHASES);
const ZONE_EFFECT_SET = new Set<string>(ZONE_EFFECTS);
const PVE_LOOT_KIND_SET = new Set<string>(PVE_LOOT_KINDS);

const PLATFORM_OPT_KEYS = [
  'conveyorSpeed',
  'tilt',
  'hp',
  'maxHp',
  'destructible',
  'material',
  'styleTag',
] as const;

const PROP_OPT_KEYS = ['fuseTicks', 'anchorId', 'corrupted', 'z'] as const;

const SHARED_VISUAL_OPT_KEYS = [
  'visualKind',
  'shape',
  'w',
  'h',
  'rotation',
  'phase',
  'telegraphProgress',
  'dirX',
  'dirY',
  'label',
  'labelZh',
  'tag',
] as const;

const ENTITY_OPT_KEYS = [
  'pickupKind',
  'hp',
  'maxHp',
  'static',
  'z',
  'lootKind',
  ...SHARED_VISUAL_OPT_KEYS,
] as const;
const ZONE_OPT_KEYS = SHARED_VISUAL_OPT_KEYS;

function isNullableEmoji(val: unknown): boolean {
  return val === null || (typeof val === 'string' && isSafeEmoji(val, 2));
}

function isValidSharedVisualMeta(val: Record<string, unknown>): boolean {
  return (
    (val.shape === undefined || isInSet(val.shape, VISUAL_SHAPE_SET)) &&
    (val.rotation === undefined || isFiniteNum(val.rotation)) &&
    (val.phase === undefined || isInSet(val.phase, VISUAL_PHASE_SET)) &&
    (val.telegraphProgress === undefined || isFiniteInRange(val.telegraphProgress, 0, 1)) &&
    (val.dirX === undefined || isFiniteInRange(val.dirX, -1, 1)) &&
    (val.dirY === undefined || isFiniteInRange(val.dirY, -1, 1)) &&
    (val.label === undefined || isStrLen(val.label, 1, 32)) &&
    (val.labelZh === undefined || isStrLen(val.labelZh, 1, 32)) &&
    (val.tag === undefined || val.tag === null || isStrLen(val.tag, 0, 32))
  );
}

export function isValidFastPlatform(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 64) &&
    isFiniteNum(val.x) &&
    isFiniteNum(val.y) &&
    isPosNum(val.w) &&
    isPosNum(val.h) &&
    isInSet(val.kind, PLATFORM_KIND_SET) &&
    typeof val.passThrough === 'boolean' &&
    isFiniteNum(val.vx) &&
    isFiniteNum(val.vy) &&
    isInSet(val.state, PLATFORM_STATE_SET) &&
    (val.conveyorSpeed === undefined || isFiniteNum(val.conveyorSpeed)) &&
    (val.tilt === undefined || isFiniteNum(val.tilt)) &&
    (val.hp === undefined || isNonNegNum(val.hp)) &&
    (val.maxHp === undefined || isPosNum(val.maxHp)) &&
    (val.destructible === undefined || typeof val.destructible === 'boolean') &&
    (val.material === undefined || isInSet(val.material, PLATFORM_MATERIAL_SET)) &&
    (val.styleTag === undefined || isStrLen(val.styleTag, 1, 32)) &&
    hasOnlyKnownKeys(val, 10, PLATFORM_OPT_KEYS)
  );
}

export function isValidFastProp(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 64) &&
    isInSet(val.kind, PROP_KIND_SET) &&
    isFiniteNum(val.x) &&
    isFiniteNum(val.y) &&
    isFiniteNum(val.vx) &&
    isFiniteNum(val.vy) &&
    isPosNum(val.w) &&
    isPosNum(val.h) &&
    isNonNegNum(val.hp) &&
    isPosNum(val.maxHp) &&
    isInSet(val.state, PROP_STATE_SET) &&
    (val.fuseTicks === undefined || isNonNegInt(val.fuseTicks)) &&
    (val.anchorId === undefined || isStrLen(val.anchorId, 1, 64)) &&
    (val.corrupted === undefined || typeof val.corrupted === 'boolean') &&
    (val.z === undefined || isFiniteNum(val.z)) &&
    hasOnlyKnownKeys(val, 11, PROP_OPT_KEYS)
  );
}

export function isValidFastEntity(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 96) &&
    isStrLen(val.ownerModId, 1, 64) &&
    isStrLen(val.kind, 1, 32) &&
    isFiniteNum(val.x) &&
    isFiniteNum(val.y) &&
    isFiniteNum(val.vx) &&
    isFiniteNum(val.vy) &&
    isPosNum(val.radius) &&
    typeof val.solid === 'boolean' &&
    isStrLen(val.color, 4, 16) &&
    isNullableEmoji(val.emoji) &&
    isNonNegNum(val.ttl) &&
    (val.pickupKind === undefined || isInSet(val.pickupKind, PICKUP_KIND_SET)) &&
    (val.hp === undefined || isNonNegInt(val.hp)) &&
    (val.maxHp === undefined || isPosInt(val.maxHp)) &&
    (val.static === undefined || typeof val.static === 'boolean') &&
    (val.z === undefined || isFiniteNum(val.z)) &&
    (val.lootKind === undefined || isInSet(val.lootKind, PVE_LOOT_KIND_SET)) &&
    (val.visualKind === undefined || isInSet(val.visualKind, ENTITY_VISUAL_SET)) &&
    (val.w === undefined || isFiniteInRange(val.w, 8, 3600)) &&
    (val.h === undefined || isFiniteInRange(val.h, 8, 2400)) &&
    isValidSharedVisualMeta(val) &&
    hasOnlyKnownKeys(val, 12, ENTITY_OPT_KEYS)
  );
}

export function isValidFastZone(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 96) &&
    isStrLen(val.ownerModId, 1, 64) &&
    isFiniteNum(val.x) &&
    isFiniteNum(val.y) &&
    isPosNum(val.radius) &&
    isInSet(val.effect, ZONE_EFFECT_SET) &&
    isFiniteNum(val.strength) &&
    isStrLen(val.color, 4, 16) &&
    isNonNegNum(val.ttl) &&
    (val.visualKind === undefined || isInSet(val.visualKind, ZONE_VISUAL_SET)) &&
    (val.w === undefined || isFiniteInRange(val.w, 20, 5600)) &&
    (val.h === undefined || isFiniteInRange(val.h, 16, 2400)) &&
    isValidSharedVisualMeta(val) &&
    hasOnlyKnownKeys(val, 9, ZONE_OPT_KEYS)
  );
}
