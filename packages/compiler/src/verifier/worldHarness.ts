import {
  CircuitBreaker,
  ResourceQuotaTracker,
  createPlayerState,
  createWorld,
  resetCombatantsOnStage,
  stepSimulation,
  type StepOptions,
  type WorldState,
} from '@monkeys-law/engine';
import { createQuickJsModRuntime } from '@monkeys-law/sandbox';
import {
  DEFAULT_MAP_ID,
  DEFAULT_ROUND_STOCKS,
  getDefaultFighterForSlot,
} from '@monkeys-law/shared';
import { createPveDryRunWorld, type PveDryRunWorldOptions } from './pveWorldFactory.js';

export interface DryRunWorldOptions extends PveDryRunWorldOptions {
  readonly mode?: 'pvp' | 'pve';
}

export const DEFAULT_DRY_RUN_MOD_ID = 'dry_run_mod';
export const DEFAULT_DRY_RUN_WISHER_ID = 'p_wisher';
export const DEFAULT_DRY_RUN_SEED = 20261125;

/**
 * Comprehensive warmup mod exercising all 8 arena hooks and representative ModApi
 * primitives through the real 24-platform + 14-prop mega-stage engine + QuickJS
 * runtime so cold WASM/V8 JIT compilation never causes false-positive CPU/stall spikes.
 */
const WARMUP_MOD_CODE = [
  'exports.onRoundStart = function (world, api, store) {',
  '  store.ready = true;',
  "  api.setArenaRule({ gravityY: -200, themeTint: '#1E293B' });",
  "  api.setGlobalPlayerMod('jumpMult', 1.15);",
  "  api.spawnItem('hammer', 0, 40);",
  "  api.spawnZone({ x: 0, y: 210, radius: 140, effect: 'bouncy', strength: 200, ttl: 10 });",
  "  store.ent = api.spawnEntity({ kind: 'warmup_orb', x: 0, y: -220, vx: 60, vy: 220, radius: 18, solid: true, ttl: 10 });",
  "  api.playSfx('pop');",
  '};',
  'exports.onTick = function (world, api, store) {',
  '  store.t = world.tick;',
  '  if (store.ent && world.tick % 2 === 0) { api.updateEntity(store.ent, { vx: 50, vy: 220 }); }',
  '};',
  'exports.onPlayerDash = function (ev, world, api) {',
  "  api.spawnParticles(ev.x, ev.y, 'ring', { count: 4 });",
  '};',
  'exports.onPlayerAbility = function (ev, world, api) {',
  "  api.playSfx('boing', { x: ev.x, y: ev.y });",
  '};',
  'exports.onPlayerCollide = function (ev, world, api) {',
  "  api.spawnParticles(ev.x, ev.y, 'stars', { count: 4 });",
  '};',
  'exports.onPlayerHit = function (ev, world, api) {',
  '  api.addDamage(ev.targetId, 4);',
  '  api.applyImpulse(ev.targetId, 40, -40);',
  '};',
  'exports.onEntityHit = function (ev, world, api) {',
  "  api.playSfx('bonk', { x: ev.x, y: ev.y });",
  '};',
  'exports.onPlayerOut = function (ev, world, api) {',
  "  api.spawnParticles(ev.x, ev.y, 'confetti', { count: 4 });",
  '};',
].join('\n');

let quickJsWarmupPromise: Promise<void> | null = null;

export function createArenaDryRunWorld(
  wisherId: string,
  matchSeed: number,
  playerCount = 4,
  options?: DryRunWorldOptions,
): WorldState {
  if (options?.mode === 'pve') {
    return createPveDryRunWorld(wisherId, matchSeed, options);
  }

  const clampedCount = Math.min(6, Math.max(2, Math.trunc(playerCount)));
  const world = createWorld({
    matchId: 'dry_run_match',
    matchSeed,
    mapId: DEFAULT_MAP_ID,
    phase: 'ROUND_ACTIVE',
    round: 1,
    totalRounds: 5,
    phaseTimeLeftSec: 55,
    wisherId,
  });

  world.players.push(
    createPlayerState({
      id: wisherId,
      name: 'Wisher',
      fighterId: getDefaultFighterForSlot(0),
      stocks: DEFAULT_ROUND_STOCKS,
      isBot: true,
      isHost: true,
      joinedOrder: 0,
    }),
  );
  for (let i = 1; i < clampedCount; i++) {
    world.players.push(
      createPlayerState({
        id: `p_bot_${i}`,
        name: `Bot ${i}`,
        fighterId: getDefaultFighterForSlot(i),
        stocks: DEFAULT_ROUND_STOCKS,
        isBot: true,
        joinedOrder: i,
      }),
    );
  }
  resetCombatantsOnStage(world);
  return world;
}

/**
 * Performs a one-time per-process/per-worker warmup of both the shared QuickJS WASM
 * runtime AND the engine `stepSimulation` / `commandApplier` / `snapshot` hot paths so
 * cold V8/WASM compilation latency never triggers false-positive `>= 2.0 ms` CPU or
 * `EXTREME_STALL` failures on the very first candidate Mod.
 */
export function ensureQuickJsWarmedUp(): Promise<void> {
  if (quickJsWarmupPromise === null) {
    quickJsWarmupPromise = (async () => {
      const runtime = await createQuickJsModRuntime({
        initCpuHardMs: 50,
        hookCpuHardMs: 50,
      });
      try {
        const loadRes = runtime.loadMod('__warmup__', WARMUP_MOD_CODE);
        if (loadRes.ok) {
          runtime.resetRound(1, 1, '__warmup__');
          const world = createArenaDryRunWorld(DEFAULT_DRY_RUN_WISHER_ID, 1);
          world.activeModSlots.push({
            modId: '__warmup__',
            slotIndex: 0,
            activatedAtRound: 1,
            activatedOrder: 1,
            status: 'ACTIVE',
            title: 'Warmup',
            authorId: DEFAULT_DRY_RUN_WISHER_ID,
          });
          const quotaTracker = new ResourceQuotaTracker(0);
          quotaTracker.resetRoundCounters(0);
          const circuitBreaker = new CircuitBreaker();

          stepSimulation(world, {
            modRuntime: runtime,
            quotaTracker,
            circuitBreaker,
            roomCpuBudgetMs: 100,
            runRoundStart: true,
            skipOnTickOnRoundStart: true,
          });

          const p0 = world.players[0]!;
          const p1 = world.players[1]!;
          const p3 = world.players[3]!;
          for (let tick = 1; tick <= 6; tick++) {
            const injectedHookEvents: StepOptions['injectedHookEvents'] =
              tick === 1
                ? {
                    dashEvents: [{ playerId: p0.id, x: p0.x, y: p0.y, dirX: 1, dirY: 0 }],
                    abilityEvents: [
                      {
                        playerId: p0.id,
                        x: p0.x,
                        y: p0.y,
                        aimX: 1,
                        aimY: 0,
                        hitPlayerIds: [p1.id],
                      },
                    ],
                  }
                : tick === 2
                  ? {
                      collideEvents: [
                        {
                          playerAId: p0.id,
                          playerBId: p1.id,
                          x: 0,
                          y: 80,
                          relSpeed: 300,
                          wasDash: false,
                        },
                      ],
                      playerHitEvents: [
                        {
                          attackerId: p0.id,
                          targetId: p1.id,
                          damageDealt: 10,
                          damagePct: 10,
                          knockback: 260,
                          x: p1.x,
                          y: p1.y,
                          attackKind: 'side_smash',
                        },
                      ],
                    }
                  : tick === 3
                    ? {
                        entityHitEvents: [
                          {
                            entityId: '__warmup__:e:1',
                            entityKind: 'warmup_orb',
                            ownerModId: '__warmup__',
                            targetType: 'player',
                            targetId: p1.id,
                            x: p1.x,
                            y: p1.y,
                            relSpeed: 180,
                          },
                        ],
                        outEvents: [
                          {
                            playerId: p3.id,
                            killerId: p0.id,
                            x: world.arena.blastZone.right + 16,
                            y: 0,
                            aliveCount: 3,
                          },
                        ],
                      }
                    : undefined;

            stepSimulation(world, {
              modRuntime: runtime,
              quotaTracker,
              circuitBreaker,
              roomCpuBudgetMs: 100,
              runRoundStart: false,
              injectedHookEvents,
            });
          }
        }
      } finally {
        runtime.disposeAll();
      }
    })().catch((err: unknown) => {
      quickJsWarmupPromise = null;
      throw err;
    });
  }
  return quickJsWarmupPromise;
}
