import { BOSS_ENEMY_ARCHETYPES } from './enemiesBosses.js';
import { CORE_ENEMY_ARCHETYPES } from './enemiesCore.js';
import { ENEMY_ARCHETYPE_IDS, type EnemyArchetypeDef, type EnemyArchetypeId } from './types.js';

// ---------------------------------------------------------------------------
// 19 Enemy & Boss Archetype Definitions (11 Core/Specialists + 8 Bosses)
// ---------------------------------------------------------------------------

export const ENEMY_ARCHETYPES: Readonly<Record<EnemyArchetypeId, EnemyArchetypeDef>> = {
  ...CORE_ENEMY_ARCHETYPES,
  ...BOSS_ENEMY_ARCHETYPES,
} as const;

export const ENEMY_ARCHETYPE_CATALOG: readonly EnemyArchetypeDef[] = ENEMY_ARCHETYPE_IDS.map(
  (id) => ENEMY_ARCHETYPES[id],
);

export function getEnemyArchetype(id: EnemyArchetypeId): EnemyArchetypeDef {
  return ENEMY_ARCHETYPES[id];
}
