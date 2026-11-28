import { PVE_LOOT_KINDS, PVE_MOUNT_KINDS } from '../campaign/lootDrops.js';
import { COMBATANT_ROLES, COMBATANT_TEAMS, ENEMY_ARCHETYPE_IDS } from '../campaign/types.js';
import {
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_PVE_HERO_STOCKS,
  PLAYER_NAME_MAX_LEN,
  SHIELD_MAX_HP,
  ULTIMATE_CHARGE_MAX,
} from '../constants/combat.js';
import { ENTITY_VISUAL_KINDS, VISUAL_PHASES, VISUAL_SHAPES, ZONE_VISUAL_KINDS } from '../events.js';
import { FIGHTER_IDS } from '../fighters.js';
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
import { ATTACK_DIRS, KO_TYPES, PLAYER_ACTION_STATES, PLAYER_LIFECYCLES } from './common.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isFiniteNum,
  isInSet,
  isIntInRange,
  isNonNegInt,
  isNonNegNum,
  isPlainRecord,
  isPosInt,
  isPosNum,
  isStrLen,
} from './fastPrimitives.js';

const FIGHTER_ID_SET = new Set<string>(FIGHTER_IDS);
const LIFECYCLE_SET = new Set<string>(PLAYER_LIFECYCLES);
const ACTION_STATE_SET = new Set<string>(PLAYER_ACTION_STATES);
const ATTACK_DIR_SET = new Set<string>(ATTACK_DIRS);
const KO_TYPE_SET = new Set<string>(KO_TYPES);
const PICKUP_KIND_SET = new Set<string>(MAP_PICKUP_KINDS);
const COMBATANT_TEAM_SET = new Set<string>(COMBATANT_TEAMS);
const COMBATANT_ROLE_SET = new Set<string>(COMBATANT_ROLES);
const ENEMY_ARCHETYPE_SET = new Set<string>(ENEMY_ARCHETYPE_IDS);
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
const PVE_MOUNT_KIND_SET = new Set<string>(PVE_MOUNT_KINDS);

const PLAYER_OPT_KEYS = [
  'upSpecialCooldownRatio',
  'downSpecialCooldownRatio',
  'ultimateCharge',
  'ultimateActiveTicks',
  'comboCount',
  'comboDamage',
  'activeWeaponKind',
  'heldItemMaxUses',
  'team',
  'role',
  'enemyKind',
  'hp',
  'maxHp',
  'bossPhase',
  'bossEnraged',
  'downedReviveProgress',
  'z',
  'mana',
  'maxMana',
  'pveWeaponId',
  'companionId',
  'mountKind',
  'titanTicks',
  'potions',
  'tonics',
  'level',
  'lastAckSeq',
  'speedMult',
  'jumpMult',
  'gravityMult',
  'chalk',
  'heldSketchId',
] as const;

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

export function isValidFastPlayer(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  if (
    !isStrLen(val.id, 1, 64) ||
    !isStrLen(val.name, 1, PLAYER_NAME_MAX_LEN) ||
    !isStrLen(val.color, 4, 16) ||
    typeof val.isBot !== 'boolean' ||
    typeof val.isHost !== 'boolean' ||
    typeof val.connected !== 'boolean' ||
    !isInSet(val.lifecycle, LIFECYCLE_SET) ||
    !isFiniteNum(val.x) ||
    !isFiniteNum(val.y) ||
    !isFiniteNum(val.vx) ||
    !isFiniteNum(val.vy) ||
    !isFiniteNum(val.aimX) ||
    !isFiniteNum(val.aimY) ||
    !isPosNum(val.radius) ||
    !isPosNum(val.scale) ||
    typeof val.dashing !== 'boolean' ||
    !isFiniteInRange(val.dashCooldownRatio, 0, 1) ||
    !isFiniteInRange(val.abilityCooldownRatio, 0, 1) ||
    !isFiniteInRange(val.fallProgress, 0, 1) ||
    !isNonNegInt(val.score) ||
    !isNullableEmoji(val.badgeEmoji) ||
    typeof val.invertControls !== 'boolean' ||
    typeof val.slippery !== 'boolean' ||
    typeof val.impulseImmune !== 'boolean' ||
    !isInSet(val.fighterId, FIGHTER_ID_SET) ||
    !isFiniteInRange(val.damagePct, DAMAGE_PCT_MIN, DAMAGE_PCT_MAX) ||
    !isIntInRange(val.stocks, 0, MAX_PVE_HERO_STOCKS) ||
    (val.facing !== 1 && val.facing !== -1) ||
    typeof val.grounded !== 'boolean' ||
    !isIntInRange(val.jumpsLeft, 0, 4) ||
    !isInSet(val.actionState, ACTION_STATE_SET) ||
    !isNonNegInt(val.actionTick) ||
    (val.attackDir !== null && !isInSet(val.attackDir, ATTACK_DIR_SET)) ||
    !isFiniteInRange(val.shieldHp, 0, SHIELD_MAX_HP) ||
    !isNonNegInt(val.hitstunTicks) ||
    !isNonNegInt(val.invulnTicks) ||
    !isFiniteInRange(val.chargeRatio, 0, 1) ||
    (val.heldItem !== null && !isInSet(val.heldItem, PICKUP_KIND_SET)) ||
    !isNonNegInt(val.heldItemUses) ||
    (val.koType !== null && !isInSet(val.koType, KO_TYPE_SET))
  ) {
    return false;
  }
  return (
    (val.upSpecialCooldownRatio === undefined ||
      isFiniteInRange(val.upSpecialCooldownRatio, 0, 1)) &&
    (val.downSpecialCooldownRatio === undefined ||
      isFiniteInRange(val.downSpecialCooldownRatio, 0, 1)) &&
    (val.ultimateCharge === undefined ||
      isFiniteInRange(val.ultimateCharge, 0, ULTIMATE_CHARGE_MAX)) &&
    (val.ultimateActiveTicks === undefined || isNonNegInt(val.ultimateActiveTicks)) &&
    (val.comboCount === undefined || isNonNegInt(val.comboCount)) &&
    (val.comboDamage === undefined || isNonNegNum(val.comboDamage)) &&
    (val.activeWeaponKind === undefined ||
      val.activeWeaponKind === null ||
      isInSet(val.activeWeaponKind, PICKUP_KIND_SET)) &&
    (val.heldItemMaxUses === undefined || isNonNegInt(val.heldItemMaxUses)) &&
    (val.team === undefined || isInSet(val.team, COMBATANT_TEAM_SET)) &&
    (val.role === undefined || isInSet(val.role, COMBATANT_ROLE_SET)) &&
    (val.enemyKind === undefined || isInSet(val.enemyKind, ENEMY_ARCHETYPE_SET)) &&
    (val.hp === undefined || isNonNegNum(val.hp)) &&
    (val.maxHp === undefined || isPosNum(val.maxHp)) &&
    (val.bossPhase === undefined || isIntInRange(val.bossPhase, 1, 3)) &&
    (val.bossEnraged === undefined || typeof val.bossEnraged === 'boolean') &&
    (val.downedReviveProgress === undefined || isFiniteInRange(val.downedReviveProgress, 0, 1)) &&
    (val.z === undefined || isFiniteNum(val.z)) &&
    (val.mana === undefined || isFiniteInRange(val.mana, 0, 200)) &&
    (val.maxMana === undefined || (isPosNum(val.maxMana) && val.maxMana <= 200)) &&
    (val.pveWeaponId === undefined || isStrLen(val.pveWeaponId, 1, 64)) &&
    (val.companionId === undefined || isStrLen(val.companionId, 1, 64)) &&
    (val.mountKind === undefined || isInSet(val.mountKind, PVE_MOUNT_KIND_SET)) &&
    (val.titanTicks === undefined || isNonNegInt(val.titanTicks)) &&
    (val.potions === undefined || isIntInRange(val.potions, 0, 9)) &&
    (val.tonics === undefined || isIntInRange(val.tonics, 0, 9)) &&
    (val.level === undefined || isIntInRange(val.level, 1, 99)) &&
    (val.lastAckSeq === undefined || isNonNegInt(val.lastAckSeq)) &&
    (val.speedMult === undefined || (isPosNum(val.speedMult) && val.speedMult <= 10)) &&
    (val.jumpMult === undefined || (isPosNum(val.jumpMult) && val.jumpMult <= 10)) &&
    (val.gravityMult === undefined || (isNonNegNum(val.gravityMult) && val.gravityMult <= 10)) &&
    (val.chalk === undefined || isFiniteInRange(val.chalk, 0, 100)) &&
    (val.heldSketchId === undefined || isStrLen(val.heldSketchId, 1, 32)) &&
    hasOnlyKnownKeys(val, 40, PLAYER_OPT_KEYS)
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
