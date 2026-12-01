import { clamp } from '@monkeys-law/shared';
import type { BotTacticalDirective, TacticalStance } from '@monkeys-law/shared';
import {
  areHostileCombatants,
  isPveSquadHero,
  stageDistance,
  type PlayerState,
  type WorldState,
} from '../world.js';
import type { BotDifficultyTuning } from './helpers.js';

export { tryExecuteAgentManeuver } from './agentManeuvers.js';

export interface BotDirectiveHints {
  readonly stance: TacticalStance;
  readonly focusTargetSlot: string | null;
  readonly preferredRangePx: number;
  readonly aggression: number;
  readonly reserveUltimate: boolean;
  readonly rangedSpecialMult: number;
  readonly itemMinEnemyDistPx: number;
  readonly objectiveMinEnemyDistPx: number;
  readonly prioritizeBarrels: boolean;
}

export function buildDirectiveHints(directive: BotTacticalDirective): BotDirectiveHints {
  const { stance } = directive;
  return {
    stance,
    focusTargetSlot: directive.focusTargetSlot,
    preferredRangePx:
      stance === 'rushdown'
        ? Math.min(directive.preferredRangePx, 110)
        : directive.preferredRangePx,
    aggression: directive.aggression,
    reserveUltimate: directive.reserveUltimate,
    rangedSpecialMult: stance === 'keepaway' ? 1.45 : 1.0,
    itemMinEnemyDistPx: stance === 'item_control' ? 85 : 150,
    objectiveMinEnemyDistPx: stance === 'objective_focus' ? 95 : 160,
    prioritizeBarrels: stance === 'item_control',
  };
}

/**
 * Deterministically modulates `BotDifficultyTuning` according to the active
 * `BotTacticalDirective` stance and aggression slider (all 7 `TacticalStance`s).
 */
export function modulateBotTuning(
  base: BotDifficultyTuning,
  directive: BotTacticalDirective,
): BotDifficultyTuning {
  const a = clamp(directive.aggression, 0, 1);
  const aggrFactor = 0.6 + 0.8 * a;
  const shieldFactor = 1.2 - 0.5 * a;

  let aggressionScale = clamp(base.aggressionScale * aggrFactor, 0.25, 2.2);
  let shieldChance = clamp(base.shieldChance * shieldFactor, 0.05, 0.92);
  let comboFollowupChance = base.comboFollowupChance;
  let smashFinishChance = base.smashFinishChance;
  let edgeguardChance = base.edgeguardChance;
  let itemGreedRange = base.itemGreedRange;

  switch (directive.stance) {
    case 'rushdown':
      aggressionScale = clamp(aggressionScale * 1.35, 0.35, 2.4);
      comboFollowupChance = clamp(base.comboFollowupChance * 1.25, 0.1, 0.99);
      smashFinishChance = clamp(base.smashFinishChance * 1.25, 0.1, 0.99);
      shieldChance = clamp(shieldChance * 0.65, 0.05, 0.92);
      break;
    case 'keepaway':
      shieldChance = clamp(shieldChance * 1.25, 0.05, 0.92);
      break;
    case 'edgeguard':
      edgeguardChance = clamp(0.55 + 0.4 * a, 0.55, 0.95);
      break;
    case 'item_control':
      itemGreedRange = base.itemGreedRange * 1.6;
      break;
    case 'protect_ally':
      shieldChance = clamp(shieldChance * 1.1, 0.05, 0.92);
      break;
    case 'balanced':
    case 'objective_focus':
      break;
  }

  return {
    ...base,
    aggressionScale,
    shieldChance,
    comboFollowupChance,
    smashFinishChance,
    edgeguardChance,
    itemGreedRange,
  };
}

function isTargetableHostile(world: WorldState, bot: PlayerState, other: PlayerState): boolean {
  if (other.lifecycle !== 'ALIVE' || !areHostileCombatants(bot, other)) {
    return false;
  }
  if (bot.team === 'heroes' && other.team === 'neutral') {
    return false;
  }
  return world.players.includes(other);
}

export function resolveFocusSlotTarget(
  world: WorldState,
  bot: PlayerState,
  focusTargetSlot: string,
): PlayerState | null {
  if (focusTargetSlot === 'boss') {
    let bestBoss: PlayerState | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < world.players.length; i++) {
      const other = world.players[i];
      if (
        !other ||
        (other.role !== 'boss' && other.role !== 'miniboss') ||
        !isTargetableHostile(world, bot, other)
      ) {
        continue;
      }
      const d = stageDistance(world, other, bot);
      if (d < bestDist) {
        bestDist = d;
        bestBoss = other;
      }
    }
    return bestBoss;
  }

  if (!/^P[1-6]$/.test(focusTargetSlot)) {
    return null;
  }

  for (let i = 0; i < world.players.length; i++) {
    const other = world.players[i];
    if (
      other &&
      other.agent?.slotLabel === focusTargetSlot &&
      isTargetableHostile(world, bot, other)
    ) {
      return other;
    }
  }

  const slotIndex = Number(focusTargetSlot.slice(1)) - 1;
  const members = world.players.filter(
    (p) => p.team !== 'enemies' && p.team !== 'neutral' && p.enemyKind === undefined,
  );
  const byOrder = members[slotIndex];
  if (byOrder && isTargetableHostile(world, bot, byOrder)) {
    return byOrder;
  }
  return null;
}

function resolveProtectAllyThreat(
  world: WorldState,
  bot: PlayerState,
  guide: PlayerState | null,
): PlayerState | null {
  if (!world.pve || bot.team !== 'heroes') {
    return null;
  }
  let vulnerableAlly: PlayerState | null = null;
  let worstScore = -1;
  for (let i = 0; i < world.players.length; i++) {
    const ally = world.players[i];
    if (!ally || ally.id === bot.id || ally.lifecycle !== 'ALIVE' || !isPveSquadHero(ally)) {
      continue;
    }
    const lowHpRatio = ally.maxHp > 0 ? 1 - ally.hp / ally.maxHp : 0;
    const isInjured = ally.damagePct >= 40 || lowHpRatio >= 0.35;
    if (!isInjured) continue;
    const severity = ally.damagePct + lowHpRatio * 100;
    if (severity > worstScore) {
      worstScore = severity;
      vulnerableAlly = ally;
    }
  }
  if (!vulnerableAlly) {
    return null;
  }

  let closestToAlly: PlayerState | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < world.players.length; i++) {
    const hostile = world.players[i];
    if (!hostile || !isTargetableHostile(world, bot, hostile)) {
      continue;
    }
    if (guide && stageDistance(world, guide, hostile) > 500) continue;
    const d = stageDistance(world, hostile, vulnerableAlly);
    if (d < bestDist) {
      bestDist = d;
      closestToAlly = hostile;
    }
  }
  return closestToAlly;
}

export function resolveDirectiveHostileTarget(
  world: WorldState,
  bot: PlayerState,
  guide: PlayerState | null,
  focusTargetSlot: string | null | undefined,
): { readonly nearest: PlayerState; readonly nearestDist: number } | null {
  const effectiveSlot = focusTargetSlot ?? bot.agent?.directive.focusTargetSlot ?? null;
  if (effectiveSlot) {
    const focused = resolveFocusSlotTarget(world, bot, effectiveSlot);
    if (focused && (!guide || stageDistance(world, guide, focused) <= 500)) {
      return { nearest: focused, nearestDist: stageDistance(world, focused, bot) };
    }
  }
  if (bot.agent?.directive.stance === 'protect_ally') {
    const threat = resolveProtectAllyThreat(world, bot, guide);
    if (threat) {
      return { nearest: threat, nearestDist: stageDistance(world, threat, bot) };
    }
  }
  return null;
}
