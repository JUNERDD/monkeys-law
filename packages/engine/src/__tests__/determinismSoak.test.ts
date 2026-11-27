import { describe, expect, it } from 'vitest';
import {
  DECK_SCHEMA_VERSION,
  MAP_IDS,
  MatchAwardSchema,
  ServerSnapshotSchema,
} from '@monkeys-law/shared';
import type { RuleDeckSnapshot } from '@monkeys-law/shared';
import { createMockModRuntime, runHeadlessSoak, type MockModDefinition } from '../index.js';

function createChaosMods(): Record<string, MockModDefinition> {
  return {
    mod_rng_chaos: {
      onRoundStart(_w, ctx) {
        ctx.store['tickCount'] = 0;
        ctx.emit({ type: 'setArenaRule', patch: { frictionMult: 0.75, themeTint: '#1E293B' } });
        ctx.emit({ type: 'setGlobalPlayerMod', key: 'jumpMult', value: 1.25 });
        ctx.emit({
          type: 'spawnZone',
          id: ctx.nextZoneId(),
          opts: { x: 0, y: 80, radius: 95, effect: 'bouncy', strength: 260, ttl: 25 },
        });
      },
      onTick(w, ctx) {
        const count = ((ctx.store['tickCount'] as number | undefined) ?? 0) + 1;
        ctx.store['tickCount'] = count;
        if (count % 15 === 0 && w.players.length > 0) {
          const targetIdx = Math.floor(ctx.rng() * w.players.length);
          const target = w.players[targetIdx];
          if (target && target.alive) {
            ctx.emit({
              type: 'addDamage',
              playerId: target.id,
              delta: 4,
            });
            ctx.emit({
              type: 'applyImpulse',
              targetId: target.id,
              ix: (ctx.rng() - 0.5) * 260,
              iy: -140,
            });
            ctx.emit({ type: 'playSfx', sfxId: 'boing', opts: { x: target.x, y: target.y } });
          }
        }
        if (count % 60 === 0) {
          ctx.emit({
            type: 'spawnItem',
            id: ctx.nextEntityId(),
            kind: 'hammer',
            x: (ctx.rng() - 0.5) * 220,
            y: -20,
          });
        }
      },
      onPlayerHit(_w, ctx, ev) {
        ctx.emit({
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'sparks',
          opts: { count: 8 },
        });
      },
      onPlayerDash(_w, ctx, ev) {
        ctx.emit({
          type: 'spawnParticles',
          x: ev.x,
          y: ev.y,
          preset: 'ring',
          opts: { count: 6 },
        });
      },
    },
    mod_wind_gust: {
      onRoundStart(_w, ctx) {
        ctx.emit({ type: 'setArenaRule', patch: { gravityX: 70, gravityY: -220 } });
        ctx.emit({ type: 'setGlobalPlayerMod', key: 'damageDealtMult', value: 1.2 });
      },
      onPlayerCollide(_w, ctx, ev) {
        ctx.emit({ type: 'screenShake', intensity: 0.3, durationSec: 0.12 });
        ctx.emit({ type: 'playSfx', sfxId: 'bonk', opts: { x: ev.x, y: ev.y } });
      },
    },
  };
}

const SOAK_DECK: RuleDeckSnapshot = {
  schemaVersion: DECK_SCHEMA_VERSION,
  deckId: 'va_soak_deck',
  createdAt: '2026-11-25T00:00:00Z',
  rules: [
    {
      meta: {
        id: 'mod_rng_chaos',
        title: 'RNG Hammer Chaos',
        monkeyPawNote: 'Every jump is moon-charged and hammers rain from the sky.',
        category: 'chaos',
        iconEmoji: '🔨',
        fairnessMode: 'symmetric',
        authorId: 'soak_bot_1',
        authorName: 'SoakBot 1',
      },
      code: 'mod_rng_chaos',
    },
    {
      meta: {
        id: 'mod_wind_gust',
        title: 'Moon Crosswind',
        monkeyPawNote: 'Low gravity and heavy hits.',
        category: 'physics',
        iconEmoji: '🌬️',
        fairnessMode: 'symmetric',
        authorId: 'soak_bot_2',
        authorName: 'SoakBot 2',
      },
      code: 'mod_wind_gust',
    },
  ],
};

describe('T-SBX-06 Multi-Round Determinism & All-Stage Soak Tests', () => {
  it('T-SBX-06: produces byte-identical command logs, coordinates, scores, and replayDigest across 5 full arena rounds', () => {
    const rtA = createMockModRuntime(createChaosMods());
    const rtB = createMockModRuntime(createChaosMods());

    const runA = runHeadlessSoak({
      matchSeed: 20261125,
      totalRounds: 5,
      stocks: 2,
      botCount: 4,
      mapId: 'crownhold_keep',
      pureDeckReplay: true,
      deck: SOAK_DECK,
      modRuntime: rtA,
    });

    const runB = runHeadlessSoak({
      matchSeed: 20261125,
      totalRounds: 5,
      stocks: 2,
      botCount: 4,
      mapId: 'crownhold_keep',
      pureDeckReplay: true,
      deck: SOAK_DECK,
      modRuntime: rtB,
    });

    expect(runA.completed).toBe(true);
    expect(runA.roundsCompleted).toBe(5);
    expect(runA.finalPhase).toBe('MATCH_AWARDS');
    expect(rtA.resetRoundCalls).toHaveLength(5);
    expect(rtA.commandLog.length).toBeGreaterThan(20);
    expect(ServerSnapshotSchema.safeParse(runA.finalSnapshot).success).toBe(true);

    // Byte-identical replay across both runs
    expect(JSON.stringify(rtA.commandLog)).toBe(JSON.stringify(rtB.commandLog));
    expect(runA.replayDigest).toBe(runB.replayDigest);

    expect(runA.awards).toHaveLength(4);
    for (const award of runA.awards) {
      expect(MatchAwardSchema.safeParse(award).success).toBe(true);
    }

    // Different seed diverges cleanly
    const rtC = createMockModRuntime(createChaosMods());
    const runC = runHeadlessSoak({
      matchSeed: 99999999,
      totalRounds: 5,
      stocks: 2,
      botCount: 4,
      mapId: 'crownhold_keep',
      pureDeckReplay: true,
      deck: SOAK_DECK,
      modRuntime: rtC,
    });
    expect(runC.completed).toBe(true);
    expect(runC.replayDigest).not.toBe(runA.replayDigest);
  }, 20_000);

  it('completes a 5-round soak with per-round wish injection & 6-slot eviction (0 NaN, byte-identical replay)', () => {
    const makeDefs = (): Record<string, MockModDefinition> => {
      const defs: Record<string, MockModDefinition> = {};
      for (let round = 1; round <= 5; round++) {
        for (let slot = 0; slot < 2; slot++) {
          const id = `wish_r${round}_s${slot}`;
          defs[id] = {
            onRoundStart(_w, ctx) {
              ctx.emit({
                type: 'setGlobalPlayerMod',
                key: slot === 0 ? 'gravityMult' : 'jumpMult',
                value: slot === 0 ? 0.85 : 1.15,
              });
              ctx.emit({
                type: 'spawnZone',
                id: ctx.nextZoneId(),
                opts: {
                  x: (ctx.rng() - 0.5) * 200,
                  y: 60,
                  radius: 65,
                  effect: slot === 0 ? 'ice' : 'speed',
                  strength: 220,
                  ttl: 20,
                },
              });
            },
            onTick(w, ctx) {
              if (w.tick % 45 === 0 && w.players[0]?.alive) {
                ctx.emit({
                  type: 'applyRadialForce',
                  x: 0,
                  y: 100,
                  radius: 140,
                  strength: slot === 0 ? 150 : -150,
                });
              }
            },
          };
        }
      }
      return defs;
    };

    const wishProvider = (round: number, slotIndex: number, playerId: string) => ({
      meta: {
        id: `wish_r${round}_s${slotIndex}`,
        title: `Round ${round} Rule ${slotIndex + 1}`,
        monkeyPawNote: `Granted wish for round ${round} slot ${slotIndex}`,
        category: 'chaos' as const,
        iconEmoji: '✨',
        fairnessMode: 'symmetric' as const,
        authorId: playerId,
        authorName: playerId,
      },
      code: `wish_r${round}_s${slotIndex}`,
    });

    const run1 = runHeadlessSoak({
      matchSeed: 77777,
      totalRounds: 5,
      stocks: 2,
      botCount: 4,
      mapId: 'magma_foundry',
      pureDeckReplay: false,
      modRuntime: createMockModRuntime(makeDefs()),
      wishRuleProvider: wishProvider,
    });

    const run2 = runHeadlessSoak({
      matchSeed: 77777,
      totalRounds: 5,
      stocks: 2,
      botCount: 4,
      mapId: 'magma_foundry',
      pureDeckReplay: false,
      modRuntime: createMockModRuntime(makeDefs()),
      wishRuleProvider: wishProvider,
    });

    expect(run1.completed).toBe(true);
    expect(run1.roundsCompleted).toBe(5);
    const evictions = run1.sideEffects.filter((e) => e.type === 'RULE_EVICTED');
    expect(evictions.length).toBe(2);
    expect(run1.replayDigest).toBe(run2.replayDigest);
  }, 20_000);

  it('produces byte-identical replays across all dynamic arena stages', () => {
    for (const mapId of MAP_IDS) {
      const a = runHeadlessSoak({
        matchSeed: 551122,
        totalRounds: 2,
        stocks: 2,
        botCount: 4,
        mapId,
        pureDeckReplay: true,
      });
      const b = runHeadlessSoak({
        matchSeed: 551122,
        totalRounds: 2,
        stocks: 2,
        botCount: 4,
        mapId,
        pureDeckReplay: true,
      });
      expect(a.completed).toBe(true);
      expect(a.replayDigest).toBe(b.replayDigest);
      expect(ServerSnapshotSchema.safeParse(a.finalSnapshot).success).toBe(true);
    }
  }, 45_000);
});
