import { z } from 'zod';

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
  /** Extra minions per authored group; every group keeps at least one. */
  readonly waveSizeBonus: number;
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
      'Relaxed rivals, softer enemies, one extra ring-out stock, and a 12s revive while a teammate is alive.',
    descriptionZh:
      '电脑对手反应较慢，敌人生命与伤害较低，英雄多一次出界机会。有队友存活时，倒地 12 秒后自动复活。',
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
      enemyHpMult: 0.7,
      bossHpMult: 0.75,
      enemyDamageMult: 0.7,
      enemyKnockbackMult: 0.8,
      enemyCooldownMult: 1.35,
      waveSizeBonus: -1,
      hazardFrequencyMult: 0.75,
      heroStockDelta: 1,
      reviveDamagePct: 0,
      reviveHoldSec: 1.5,
      autoReviveSec: 12,
      globalBossMutatorOnEnrage: true,
    },
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    nameZh: '标准',
    badgeColor: '#3B82F6',
    description:
      'Balanced rivals and standard campaign encounters, with a 22s revive while a teammate is alive.',
    descriptionZh: '电脑对手攻防均衡，战役使用标准配置。有队友存活时，倒地 22 秒后自动复活。',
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
      enemyHpMult: 1.0,
      bossHpMult: 1.0,
      enemyDamageMult: 1.0,
      enemyKnockbackMult: 1.0,
      enemyCooldownMult: 1.0,
      waveSizeBonus: 0,
      hazardFrequencyMult: 1.0,
      heroStockDelta: 0,
      reviveDamagePct: 20,
      reviveHoldSec: 2.0,
      autoReviveSec: 22,
      globalBossMutatorOnEnrage: true,
    },
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    nameZh: '困难',
    badgeColor: '#F59E0B',
    description:
      'Fast counters, larger enemy groups, quicker hazards, and a 35s revive while a teammate is alive.',
    descriptionZh:
      '电脑对手反击更快，敌方编队人数增加，场地灾害更频繁。有队友存活时，倒地 35 秒后自动复活。',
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
      enemyHpMult: 1.35,
      bossHpMult: 1.4,
      enemyDamageMult: 1.3,
      enemyKnockbackMult: 1.18,
      enemyCooldownMult: 0.8,
      waveSizeBonus: 1,
      hazardFrequencyMult: 1.2,
      heroStockDelta: 0,
      reviveDamagePct: 40,
      reviveHoldSec: 2.8,
      autoReviveSec: 35,
      globalBossMutatorOnEnrage: true,
    },
  },
  nightmare: {
    id: 'nightmare',
    name: 'Nightmare',
    nameZh: '噩梦',
    badgeColor: '#EF4444',
    description:
      'Frame-accurate 30Hz bots, lethal raid bosses, -1 stock, global Boss Mutators, and zero auto-revive.',
    descriptionZh:
      '30Hz 帧级反应电脑、致命团队首领、英雄命数 -1、全程首领变异且关闭自动复活，仅靠队友救援或清波复苏。',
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
      enemyHpMult: 1.8,
      bossHpMult: 1.9,
      enemyDamageMult: 1.65,
      enemyKnockbackMult: 1.35,
      enemyCooldownMult: 0.62,
      waveSizeBonus: 2,
      hazardFrequencyMult: 1.4,
      heroStockDelta: -1,
      reviveDamagePct: 60,
      reviveHoldSec: 3.5,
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
