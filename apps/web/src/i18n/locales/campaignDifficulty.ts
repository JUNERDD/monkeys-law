import { getDifficultyPreset, type DifficultyLevel } from '@monkeys-law/shared';
import type { Locale } from '../types.js';

export function campaignDifficultyStats(level: DifficultyLevel, locale: Locale): string {
  const { enemyHpMult, bossHpMult, enemyDamageMult, autoReviveSec } =
    getDifficultyPreset(level).pve;
  const minion = Math.round(enemyHpMult * 100);
  const boss = Math.round(bossHpMult * 100);
  const damage = Math.round(enemyDamageMult * 100);
  if (locale === 'zh-CN') {
    const revive =
      autoReviveSec === null
        ? '倒地后靠队友救援或清波复活。'
        : `有队友存活时，倒地 ${autoReviveSec} 秒后自动复活。`;
    return `按关卡基础值计算，小兵生命 ${minion}%、首领生命 ${boss}%、敌方伤害 ${damage}%。${revive}`;
  }
  const revive =
    autoReviveSec === null
      ? 'Revive by ally rescue or wave clear.'
      : `Revive after ${autoReviveSec}s with a surviving ally.`;
  return `Minions have ${minion}% of base health, bosses ${boss}%, and enemy attacks deal ${damage}% of base damage. ${revive}`;
}
