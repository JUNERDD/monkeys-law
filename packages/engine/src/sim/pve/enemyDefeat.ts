import {
  DAMAGE_PCT_MIN,
  HITSTOP_MAX_MS,
  SCORE_KO_KILL,
  ULTIMATE_KO_CHARGE,
  clamp,
  type KoBurstDeathStyle,
} from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat.js';
import {
  clearTransientCombatState,
  getOrCreatePlayerTelemetry,
  isTelemetryTrackedActor,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { triggerScavengerOnEnemyKo } from './spiritCompanions.js';
import { getActiveHeroPlayers, isTrueEndingEligible } from './campaignState.js';
import { unlockEasterEgg } from './easterEggs.js';
import { dropBossLootFountain, dropEnemyDefeatLoot } from './lootAndMounts.js';
import { recordBountyProgress } from './pveTownBuffsAndBounties.js';
import { completeSideObjective, dropLootBundle, grantHeroUltCharge } from './rewards.js';
import { grantHeroXp } from './rpgStats.js';

function resolveEnemyDeathStyle(enemy: PlayerState): KoBurstDeathStyle {
  if (enemy.role === 'boss') {
    return 'boss_cataclysm';
  }
  if (
    enemy.enemyKind === 'bastion_knight' ||
    enemy.enemyKind === 'frost_sentinel' ||
    enemy.enemyKind === 'treasure_mimic' ||
    enemy.enemyKind === 'abyss_shade'
  ) {
    return 'shatter';
  }
  return 'ragdoll_soul';
}

function resolveEnemyXpReward(enemy: PlayerState): number {
  if (enemy.role === 'boss') return 180;
  if (enemy.role === 'miniboss') return 75;
  if (enemy.role === 'elite') return 35;
  return 18;
}

/**
 * Finalizes a PvE enemy/boss defeat via either HP reaching 0 or Ring-Out KO:
 * emits dramatic `ko_burst` + KO SFX + loot fountain, awards XP/KO/Ult/Siphon Fang heal,
 * checks Mimic Hunt & Ch 8 True Ending unlock, and frees the combatant slot cleanly.
 */
export function finalizePveEnemyDefeat(
  world: WorldState,
  enemy: PlayerState,
  killer: PlayerState | null,
  reason: 'hp' | 'ringout',
): void {
  const pve = world.pve;
  if (enemy.lifecycle === 'ELIMINATED' && enemy.hp <= 0) {
    const existingIdx = world.players.findIndex((p) => p.id === enemy.id);
    if (existingIdx !== -1) {
      world.players.splice(existingIdx, 1);
    }
    world.telemetry.byPlayer.delete(enemy.id);
    return;
  }

  const prevVx = enemy.vx;
  const prevVy = enemy.vy;
  enemy.hp = 0;
  enemy.stocks = 0;
  enemy.lifecycle = 'ELIMINATED';
  clearTransientCombatState(enemy);

  const ez = world.arena.beltPlane ? enemy.z : 0;
  const fxX = clamp(enemy.x, world.arena.blastZone.left, world.arena.blastZone.right);
  const fxY = clamp(enemy.y + ez, world.arena.blastZone.top, world.arena.blastZone.bottom);
  const deathStyle = resolveEnemyDeathStyle(enemy);
  const isBoss = enemy.role === 'boss';

  world.events.push({
    k: 'ko_burst',
    x: fxX,
    y: fxY,
    vx: prevVx,
    vy: prevVy,
    radius: Math.max(8, enemy.radius),
    color: enemy.color,
    role: enemy.role,
    deathStyle,
    fighterId: enemy.fighterId,
    ...(enemy.enemyKind !== undefined ? { enemyKind: enemy.enemyKind } : {}),
  });

  if (isBoss) {
    world.events.push(
      { k: 'sfx', id: 'boss_explode_chain', x: fxX, y: fxY },
      { k: 'voice', id: 'boss_defeated' },
      { k: 'fx', preset: 'boss_explosion_chain', x: fxX, y: fxY, color: enemy.color, count: 12 },
      { k: 'fx', preset: 'loot_fountain', x: fxX, y: fxY, color: '#FACC15', count: 10 },
      { k: 'hitstop', ms: HITSTOP_MAX_MS },
      {
        k: 'float',
        text: 'BOSS VANQUISHED!',
        textZh: '首领覆灭！',
        x: fxX,
        y: fxY - enemy.radius - 16,
        color: '#FACC15',
      },
    );
    pushCoalescedShake(world, 0.85, 420);
  } else {
    world.events.push(
      { k: 'sfx', id: 'enemy_ko_crunch', x: fxX, y: fxY },
      {
        k: 'fx',
        preset: deathStyle === 'shatter' ? 'armor_shatter' : 'enemy_death_burst',
        x: fxX,
        y: fxY,
        color: enemy.color,
        count: 6,
      },
      { k: 'fx', preset: 'soul_ascend', x: fxX, y: fxY, color: '#E0F2FE', count: 3 },
      {
        k: 'float',
        text: reason === 'ringout' ? 'RING-OUT!' : 'DEFEATED!',
        textZh: reason === 'ringout' ? '击飞出界！' : '击败！',
        x: fxX,
        y: fxY - enemy.radius - 14,
        color: reason === 'ringout' ? '#FACC15' : '#34D399',
      },
    );
    if (enemy.role === 'miniboss') {
      pushCoalescedShake(world, 0.65, 280);
    }
  }

  if (pve && enemy.team === 'enemies') {
    pve.enemiesDefeatedTotal += 1;
    pve.enemiesDefeatedInWave += 1;
    recordBountyProgress(world, 'slay_enemies', 1);
    if (enemy.role === 'elite' || enemy.role === 'miniboss' || enemy.role === 'boss') {
      recordBountyProgress(world, 'slay_elites', 1);
    }

    // Award RPG XP to squad heroes + drop belt-scroll loot
    const xpReward = resolveEnemyXpReward(enemy);
    for (const hero of getActiveHeroPlayers(world)) {
      grantHeroXp(world, hero, xpReward);
    }
    if (isBoss) {
      dropBossLootFountain(world, enemy);
    } else if (pve.stageStyle === 'belt_scroll') {
      dropEnemyDefeatLoot(world, enemy);
    }
    triggerScavengerOnEnemyKo(world, killer, enemy);

    if (killer && killer.team === 'heroes') {
      killer.score += SCORE_KO_KILL;
      killer.roundScoreDelta += SCORE_KO_KILL;
      killer.roundKoCount += 1;
      if (isTelemetryTrackedActor(killer)) {
        getOrCreatePlayerTelemetry(world.telemetry, killer.id).kos += 1;
      }
      const ultBonus =
        reason === 'ringout' ? Math.round(ULTIMATE_KO_CHARGE * 1.25) : ULTIMATE_KO_CHARGE;
      grantHeroUltCharge(world, killer, ultBonus);

      if (pve.relicBonuses.healOnKoPct > 0 && killer.lifecycle === 'ALIVE') {
        const healAmt = Math.round(pve.relicBonuses.healOnKoPct * pve.relicBonuses.healingMult);
        killer.damagePct = Math.max(DAMAGE_PCT_MIN, killer.damagePct - healAmt);
        if (killer.maxHp > 0) {
          killer.hp = Math.min(
            killer.maxHp,
            killer.hp + Math.round((killer.maxHp * healAmt) / 100),
          );
        }
        world.events.push({
          k: 'fx',
          preset: 'hearts',
          x: killer.x,
          y: killer.y + (world.arena.beltPlane ? killer.z : 0),
          color: '#E11D48',
          count: 4,
        });
      }
    }

    if (enemy.enemyKind === 'treasure_mimic' && pve.waveKind === 'mimic_hunt') {
      if (
        pve.sideObjective &&
        pve.sideObjective.kind === 'mimic_ko' &&
        pve.sideObjective.status === 'active'
      ) {
        pve.sideObjective.progress = 1;
        completeSideObjective(world);
      }
      dropLootBundle(world, fxX, Math.min(enemy.y, 200), ['star_orb', 'ult_core']);
    }

    if (isBoss && pve.missionId === 'ch8_astral_colosseum') {
      pve.trueEndingUnlocked = isTrueEndingEligible(pve.completedSideQuests, pve.discoveredSecrets);
      if (pve.trueEndingUnlocked) {
        unlockEasterEgg(world, 'easter_true_ending', killer?.id ?? null);
      }
    }
  }

  const idx = world.players.findIndex((p) => p.id === enemy.id);
  if (idx !== -1) {
    world.players.splice(idx, 1);
  }
  world.telemetry.byPlayer.delete(enemy.id);
}
