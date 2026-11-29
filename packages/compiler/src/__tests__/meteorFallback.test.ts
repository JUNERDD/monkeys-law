import { createQuickJsModRuntime } from '@monkeys-law/sandbox';
import { METEOR_IMPACT_DEBRIS, type EntityHitEvent } from '@monkeys-law/shared';
import { expect, it } from 'vitest';
import { BOSS_FALLBACK_MUTATORS } from '../bossFallbackDeck.js';

it('executes the network molten meteor card at its actual hit without changing combat commands', async () => {
  const card = BOSS_FALLBACK_MUTATORS.find(
    (candidate) => candidate.id === 'boss_mut_molten_surge',
  )!;
  const runtime = await createQuickJsModRuntime({ hookCpuHardMs: 20 });
  try {
    expect(runtime.loadMod(card.id, card.code).ok).toBe(true);
    runtime.resetRound(1, 56321, card.id);
    const hit: EntityHitEvent = {
      ownerModId: card.id,
      entityId: 'meteor-1',
      entityKind: 'boss_meteor',
      targetType: 'player',
      targetId: 'hero',
      x: 21,
      y: -92,
      relSpeed: 690,
    };
    const result = runtime.dispatchHook(card.id, 'onEntityHit', '{}', hit);
    expect(result.commands).toEqual([
      { type: 'addDamage', playerId: 'hero', delta: 11 },
      { type: 'applyImpulse', targetId: 'hero', ix: 0, iy: -240 },
      ...METEOR_IMPACT_DEBRIS.map(([preset, color, count]) => ({
        type: 'spawnParticles',
        x: 21,
        y: -92,
        preset,
        opts: { color, count },
      })),
      { type: 'playSfx', sfxId: 'boom', opts: { x: 21, y: -92 } },
      { type: 'destroyEntity', entityId: 'meteor-1' },
    ]);
  } finally {
    runtime.disposeAll();
  }
});
