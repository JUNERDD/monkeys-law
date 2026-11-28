import {
  COMBO_DECAY_TICKS,
  HITSTOP_HEAVY_MS,
  HITSTOP_SMASH_MS,
  HITSTOP_ULTIMATE_MS,
  ULTIMATE_COMBO3_BONUS,
  ULTIMATE_COMBO5_BONUS,
  ULTIMATE_DAMAGE_DEALT_CAP_PER_HIT,
  ULTIMATE_DAMAGE_DEALT_MULT,
  ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT,
  ULTIMATE_DAMAGE_TAKEN_MULT,
  ULTIMATE_WEAPON_HIT_BONUS,
  clamp,
  quantize,
} from '@monkeys-law/shared';
import { emitBossBanterIfEligible } from '../pve/bossBehaviors.js';
import { computeHeroCritChance, getHeroEffectiveBuild } from '../pve/rpgStats.js';
import {
  getOrCreatePlayerTelemetry,
  isPveSquadHero,
  isTelemetryTrackedActor,
  recomputePlayerModifiers,
  setTimedMapPlayerMod,
  type PlayerState,
  type WorldState,
} from '../world.js';
import type { PveMountDef } from '@monkeys-law/shared';
import { emitCharacterVocalSfx } from './characterAudio.js';
import {
  addPlayerUltimateCharge,
  pushCoalescedShake,
  type CombatHitParams,
  type TickPhysicsEvents,
} from './combatTypes.js';

export function applyPveHeroCritAndElementProc(
  world: WorldState,
  attacker: PlayerState,
  victim: PlayerState,
  baseDamage: number,
  mountDef: PveMountDef | null,
): number {
  if (!world.pve || !isPveSquadHero(attacker)) {
    return baseDamage;
  }
  let dmg = baseDamage;
  const vy = victim.y + (world.arena.beltPlane ? victim.z : 0);
  const build = getHeroEffectiveBuild(world, attacker);
  const critChance = computeHeroCritChance(build);
  if (world.pveRng() < critChance) {
    dmg *= 1.5;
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
      dmg += 4;
      world.events.push({
        k: 'fx',
        preset: elem === 'fire' ? 'flame' : 'splash',
        x: victim.x,
        y: vy,
        color: elem === 'fire' ? '#F97316' : '#84CC16',
        count: 4,
      });
    } else if (elem === 'lightning') {
      dmg += 3;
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
  return dmg;
}

export function recordHitAttributionAndCombo(
  world: WorldState,
  events: TickPhysicsEvents,
  params: CombatHitParams,
  rawDamage: number,
  kb: number,
): void {
  const { attacker, victim } = params;
  if (attacker && attacker.id !== victim.id) {
    victim.lastHitBy = attacker.id;
    victim.lastHitTeam = attacker.team;
    victim.lastHitTick = world.matchTick;
    if (isTelemetryTrackedActor(attacker)) {
      const stats = getOrCreatePlayerTelemetry(world.telemetry, attacker.id);
      stats.slapHits += 1;
      stats.damageDealt += rawDamage;
      if (attacker.dashTimer > 0) {
        stats.dashHits += 1;
      }
    }

    // Attacker combo tracking & Hit-Cancel unlock (strictly on direct active attack hits!)
    if (attacker.comboTimerTicks > 0) {
      attacker.comboCount += 1;
    } else {
      attacker.comboCount = 1;
      attacker.comboDamage = 0;
    }
    attacker.comboDamage += rawDamage;
    attacker.comboTimerTicks = COMBO_DECAY_TICKS;
    attacker.comboTargetId = victim.id;
    if (params.allowHitCancel === true) {
      attacker.canHitCancel = true;
    }
    if (world.pve && isPveSquadHero(attacker)) {
      world.pve.totalHitsLanded += 1;
      if (params.projectileEntity !== undefined) {
        world.pve.rangedHitsLanded += 1;
      }
      world.pve.maxSquadCombo = Math.max(world.pve.maxSquadCombo, attacker.comboCount);
      if (attacker.comboCount === 10) {
        emitBossBanterIfEligible(world, 'high_combo');
      }
    }

    // Combo sensory rewards & milestone Ultimate bonuses
    const vz = world.arena.beltPlane ? victim.z : 0;
    const visualY = victim.y + vz;
    if (world.pve && world.arena.beltPlane && rawDamage >= 1) {
      world.events.push({
        k: 'float',
        text: `${Math.max(1, Math.round(rawDamage))}`,
        x: victim.x,
        y: visualY - victim.radius - 14,
        color: victim.team === 'heroes' ? '#EF4444' : '#FFE14D',
      });
    }
    if (attacker.comboCount >= 2) {
      world.events.push({
        k: 'sfx',
        id: 'combo_hit',
        x: victim.x,
        y: visualY,
        pitch: clamp(0.95 + attacker.comboCount * 0.08, 0.9, 1.85),
      });
      if (attacker.comboCount === 3) {
        addPlayerUltimateCharge(world, attacker, ULTIMATE_COMBO3_BONUS);
      }
      if (attacker.comboCount === 5) {
        addPlayerUltimateCharge(world, attacker, ULTIMATE_COMBO5_BONUS);
        world.events.push(
          { k: 'voice', id: 'announce_combo' },
          {
            k: 'float',
            text: '5 HIT COMBO!',
            textZh: '5 连超燃连击！',
            x: victim.x,
            y: visualY - victim.radius - 26,
            color: '#F97316',
          },
        );
      } else if (attacker.comboCount >= 8 && attacker.comboCount % 4 === 0) {
        world.events.push(
          {
            k: 'float',
            text: 'UNSTOPPABLE!',
            textZh: '势不可挡！',
            x: victim.x,
            y: visualY - victim.radius - 26,
            color: '#FF595E',
          },
          {
            k: 'fx',
            preset: 'star_burst',
            x: victim.x,
            y: visualY,
            color: '#FF595E',
            count: 6,
          },
        );
      }
    }

    // Ultimate meter gain for attacker & victim
    if (!params.isUltimateHit) {
      let atkGain = Math.min(
        ULTIMATE_DAMAGE_DEALT_CAP_PER_HIT,
        rawDamage * ULTIMATE_DAMAGE_DEALT_MULT,
      );
      if (params.isWeaponHit) {
        atkGain += ULTIMATE_WEAPON_HIT_BONUS;
      }
      addPlayerUltimateCharge(world, attacker, atkGain);
    }
    const vicGain = Math.min(
      ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT,
      rawDamage * ULTIMATE_DAMAGE_TAKEN_MULT,
    );
    addPlayerUltimateCharge(world, victim, vicGain);

    events.playerHitEvents.push({
      attackerId: attacker.id,
      targetId: victim.id,
      damageDealt: quantize(rawDamage, 10),
      damagePct: quantize(victim.damagePct, 10),
      knockback: quantize(kb, 10),
      x: victim.x,
      y: victim.y,
      attackKind: params.attackKind,
    });
  } else {
    // Environmental / hazard hit still charges victim's Ultimate meter!
    const vicGain = Math.min(
      ULTIMATE_DAMAGE_TAKEN_CAP_PER_HIT,
      rawDamage * ULTIMATE_DAMAGE_TAKEN_MULT,
    );
    addPlayerUltimateCharge(world, victim, vicGain);
  }
}

export function emitHitSensoryJuice(
  world: WorldState,
  victim: PlayerState,
  attacker: PlayerState | null,
  params: CombatHitParams,
  kb: number,
  rawDamage = 0,
): void {
  const vy = victim.y + (world.arena.beltPlane ? victim.z : 0);
  if (rawDamage >= 16 || params.isMeteor === true || params.isUltimateHit === true || kb >= 620) {
    emitCharacterVocalSfx(world, victim, 'char_hurt', { y: vy });
  }
  if (params.isUltimateHit) {
    world.events.push(
      { k: 'sfx', id: 'ultimate_burst', x: victim.x, y: vy },
      { k: 'fx', preset: 'ultimate_aura', x: victim.x, y: vy, color: '#F4C430', count: 6 },
      { k: 'fx', preset: 'star_burst', x: victim.x, y: vy, color: '#FF595E', count: 6 },
      { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
    );
    pushCoalescedShake(world, 0.56, 220);
  } else if (params.isMeteor) {
    world.events.push(
      { k: 'sfx', id: 'meteor_spike', x: victim.x, y: vy },
      { k: 'fx', preset: 'shockwave', x: victim.x, y: vy, color: '#F97316', count: 1 },
      { k: 'fx', preset: 'star_burst', x: victim.x, y: vy, color: '#FACC15', count: 5 },
      { k: 'hitstop', ms: HITSTOP_SMASH_MS },
      {
        k: 'float',
        text: 'METEOR SPIKE!',
        textZh: '陨石重扣！',
        x: victim.x,
        y: vy - victim.radius - 14,
        color: '#F97316',
      },
    );
    pushCoalescedShake(world, 0.42, 175);
  } else if (
    kb >= 720 ||
    params.attackKind === 'side_smash' ||
    params.attackKind === 'up_smash' ||
    params.attackKind === 'hammer' ||
    params.attackKind === 'greatsword' ||
    params.attackKind === 'rail_beam' ||
    params.attackKind === 'bomb'
  ) {
    world.events.push(
      { k: 'sfx', id: 'hit_smash', x: victim.x, y: vy },
      { k: 'fx', preset: 'star_burst', x: victim.x, y: vy, color: '#FACC15', count: 5 },
      { k: 'fx', preset: 'sparks', x: victim.x, y: vy, color: '#FF595E', count: 4 },
      { k: 'hitstop', ms: HITSTOP_SMASH_MS },
    );
    pushCoalescedShake(world, 0.36, 150);
  } else if (kb >= 400) {
    world.events.push(
      { k: 'sfx', id: 'hit_heavy', x: victim.x, y: vy },
      { k: 'fx', preset: 'sparks', x: victim.x, y: vy, color: '#FFCA3A', count: 4 },
      { k: 'hitstop', ms: HITSTOP_HEAVY_MS },
    );
    pushCoalescedShake(world, 0.22, 105);
  } else {
    world.events.push(
      { k: 'sfx', id: 'hit_light', x: victim.x, y: vy },
      {
        k: 'fx',
        preset: 'sparks',
        x: victim.x,
        y: vy,
        color: attacker?.color ?? '#FFFFFF',
        count: 3,
      },
    );
  }
}
