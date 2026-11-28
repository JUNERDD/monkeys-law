import {
  COMBO_HITSTUN_DECAY_PER_HIT,
  COMBO_KB_ESCALATION_MAX,
  COMBO_KB_ESCALATION_PER_HIT,
  COMBO_MIN_DAMAGE_MULT,
  COMBO_PRORATION_START_HIT,
  COMBO_VICTIM_RESET_TICKS,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  HITSTOP_HEAVY_MS,
  HITSTUN_MAX_TICKS,
  HITSTUN_MIN_TICKS,
  HITSTUN_TICKS_PER_KB,
  TERMINAL_SPEED,
  ULTIMATE_PARRY_CHARGE,
  clamp,
  clampVector2D,
  getDifficultyPreset,
  getFighterDef,
  getPveMountDef,
  normalize2D,
} from '@monkeys-law/shared';
import { BELT_AOE_Z_TOLERANCE, isWithinZLane, tuneBeltScrollKnockback } from '../pve/beltScroll.js';
import { grantManaOnMeleeHit } from '../pve/magicSystem.js';
import { computeHeroCritChance, getHeroEffectiveBuild } from '../pve/rpgStats.js';
import { grantChalkOnCombatHit, tryAbsorbWithSketchShield } from '../sketch/sketchLifecycle.js';
import {
  areHostileCombatants,
  clearTransientCombatState,
  isOwnerHostileToVictim,
  isPveSquadHero,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import {
  addPlayerUltimateCharge,
  pushCoalescedShake,
  type CombatHitOutcome,
  type CombatHitParams,
  type TickPhysicsEvents,
} from './combatTypes.js';
import { emitHitSensoryJuice, recordHitAttributionAndCombo } from './hitEffects.js';
import {
  applyDirectionalInfluence,
  applyPveHpDamageAndTransitions,
  computeArenaKnockback,
  markMercyCourierDamagedIfApplicable,
} from './knockbackAndShield.js';
import { handleShieldOrParry } from './shieldAndParry.js';

function triggerThornCounter(
  world: WorldState,
  events: TickPhysicsEvents,
  victim: PlayerState,
): void {
  victim.counterStanceTicks = 0;
  victim.actionState = 'down_special';
  victim.actionTick = 0;
  victim.actionDurationTicks = 10;
  victim.invulnTicks = Math.max(victim.invulnTicks, 10);
  addPlayerUltimateCharge(world, victim, ULTIMATE_PARRY_CHARGE);

  const vy = victim.y + (world.arena.beltPlane ? victim.z : 0);
  world.events.push(
    { k: 'sfx', id: 'parry_clang', x: victim.x, y: vy, pitch: 1.2 },
    { k: 'sfx', id: 'katana_slash', x: victim.x, y: vy, pitch: 0.9 },
    { k: 'fx', preset: 'slash', x: victim.x, y: vy, color: '#FF595E', count: 5 },
    { k: 'fx', preset: 'ring', x: victim.x, y: vy, color: '#4CC947', count: 2 },
    { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
  );
  emitCharacterVocalSfx(world, victim, 'char_focus', { y: vy });
  pushCoalescedShake(world, 0.36, 150);

  const counterRadius = 115;
  const rivals = world.players.slice();
  for (let j = 0; j < rivals.length; j++) {
    const rival = rivals[j];
    if (
      !rival ||
      rival.id === victim.id ||
      rival.lifecycle !== 'ALIVE' ||
      !areHostileCombatants(victim, rival) ||
      !isWithinZLane(world, victim.z, rival.z, BELT_AOE_Z_TOLERANCE)
    ) {
      continue;
    }
    const dx = rival.x - victim.x;
    const dy = rival.y - victim.y;
    const d = Math.hypot(dx, dy);
    if (d <= counterRadius + rival.radius) {
      const nx = d > 1e-4 ? dx / d : victim.facing;
      applyCombatHit(world, events, {
        attacker: victim,
        victim: rival,
        damage: 18,
        baseKb: 460,
        kbScaling: 460,
        dirX: nx,
        dirY: -0.58,
        attackKind: 'thorn_counter',
        ignoreCounter: true,
      });
    }
  }
}

/**
 * Applies a platform-fighter combat hit with invulnerability checks, Thorn Counter stance,
 * Shield / Perfect Parry / Shield Break handling, anti-infinite combo proration,
 * Damage % accumulation, super-linear knockback + DI, hitstun, hitstop, Ultimate meter,
 * KO attribution, and `onPlayerHit` Mod hook emission.
 */
export function applyCombatHit(
  world: WorldState,
  events: TickPhysicsEvents,
  params: CombatHitParams,
): CombatHitOutcome {
  const { attacker, victim } = params;
  if (victim.lifecycle !== 'ALIVE' || victim.invulnTicks > 0) {
    return 'ignored';
  }
  if (!isOwnerHostileToVictim(attacker, params.attackerTeam, victim)) {
    return 'ignored';
  }
  markMercyCourierDamagedIfApplicable(world, victim, attacker, params.attackerTeam);

  // 0. Bramble Thorn Counter Stance (negates incoming hit & unleashes 115px 360° counter-slash!)
  if (victim.counterStanceTicks > 0 && !params.ignoreCounter) {
    triggerThornCounter(world, events, victim);
    return 'parried';
  }

  const attackerDmgMult = attacker ? attacker.mods.damageDealtMult : 1;
  const enemyDmgMult = attacker ? attacker.pveDamageMult : 1;
  const relicWeaponSmashMult =
    world.pve &&
    attacker &&
    isPveSquadHero(attacker) &&
    (params.isWeaponHit || params.attackKind === 'side_smash' || params.attackKind === 'up_smash')
      ? world.pve.relicBonuses.weaponAndSmashDamageMult
      : 1;
  const chargeDmgMult = params.chargeDamageMult ?? 1;
  const mountDef = attacker?.mountKind !== undefined ? getPveMountDef(attacker.mountKind) : null;
  const mountBonusDmg = mountDef ? mountDef.chargeDamage * 0.35 : 0;
  let rawDamage = Math.max(
    0,
    (params.damage + mountBonusDmg) *
      chargeDmgMult *
      attackerDmgMult *
      enemyDmgMult *
      relicWeaponSmashMult,
  );
  if (world.pve && attacker && isPveSquadHero(attacker)) {
    const vy = victim.y + (world.arena.beltPlane ? victim.z : 0);
    const build = getHeroEffectiveBuild(world, attacker);
    const critChance = computeHeroCritChance(build);
    if (world.pveRng() < critChance) {
      rawDamage *= 1.5;
      world.events.push({
        k: 'float',
        text: 'CRIT!',
        textZh: '暴击！',
        x: victim.x,
        y: vy - victim.radius - 16,
        color: '#FACC15',
      });
    }
    const elem = build.weaponElement !== 'none' ? build.weaponElement : mountDef?.element;
    if (elem && elem !== 'none' && elem !== 'earth' && world.pveRng() < 0.25) {
      if (elem === 'ice') {
        setTimedMapPlayerMod(world, victim.id, 'speedMult', 0.65, 2.0);
        recomputePlayerModifiers(world, victim);
        world.events.push({
          k: 'fx',
          preset: 'frost',
          x: victim.x,
          y: vy,
          color: '#38BDF8',
          count: 4,
        });
      } else if (elem === 'fire' || elem === 'poison') {
        rawDamage += 4;
        world.events.push({
          k: 'fx',
          preset: elem === 'fire' ? 'flame' : 'splash',
          x: victim.x,
          y: vy,
          color: elem === 'fire' ? '#F97316' : '#84CC16',
          count: 4,
        });
      } else if (elem === 'lightning') {
        rawDamage += 3;
        world.events.push({
          k: 'fx',
          preset: 'lightning',
          x: victim.x,
          y: vy,
          color: '#38BDF8',
          count: 4,
        });
      } else if (elem === 'holy' && attacker.maxHp > 0) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + 4);
      } else if (elem === 'gold') {
        world.pve.partyGold = Math.min(999999, world.pve.partyGold + 3);
      }
    }
  }

  const dirNorm = normalize2D(params.dirX, params.dirY);
  const baseDirX = dirNorm.length > 1e-4 ? dirNorm.x : attacker ? attacker.facing : 1;
  const baseDirY = dirNorm.length > 1e-4 ? dirNorm.y : -0.5;

  // 1. Shield / Perfect Parry / Ink Shield light-hit grace
  if (!params.ignoreShield && victim.actionState === 'shield' && victim.shieldHp > 0) {
    return handleShieldOrParry(world, params, rawDamage, baseDirX);
  }
  if (tryAbsorbWithSketchShield(world, victim, rawDamage, params.ignoreShield)) {
    return 'blocked';
  }

  // 2. Anti-Infinite Victim Proration & Damage Scaling
  let victimHitIdx = 1;
  if (attacker && attacker.id !== victim.id) {
    if (victim.hitstunTicks > 0 || victim.victimComboResetTicks > 0) {
      victim.victimComboHitsTaken += 1;
    } else {
      victim.victimComboHitsTaken = 1;
    }
    victim.victimComboResetTicks = COMBO_VICTIM_RESET_TICKS;
    victimHitIdx = victim.victimComboHitsTaken;
    const dmgScale = Math.max(COMBO_MIN_DAMAGE_MULT, 1 - (victimHitIdx - 1) * 0.08);
    rawDamage *= dmgScale;
  }

  // Accumulate Damage % BEFORE launch calculation
  victim.damagePct = clamp(victim.damagePct + rawDamage, DAMAGE_PCT_MIN, DAMAGE_PCT_MAX);

  // 3. Super-linear arena knockback + Anti-Infinite KB escalation + DI
  const victimDef = getFighterDef(victim.fighterId);
  const hasStarArmor = victim.starArmorTimer > 0 || victim.titanTicks > 0;
  let kb = computeArenaKnockback({
    damagePct: victim.damagePct,
    baseKb: params.baseKb,
    kbScaling: params.kbScaling,
    victimWeight: victimDef.weight * victim.weightMult,
    knockbackTakenMult: victim.mods.knockbackTakenMult,
    attackerDamageDealtMult: attackerDmgMult,
    ...(params.chargeLaunchMult !== undefined ? { chargeLaunchMult: params.chargeLaunchMult } : {}),
    hasStarArmor,
  });

  if (attacker?.team === 'enemies') {
    kb = clamp(
      kb * getDifficultyPreset(world.difficulty).pve.enemyKnockbackMult,
      0,
      TERMINAL_SPEED,
    );
  }

  const isBeltScrollCombat = world.arena.beltPlane !== undefined && world.pve !== null;
  if (isBeltScrollCombat) {
    kb = tuneBeltScrollKnockback(kb, params.attackKind, attacker?.team, victim.team);
  }

  if (attacker && attacker.id !== victim.id && victimHitIdx >= COMBO_PRORATION_START_HIT) {
    const kbEsc = Math.min(
      COMBO_KB_ESCALATION_MAX,
      1 + (victimHitIdx - 3) * COMBO_KB_ESCALATION_PER_HIT,
    );
    kb = clamp(kb * kbEsc, 0, TERMINAL_SPEED);
  }

  const launchDir = applyDirectionalInfluence(
    baseDirX,
    baseDirY,
    victim.input.moveX,
    victim.input.moveY,
    victim.mods.invertControls,
  );

  const vx = launchDir.x * kb;
  let vy = launchDir.y * kb;
  if (isBeltScrollCombat && !victim.grounded && attacker?.team === 'heroes' && !params.isMeteor) {
    vy = Math.min(vy, -195);
  }

  // Grounded meteor bounce: spiking a grounded fighter pops them upward for a juggle!
  if (params.isMeteor && victim.grounded && vy > 0) {
    vy = -Math.abs(vy) * 0.65;
  }

  const clampedVel = clampVector2D(vx, vy, TERMINAL_SPEED);
  victim.vx = clampedVel.x;
  victim.vy = clampedVel.y;

  if (victim.grounded && clampedVel.y < -20) {
    victim.grounded = false;
    victim.standingPlatformId = null;
    victim.y -= 2;
  }

  // 4. Hitstun & state interruption (Star-Orb / Titan super-armor grants 0 hitstun!)
  if (!hasStarArmor) {
    let stunTicks = Math.round(
      clamp(kb * HITSTUN_TICKS_PER_KB, HITSTUN_MIN_TICKS, HITSTUN_MAX_TICKS),
    );
    if (isBeltScrollCombat && attacker?.team === 'heroes') {
      stunTicks = Math.max(stunTicks, 12);
    }
    if (attacker && attacker.id !== victim.id && victimHitIdx >= COMBO_PRORATION_START_HIT) {
      stunTicks = Math.max(
        HITSTUN_MIN_TICKS,
        stunTicks - (victimHitIdx - 3) * COMBO_HITSTUN_DECAY_PER_HIT,
      );
    }
    victim.hitstunTicks = Math.max(victim.hitstunTicks, stunTicks);
    victim.actionState = 'hitstun';
    victim.actionTick = 0;
    victim.actionDurationTicks = stunTicks;
    clearTransientCombatState(victim);
    victim.ledgePlatformId = null;
    victim.ledgeSide = null;
    victim.ledgeGrabRefreshed = true;
  }

  // 5. Attribution, Combo Counter, Ultimate Meter, Mana/Chalk Gain & Telemetry
  if (attacker && !params.isRemoteHazard && !params.projectileEntity) {
    grantManaOnMeleeHit(world, attacker);
  }
  if (attacker && attacker.id !== victim.id) {
    grantChalkOnCombatHit(world, attacker);
  }
  recordHitAttributionAndCombo(world, events, params, rawDamage, kb);

  // 6. Tiered sensory juice (SFX, FX, hitstop, shake)
  emitHitSensoryJuice(world, victim, attacker, params, kb, rawDamage);

  // 7. PvE HP Decrement, Boss Damage Telemetry & Dual Kill / Phase Enrage Path
  applyPveHpDamageAndTransitions(world, victim, attacker, rawDamage);

  return 'hit';
}
