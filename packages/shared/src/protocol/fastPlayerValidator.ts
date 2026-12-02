import { ENEMY_VISUAL_TIERS } from '../campaign/enemyVisualRigTypes.js';
import { PVE_MOUNT_KINDS } from '../campaign/lootDrops.js';
import { COMBATANT_ROLES, COMBATANT_TEAMS, ENEMY_ARCHETYPE_IDS } from '../campaign/types.js';
import {
  ARMOR_MAX_CAP_HP,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  MAX_PVE_HERO_STOCKS,
  PLAYER_NAME_MAX_LEN,
  SHIELD_MAX_HP,
  ULTIMATE_CHARGE_MAX,
} from '../constants/combat.js';
import { FIGHTER_IDS } from '../fighters.js';
import { MAP_PICKUP_KINDS } from '../maps/types.js';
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
const PVE_MOUNT_KIND_SET = new Set<string>(PVE_MOUNT_KINDS);
const ENEMY_VISUAL_TIER_SET = new Set<string>(ENEMY_VISUAL_TIERS);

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
  'awakenedTier',
  'visualTier',
  'rigPartMask',
  'cutscenePose',
  'veilGlitchPct',
  'sealAuraMask',
  'armorHp',
  'maxArmorHp',
  'armorBroken',
] as const;

function isNullableEmoji(val: unknown): boolean {
  return val === null || (typeof val === 'string' && isSafeEmoji(val, 2));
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
    (val.awakenedTier === undefined || isIntInRange(val.awakenedTier, 0, 2)) &&
    (val.visualTier === undefined || isInSet(val.visualTier, ENEMY_VISUAL_TIER_SET)) &&
    (val.rigPartMask === undefined || isIntInRange(val.rigPartMask, 0, 0xffff)) &&
    (val.cutscenePose === undefined || isIntInRange(val.cutscenePose, 0, 255)) &&
    (val.veilGlitchPct === undefined || isFiniteInRange(val.veilGlitchPct, 0, 1)) &&
    (val.sealAuraMask === undefined || isIntInRange(val.sealAuraMask, 0, 0x3f)) &&
    (val.armorHp === undefined || isFiniteInRange(val.armorHp, 0, ARMOR_MAX_CAP_HP)) &&
    (val.maxArmorHp === undefined ||
      (isPosNum(val.maxArmorHp) && val.maxArmorHp <= ARMOR_MAX_CAP_HP)) &&
    (val.armorBroken === undefined || typeof val.armorBroken === 'boolean') &&
    hasOnlyKnownKeys(val, 40, PLAYER_OPT_KEYS)
  );
}
