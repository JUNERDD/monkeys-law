import {
  ANNOUNCE_MAX_LEN,
  MAX_ACTIVE_COMBATANTS,
  clamp,
  getCampaignMission,
  getEnemyArchetype,
  getPveScrollStage,
  sanitizeText,
} from '@monkeys-law/shared';
import type { EnemyArchetypeId, KoType } from '@monkeys-law/shared';
import { triggerArenaEvent } from '../arenaEvents.js';
import { pushCoalescedShake } from '../combat.js';
import { findSafeSpawnPoint } from '../maps.js';
import {
  clearTransientCombatState,
  findPlayer,
  getOrCreatePlayerTelemetry,
  isTelemetryTrackedActor,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitBossBanterIfEligible } from './bossBehaviors.js';
import { isTrueEndingEligible } from './campaignState.js';
import { startMissionCutsceneTrigger } from './cutsceneRunner.js';
import { finalizePveEnemyDefeat } from './enemyDefeat.js';
import { syncEnemyVisualRigState } from './enemyRigState.js';
import { spawnPveActor } from './spawner.js';

function applyBossPhaseShift(
  world: WorldState,
  boss: PlayerState,
  opts: {
    readonly phase: 2 | 3;
    readonly invulnTicks: number;
    readonly maxDamagePct: number;
    readonly speedMult: number;
    readonly cooldownFactor: number;
    readonly fxColor: string;
    readonly text: string;
    readonly textZh: string;
    readonly icon: string;
    readonly shakeIntensity: number;
    readonly shakeMs: number;
  },
): void {
  boss.bossPhase = opts.phase;
  delete boss.bossAim;
  boss.bossEnraged = true;
  boss.invulnTicks = Math.max(boss.invulnTicks, opts.invulnTicks);
  boss.damagePct = Math.min(boss.damagePct, opts.maxDamagePct);
  boss.pveSpeedMult = opts.speedMult;
  boss.pveCooldownMult *= opts.cooldownFactor;
  if (boss.enemyKind) {
    syncEnemyVisualRigState(boss, boss.enemyKind, opts.phase);
  }
  recomputePlayerModifiers(world, boss);

  const by = boss.y + (world.arena.beltPlane ? boss.z : 0);
  world.events.push(
    { k: 'voice', id: 'announce_boss_enrage' },
    { k: 'sfx', id: 'ultimate_burst', x: boss.x, y: by },
    { k: 'fx', preset: 'ultimate_aura', x: boss.x, y: by, color: opts.fxColor, count: 7 },
    {
      k: 'announce',
      text: sanitizeText(opts.text, ANNOUNCE_MAX_LEN),
      textZh: sanitizeText(opts.textZh, ANNOUNCE_MAX_LEN),
      tone: 'warning',
      icon: opts.icon,
      voiceId: 'announce_boss_enrage',
    },
  );
  pushCoalescedShake(world, opts.shakeIntensity, opts.shakeMs);
}

function spawnBossSupportMinions(world: WorldState, archetypeId: EnemyArchetypeId): void {
  for (let s = 0; s < 2; s++) {
    if (world.players.length < MAX_ACTIVE_COMBATANTS) {
      spawnPveActor(world, {
        archetypeId,
        role: 'minion',
        side: s === 0 ? -1 : 1,
        delayRemainingSec: 0,
      });
    }
  }
}

function requestBossMutator(world: WorldState, bossId: EnemyArchetypeId, bossName: string): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  pve.bossMutatorRequestedCount += 1;
  pve.pendingEffects.push({
    type: 'PVE_BOSS_MUTATOR_REQUESTED',
    bossId,
    bossName,
  });
}

/**
 * Evaluates Boss multi-phase enrage transitions:
 * - Ch 1–7 bosses (2 phases): Enrage at `<= 50%` HP.
 * - Ch 8 `archon_null` (3 phases): Phase 2 at `<= 66%` HP, Phase 3 at `<= 33%` HP
 *   (with Awakened Phase 3B if `trueEndingUnlocked`).
 */
export function checkBossPhaseTransitions(world: WorldState, boss: PlayerState): void {
  const pve = world.pve;
  if (!pve || boss.role !== 'boss' || boss.maxHp <= 0 || boss.hp <= 0 || !boss.enemyKind) {
    return;
  }

  const arch = getEnemyArchetype(boss.enemyKind);
  const mission = getCampaignMission(pve.missionId);
  const hpRatio = boss.hp / boss.maxHp;
  syncEnemyVisualRigState(boss, boss.enemyKind, boss.bossPhase);

  if (arch.bossPhases === 3) {
    const isVellum = boss.enemyKind === 'censor_vellum';
    if (boss.bossPhase === 1 && hpRatio <= 0.66) {
      applyBossPhaseShift(world, boss, {
        phase: 2,
        invulnTicks: 45,
        maxDamagePct: 40,
        speedMult: 1.15,
        cooldownFactor: 0.85,
        fxColor: arch.accentColor,
        text: isVellum
          ? `${boss.name}: PHASE 2 — REDACTION WINGS!`
          : `${boss.name}: PHASE 2 — VOID STORM!`,
        textZh: isVellum
          ? `${arch.nameZh}：第二阶段——红笔墨翼！`
          : `${arch.nameZh}：第二阶段——虚空风暴！`,
        icon: '🔥',
        shakeIntensity: 0.75,
        shakeMs: 340,
      });
      spawnBossSupportMinions(world, isVellum ? 'chancellery_bailiff' : 'abyss_shade');
      requestBossMutator(world, boss.enemyKind, boss.name);
      emitBossBanterIfEligible(world, 'enrage', { boss });
      startMissionCutsceneTrigger(world, 'boss_enrage');
    }

    if (boss.bossPhase === 2 && hpRatio <= 0.33) {
      pve.trueEndingUnlocked = isTrueEndingEligible(pve.completedSideQuests, pve.discoveredSecrets);
      if (pve.trueEndingUnlocked && mission.awakenedPhase3Dialogue) {
        pve.awakenedPhase3Triggered = true;
      }

      applyBossPhaseShift(world, boss, {
        phase: 3,
        invulnTicks: 50,
        maxDamagePct: 30,
        speedMult: 1.24,
        cooldownFactor: 0.78,
        fxColor: isVellum ? '#F5F0E1' : '#FACC15',
        text: isVellum
          ? `${boss.name}: PHASE 3 — BLANK COLLAPSE!`
          : pve.awakenedPhase3Triggered
            ? `AWAKENED ${boss.name}: PHASE 3B — TRUE CORONATION!`
            : `${boss.name}: PHASE 3 — ASTRAL CORONATION!`,
        textZh: isVellum
          ? `${arch.nameZh}：第三阶段——无字坍缩！`
          : pve.awakenedPhase3Triggered
            ? `觉醒 ${arch.nameZh}：3B 真结局形态——星穹真冕！`
            : `${arch.nameZh}：第三阶段——星穹加冕！`,
        icon: '👑',
        shakeIntensity: 0.85,
        shakeMs: 380,
      });
      if (isVellum) {
        spawnBossSupportMinions(world, 'pixel_drone');
      }
      requestBossMutator(world, boss.enemyKind, boss.name);
      emitBossBanterIfEligible(world, 'enrage', { boss });
      triggerArenaEvent(world, 'overdrive_surge');
    }
    return;
  }

  // Standard 2-Phase Boss Enrage at <= 50% HP (mutator enabled on ALL difficulties!)
  if (arch.bossPhases === 2 && boss.bossPhase === 1 && hpRatio <= 0.5) {
    applyBossPhaseShift(world, boss, {
      phase: 2,
      invulnTicks: 45,
      maxDamagePct: 40,
      speedMult: 1.18,
      cooldownFactor: 0.8,
      fxColor: arch.accentColor,
      text: `${boss.name} ENRAGED — PHASE 2!`,
      textZh: `${arch.nameZh} 狂暴觉醒——第二阶段！`,
      icon: '🔥',
      shakeIntensity: 0.75,
      shakeMs: 340,
    });

    const supportArchetype: EnemyArchetypeId =
      boss.enemyKind === 'thornveil' || boss.enemyKind === 'mirage_siren'
        ? 'vine_stalker'
        : boss.enemyKind === 'cryovex' || boss.enemyKind === 'zephyr_aeris'
          ? 'frost_sentinel'
          : boss.enemyKind === 'brigand_weld'
            ? 'foundry_riveter'
            : boss.enemyKind === 'arch_auditor'
              ? 'crypt_thrall'
              : boss.enemyKind === 'justiciar_vow'
                ? 'chancellery_bailiff'
                : boss.enemyKind === 'glitch_nine' || boss.enemyKind === 'maelstrom'
                  ? 'abyss_shade'
                  : 'ironpaw_raider';
    spawnBossSupportMinions(world, supportArchetype);
    requestBossMutator(world, boss.enemyKind, boss.name);
    emitBossBanterIfEligible(world, 'enrage', { boss });
    startMissionCutsceneTrigger(world, 'boss_enrage');
    if (pve.missionId === 'ch_4b_obsidian_tribunal' && pve.epochState.cycle === 'chronicle_2') {
      startMissionCutsceneTrigger(world, 'clash_lock');
    }
  }
}

/**
 * In `ch20_unwritten_dawn`, holds Phase-3 `censor_vellum` at `1 HP` upon reaching `<= 1%` HP
 * and launches the `clash_lock` 6-hero Socratic debate before final defeat can occur.
 * Returns `true` if defeat was held at 1 HP.
 */
export function tryTriggerCh20ClashLockHold(world: WorldState, boss: PlayerState): boolean {
  const pve = world.pve;
  if (
    !pve ||
    pve.missionId !== 'ch20_unwritten_dawn' ||
    boss.role !== 'boss' ||
    boss.enemyKind !== 'censor_vellum' ||
    boss.maxHp <= 0 ||
    pve.ch20ClashLockCompleted
  ) {
    return false;
  }
  const holdThreshold = Math.max(1, Math.ceil(boss.maxHp * 0.01));
  if (boss.hp > holdThreshold) {
    return false;
  }
  if (boss.bossPhase < 3) {
    boss.hp = Math.max(1, boss.hp);
    checkBossPhaseTransitions(world, boss);
  }
  boss.hp = 1;
  boss.invulnTicks = Math.max(boss.invulnTicks, 60);
  if (!pve.ch20ClashLockTriggered) {
    pve.ch20ClashLockTriggered = true;
    boss.bossPhase = 3;
    syncEnemyVisualRigState(boss, 'censor_vellum', 3);
    startMissionCutsceneTrigger(world, 'clash_lock', { cycleOverride: 'convergence_act5' });
  }
  return true;
}

/**
 * Handles Boss & Mini-Boss Blast-Zone Ring-Out Anti-Cheese:
 * Instead of instant 1-shot death, deals `-20% maxHp` Ring-Out Break damage,
 * emits dramatic feedback, checks multi-phase enrage, and slams the boss back
 * onto the central dais unless `hp <= 0`.
 */
export function handlePveBossRingOutBreak(
  world: WorldState,
  boss: PlayerState,
  koType: KoType,
): void {
  const chunk = Math.max(1, Math.round(boss.maxHp * 0.2));
  boss.hp = Math.max(0, boss.hp - chunk);

  const killer = boss.lastHitBy ? (findPlayer(world, boss.lastHitBy) ?? null) : null;
  if (killer && killer.team === 'heroes' && isTelemetryTrackedActor(killer)) {
    getOrCreatePlayerTelemetry(world.telemetry, killer.id).bossDamageDealt += chunk;
  }

  const fxX = clamp(boss.x, world.arena.blastZone.left, world.arena.blastZone.right);
  const fxY = clamp(boss.y, world.arena.blastZone.top, world.arena.blastZone.bottom);

  world.events.push(
    { k: 'sfx', id: koType === 'star' ? 'star_ko_ding' : 'ko_horn', x: fxX, y: fxY },
    { k: 'fx', preset: 'ko_beam', x: fxX, y: fxY, color: boss.color, count: 7 },
    {
      k: 'float',
      text: 'RING-OUT BREAK! -20% HP',
      textZh: '出界破防！-20% 血量',
      x: fxX,
      y: clamp(fxY - 30, world.arena.playableBounds.top, world.arena.playableBounds.bottom - 40),
      color: '#FACC15',
    },
  );
  pushCoalescedShake(world, 0.65, 280);

  if (tryTriggerCh20ClashLockHold(world, boss)) {
    // Held at 1 HP for Socratic debate before defeat!
  } else if (boss.hp <= 0) {
    finalizePveEnemyDefeat(world, boss, killer, 'ringout');
    return;
  } else {
    checkBossPhaseTransitions(world, boss);
  }

  // Return a road boss to the dais of its encounter after a ring-out.
  const pve = world.pve;
  const zone = pve && getPveScrollStage(pve.missionId)?.zones[pve.scrollZoneIndex];
  const bp = world.arena.beltPlane;
  const dais =
    zone && bp
      ? { x: zone.triggerX, y: bp.groundY - boss.radius - 54 }
      : findSafeSpawnPoint(world, 0, 1, boss.radius, 54, { preferredSide: 0 });
  boss.lifecycle = 'ALIVE';
  boss.koType = null;
  boss.fallTicks = 0;
  boss.x = dais.x;
  boss.y = dais.y;
  boss.vx = 0;
  boss.vy = 0;
  boss.grounded = false;
  boss.standingPlatformId = null;
  boss.ledgePlatformId = null;
  boss.ledgeSide = null;
  boss.hitstunTicks = 0;
  boss.damagePct = Math.min(boss.damagePct, 60);
  boss.invulnTicks = 45;
  clearTransientCombatState(boss);
  boss.actionState = 'respawn';
  boss.actionTick = 0;

  world.events.push({
    k: 'fx',
    preset: 'shockwave',
    x: dais.x,
    y: dais.y,
    color: boss.color,
    count: 6,
  });
}
