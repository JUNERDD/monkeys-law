export {
  DOUBLE_KO_WINDOW_TICKS,
  LAVA_CAULDRON_HALF_WIDTH,
  LAVA_TOUCH_DAMAGE_PCT,
  addPlayerUltimateCharge,
  createEmptyTickPhysicsEvents,
  getLavaCauldronHalfWidth,
  isReflectableProjectileEntity,
  pushCoalescedShake,
  type BlastPulse,
  type CombatHitOutcome,
  type CombatHitParams,
  type HitCancelTarget,
  type ResolvedHitbox,
  type TickPhysicsEvents,
} from './combat/combatTypes.js';
export {
  applyDirectionalInfluence,
  applyPassiveCorrosionDamage,
  computeArenaKnockback,
  startAirDodge,
  type PassiveCorrosionParams,
} from './combat/knockbackAndShield.js';
export { triggerShieldBreak } from './combat/shieldAndParry.js';
export { applyCombatHit } from './combat/hitResolution.js';
export {
  applyWeaponGrantToPlayer,
  collectStageItem,
  shatterSupplyCrateEntity,
} from './combat/weaponGrants.js';
export { throwHeldItem, triggerHeldItem } from './combat/weapons.js';
export {
  canHitCancelTo,
  getActionStartupTicks,
  releaseChargedSmash,
  startPlayerAttack,
} from './combat/attackKit.js';
export { getActiveAttackHitbox, resolveActiveAttackHitboxes } from './combat/hitboxes.js';
export { startPlayerSpecial } from './combat/specials.js';
export { startPlayerDownSpecial } from './combat/downSpecials.js';
export { startPlayerUltimate } from './combat/ultimates.js';
export { stepPlayerUltimate } from './combat/ultimateSteps.js';
export { detonateBombEntity } from './combat/explosivesAndBeams.js';
export { stepCombatProjectiles } from './combat/projectiles.js';
export { stepLavaHazard } from './combat/lavaHazard.js';
export { stepBlastZonesAndStocks } from './combat/koAndSuddenDeath.js';
export {
  isHeavyArmorHit,
  isPvpArmorActive,
  resolvePvpArmorHit,
  type PvpArmorHitResult,
} from './combat/pvpArmor.js';
export { computeCollapseBoundsForProfile, stepStageCollapse } from './combat/stageCollapse.js';
