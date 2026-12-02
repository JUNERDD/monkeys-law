import {
  ARMOR_BROKEN_BASE_KB_MULT,
  ARMOR_BROKEN_HEAVY_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_KB_FLOOR,
  ARMOR_BROKEN_LETHAL_KB_MULT,
  ARMOR_HEAVY_DEPLETION_MULT,
  ARMOR_INTACT_KB_MULT,
  HITSTOP_SMASH_MS,
  HITSTOP_ULTIMATE_MS,
  isPveMatchMode,
} from '@monkeys-law/shared';
import type { PlayerState, WorldState } from '../world.js';
import { emitCharacterVocalSfx } from './characterAudio.js';
import { pushCoalescedShake, type CombatHitParams } from './combatTypes.js';

export interface PvpArmorHitResult {
  readonly kbMult: number;
  readonly kbFloor: number;
  readonly lethalLaunch: boolean;
  readonly armorJustBroke: boolean;
}

const NEUTRAL_ARMOR_RESULT: PvpArmorHitResult = {
  kbMult: 1,
  kbFloor: 0,
  lethalLaunch: false,
  armorJustBroke: false,
};

export function isPvpArmorActive(world: WorldState): boolean {
  return (
    !isPveMatchMode(world.matchMode) &&
    world.pve === null &&
    (world.phase === 'ROUND_ACTIVE' || world.phase === 'LOBBY_WARMUP')
  );
}

export function isHeavyArmorHit(params: CombatHitParams): boolean {
  return (
    params.attackKind === 'side_smash' ||
    params.attackKind === 'up_smash' ||
    params.attackKind === 'down_air' ||
    params.attackKind === 'ultimate' ||
    params.isUltimateHit === true ||
    params.isWeaponHit === true ||
    params.baseKb >= 380
  );
}

/**
 * Evaluates PvP fighter armor poise, depletion, shatter bursts, and deterministic
 * high-probability one-hit lethal launch on unblocked hits.
 */
export function resolvePvpArmorHit(
  world: WorldState,
  victim: PlayerState,
  params: CombatHitParams,
  rawDamage: number,
): PvpArmorHitResult {
  if (!isPvpArmorActive(world)) {
    return NEUTRAL_ARMOR_RESULT;
  }
  if (rawDamage <= 0 && params.baseKb <= 0) {
    return NEUTRAL_ARMOR_RESULT;
  }

  const victimY = victim.y + (world.arena.beltPlane ? victim.z : 0);
  const isHeavy = isHeavyArmorHit(params);

  if (!victim.armorBroken && victim.armorHp > 0) {
    const shieldBreakFactor = Math.max(1, (params.shieldBreakMult ?? 1) * 0.85);
    const depletion =
      Math.max(0, rawDamage) * (isHeavy ? ARMOR_HEAVY_DEPLETION_MULT : 1) * shieldBreakFactor;
    victim.armorHp = Math.max(0, victim.armorHp - depletion);

    world.events.push(
      {
        k: 'fx',
        preset: 'sparks',
        x: victim.x,
        y: victimY,
        color: '#FDE68A',
        count: isHeavy ? 3 : 2,
      },
      {
        k: 'fx',
        preset: 'debris_metal',
        x: victim.x,
        y: victimY,
        color: '#94A3B8',
        count: isHeavy ? 3 : 2,
      },
    );

    let armorJustBroke = false;
    if (victim.armorHp <= 1e-6) {
      victim.armorHp = 0;
      victim.armorBroken = true;
      armorJustBroke = true;
      world.events.push(
        {
          k: 'fx',
          preset: 'armor_shatter',
          x: victim.x,
          y: victimY,
          color: '#F59E0B',
          count: 10,
        },
        { k: 'sfx', id: 'crystal_shatter', x: victim.x, y: victimY, pitch: 0.88 },
        { k: 'sfx', id: 'shield_break', x: victim.x, y: victimY, pitch: 1.12 },
        { k: 'voice', id: 'announce_armor_break' },
        { k: 'hitstop', ms: HITSTOP_SMASH_MS },
        {
          k: 'float',
          text: 'ARMOR BROKEN!',
          textZh: '护甲破碎！',
          x: victim.x,
          y: victimY - victim.radius - 20,
          color: '#F97316',
        },
      );
      pushCoalescedShake(world, 0.44, 190);
    }

    return {
      kbMult: ARMOR_INTACT_KB_MULT,
      kbFloor: 0,
      lethalLaunch: false,
      armorJustBroke,
    };
  }

  if (victim.armorBroken) {
    const hasSuperArmor = victim.starArmorTimer > 0 || victim.titanTicks > 0;
    if (!hasSuperArmor) {
      const chance = isHeavy ? ARMOR_BROKEN_HEAVY_LETHAL_CHANCE : ARMOR_BROKEN_LETHAL_CHANCE;
      const roll = world.combatRng();
      if (roll < chance) {
        world.events.push(
          {
            k: 'fx',
            preset: 'shockwave',
            x: victim.x,
            y: victimY,
            color: '#EF4444',
            count: 3,
          },
          {
            k: 'fx',
            preset: 'star_burst',
            x: victim.x,
            y: victimY,
            color: '#FACC15',
            count: 8,
          },
          { k: 'sfx', id: 'hit_smash', x: victim.x, y: victimY, pitch: 0.85 },
          { k: 'sfx', id: 'ko_cannon_blast', x: victim.x, y: victimY, vol: 0.8, pitch: 1.15 },
          { k: 'hitstop', ms: HITSTOP_ULTIMATE_MS },
          {
            k: 'float',
            text: 'FATAL LAUNCH!',
            textZh: '破甲一击击飞！',
            x: victim.x,
            y: victimY - victim.radius - 24,
            color: '#EF4444',
          },
        );
        emitCharacterVocalSfx(world, victim, 'char_hurt', { y: victimY });
        pushCoalescedShake(world, 0.52, 220);
        return {
          kbMult: ARMOR_BROKEN_LETHAL_KB_MULT,
          kbFloor: ARMOR_BROKEN_LETHAL_KB_FLOOR,
          lethalLaunch: true,
          armorJustBroke: false,
        };
      }
    }

    return {
      kbMult: ARMOR_BROKEN_BASE_KB_MULT,
      kbFloor: 0,
      lethalLaunch: false,
      armorJustBroke: false,
    };
  }

  return NEUTRAL_ARMOR_RESULT;
}
