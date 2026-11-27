import { describe, expect, it } from 'vitest';
import {
  CircuitBreaker,
  ResourceQuotaTracker,
  createMockModRuntime,
  createPlayerState,
  createWorld,
  stepSimulation,
} from '../index.js';

function makeModWorld(modId: string) {
  const world = createWorld({
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 30,
    mapId: 'crownhold_keep',
  });
  const p1 = createPlayerState({ id: 'p1', name: 'P1', x: -300, y: 214 });
  const p2 = createPlayerState({ id: 'p2', name: 'P2', x: 300, y: 214 });
  p1.grounded = true;
  p1.standingPlatformId = 'keep_court_left';
  p2.grounded = true;
  p2.standingPlatformId = 'keep_court_right';
  world.players.push(p1, p2);
  world.activeModSlots = [
    {
      modId,
      slotIndex: 0,
      activatedAtRound: 1,
      activatedOrder: 1,
      status: 'ACTIVE',
      title: 'Chaos Rule',
    },
  ];
  return {
    world,
    quotaTracker: new ResourceQuotaTracker(0),
    circuitBreaker: new CircuitBreaker(),
  };
}

describe('CircuitBreaker Single Source of Truth (T-CB-01 .. T-CB-03 & Room CPU Budget)', () => {
  it('T-CB-01: trips on 3 consecutive runtime errors, calls unloadMod, atomically clears entities/items/zones/playerMods/arenaRules & restores gravity', () => {
    const modId = 'mod_crash';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);
    const baseGravY = world.arena.baseGravityY;

    const runtime = createMockModRuntime({
      [modId]: {
        onRoundStart(_w, ctx) {
          ctx.emit({ type: 'setArenaRule', patch: { gravityX: 400, gravityY: -500 } });
          ctx.emit({ type: 'setPlayerMod', playerId: 'p1', key: 'scale', value: 2.0 });
          ctx.emit({ type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: 1.8 });
          ctx.emit({
            type: 'spawnEntity',
            id: ctx.nextEntityId(),
            opts: { kind: 'anvil', x: 0, y: 0 },
          });
          ctx.emit({
            type: 'spawnItem',
            id: `${modId}:item:1`,
            kind: 'hammer',
            x: 20,
            y: 0,
          });
          ctx.emit({
            type: 'spawnZone',
            id: ctx.nextZoneId(),
            opts: { x: 0, y: 0, radius: 60, effect: 'ice' },
          });
        },
        onTick() {
          throw new Error('boom on tick');
        },
      },
    });
    runtime.loadMod(modId, modId);
    runtime.resetRound(1, world.matchSeed);

    const r1 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(r1.breakerTrips).toHaveLength(0);
    expect(world.arena.gravityX).toBe(400);
    expect(world.arena.gravityY).toBe(baseGravY - 500);
    expect(world.entities.filter((e) => e.ownerModId === modId)).toHaveLength(2);
    expect(world.zones).toHaveLength(1);
    expect(world.players[0]?.mods.scale).toBeCloseTo(2.0, 5);
    expect(world.players[0]?.mods.jumpMult).toBeCloseTo(1.8, 5);
    expect(circuitBreaker.getState(modId)).toBe('DEGRADED');

    const r2 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(r2.breakerTrips).toHaveLength(0);
    expect(circuitBreaker.getState(modId)).toBe('DEGRADED');

    const r3 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(r3.breakerTrips).toHaveLength(1);
    expect(r3.breakerTrips[0]?.reason).toBe('CONSECUTIVE_ERRORS');
    expect(runtime.unloadedModIds).toContain(modId);
    expect(world.entities.filter((e) => e.ownerModId === modId)).toHaveLength(0);
    expect(world.zones).toHaveLength(0);
    expect(world.arena.gravityX).toBe(0);
    expect(world.arena.gravityY).toBe(baseGravY);
    expect(world.players[0]?.mods.scale).toBe(1);
    expect(world.players[0]?.mods.jumpMult).toBe(1);
    expect(world.activeModSlots[0]?.status).toBe('DISABLED_BY_BREAKER');
    expect(r3.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'zap')).toBe(true);
    expect(
      r3.snapshot.events.some(
        (e) => e.k === 'fx' && e.preset === 'confetti' && e.x === 0 && e.y === 0,
      ),
    ).toBe(true);
    expect(r3.snapshot.events.some((e) => e.k === 'announce' && e.tone === 'referee')).toBe(true);
  });

  it('T-CB-02: resets consecutive error count to 0 on a clean tick', () => {
    const modId = 'mod_flaky';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);

    const runtime = createMockModRuntime({
      [modId]: {
        onTick(w) {
          if (w.matchTick !== 3) {
            throw new Error(`fail at ${w.matchTick}`);
          }
        },
      },
    });
    runtime.loadMod(modId, modId);
    runtime.resetRound(1, world.matchSeed);

    for (let t = 1; t <= 5; t++) {
      const res = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
      expect(res.breakerTrips).toHaveLength(0);
      if (t === 3) {
        expect(circuitBreaker.getSnapshot(modId, t).consecutiveErrors).toBe(0);
        expect(circuitBreaker.getState(modId)).toBe('ACTIVE');
      }
    }

    expect(circuitBreaker.isTripped(modId)).toBe(false);
    expect(circuitBreaker.getSnapshot(modId, 5).consecutiveErrors).toBe(2);
    expect(world.activeModSlots[0]?.status).toBe('DEGRADED');
  });

  it('T-CB-03: trips on 3 CPU timeouts (> 2.0ms) within a 20-tick sliding window, and on single stall > 15ms', () => {
    const modId = 'mod_slow';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);

    const runtime = createMockModRuntime({
      [modId]: {
        onRoundStart(_w, ctx) {
          ctx.emit({ type: 'setArenaRule', patch: { frictionMult: 0.1 } });
        },
        onTick(w) {
          if (w.matchTick === 1 || w.matchTick === 10 || w.matchTick === 20) {
            return {
              ok: false,
              cpuMs: 2.4,
              timedOut: true,
              error: { code: 'TIMEOUT', message: 'exceeded 2ms' },
            };
          }
          return { ok: true, cpuMs: 0.2, timedOut: false };
        },
      },
    });
    runtime.loadMod(modId, modId);
    runtime.resetRound(1, world.matchSeed);

    for (let t = 1; t <= 19; t++) {
      const res = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
      expect(res.breakerTrips).toHaveLength(0);
    }
    expect(world.arena.frictionMult).toBeCloseTo(0.1, 5);

    const r20 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(r20.breakerTrips).toHaveLength(1);
    expect(r20.breakerTrips[0]?.reason).toBe('CPU_TIMEOUTS');
    expect(world.arena.frictionMult).toBe(1);
    expect(world.activeModSlots[0]?.status).toBe('DISABLED_BY_BREAKER');
    expect(runtime.unloadedModIds).toContain(modId);

    const stallMod = 'mod_stall';
    const { world: w2, quotaTracker: qt2, circuitBreaker: cb2 } = makeModWorld(stallMod);
    const stallRuntime = createMockModRuntime({
      [stallMod]: {
        onTick() {
          return { ok: true, cpuMs: 16.5, timedOut: false };
        },
      },
    });
    stallRuntime.loadMod(stallMod, stallMod);
    const rStall = stepSimulation(w2, {
      modRuntime: stallRuntime,
      quotaTracker: qt2,
      circuitBreaker: cb2,
    });
    expect(rStall.breakerTrips).toHaveLength(1);
    expect(rStall.breakerTrips[0]?.reason).toBe('EXTREME_STALL');
  });

  it('trips on > 50 invalid/unauthorized commands in 20 ticks and enforces <= 6.0 ms/tick room CPU budget', () => {
    const modId = 'mod_invalid';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);

    const runtime = createMockModRuntime({
      [modId]: {
        onTick(_w, ctx) {
          for (let i = 0; i < 26; i++) {
            ctx.emit({ type: 'applyImpulse', targetId: 'p1', ix: Number.NaN, iy: 0 });
          }
        },
      },
    });
    runtime.loadMod(modId, modId);

    const t1 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(t1.breakerTrips).toHaveLength(0);
    const t2 = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    expect(t2.breakerTrips).toHaveLength(1);
    expect(t2.breakerTrips[0]?.reason).toBe('INVALID_COMMANDS');

    const { world: w3, quotaTracker: qt3, circuitBreaker: cb3 } = makeModWorld('slot_0');
    w3.activeModSlots = Array.from({ length: 6 }, (_, i) => ({
      modId: `slot_${i}`,
      slotIndex: i,
      activatedAtRound: 1,
      activatedOrder: i + 1,
      status: 'ACTIVE' as const,
    }));
    const executed: string[] = [];
    const defs = Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        `slot_${i}`,
        {
          onTick() {
            executed.push(`slot_${i}`);
            return { ok: true, cpuMs: 1.8, timedOut: false };
          },
        },
      ]),
    );
    const budgetRuntime = createMockModRuntime(defs);
    for (let i = 0; i < 6; i++) {
      budgetRuntime.loadMod(`slot_${i}`, `slot_${i}`);
    }
    const rBudget = stepSimulation(w3, {
      modRuntime: budgetRuntime,
      quotaTracker: qt3,
      circuitBreaker: cb3,
    });
    expect(rBudget.roomBudgetExceeded).toBe(true);
    expect(executed).toEqual(['slot_0', 'slot_1', 'slot_2', 'slot_3']);
    expect(cb3.isTripped('slot_4')).toBe(false);
    expect(cb3.isTripped('slot_5')).toBe(false);
  });

  it('preserves same-tick errors across multiple hooks (onPlayerHit + onTick) and expires 20-tick timeout windows', () => {
    const modId = 'mod_multi_hook';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);
    const runtime = createMockModRuntime({
      [modId]: {
        onPlayerHit() {
          throw new Error('hit hook error');
        },
        onTick() {
          return { ok: true, cpuMs: 0.1, timedOut: false };
        },
      },
    });
    runtime.loadMod(modId, modId);

    const syntheticHit = {
      playerHitEvents: [
        {
          attackerId: 'p1',
          targetId: 'p2',
          damageDealt: 10,
          damagePct: 10,
          knockback: 250,
          x: 0,
          y: 120,
          attackKind: 'jab_1',
        },
      ],
    };

    const s1 = stepSimulation(world, {
      modRuntime: runtime,
      quotaTracker,
      circuitBreaker,
      injectedHookEvents: syntheticHit,
    });
    expect(s1.breakerTrips).toHaveLength(0);
    const s2 = stepSimulation(world, {
      modRuntime: runtime,
      quotaTracker,
      circuitBreaker,
      injectedHookEvents: syntheticHit,
    });
    expect(s2.breakerTrips).toHaveLength(0);
    const s3 = stepSimulation(world, {
      modRuntime: runtime,
      quotaTracker,
      circuitBreaker,
      injectedHookEvents: syntheticHit,
    });
    expect(s3.breakerTrips).toHaveLength(1);
    expect(s3.breakerTrips[0]?.reason).toBe('CONSECUTIVE_ERRORS');

    const cbWin = new CircuitBreaker();
    const timeoutRes = {
      ok: true,
      cpuMs: 2.3,
      timedOut: true,
      oom: false,
      batchTooLarge: false,
      storeTooLarge: false,
    };
    expect(cbWin.recordExecution('mod_win', 1, timeoutRes)).toBeNull();
    expect(cbWin.recordExecution('mod_win', 2, timeoutRes)).toBeNull();
    expect(cbWin.recordExecution('mod_win', 22, timeoutRes)).toBeNull();
    expect(cbWin.isTripped('mod_win')).toBe(false);
    expect(cbWin.getSnapshot('mod_win', 22).timeoutsInWindow).toBe(1);
  });

  it('propagates titleZh through ActiveModSlotInfo and MatchMachine into bilingual circuit-breaker announce textZh', () => {
    const modId = 'mod_laser_cats';
    const { world, quotaTracker, circuitBreaker } = makeModWorld(modId);
    world.activeModSlots = [
      {
        modId,
        slotIndex: 0,
        activatedAtRound: 1,
        activatedOrder: 1,
        status: 'ACTIVE',
        title: 'Laser Cats',
        titleZh: '激光猫咪',
      },
    ];

    const runtime = createMockModRuntime({
      [modId]: {
        onTick() {
          return {
            ok: false,
            cpuMs: 2.5,
            timedOut: true,
            error: { code: 'TIMEOUT', message: 'exceeded 2ms' },
          };
        },
      },
    });
    runtime.loadMod(modId, modId);

    stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    const tripTick = stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });

    expect(tripTick.breakerTrips).toHaveLength(1);
    expect(tripTick.breakerTrips[0]?.reason).toBe('CPU_TIMEOUTS');
    const ann = tripTick.snapshot.events.find((e) => e.k === 'announce');
    expect(ann).toBeDefined();
    if (ann?.k === 'announce') {
      expect(ann.text).toBe('⚡ Laser Cats tripped (CPU timeouts)!');
      expect(ann.textZh).toBe('⚡ 激光猫咪 触发熔断（CPU 超时）！');
    }

    // Legacy rule without titleZh keeps textZh undefined so client fallback title maps still apply
    const legacyId = 'mod_legacy_no_zh';
    const { world: w2, quotaTracker: qt2, circuitBreaker: cb2 } = makeModWorld(legacyId);
    w2.activeModSlots = [
      {
        modId: legacyId,
        slotIndex: 0,
        activatedAtRound: 1,
        activatedOrder: 1,
        status: 'ACTIVE',
        title: 'Pinball Cage',
      },
    ];
    const rLegacy = createMockModRuntime({
      [legacyId]: {
        onTick() {
          return { ok: true, cpuMs: 18, timedOut: false };
        },
      },
    });
    rLegacy.loadMod(legacyId, legacyId);
    const legacyTrip = stepSimulation(w2, {
      modRuntime: rLegacy,
      quotaTracker: qt2,
      circuitBreaker: cb2,
    });
    const legacyAnn = legacyTrip.snapshot.events.find((e) => e.k === 'announce');
    expect(legacyAnn).toBeDefined();
    if (legacyAnn?.k === 'announce') {
      expect(legacyAnn.text).toBe('⚡ Pinball Cage tripped (extreme stall)!');
      expect(legacyAnn.textZh).toBeUndefined();
    }
  });
});
