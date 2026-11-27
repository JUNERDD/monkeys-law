export {
  damageDestructiblePlatform,
  type PlatformDamageResult,
} from './destruction/terrainDestruction.js';
export {
  damageProp,
  processPropDetonationQueue,
  type DamagePropOptions,
} from './destruction/propDamage.js';
export {
  applyExplosionToTerrainAndProps,
  flushBlastPulses,
  resolveMeleeDestruction,
} from './destruction/meleeAndExplosions.js';
export { stepPropsAndCollisions } from './destruction/propCollisions.js';
export { stepPropRespawner } from './destruction/propRespawner.js';
