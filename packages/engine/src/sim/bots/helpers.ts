import {
  DEFAULT_DIFFICULTY,
  clamp,
  getDifficultyPreset,
  getEnemyArchetype,
  getFighterDef,
  getWeaponDef,
  isWithinBeltPlatformDepth,
} from '@monkeys-law/shared';
import type { MapPickupKind } from '@monkeys-law/shared';
import { getLandablePlatforms, getPlatformSurfaceYAtX } from '../maps.js';
import {
  areHostileCombatants,
  isPveSquadHero,
  stageDistance,
  type PlatformState,
  type PlayerInput,
  type PlayerState,
  type WorldState,
} from '../world.js';
import {
  buildDirectiveHints,
  modulateBotTuning,
  resolveDirectiveHostileTarget,
  type BotDirectiveHints,
} from './directiveModulator.js';

export type BotDifficultyTuning = ReturnType<typeof getDifficultyPreset>['bot'];
export type BotFighterDef = ReturnType<typeof getFighterDef>;
export type BotEnemyDef = ReturnType<typeof getEnemyArchetype>;

/** Changing the challenge strengthens opponents while co-op partners keep their usual reactions. */
export function getBotTuning(world: WorldState, bot: PlayerState): BotDifficultyTuning {
  return getDifficultyPreset(bot.team === 'heroes' ? DEFAULT_DIFFICULTY : world.difficulty).bot;
}

export interface BotContext {
  readonly def: BotFighterDef;
  readonly tuning: BotDifficultyTuning;
  readonly bz: WorldState['arena']['blastZone'];
  readonly pb: WorldState['arena']['playableBounds'];
  readonly pbHalfW: number;
  readonly enemyDef: BotEnemyDef | null;
  readonly aiStyle: BotEnemyDef['aiStyle'] | undefined;
  readonly isBoss: boolean;
  readonly enrageMult: number;
  readonly isBeltPlane: boolean;
  readonly directive: BotDirectiveHints | null;
}

export function createBotContext(world: WorldState, bot: PlayerState): BotContext {
  const pb = world.arena.playableBounds;
  const enemyDef = bot.enemyKind ? getEnemyArchetype(bot.enemyKind) : null;
  const baseTuning = getBotTuning(world, bot);
  const agentDirective = bot.agent?.directive;
  return {
    def: getFighterDef(bot.fighterId),
    tuning: agentDirective ? modulateBotTuning(baseTuning, agentDirective) : baseTuning,
    bz: world.arena.blastZone,
    pb,
    pbHalfW: (pb.right - pb.left) * 0.5,
    enemyDef,
    aiStyle: enemyDef?.aiStyle,
    isBoss: bot.role === 'boss' || bot.role === 'miniboss',
    enrageMult: bot.bossEnraged ? 1.25 : 1.0,
    isBeltPlane: world.arena.beltPlane !== undefined,
    directive: agentDirective ? buildDirectiveHints(agentDirective) : null,
  };
}

/**
 * Shared neutral `PlayerInput` builder eliminating verbose 12-field input literals across AI paths.
 */
export function makeBotInput(
  bot: PlayerState,
  patch: Partial<Omit<PlayerInput, 'seq'>> = {},
): PlayerInput {
  return {
    seq: bot.lastAckSeq + 1,
    moveX: clamp(patch.moveX ?? 0, -1, 1),
    moveY: clamp(patch.moveY ?? 0, -1, 1),
    jump: patch.jump ?? false,
    attack: patch.attack ?? false,
    special: patch.special ?? false,
    shield: patch.shield ?? false,
    downSkill: patch.downSkill ?? false,
    ultimate: patch.ultimate ?? false,
    throwItem: patch.throwItem ?? false,
    aimX: patch.aimX ?? bot.facing,
    aimY: patch.aimY ?? 0,
  };
}

export function weaponRarityScore(kind: MapPickupKind): number {
  const rarity = getWeaponDef(kind).rarity;
  if (rarity === 'epic') return 3;
  if (rarity === 'rare') return 2;
  return 1;
}

export function findPlatformBelow(
  world: WorldState,
  x: number,
  y: number,
  maxDrop: number,
  z?: number,
): PlatformState | null {
  let best: PlatformState | null = null;
  let bestTop = Number.POSITIVE_INFINITY;
  const depth = world.arena.beltPlane ? (z ?? 0) : undefined;
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (
      !plat ||
      plat.state === 'broken' ||
      plat.kind === 'bumper' ||
      plat.kind === 'spring' ||
      plat.kind === 'breakable_wall' ||
      !isWithinBeltPlatformDepth(plat, depth)
    ) {
      continue;
    }
    const left = plat.x - plat.w * 0.5;
    const right = plat.x + plat.w * 0.5;
    if (x < left + 4 || x > right - 4) {
      continue;
    }
    const surfaceY = getPlatformSurfaceYAtX(plat, x);
    if (surfaceY >= y - 10 && surfaceY - y <= maxDrop && surfaceY < bestTop) {
      bestTop = surfaceY;
      best = plat;
    }
  }
  return best;
}

export function findNearestSpring(
  world: WorldState,
  x: number,
  y: number,
  maxRange: number,
): PlatformState | null {
  let best: PlatformState | null = null;
  let bestDist = maxRange;
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.state === 'broken' || plat.kind !== 'spring') {
      continue;
    }
    const d = Math.hypot(plat.x - x, plat.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = plat;
    }
  }
  return best;
}

export function findRecoveryPlatform(
  world: WorldState,
  x: number,
  y: number,
): PlatformState | null {
  const allLandable = getLandablePlatforms(world);
  if (allLandable.length === 0) {
    return null;
  }
  const cb = world.arena.collapseBounds;
  let landable = allLandable;
  if (cb) {
    const inside = allLandable.filter(
      (p) =>
        !p.collapsedByZone &&
        p.x + p.w * 0.5 >= cb.left &&
        p.x - p.w * 0.5 <= cb.right &&
        p.y >= cb.top &&
        p.y <= cb.bottom,
    );
    if (inside.length > 0) {
      landable = inside;
    } else {
      const stable = allLandable.filter((p) => !p.collapsedByZone);
      if (stable.length > 0) {
        landable = stable;
      }
    }
  }
  const pb = world.arena.playableBounds;
  const minDeckY = Math.min(40, pb.top * 0.2);
  const maxDeckY = Math.max(420, pb.bottom - 120);
  // Prefer wide solid main platforms above the deep vault/lava line, otherwise nearest landable deck
  let preferred = landable.filter((p) => p.kind === 'solid' && p.y > minDeckY && p.y < maxDeckY);
  if (preferred.length === 0) {
    preferred = landable.filter((p) => p.kind === 'solid');
  }
  if (preferred.length === 0) {
    preferred = landable;
  }
  let best = preferred[0]!;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < preferred.length; i++) {
    const plat = preferred[i]!;
    const clampX = clamp(x, plat.x - plat.w * 0.45, plat.x + plat.w * 0.45);
    const dist = Math.hypot(clampX - x, plat.y - plat.h * 0.5 - y);
    if (dist < bestScore) {
      bestScore = dist;
      best = plat;
    }
  }
  return best;
}

export function findNearestHostile(
  world: WorldState,
  bot: PlayerState,
  guide: PlayerState | null = null,
  focusTargetSlot: string | null = null,
): { readonly nearest: PlayerState | null; readonly nearestDist: number } {
  const directed = resolveDirectiveHostileTarget(world, bot, guide, focusTargetSlot);
  if (directed) {
    return directed;
  }
  let nearest: PlayerState | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;
  let bestScore = Number.POSITIVE_INFINITY;
  const prioritizeBrokenArmor = world.pve === null;
  for (let i = 0; i < world.players.length; i++) {
    const other = world.players[i];
    if (!other || other.lifecycle !== 'ALIVE' || !areHostileCombatants(bot, other)) {
      continue;
    }
    // Heroes should not auto-target neutral Peach Courier unless explicitly struck
    if (bot.team === 'heroes' && other.team === 'neutral') {
      continue;
    }
    if (guide && stageDistance(world, guide, other) > 500) continue;
    const d = stageDistance(world, other, bot);
    const score = prioritizeBrokenArmor && other.armorBroken ? Math.max(0, d - 160) : d;
    if (score < bestScore) {
      bestScore = score;
      nearestDist = d;
      nearest = other;
    }
  }
  return { nearest, nearestDist };
}

/** Co-op allies stay with the closest living human when the party splits. */
export function findBeltSquadGuide(world: WorldState, bot: PlayerState): PlayerState | null {
  if (!world.arena.beltPlane || bot.team !== 'heroes') return null;
  let guide: PlayerState | null = null;
  let best = Infinity;
  for (const hero of world.players) {
    if (hero.isBot || !hero.connected || hero.lifecycle !== 'ALIVE' || !isPveSquadHero(hero))
      continue;
    const distance = stageDistance(world, hero, bot);
    if (distance < best) {
      best = distance;
      guide = hero;
    }
  }
  return guide;
}
