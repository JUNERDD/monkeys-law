import { z } from 'zod';
import type { CombatantRole } from './campaign/types.js';

// ---------------------------------------------------------------------------
// Selectable Difficulty Tiers (PvP Bots + Online Co-op PvE Campaign)
// ---------------------------------------------------------------------------

export const DIFFICULTY_LEVELS = ['casual', 'normal', 'hard', 'nightmare'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];
export const DifficultyLevelSchema = z.enum(DIFFICULTY_LEVELS);
export const DEFAULT_DIFFICULTY: DifficultyLevel = 'normal';

export interface DifficultyBotTuning {
  /** Bot AI re-evaluates tactical choices every N ticks (1 = 30Hz frame-accurate). */
  readonly decisionIntervalTicks: number;
  /** Minimum ticks between offensive commitments outside a confirmed combo. */
  readonly attackIntervalTicks: number;
  /** Probability [0..1] of raising shield/parry against imminent threat. */
  readonly shieldChance: number;
  /** Probability [0..1] of firing counter/bulwark/decoy Skill 3 against close melee. */
  readonly counterChance: number;
  /** Probability [0..1] of executing hit-cancel combo follow-ups. */
  readonly comboFollowupChance: number;
  /** Probability [0..1] of reliably using air-jump / Up-Special / Air-Dodge recovery. */
  readonly recoveryReliability: number;
  /** Distance (px) within which bots actively pursue stage items. */
  readonly itemGreedRange: number;
  /** Probability [0..1] of pursuing off-stage edgeguards / meteor spikes. */
  readonly edgeguardChance: number;
  /** Directional Influence quality [0..1] when launched (0 = none, 1 = optimal survival DI). */
  readonly diQuality: number;
  /** Probability [0..1] of committing to charged Smash finishers at kill %. */
  readonly smashFinishChance: number;
  /** Overall melee/special aggression scale factor. */
  readonly aggressionScale: number;
}

export interface DifficultyPveTuning {
  readonly enemyHpMult: number;
  readonly bossHpMult: number;
  readonly enemyDamageMult: number;
  readonly enemyKnockbackMult: number;
  /** Multiplier applied to enemy attack/special cooldowns (< 1 = faster). */
  readonly enemyCooldownMult: number;
  /** Minimum ticks between enemies starting attacks against the same hero. */
  readonly enemyGroupAttackGapTicks: number;
  /** Time between a boss locking its aim and releasing a choreographed pattern. */
  readonly bossWindupTicks: number;
  /** Scale each authored minion group, preserving at least one of every archetype. */
  readonly minionGroupSizeMult: number;
  /** Arena hazard frequency multiplier (> 1 = more frequent). */
  readonly hazardFrequencyMult: number;
  /** Bonus/penalty stocks added to config.stocks for heroes in PvE. */
  readonly heroStockDelta: number;
  /** Starting damage % when a hero revives mid-chapter. */
  readonly reviveDamagePct: number;
  /** Seconds a teammate must stand in Revive Ring to rescue a downed hero. */
  readonly reviveHoldSec: number;
  /** Seconds to revive while a teammate remains alive; null requires rescue or wave clear. */
  readonly autoReviveSec: number | null;
  /** Whether Boss Chaos Mutators activate automatically on Boss Enrage across all chapters. */
  readonly globalBossMutatorOnEnrage: boolean;
}

export interface DifficultyPreset {
  readonly id: DifficultyLevel;
  readonly name: string;
  readonly nameZh: string;
  readonly badgeColor: string;
  readonly description: string;
  readonly descriptionZh: string;
  readonly pvpHazardFrequencyMult: number;
  readonly bot: DifficultyBotTuning;
  readonly pve: DifficultyPveTuning;
}

export const DIFFICULTY_PRESETS: Readonly<Record<DifficultyLevel, DifficultyPreset>> = {
  casual: {
    id: 'casual',
    name: 'Casual',
    nameZh: '休闲',
    badgeColor: '#10B981',
    description:
      'Relaxed rivals and small campaign groups that take turns attacking. Gain a ring-out stock and revive after 10s with a surviving ally.',
    descriptionZh:
      '电脑对手反应较慢，战役小队轮流出招。英雄多一次出界机会，有队友存活时倒地 10 秒自动复活。',
    pvpHazardFrequencyMult: 0.875,
    bot: {
      decisionIntervalTicks: 6,
      attackIntervalTicks: 48,
      shieldChance: 0.1,
      counterChance: 0.15,
      comboFollowupChance: 0.25,
      recoveryReliability: 0.65,
      itemGreedRange: 240,
      edgeguardChance: 0.15,
      diQuality: 0.15,
      smashFinishChance: 0.3,
      aggressionScale: 0.72,
    },
    pve: {
      enemyHpMult: 0.56,
      bossHpMult: 0.6,
      enemyDamageMult: 0.54,
      enemyKnockbackMult: 0.68,
      enemyCooldownMult: 1.55,
      enemyGroupAttackGapTicks: 30,
      bossWindupTicks: 27,
      minionGroupSizeMult: 0.45,
      hazardFrequencyMult: 0.65,
      heroStockDelta: 1,
      reviveDamagePct: 0,
      reviveHoldSec: 1.25,
      autoReviveSec: 10,
      globalBossMutatorOnEnrage: true,
    },
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    nameZh: '标准',
    badgeColor: '#3B82F6',
    description:
      'Balanced rivals. Campaign enemies leave room to counter, and bosses signal heavy attacks. Revive after 18s with a surviving ally.',
    descriptionZh:
      '电脑对手攻防均衡。战役敌人出招留有反击空档，首领重招前会示警。有队友存活时倒地 18 秒自动复活。',
    pvpHazardFrequencyMult: 1,
    bot: {
      decisionIntervalTicks: 3,
      attackIntervalTicks: 24,
      shieldChance: 0.28,
      counterChance: 0.45,
      comboFollowupChance: 0.65,
      recoveryReliability: 0.9,
      itemGreedRange: 360,
      edgeguardChance: 0.45,
      diQuality: 0.5,
      smashFinishChance: 0.62,
      aggressionScale: 1.0,
    },
    pve: {
      enemyHpMult: 0.83,
      bossHpMult: 0.82,
      enemyDamageMult: 0.78,
      enemyKnockbackMult: 0.88,
      enemyCooldownMult: 1.22,
      enemyGroupAttackGapTicks: 15,
      bossWindupTicks: 21,
      minionGroupSizeMult: 0.75,
      hazardFrequencyMult: 0.85,
      heroStockDelta: 0,
      reviveDamagePct: 12,
      reviveHoldSec: 1.75,
      autoReviveSec: 18,
      globalBossMutatorOnEnrage: true,
    },
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    nameZh: '困难',
    badgeColor: '#F59E0B',
    description:
      'Quick rivals and full campaign formations. Boss openings are shorter. Revive after 28s with a surviving ally.',
    descriptionZh:
      '电脑对手反击迅速，战役敌人按完整编队出战，首领留给玩家的反应时间较短。有队友存活时倒地 28 秒自动复活。',
    pvpHazardFrequencyMult: 1.1,
    bot: {
      decisionIntervalTicks: 2,
      attackIntervalTicks: 10,
      shieldChance: 0.5,
      counterChance: 0.68,
      comboFollowupChance: 0.85,
      recoveryReliability: 0.97,
      itemGreedRange: 480,
      edgeguardChance: 0.72,
      diQuality: 0.8,
      smashFinishChance: 0.78,
      aggressionScale: 1.22,
    },
    pve: {
      enemyHpMult: 1.12,
      bossHpMult: 1.12,
      enemyDamageMult: 1.06,
      enemyKnockbackMult: 1.02,
      enemyCooldownMult: 1,
      enemyGroupAttackGapTicks: 9,
      bossWindupTicks: 15,
      minionGroupSizeMult: 1,
      hazardFrequencyMult: 1.05,
      heroStockDelta: 0,
      reviveDamagePct: 30,
      reviveHoldSec: 2.4,
      autoReviveSec: 28,
      globalBossMutatorOnEnrage: true,
    },
  },
  nightmare: {
    id: 'nightmare',
    name: 'Nightmare',
    nameZh: '噩梦',
    badgeColor: '#EF4444',
    description:
      'Frame-accurate rivals and reinforced campaign groups. Boss warnings are brief. Lose one ring-out stock and rely on rescue or wave clears to revive.',
    descriptionZh:
      '电脑对手逐帧反应，战役编队获得增援，首领示警短促。英雄少一次出界机会，倒地后靠队友救援或清波复活。',
    pvpHazardFrequencyMult: 1.2,
    bot: {
      decisionIntervalTicks: 1,
      attackIntervalTicks: 4,
      shieldChance: 0.72,
      counterChance: 0.85,
      comboFollowupChance: 0.98,
      recoveryReliability: 1.0,
      itemGreedRange: 620,
      edgeguardChance: 0.92,
      diQuality: 1.0,
      smashFinishChance: 0.92,
      aggressionScale: 1.45,
    },
    pve: {
      enemyHpMult: 1.43,
      bossHpMult: 1.45,
      enemyDamageMult: 1.32,
      enemyKnockbackMult: 1.17,
      enemyCooldownMult: 0.84,
      enemyGroupAttackGapTicks: 4,
      bossWindupTicks: 10,
      minionGroupSizeMult: 1.2,
      hazardFrequencyMult: 1.22,
      heroStockDelta: -1,
      reviveDamagePct: 45,
      reviveHoldSec: 3,
      autoReviveSec: null,
      globalBossMutatorOnEnrage: true,
    },
  },
} as const;

export const DIFFICULTY_CATALOG: readonly DifficultyPreset[] = DIFFICULTY_LEVELS.map(
  (id) => DIFFICULTY_PRESETS[id],
);

const DIFFICULTY_LEVEL_SET: ReadonlySet<string> = new Set<string>(DIFFICULTY_LEVELS);

export function isDifficultyLevel(value: unknown): value is DifficultyLevel {
  return typeof value === 'string' && DIFFICULTY_LEVEL_SET.has(value);
}

export function normalizeDifficultyLevel(input: unknown): DifficultyLevel {
  return isDifficultyLevel(input) ? input : DEFAULT_DIFFICULTY;
}

export function getDifficultyPreset(level?: DifficultyLevel): DifficultyPreset {
  return DIFFICULTY_PRESETS[level ?? DEFAULT_DIFFICULTY];
}

export function getPveSpawnCount(
  group: { readonly role: CombatantRole; readonly count: number },
  difficulty: DifficultyLevel,
): number {
  if (group.role !== 'minion') return group.count;
  return Math.max(
    1,
    Math.round(group.count * getDifficultyPreset(difficulty).pve.minionGroupSizeMult),
  );
}

/**
 * Deterministic co-op boss HP scaling across difficulty and active hero count:
 * `round(baseHp * difficulty.pve.bossHpMult * (1 + (heroCount - 1) * 0.42))`
 */
export function computeScaledBossMaxHp(
  baseHp: number,
  difficulty: DifficultyLevel,
  heroCount: number,
): number {
  const preset = getDifficultyPreset(difficulty);
  const clampedHeroes = Math.max(1, Math.min(6, Math.trunc(heroCount)));
  return Math.max(1, Math.round(baseHp * preset.pve.bossHpMult * (1 + (clampedHeroes - 1) * 0.42)));
}

/**
 * Deterministic co-op minion/elite HP scaling across difficulty and active hero count:
 * `round(baseHp * difficulty.pve.enemyHpMult * (1 + (heroCount - 1) * 0.18))`
 */
export function computeScaledEnemyMaxHp(
  baseHp: number,
  difficulty: DifficultyLevel,
  heroCount: number,
): number {
  const preset = getDifficultyPreset(difficulty);
  const clampedHeroes = Math.max(1, Math.min(6, Math.trunc(heroCount)));
  return Math.max(
    1,
    Math.round(baseHp * preset.pve.enemyHpMult * (1 + (clampedHeroes - 1) * 0.18)),
  );
}
