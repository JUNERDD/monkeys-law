import { DT, clamp, getDifficultyPreset, getEnemyArchetype } from '@monkeys-law/shared';
import { isActionBusy } from '../physics/playerActions.js';
import { applyCombatHit } from '../combat/hitResolution.js';
import {
  pushCoalescedShake,
  spawnEngineProjectile,
  type TickPhysicsEvents,
} from '../combat/combatTypes.js';
import {
  ENGINE_OWNER_MOD_ID,
  areHostileCombatants,
  stageDistance,
  type PlayerState,
  type PveBossBanterTrigger,
  type WorldState,
} from '../world.js';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane } from './beltScroll.js';
import { executeExpansionBossPattern } from './bossExpansionPatterns.js';

/**
 * Emits a deduplicated `PVE_BOSS_BANTER_REQUESTED` side effect when a boss is active
 * on `intro`, `enrage`, `high_combo`, or `hero_down`.
 */
export function emitBossBanterIfEligible(
  world: WorldState,
  trigger: PveBossBanterTrigger,
  opts?: { readonly boss?: PlayerState },
): boolean {
  const pve = world.pve;
  if (!pve) {
    return false;
  }
  const boss =
    opts?.boss ??
    world.players.find(
      (p) => p.role === 'boss' && (p.lifecycle === 'ALIVE' || p.lifecycle === 'FALLING'),
    );
  if (!boss || !boss.enemyKind) {
    return false;
  }

  const key = `${boss.id}:${trigger}:p${boss.bossPhase}`;
  if (pve.bossBanterSentKeys.includes(key)) {
    return false;
  }
  pve.bossBanterSentKeys.push(key);
  const bossHpPct = boss.maxHp > 0 ? clamp(Math.round((boss.hp / boss.maxHp) * 100), 0, 100) : 100;
  pve.pendingEffects.push({
    type: 'PVE_BOSS_BANTER_REQUESTED',
    bossId: boss.enemyKind,
    bossActorId: boss.id,
    bossName: boss.name,
    trigger,
    bossHpPct,
  });
  return true;
}

function findPrimaryHeroTarget(world: WorldState, boss: PlayerState): PlayerState | null {
  const directive = world.pve?.dmState?.active ? world.pve.dmState.bossDirective : null;
  if (directive?.focusHeroId) {
    const focused = world.players.find(
      (p) =>
        p.id === directive.focusHeroId && p.lifecycle === 'ALIVE' && areHostileCombatants(boss, p),
    );
    if (focused) {
      return focused;
    }
  }
  const executeLowHp = directive?.aggression === 'execute_low_hp';
  let best: PlayerState | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle !== 'ALIVE' || !areHostileCombatants(boss, p)) {
      continue;
    }
    const d = stageDistance(world, p, boss);
    const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
    const score = executeLowHp ? hpRatio * 10000 - p.damagePct * 10 + d * 0.01 : d;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function fireBossShockwaveSlam(
  world: WorldState,
  boss: PlayerState,
  events: TickPhysicsEvents,
  radius: number,
  damage: number,
  color: string,
): void {
  const targets = world.players.slice();
  for (let i = 0; i < targets.length; i++) {
    const victim = targets[i];
    if (
      !victim ||
      victim.lifecycle !== 'ALIVE' ||
      !areHostileCombatants(boss, victim) ||
      !isWithinZLane(world, boss.z, victim.z, BELT_AOE_Z_TOLERANCE)
    ) {
      continue;
    }
    const d = Math.hypot(victim.x - boss.x, victim.y - boss.y);
    if (d <= radius + victim.radius) {
      applyCombatHit(world, events, {
        attacker: boss,
        victim,
        damage,
        baseKb: 310,
        kbScaling: 220,
        dirX: victim.x >= boss.x ? 1 : -1,
        dirY: -0.6,
        attackKind: 'boss_slam',
        isRemoteHazard: true,
      });
    }
  }
  const by = boss.y + (world.arena.beltPlane ? boss.z : 0);
  world.events.push(
    { k: 'sfx', id: 'knockback_heavy', x: boss.x, y: by },
    { k: 'fx', preset: 'shockwave', x: boss.x, y: by + boss.radius * 0.4, color, count: 2 },
  );
  pushCoalescedShake(world, 0.36, 160);
}

function fireBossProjectileFan(
  world: WorldState,
  boss: PlayerState,
  target: NonNullable<PlayerState['bossAim']>,
  count: number,
  color: string,
  emoji: string,
): void {
  const dir = target.x >= boss.x ? 1 : -1;
  boss.facing = dir;
  const bp = world.arena.beltPlane;
  for (let i = 0; i < count; i++) {
    const spreadIdx = i - (count - 1) * 0.5;
    const zOffset = bp ? spreadIdx * 48 : 0;
    spawnEngineProjectile(world, {
      id: `pve_boss_proj_${world.nextEngineEntitySeq++}`,
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: 'dark_bolt',
      projectileKind: 'dark_bolt',
      ownerPlayerId: boss.id,
      ownerTeam: boss.team,
      x: boss.x + dir * (boss.radius + 16),
      y: boss.y - 6 + spreadIdx * 12,
      z: bp ? clamp(boss.z + zOffset, bp.minZ, bp.maxZ) : 0,
      vx: dir * (440 + boss.bossPhase * 45),
      vy: spreadIdx * 35,
      radius: 15,
      solid: false,
      bounciness: 0,
      color,
      emoji,
      ttl: 1.8,
      tag: 'boss_volley',
      damage: 12,
      baseKb: 220,
      kbScaling: 160,
      angleDeg: -26,
      gravityScale: 0,
    });
  }
  world.events.push({ k: 'sfx', id: 'skill_cast', x: boss.x, y: boss.y, pitch: 0.8 });
}

/**
 * Steps choreographed multi-phase attack patterns for active PvE bosses during `ROUND_ACTIVE`.
 */
export function stepBossChoreography(world: WorldState, events: TickPhysicsEvents): void {
  const pve = world.pve;
  if (!pve || world.phase !== 'ROUND_ACTIVE') {
    return;
  }

  for (let i = 0; i < world.players.length; i++) {
    const boss = world.players[i];
    if (!boss || boss.role !== 'boss' || boss.lifecycle !== 'ALIVE' || !boss.enemyKind) {
      continue;
    }
    if (boss.hitstunTicks > 0 || boss.dizzyTicks > 0 || boss.invulnTicks > 0) {
      delete boss.bossAim;
      continue;
    }

    boss.bossActionCooldownSec = Math.max(0, boss.bossActionCooldownSec - DT);
    if (boss.bossActionCooldownSec > 1e-6) {
      continue;
    }

    const target = boss.bossAim;
    if (!target) {
      if (isActionBusy(boss.actionState)) continue;
      const hero = findPrimaryHeroTarget(world, boss);
      if (!hero) continue;
      const tuning = getDifficultyPreset(world.difficulty).pve;
      boss.bossAim = { x: hero.x, y: hero.y, z: hero.z };
      boss.facing = hero.x >= boss.x ? 1 : -1;
      boss.bossActionCooldownSec = tuning.bossWindupTicks * DT;
      // Nearby troops give the marked hero time to read this boss pattern.
      hero.nextEnemyAttackTick = Math.max(
        hero.nextEnemyAttackTick,
        world.matchTick + tuning.bossWindupTicks + tuning.enemyGroupAttackGapTicks,
      );
      const y = boss.y + (world.arena.beltPlane ? boss.z : 0);
      world.events.push(
        { k: 'sfx', id: 'skill_cast', x: boss.x, y, pitch: 0.72 },
        { k: 'fx', preset: 'ring', x: boss.x, y, color: boss.color, count: 3 },
        {
          k: 'float',
          text: '!',
          textZh: '!',
          x: boss.x,
          y: y - boss.radius * 2.1 - 20,
          color: '#FACC15',
        },
      );
      continue;
    }

    delete boss.bossAim;
    const arch = getEnemyArchetype(boss.enemyKind);
    const phase = boss.bossPhase;
    const baseCd = phase >= 3 ? 2.4 : phase === 2 ? 3.0 : 4.2;
    const directive = pve.dmState?.active ? pve.dmState.bossDirective : null;
    const rawAggMult =
      directive?.aggression === 'relentless'
        ? 0.85
        : directive?.aggression === 'execute_low_hp'
          ? 0.88
          : directive?.aggression === 'zoning'
            ? 1.08
            : 1.0;
    boss.bossActionCooldownSec = baseCd * boss.pveCooldownMult * clamp(rawAggMult, 0.8, 1.15);
    const cycleSlot = boss.bossPatternIdx % 3;
    const pattern =
      directive?.aggression === 'relentless'
        ? cycleSlot === 2
          ? 0
          : cycleSlot
        : directive?.aggression === 'zoning'
          ? cycleSlot === 0
            ? 1
            : cycleSlot
          : cycleSlot;
    boss.bossPatternIdx += 1;

    if (
      executeExpansionBossPattern(world, boss, target, pattern, events, {
        fireSlam: fireBossShockwaveSlam,
        fireFan: fireBossProjectileFan,
      })
    ) {
      continue;
    }

    if (pattern === 0) {
      // Pattern A: Choreographed lane charge + shockwave slam
      const dir = target.x >= boss.x ? 1 : -1;
      boss.facing = dir;
      boss.vx = dir * (420 + phase * 55);
      if (Math.hypot(target.x - boss.x, target.y - boss.y) <= 210) {
        fireBossShockwaveSlam(world, boss, events, 155 + phase * 18, 15, arch.accentColor);
      }
    } else if (pattern === 1) {
      // Pattern B: Multi-lane projectile volley (wider in Phase 2/3!)
      const projCount = phase >= 3 ? 3 : phase === 2 ? 2 : 1;
      const emoji =
        boss.enemyKind === 'cryovex'
          ? '❄️'
          : boss.enemyKind === 'cinder_ignis'
            ? '🔥'
            : boss.enemyKind === 'zephyr_aeris' || boss.enemyKind === 'glitch_nine'
              ? '⚡'
              : '🟣';
      fireBossProjectileFan(world, boss, target, projCount, arch.accentColor, emoji);
    } else {
      // Pattern C: Telegraphed vertical hazard column on hero position
      spawnEngineProjectile(world, {
        id: `pve_boss_col_${world.nextEngineEntitySeq++}`,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'lightning_strike',
        projectileKind: 'lightning_strike',
        visualKind: 'lightning_bolt',
        shape: 'column',
        w: 72,
        h: 640,
        ownerPlayerId: boss.id,
        ownerTeam: boss.team,
        x: target.x,
        y: target.y - 220,
        z: target.z,
        vx: 0,
        vy: 0,
        radius: 36,
        solid: false,
        static: true,
        bounciness: 0,
        color: arch.accentColor,
        emoji: '⚡',
        ttl: 0.95,
        tag: 'boss_strike',
        phase: 'telegraph',
        telegraphProgress: 0,
        telegraphSec: 0.55,
        telegraphRemainingSec: 0.55,
        activeTtlSec: 0.35,
        damage: 16,
        baseKb: 260,
        kbScaling: 180,
        angleDeg: -72,
        hitTargetIds: new Set<string>(),
      });
      world.events.push({ k: 'sfx', id: 'zap', x: target.x, y: target.y, pitch: 0.9, vol: 0.45 });
    }
  }
}
