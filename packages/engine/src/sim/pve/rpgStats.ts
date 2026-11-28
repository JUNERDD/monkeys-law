import {
  COMPANION_BY_ID,
  DEFAULT_PVE_WEAPON_ID,
  PVE_ARMORY_WEAPON_BY_ID,
  clamp,
  type CompanionId,
  type ForgedPveGear,
  type HeroPveProgress,
  type PveArmoryWeaponId,
  type PveGearElement,
  type PveHeroStats,
} from '@monkeys-law/shared';
import {
  isPveSquadHero,
  recomputePlayerModifiers,
  type PlayerState,
  type PveWorldRuntimeState,
  type WorldState,
} from '../world.js';
import { getTownBuffMaxHpMult } from './pveTownBuffsAndBounties.js';

export const HERO_BASE_MAX_HP = 220;
export const HERO_HP_PER_DEF = 22;
export const HERO_MAX_MANA = 100;
export const HERO_MAX_POCKET_CONSUMABLES = 5;

export interface ComputedHeroBuild {
  readonly stats: PveHeroStats;
  readonly weaponElement: PveGearElement;
  readonly weaponProcTag: PveGearElement;
  readonly companionId: CompanionId | null;
}

export function xpRequiredForLevel(level: number): number {
  const safeLv = clamp(Math.trunc(level), 1, 99);
  return 100 + (safeLv - 1) * 45;
}

export function createDefaultHeroProgress(): HeroPveProgress {
  return {
    level: 1,
    xp: 0,
    xpToNext: xpRequiredForLevel(1),
    statPoints: 0,
    stats: { str: 2, mag: 2, def: 2, agi: 2 },
    equippedWeaponId: DEFAULT_PVE_WEAPON_ID,
    equippedCompanionId: null,
    unlockedWeaponIds: [DEFAULT_PVE_WEAPON_ID],
    unlockedCompanionIds: [],
    potions: 1,
    tonics: 0,
  };
}

export function cloneHeroProgress(src: HeroPveProgress): HeroPveProgress {
  return {
    level: clamp(Math.trunc(src.level), 1, 99),
    xp: Math.max(0, Math.trunc(src.xp)),
    xpToNext: Math.max(1, Math.trunc(src.xpToNext)),
    statPoints: clamp(Math.trunc(src.statPoints), 0, 200),
    stats: {
      str: clamp(Math.trunc(src.stats.str), 0, 50),
      mag: clamp(Math.trunc(src.stats.mag), 0, 50),
      def: clamp(Math.trunc(src.stats.def), 0, 50),
      agi: clamp(Math.trunc(src.stats.agi), 0, 50),
    },
    equippedWeaponId: src.equippedWeaponId || DEFAULT_PVE_WEAPON_ID,
    equippedCompanionId: src.equippedCompanionId ?? null,
    unlockedWeaponIds: src.unlockedWeaponIds.slice(0, 32),
    unlockedCompanionIds: src.unlockedCompanionIds.slice(0, 16),
    potions: clamp(Math.trunc(src.potions), 0, 9),
    tonics: clamp(Math.trunc(src.tonics), 0, 9),
  };
}

export function ensureHeroProgress(pve: PveWorldRuntimeState, playerId: string): HeroPveProgress {
  let prog = pve.heroProgress[playerId];
  if (!prog) {
    prog = createDefaultHeroProgress();
    pve.heroProgress[playerId] = prog;
  }
  return prog;
}

export function computeEffectiveHeroBuild(
  progress: HeroPveProgress,
  forgedGear: readonly ForgedPveGear[],
): ComputedHeroBuild {
  let str = progress.stats.str;
  let mag = progress.stats.mag;
  let def = progress.stats.def;
  let agi = progress.stats.agi;
  let weaponElement: PveGearElement = 'none';
  let weaponProcTag: PveGearElement = 'none';

  const forgedWeapon = forgedGear.find(
    (g) => g.slot === 'weapon' && g.id === progress.equippedWeaponId,
  );
  if (forgedWeapon) {
    str += forgedWeapon.statDelta.str;
    mag += forgedWeapon.statDelta.mag;
    def += forgedWeapon.statDelta.def;
    agi += forgedWeapon.statDelta.agi;
    weaponElement = forgedWeapon.element;
    weaponProcTag = forgedWeapon.procTag;
  } else {
    const armory = PVE_ARMORY_WEAPON_BY_ID[progress.equippedWeaponId as PveArmoryWeaponId];
    if (armory) {
      str += armory.statDelta.str;
      mag += armory.statDelta.mag;
      def += armory.statDelta.def;
      agi += armory.statDelta.agi;
      weaponElement = armory.element;
      weaponProcTag = armory.procTag;
    }
  }

  let resolvedCompanionId: CompanionId | null = null;
  if (progress.equippedCompanionId) {
    const forgedCompanion = forgedGear.find(
      (g) => g.slot === 'companion' && g.id === progress.equippedCompanionId,
    );
    if (forgedCompanion) {
      str += forgedCompanion.statDelta.str;
      mag += forgedCompanion.statDelta.mag;
      def += forgedCompanion.statDelta.def;
      agi += forgedCompanion.statDelta.agi;
      if (forgedCompanion.baseId in COMPANION_BY_ID) {
        resolvedCompanionId = forgedCompanion.baseId as CompanionId;
      }
    } else if (progress.equippedCompanionId in COMPANION_BY_ID) {
      const companionDef = COMPANION_BY_ID[progress.equippedCompanionId as CompanionId];
      str += companionDef.statBonus.str;
      mag += companionDef.statBonus.mag;
      def += companionDef.statBonus.def;
      agi += companionDef.statBonus.agi;
      resolvedCompanionId = companionDef.id;
    }
  }

  return {
    stats: {
      str: clamp(Math.trunc(str), 0, 60),
      mag: clamp(Math.trunc(mag), 0, 60),
      def: clamp(Math.trunc(def), 0, 60),
      agi: clamp(Math.trunc(agi), 0, 60),
    },
    weaponElement,
    weaponProcTag,
    companionId: resolvedCompanionId,
  };
}

export function getHeroEffectiveBuild(world: WorldState, hero: PlayerState): ComputedHeroBuild {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(hero)) {
    return {
      stats: { str: 2, mag: 2, def: 2, agi: 2 },
      weaponElement: 'none',
      weaponProcTag: 'none',
      companionId: null,
    };
  }
  const prog = ensureHeroProgress(pve, hero.id);
  return computeEffectiveHeroBuild(prog, pve.forgedGear);
}

export function computeHeroMaxHp(stats: PveHeroStats): number {
  return HERO_BASE_MAX_HP + Math.max(0, stats.def) * HERO_HP_PER_DEF;
}

export function computeHeroStrDamageMult(stats: PveHeroStats): number {
  return 1 + Math.max(0, stats.str) * 0.045;
}

export function computeHeroMagDamageMult(stats: PveHeroStats): number {
  return 1 + Math.max(0, stats.mag) * 0.06;
}

export function computeHeroManaRegenPerSec(
  stats: PveHeroStats,
  companionId: CompanionId | null,
): number {
  const base = 6 + Math.max(0, stats.mag) * 0.7;
  return companionId === 'spark_owl' ? base * 1.35 : base;
}

export function computeHeroAgiSpeedMult(stats: PveHeroStats): number {
  return clamp(1 + Math.max(0, stats.agi) * 0.012, 0.9, 1.35);
}

export function computeHeroCritChance(build: ComputedHeroBuild): number {
  const base = 0.05 + build.stats.agi * 0.008;
  const weaponBonus = build.weaponProcTag === 'crit' ? 0.14 : 0;
  const companionBonus = build.companionId === 'golden_paw' ? 0.12 : 0;
  return clamp(base + weaponBonus + companionBonus, 0.05, 0.55);
}

export function syncHeroCombatStats(
  world: WorldState,
  hero: PlayerState,
  opts: { readonly refillHp?: boolean; readonly refillMana?: boolean } = {},
): void {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(hero)) {
    return;
  }
  const prog = ensureHeroProgress(pve, hero.id);
  const build = computeEffectiveHeroBuild(prog, pve.forgedGear);
  hero.level = prog.level;
  hero.pveWeaponId = prog.equippedWeaponId;
  hero.companionId = prog.equippedCompanionId;
  hero.potions = prog.potions;
  hero.tonics = prog.tonics;
  hero.maxMana = HERO_MAX_MANA;
  if (opts.refillMana || hero.mana > hero.maxMana) {
    hero.mana = hero.maxMana;
  }

  if (pve.stageStyle === 'belt_scroll' || pve.stageStyle === 'walkable_town') {
    const prevMax = hero.maxHp;
    const nextMax = Math.round(
      computeHeroMaxHp(build.stats) * getTownBuffMaxHpMult(pve.activeTownBuff),
    );
    hero.maxHp = nextMax;
    if (opts.refillHp || prevMax <= 0) {
      hero.hp = nextMax;
    } else {
      const gained = Math.max(0, nextMax - prevMax);
      hero.hp = clamp(hero.hp + gained, 0, nextMax);
    }
  } else {
    hero.hp = 0;
    hero.maxHp = 0;
  }

  recomputePlayerModifiers(world, hero);
}

export function grantHeroXp(world: WorldState, hero: PlayerState, xpGain: number): boolean {
  const pve = world.pve;
  if (!pve || !isPveSquadHero(hero) || xpGain <= 0) {
    return false;
  }
  const prog = ensureHeroProgress(pve, hero.id);
  if (prog.level >= 99) {
    return false;
  }

  prog.xp += Math.round(xpGain);
  let leveledUp = false;
  while (prog.level < 99 && prog.xp >= prog.xpToNext) {
    prog.xp -= prog.xpToNext;
    prog.level += 1;
    prog.statPoints = Math.min(200, prog.statPoints + 2);
    prog.xpToNext = xpRequiredForLevel(prog.level);
    leveledUp = true;
  }

  if (leveledUp) {
    syncHeroCombatStats(world, hero, { refillHp: true, refillMana: true });
    if (hero.lifecycle === 'ALIVE') {
      const hy = hero.y + (world.arena.beltPlane ? hero.z : 0);
      world.events.push(
        { k: 'sfx', id: 'level_up_fanfare', x: hero.x, y: hy },
        { k: 'voice', id: 'level_up' },
        {
          k: 'fx',
          preset: 'level_up_pillar',
          x: hero.x,
          y: hy,
          color: '#FACC15',
          count: 8,
        },
        {
          k: 'float',
          text: `LEVEL ${prog.level}! +2 PTS`,
          textZh: `升至 ${prog.level} 级！+2 属性点`,
          x: hero.x,
          y: hy - hero.radius - 22,
          color: '#FACC15',
        },
      );
    }
  }

  return leveledUp;
}
