import { METEOR_IMPACT_DEBRIS, type ModCommand, type SensoryEvent } from '@monkeys-law/shared';

export function pushMeteorImpactFx(events: SensoryEvent[], x: number, y: number): void {
  for (let i = 0; i < METEOR_IMPACT_DEBRIS.length; i++) {
    const [preset, color, count] = METEOR_IMPACT_DEBRIS[i]!;
    events.push({ k: 'fx', preset, x, y, color, count });
  }
}

export function meteorImpactCommands(x: number, y: number): ModCommand[] {
  return METEOR_IMPACT_DEBRIS.map(([preset, color, count]) => ({
    type: 'spawnParticles',
    x,
    y,
    preset,
    opts: { color, count },
  }));
}
