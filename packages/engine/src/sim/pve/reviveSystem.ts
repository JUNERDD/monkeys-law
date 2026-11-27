import { DT, RESPAWN_INVULN_TICKS, clamp, getDifficultyPreset } from '@monkeys-law/shared';
import { applyCombatHit } from '../combat/hitResolution.js';
import type { TickPhysicsEvents } from '../combat/combatTypes.js';
import { clampToSafePlatform } from '../maps.js';
import {
  areHostileCombatants,
  getOrCreatePlayerTelemetry,
  isPveSquadHero,
  resetPlayerTransientCombatState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { isWithinZLane } from './beltScroll.js';
import { emitBossBanterIfEligible } from './bossBehaviors.js';
import { REVIVE_RING_RADIUS, getActiveHeroPlayers } from './campaignState.js';

/**
 * Called whenever a PvE Hero loses a stock (or drops to 0 HP in belt-scroll without potions).
 * Tracks stock-loss side objectives, emits ally_down + boss banter, and places downed hero
 * onto a safe on-stage CPR Revive Banner position.
 */
export function onPveHeroStockLoss(world: WorldState, hero: PlayerState): void {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(hero)) {
    return;
  }

  if (pve.sideObjective && pve.sideObjective.status === 'active') {
    pve.sideObjective.waveHeroStockLosses += 1;
    if (pve.sideObjective.kind === 'no_stock_loss') {
      pve.sideObjective.status = 'failed';
    } else if (
      pve.sideObjective.kind === 'squad_stock_limit' &&
      pve.sideObjective.waveHeroStockLosses > pve.sideObjective.target
    ) {
      pve.sideObjective.status = 'failed';
    }
  }

  if (hero.stocks <= 0) {
    pve.heroesDownedCount += 1;
    const bp = world.arena.beltPlane;
    if (bp) {
      const sb = pve.scrollBounds;
      hero.x = sb
        ? clamp(hero.x, sb.minX + hero.radius + 20, sb.maxX - hero.radius - 20)
        : clamp(hero.x, 40, Math.max(400, pve.scrollStageWidth - 40));
      hero.y = bp.groundY - hero.radius;
    } else {
      const safePos = clampToSafePlatform(world, hero.x, hero.y, hero.radius);
      hero.x = safePos.x;
      hero.y = safePos.y;
    }
    hero.downedReviveProgress = 0;
    hero.downedTicks = 0;
    hero.respawnTimer = 0;
    const hy = hero.y + (bp ? hero.z : 0);
    world.events.push(
      { k: 'voice', id: 'ally_down' },
      {
        k: 'float',
        text: 'DOWNED — CPR RESCUE!',
        textZh: '倒地——快按攻击心肺复苏！',
        x: hero.x,
        y: hy - hero.radius - 18,
        color: '#F59E0B',
      },
    );
    emitBossBanterIfEligible(world, 'hero_down');
  }
}

export function reviveDownedHero(
  world: WorldState,
  hero: PlayerState,
  rescuerId: string | null,
  events?: TickPhysicsEvents,
): void {
  const pve = world.pve;
  const preset = getDifficultyPreset(world.difficulty);
  const dmgReduction = pve ? pve.relicBonuses.reviveDamageReductionPct : 0;
  const reviveDmg = Math.max(0, preset.pve.reviveDamagePct - dmgReduction);
  const bp = world.arena.beltPlane;
  const safePos = bp
    ? { x: hero.x, y: bp.groundY - hero.radius }
    : clampToSafePlatform(world, hero.x, hero.y, hero.radius);

  resetPlayerTransientCombatState(hero, {
    resetStocksTo: 1,
    invulnTicks: RESPAWN_INVULN_TICKS,
    resetUltimateCharge: false,
  });
  hero.lifecycle = 'ALIVE';
  hero.damagePct = reviveDmg;
  if (hero.maxHp > 0) {
    hero.hp = Math.max(1, Math.round(hero.maxHp * 0.65));
  }
  hero.x = safePos.x;
  hero.y = safePos.y;
  hero.downedReviveProgress = 0;
  hero.downedTicks = 0;

  if (rescuerId) {
    getOrCreatePlayerTelemetry(world.telemetry, rescuerId).teammateRevives += 1;
  }

  // Protective CPR shockwave pop pushes nearby enemies clear on revive!
  if (events) {
    const targets = world.players.slice();
    for (let i = 0; i < targets.length; i++) {
      const other = targets[i];
      if (!other || other.lifecycle !== 'ALIVE' || !areHostileCombatants(hero, other)) {
        continue;
      }
      const d = Math.hypot(other.x - hero.x, other.y - hero.y);
      if (d <= 150 + other.radius) {
        applyCombatHit(world, events, {
          attacker: hero,
          victim: other,
          damage: 6,
          baseKb: 340,
          kbScaling: 120,
          dirX: other.x >= hero.x ? 1 : -1,
          dirY: -0.65,
          attackKind: 'cpr_revive_pop',
          isRemoteHazard: true,
        });
      }
    }
  }

  const hy = hero.y + (bp ? hero.z : 0);
  world.events.push(
    { k: 'sfx', id: 'fanfare', x: hero.x, y: hy, vol: 0.8 },
    { k: 'fx', preset: 'shockwave', x: hero.x, y: hy, color: '#34D399', count: 2 },
    { k: 'fx', preset: 'hearts', x: hero.x, y: hy, color: '#34D399', count: 5 },
    {
      k: 'float',
      text: rescuerId ? 'CPR REVIVE!' : 'REVIVED!',
      textZh: rescuerId ? '急救复苏成功！' : '重新起身！',
      x: hero.x,
      y: hy - hero.radius - 18,
      color: '#34D399',
    },
  );
}

export function reviveDownedHeroesOnWaveClear(world: WorldState): void {
  for (const hero of getActiveHeroPlayers(world)) {
    if (hero.lifecycle === 'ELIMINATED' && hero.stocks <= 0) {
      reviveDownedHero(world, hero, null);
    } else if (hero.lifecycle === 'FALLING') {
      const safePos = clampToSafePlatform(world, hero.x, hero.y, hero.radius);
      const preservedStocks = Math.max(1, hero.stocks);
      resetPlayerTransientCombatState(hero, {
        resetStocksTo: preservedStocks,
        invulnTicks: RESPAWN_INVULN_TICKS,
        resetUltimateCharge: false,
      });
      hero.lifecycle = 'ALIVE';
      hero.x = safePos.x;
      hero.y = safePos.y;
      hero.fallTicks = 0;
      hero.koType = null;
      hero.downedReviveProgress = 0;
      hero.downedTicks = 0;
      world.events.push({
        k: 'fx',
        preset: 'stars',
        x: hero.x,
        y: hero.y + (world.arena.beltPlane ? hero.z : 0),
        color: '#34D399',
        count: 4,
      });
    }
  }
}

/**
 * Steps co-op Revive Ring + rapid CPR Attack-tap boost + optional difficulty auto-revive.
 * Returns `true` when all squad heroes are wiped this tick.
 */
export function stepHeroRevivesAndWipeCheck(
  world: WorldState,
  events?: TickPhysicsEvents,
): boolean {
  const pve = world.pve;
  if (!pve) {
    return false;
  }
  const preset = getDifficultyPreset(world.difficulty);
  const heroes = getActiveHeroPlayers(world);
  const aliveHeroes = heroes.filter((h) => h.lifecycle === 'ALIVE');
  const reviveHoldSec = Math.max(0.25, preset.pve.reviveHoldSec * pve.relicBonuses.reviveTimeMult);

  let activeHeroContenders = 0;
  for (const hero of heroes) {
    if (hero.lifecycle === 'ALIVE' || hero.lifecycle === 'FALLING') {
      activeHeroContenders += 1;
      continue;
    }
    if (hero.stocks > 0 && hero.respawnTimer > 0) {
      activeHeroContenders += 1;
      continue;
    }
    if (hero.lifecycle !== 'ELIMINATED' || hero.stocks !== 0) {
      continue;
    }

    if (aliveHeroes.length > 0) {
      hero.downedTicks += 1;
      let rescuer: PlayerState | null = null;
      let cprBoost = 0;
      for (const ally of aliveHeroes) {
        if (
          ally.id !== hero.id &&
          Math.hypot(ally.x - hero.x, ally.y - hero.y) <= REVIVE_RING_RADIUS + ally.radius &&
          isWithinZLane(world, ally.z, hero.z, 75)
        ) {
          rescuer = ally;
          const tappedAttack =
            (ally.input.attack && world.matchTick - ally.cprLastTapTick >= 4) ||
            (ally.actionState === 'jab_1' &&
              ally.actionTick <= 1 &&
              world.matchTick - ally.cprLastTapTick >= 4);
          if (tappedAttack) {
            ally.cprLastTapTick = world.matchTick;
            cprBoost = 0.16;
            const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
            world.events.push(
              { k: 'sfx', id: 'pop', x: hero.x, y: hy, pitch: 1.45, vol: 0.7 },
              { k: 'fx', preset: 'hearts', x: hero.x, y: hy, color: '#FB7185', count: 3 },
            );
          }
          break;
        }
      }

      if (rescuer) {
        hero.downedReviveProgress = clamp(
          hero.downedReviveProgress + DT / reviveHoldSec + cprBoost,
          0,
          1,
        );
      } else {
        hero.downedReviveProgress = Math.max(0, hero.downedReviveProgress - DT * 0.2);
      }

      const autoReady =
        preset.pve.autoReviveSec !== null && hero.downedTicks * DT >= preset.pve.autoReviveSec;
      if (hero.downedReviveProgress >= 1 || autoReady) {
        reviveDownedHero(world, hero, rescuer ? rescuer.id : null, events);
        activeHeroContenders += 1;
      }
    }
  }

  if (heroes.length > 0 && activeHeroContenders === 0) {
    pve.allHeroesWipedThisTick = true;
    return true;
  }
  return false;
}
