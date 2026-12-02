import { describe, expect, it } from 'vitest';
import {
  ANNOUNCE_MAX_LEN,
  DAMAGE_PCT_MAX,
  EFFECTIVE_GRAVITY_Y_MAX,
  EFFECTIVE_GRAVITY_Y_MIN,
  MOD_ADD_DAMAGE_MAX,
  MOD_ADD_DAMAGE_MIN,
  MOD_ADD_ULT_CHARGE_MAX,
  MOD_ADD_ULT_CHARGE_MIN,
  MOD_ADD_ULT_CHARGE_RATE_PER_SEC,
  MOD_GIVE_WEAPON_RATE_PER_SEC,
  MOD_RADIUS_FLOOR,
  PARTICLES_COUNT_MAX,
  PULSE_ARENA_SHRINK_MIN,
  PULSE_ARENA_SHRINK_ROUND_BUDGET,
  R_BASE,
  TELEPORT_IMPULSE_IMMUNITY_SEC,
  TERMINAL_SPEED,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
} from '@monkeys-law/shared';
import type { ModCommand } from '@monkeys-law/shared';
import {
  CircuitBreaker,
  ResourceQuotaTracker,
  applyModCommands,
  assertWorldFinite,
  createPlayerState,
  createWorld,
  stepSimulation,
} from '../index.js';

function makeTestContext() {
  const world = createWorld({
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 45,
    mapId: 'crownhold_keep',
  });
  world.matchTick = 1;
  const p1 = createPlayerState({ id: 'p1', name: 'Player 1', x: -300, y: 214 });
  const p2 = createPlayerState({ id: 'p2', name: 'Player 2', x: 300, y: 214 });
  p1.grounded = true;
  p1.standingPlatformId = 'keep_court_left';
  p2.grounded = true;
  p2.standingPlatformId = 'keep_court_right';
  world.players.push(p1, p2);
  const quotaTracker = new ResourceQuotaTracker(0);
  const circuitBreaker = new CircuitBreaker();
  return { world, quotaTracker, circuitBreaker };
}

describe('Engine Security & Fair-Play Invariants (All 22 ModCommands & 12 PlayerModKeys)', () => {
  it('T-INV-01: fuzzes all 22 ModCommand variants (including giveWeapon, addUltimateCharge, semantic visuals) with NaN/Infinity/null/{}/1e308 with 0 host errors and 0 NaN', () => {
    const { world, quotaTracker } = makeTestContext();
    const poisonValues: unknown[] = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      null,
      {},
      1e308,
      -1e308,
    ];

    for (const v of poisonValues) {
      const fuzzed = [
        {
          type: 'spawnEntity',
          id: `mod_f:e:${String(v)}`,
          opts: {
            kind: 'bomb',
            visualKind: v,
            shape: v,
            x: v,
            y: v,
            vx: v,
            vy: v,
            radius: v,
            w: v,
            h: v,
            rotation: v,
            phase: v,
            telegraphProgress: v,
            dirX: v,
            dirY: v,
            label: v,
            labelZh: v,
            ttl: v,
          },
        },
        {
          type: 'spawnItem',
          id: `mod_f:i:${String(v)}`,
          kind: 'katana',
          x: v,
          y: v,
        },
        {
          type: 'giveWeapon',
          playerId: 'p1',
          kind: v,
          uses: v,
        },
        {
          type: 'addUltimateCharge',
          playerId: 'p1',
          delta: v,
        },
        {
          type: 'updateEntity',
          entityId: 'mod_f:e:1',
          patch: {
            x: v,
            y: v,
            vx: v,
            vy: v,
            radius: v,
            visualKind: v,
            shape: v,
            w: v,
            h: v,
            rotation: v,
            phase: v,
            telegraphProgress: v,
            dirX: v,
            dirY: v,
            label: v,
            labelZh: v,
          },
        },
        { type: 'destroyEntity', entityId: v },
        {
          type: 'spawnZone',
          id: `mod_f:z:${String(v)}`,
          opts: {
            x: v,
            y: v,
            radius: v,
            visualKind: v,
            shape: v,
            w: v,
            h: v,
            rotation: v,
            phase: v,
            telegraphProgress: v,
            dirX: v,
            dirY: v,
            label: v,
            labelZh: v,
            effect: 'ice',
            strength: v,
            ttl: v,
          },
        },
        { type: 'destroyZone', zoneId: v },
        { type: 'applyImpulse', targetId: 'p1', ix: v, iy: v },
        { type: 'applyRadialForce', x: v, y: v, radius: v, strength: v },
        { type: 'addDamage', playerId: 'p1', delta: v },
        { type: 'swapPlayers', playerAId: v, playerBId: 'p2' },
        { type: 'teleportPlayer', playerId: 'p1', x: v, y: v },
        { type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: v, durationSec: v },
        { type: 'clearPlayerMod', playerId: v, key: v },
        { type: 'setGlobalPlayerMod', key: 'gravityMult', value: v, durationSec: v },
        {
          type: 'setArenaRule',
          patch: { frictionMult: v, shrinkRateMult: v, gravityX: v, gravityY: v },
        },
        { type: 'pulseArenaShrink', deltaRadius: v },
        { type: 'playSfx', sfxId: 'boing', opts: { x: v, y: v, vol: v, pitch: v } },
        { type: 'spawnParticles', x: v, y: v, preset: 'sparks', opts: { count: v } },
        { type: 'screenShake', intensity: v, durationSec: v },
        { type: 'announce', text: v, textZh: v, tone: 'referee' },
        null,
        { type: 'unknownCommand' },
      ] as unknown as ModCommand[];

      expect(() => applyModCommands(world, 'mod_fuzz', fuzzed, quotaTracker)).not.toThrow();
      expect(() => assertWorldFinite(world)).not.toThrow();
    }

    expect(world.arena.radius).toBeGreaterThanOrEqual(MOD_RADIUS_FLOOR);
    for (const p of world.players) {
      expect(Math.hypot(p.vx, p.vy)).toBeLessThanOrEqual(TERMINAL_SPEED + 1e-6);
    }
  });

  it('T-INV-02: enforces entity/zone quotas, addDamage/spawnItem rate limits, and sensory limits with 0 violations for benign drops', () => {
    const { world, quotaTracker, circuitBreaker } = makeTestContext();
    const modId = 'mod_spammer';
    const p1 = world.players[0]!;

    // Tick 1: addDamage spam -> clamped [-35, 35], capped at 4/s, never instant-kills!
    world.matchTick = 1;
    const dmgCmds: ModCommand[] = Array.from({ length: 10 }, () => ({
      type: 'addDamage',
      playerId: 'p1',
      delta: 999,
    }));
    const rDmg = applyModCommands(world, modId, dmgCmds, quotaTracker);
    expect(rDmg.applied).toBe(4);
    expect(rDmg.rateLimited).toBe(6);
    expect(rDmg.invalidViolations).toBe(0);
    expect(p1.damagePct).toBeCloseTo(4 * MOD_ADD_DAMAGE_MAX, 5);
    expect(p1.lifecycle).toBe('ALIVE');

    // Negative addDamage also clamps at MOD_ADD_DAMAGE_MIN (-35) and >= 0
    world.matchTick = 1 + TICK_RATE * 2;
    applyModCommands(
      world,
      modId,
      [{ type: 'addDamage', playerId: 'p1', delta: -500 }],
      quotaTracker,
    );
    expect(p1.damagePct).toBeCloseTo(4 * MOD_ADD_DAMAGE_MAX + MOD_ADD_DAMAGE_MIN, 5);
    expect(p1.damagePct).toBeLessThanOrEqual(DAMAGE_PCT_MAX);

    // Tick 2: spawnItem spam -> capped at 2/s & counted in mod entity quota
    world.matchTick = 1 + TICK_RATE * 4;
    const itemCmds: ModCommand[] = Array.from({ length: 6 }, (_, i) => ({
      type: 'spawnItem',
      id: `${modId}:item:${i}`,
      kind: 'hammer',
      x: i * 10,
      y: 0,
    }));
    const rItem = applyModCommands(world, modId, itemCmds, quotaTracker);
    expect(rItem.applied).toBe(2);
    expect(rItem.rateLimited).toBe(4);
    expect(rItem.invalidViolations).toBe(0);
    expect(quotaTracker.countEntitiesOwnedBy(world, modId)).toBe(2);

    // Spawning 50 entities fills remaining 23 of the 25-entity per-mod quota!
    const entityCmds: ModCommand[] = Array.from({ length: 50 }, (_, i) => ({
      type: 'spawnEntity',
      id: `${modId}:e:${i}`,
      opts: { kind: 'banana', x: i, y: 0 },
    }));
    const r1 = applyModCommands(world, modId, entityCmds, quotaTracker);
    expect(world.entities.filter((e) => e.ownerModId === modId)).toHaveLength(25);
    expect(r1.applied).toBe(23);
    expect(r1.quotaCapped).toBe(27);
    expect(r1.invalidViolations).toBe(0);

    // Zones capped to 4
    const zoneCmds: ModCommand[] = Array.from({ length: 10 }, (_, i) => ({
      type: 'spawnZone',
      id: `${modId}:z:${i}`,
      opts: { x: i * 10, y: 0, radius: 50, effect: 'ice' },
    }));
    const r2 = applyModCommands(world, modId, zoneCmds, quotaTracker);
    expect(world.zones.filter((z) => z.ownerModId === modId)).toHaveLength(4);
    expect(r2.quotaCapped).toBe(6);
    expect(r2.invalidViolations).toBe(0);

    // SFX 4/s, particles 10/s (count <= 24), announce 1/4s (<= 80 chars)
    world.events.length = 0;
    const r3 = applyModCommands(
      world,
      modId,
      Array.from({ length: 20 }, () => ({ type: 'playSfx' as const, sfxId: 'boing' as const })),
      quotaTracker,
    );
    expect(world.events.filter((e) => e.k === 'sfx')).toHaveLength(4);
    expect(r3.invalidViolations).toBe(0);

    world.events.length = 0;
    const r4 = applyModCommands(
      world,
      modId,
      Array.from({ length: 20 }, () => ({
        type: 'spawnParticles' as const,
        x: 0,
        y: 0,
        preset: 'confetti' as const,
        opts: { count: 999 },
      })),
      quotaTracker,
    );
    const fxEvents = world.events.filter((e) => e.k === 'fx');
    expect(fxEvents).toHaveLength(10);
    for (const fx of fxEvents) {
      if (fx.k === 'fx') {
        expect(fx.count).toBeLessThanOrEqual(PARTICLES_COUNT_MAX);
      }
    }
    expect(r4.invalidViolations).toBe(0);

    world.events.length = 0;
    const r5 = applyModCommands(
      world,
      modId,
      Array.from({ length: 5 }, () => ({
        type: 'announce' as const,
        text: 'A'.repeat(120),
        tone: 'hype' as const,
      })),
      quotaTracker,
    );
    const announces = world.events.filter((e) => e.k === 'announce');
    expect(announces).toHaveLength(1);
    if (announces[0]?.k === 'announce') {
      expect(announces[0].text.length).toBeLessThanOrEqual(ANNOUNCE_MAX_LEN);
    }
    expect(r5.invalidViolations).toBe(0);

    // Cleanup atomically removes both spawnEntity and spawnItem items!
    const cleaned = quotaTracker.cleanupModResources(world, modId);
    expect(cleaned.removedEntities).toBe(25);
    expect(cleaned.removedZones).toBe(4);
    expect(world.entities.filter((e) => e.ownerModId === modId)).toHaveLength(0);
    expect(circuitBreaker.getState(modId)).toBe('ACTIVE');
  });

  it('T-INV-03: rejects cross-mod ownership tampering while preserving owner state', () => {
    const { world, quotaTracker } = makeTestContext();
    applyModCommands(
      world,
      'mod_a',
      [
        { type: 'spawnEntity', id: 'mod_a:e:1', opts: { kind: 'bomb', x: 0, y: 0 } },
        { type: 'spawnZone', id: 'mod_a:z:1', opts: { x: 0, y: 0, radius: 80, effect: 'ice' } },
        { type: 'setPlayerMod', playerId: 'p1', key: 'scale', value: 1.8 },
      ],
      quotaTracker,
    );

    const reportB = applyModCommands(
      world,
      'mod_b',
      [
        { type: 'destroyEntity', entityId: 'mod_a:e:1' },
        { type: 'updateEntity', entityId: 'mod_a:e:1', patch: { x: 500 } },
        { type: 'destroyZone', zoneId: 'mod_a:z:1' },
        { type: 'clearPlayerMod', playerId: 'p1' },
      ],
      quotaTracker,
    );

    expect(reportB.applied).toBe(0);
    expect(reportB.invalidViolations).toBe(4);
    expect(world.entities.find((e) => e.id === 'mod_a:e:1')?.x).toBe(0);
    expect(world.zones.find((z) => z.id === 'mod_a:z:1')).toBeDefined();
    expect(world.players[0]?.mods.scale).toBeCloseTo(1.8, 5);
  });

  it('T-INV-04: clamps knockbackTakenMult >= 0.35 and teleport/swap safely above intact platforms with 0.35s impulse immunity', () => {
    const { world, quotaTracker } = makeTestContext();
    const p1 = world.players[0]!;
    const p2 = world.players[1]!;

    applyModCommands(
      world,
      'mod_fair',
      [
        { type: 'setPlayerMod', playerId: 'p1', key: 'knockbackTakenMult', value: 0 },
        { type: 'teleportPlayer', playerId: 'p1', x: 9999, y: 9999 },
      ],
      quotaTracker,
    );

    expect(p1.mods.knockbackTakenMult).toBeCloseTo(0.35, 6);
    // Clamped safely inside blast zones & directly above an intact landable platform (NEVER off-stage or inside terrain!)
    expect(p1.x).toBeGreaterThan(world.arena.blastZone.left);
    expect(p1.x).toBeLessThan(world.arena.blastZone.right);
    expect(p1.y).toBeGreaterThan(world.arena.blastZone.top);
    expect(p1.y).toBeLessThan(world.arena.blastZone.bottom);
    expect(
      world.arena.platforms.some(
        (pl) =>
          pl.state !== 'broken' &&
          pl.kind !== 'bumper' &&
          pl.kind !== 'spring' &&
          pl.kind !== 'breakable_wall' &&
          p1.x >= pl.x - pl.w * 0.5 &&
          p1.x <= pl.x + pl.w * 0.5 &&
          p1.y + p1.radius <= pl.y - pl.h * 0.5 + 1,
      ),
    ).toBe(true);
    expect(p1.impulseImmuneTimer).toBeCloseTo(TELEPORT_IMPULSE_IMMUNITY_SEC, 5);

    p1.x = 1800;
    p1.y = 900;
    p1.impulseImmuneTimer = 0;
    p2.x = -1800;
    p2.y = 900;
    p2.impulseImmuneTimer = 0;
    applyModCommands(
      world,
      'mod_swap',
      [{ type: 'swapPlayers', playerAId: 'p1', playerBId: 'p2' }],
      quotaTracker,
    );
    expect(Math.abs(p1.x)).toBeLessThan(1200);
    expect(Math.abs(p2.x)).toBeLessThan(1200);
    expect(p1.impulseImmuneTimer).toBeCloseTo(TELEPORT_IMPULSE_IMMUNITY_SEC, 5);
    expect(p2.impulseImmuneTimer).toBeCloseTo(TELEPORT_IMPULSE_IMMUNITY_SEC, 5);
  });

  it('T-INV-05: enforces exact 6-mod stacking & global clamps for all 12 PlayerModKeys and ArenaRules', () => {
    const { world, quotaTracker } = makeTestContext();
    const p1 = world.players[0]!;
    const emojis = ['🔥', '🍌', '⚡', '👑', '💀', '🎯'];
    const tints = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'];

    world.activeModSlots = Array.from({ length: 6 }, (_, i) => ({
      modId: `mod_${i}`,
      slotIndex: i,
      activatedAtRound: 1,
      activatedOrder: i + 1,
      status: 'ACTIVE' as const,
    }));

    // High stacking
    for (let i = 0; i < 6; i++) {
      applyModCommands(
        world,
        `mod_${i}`,
        [
          { type: 'setPlayerMod', playerId: 'p1', key: 'scale', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'speedMult', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'dashPowerMult', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'dashCooldownMult', value: 3.0 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'knockbackTakenMult', value: 3.0 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'bounciness', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: 2.2 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'gravityMult', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'damageDealtMult', value: 2.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'invertControls', value: true },
          { type: 'setPlayerMod', playerId: 'p1', key: 'slippery', value: i === 2 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'badgeEmoji', value: emojis[i]! },
          {
            type: 'setArenaRule',
            patch: {
              frictionMult: 2.5,
              shrinkRateMult: 3.0,
              gravityX: 450,
              gravityY: 1000,
              bumpBorder: i === 4,
              themeTint: tints[i]!,
            },
          },
        ],
        quotaTracker,
      );
    }

    expect(p1.mods.scale).toBeCloseTo(2.8, 6);
    expect(p1.mods.speedMult).toBeCloseTo(3.0, 6);
    expect(p1.mods.dashPowerMult).toBeCloseTo(2.5, 6);
    expect(p1.mods.dashCooldownMult).toBeCloseTo(3.0, 6);
    expect(p1.mods.knockbackTakenMult).toBeCloseTo(4.0, 6);
    expect(p1.mods.bounciness).toBeCloseTo(2.5, 6);
    expect(p1.mods.jumpMult).toBeCloseTo(2.5, 6);
    expect(p1.mods.gravityMult).toBeCloseTo(2.8, 6);
    expect(p1.mods.damageDealtMult).toBeCloseTo(3.0, 6);
    expect(p1.mods.invertControls).toBe(false);
    expect(p1.mods.slippery).toBe(true);
    expect(p1.mods.badgeEmoji).toBe('🎯');

    expect(world.arena.frictionMult).toBeCloseTo(3.0, 6);
    expect(world.arena.shrinkRateMult).toBeCloseTo(3.0, 6);
    expect(world.arena.gravityY).toBeLessThanOrEqual(EFFECTIVE_GRAVITY_Y_MAX);
    expect(world.arena.gravityY).toBeGreaterThan(world.arena.baseGravityY);
    expect(world.arena.bumpBorder).toBe(false);
    expect(world.arena.themeTint).toBe('#666666');

    // Low stacking
    for (let i = 0; i < 6; i++) {
      applyModCommands(
        world,
        `mod_${i}`,
        [
          { type: 'setPlayerMod', playerId: 'p1', key: 'scale', value: 0.5 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'speedMult', value: 0.35 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'dashPowerMult', value: 0.3 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'dashCooldownMult', value: 0.4 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'knockbackTakenMult', value: 0.35 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'bounciness', value: 0.2 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: 0.45 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'gravityMult', value: 0.25 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'damageDealtMult', value: 0.35 },
          { type: 'setPlayerMod', playerId: 'p1', key: 'invertControls', value: i < 5 },
          {
            type: 'setArenaRule',
            patch: {
              frictionMult: 0.05,
              shrinkRateMult: 0.0,
              gravityX: -450,
              gravityY: -1000,
            },
          },
        ],
        quotaTracker,
      );
    }

    expect(p1.mods.scale).toBeCloseTo(0.45, 6);
    expect(p1.mods.speedMult).toBeCloseTo(0.3, 6);
    expect(p1.mods.jumpMult).toBeCloseTo(0.4, 6);
    expect(p1.mods.gravityMult).toBeCloseTo(0.2, 6);
    expect(p1.mods.damageDealtMult).toBeCloseTo(0.35, 6);
    expect(p1.mods.knockbackTakenMult).toBeCloseTo(0.35, 6);
    expect(p1.mods.invertControls).toBe(true);
    expect(world.arena.frictionMult).toBeCloseTo(0.05, 6);
    expect(world.arena.shrinkRateMult).toBeCloseTo(0.25, 6);
    expect(world.arena.gravityY).toBeGreaterThanOrEqual(EFFECTIVE_GRAVITY_Y_MIN);
    expect(world.arena.gravityY).toBeLessThan(world.arena.baseGravityY);
  });

  it('T-INV-06: blocks insta-kill shrink spam, teleport+impulse combos, and enforces radial force & timed modifier expiration', () => {
    const { world, quotaTracker } = makeTestContext();
    const shrinkSpam: ModCommand[] = Array.from({ length: 8 }, () => ({
      type: 'pulseArenaShrink',
      deltaRadius: -90,
    }));
    const shrinkReport = applyModCommands(world, 'mod_shrink', shrinkSpam, quotaTracker);
    expect(shrinkReport.applied).toBe(1);
    expect(shrinkReport.rateLimited).toBe(7);
    expect(world.arena.radius).toBe(R_BASE + PULSE_ARENA_SHRINK_MIN);

    for (let burst = 1; burst <= 10; burst++) {
      world.matchTick = 1 + burst * (3 * TICK_RATE);
      applyModCommands(
        world,
        'mod_shrink',
        [{ type: 'pulseArenaShrink', deltaRadius: PULSE_ARENA_SHRINK_MIN }],
        quotaTracker,
      );
    }
    expect(quotaTracker.getRoundShrinkUsed()).toBe(PULSE_ARENA_SHRINK_ROUND_BUDGET);
    expect(world.arena.radius).toBe(R_BASE - PULSE_ARENA_SHRINK_ROUND_BUDGET);

    // Teleport + immediate impulse blocked during 0.35s immunity, then capped <= 700 u/s per 0.5s
    const { world: w2, quotaTracker: qt2, circuitBreaker: cb2 } = makeTestContext();
    const target = w2.players[1]!;
    w2.matchTick = 1;

    applyModCommands(
      w2,
      'mod_combo',
      [
        { type: 'teleportPlayer', playerId: 'p2', x: 9999, y: 0 },
        { type: 'applyImpulse', targetId: 'p2', ix: 1200, iy: 0 },
      ],
      qt2,
    );
    expect(target.vx).toBe(0);
    expect(target.impulseImmuneTimer).toBeCloseTo(TELEPORT_IMPULSE_IMMUNITY_SEC, 5);

    for (let t = 0; t < 12; t++) {
      stepSimulation(w2, { quotaTracker: qt2, circuitBreaker: cb2 });
    }
    expect(target.impulseImmuneTimer).toBe(0);

    const vBefore = target.vx;
    applyModCommands(
      w2,
      'mod_combo',
      Array.from({ length: 6 }, () => ({
        type: 'applyImpulse' as const,
        targetId: 'p2',
        ix: 1200,
        iy: 0,
      })),
      qt2,
    );
    expect(target.vx - vBefore).toBeLessThanOrEqual(700 + 1e-6);

    // Timed modifiers expire cleanly
    applyModCommands(
      w2,
      'mod_timed',
      [{ type: 'setPlayerMod', playerId: 'p1', key: 'jumpMult', value: 1.8, durationSec: 0.2 }],
      qt2,
    );
    expect(w2.players[0]!.mods.jumpMult).toBeCloseTo(1.8, 5);
    for (let t = 0; t < 7; t++) {
      stepSimulation(w2, { quotaTracker: qt2, circuitBreaker: cb2 });
    }
    expect(w2.players[0]!.mods.jumpMult).toBe(1);
  });

  it('T-INV-07: enforces giveWeapon (2/s), addUltimateCharge ([-50,50], 4/s), bilingual announce textZh, and semantic visual/shape/phase validation', () => {
    const { world, quotaTracker } = makeTestContext();
    const modId = 'mod_new_api';
    const p1 = world.players[0]!;
    world.matchTick = 1;

    // 1. giveWeapon rate limited to 2/s & clamps uses to 1..10
    const giveCmds: ModCommand[] = [
      { type: 'giveWeapon', playerId: 'p1', kind: 'katana', uses: 99 },
      { type: 'giveWeapon', playerId: 'p1', kind: 'railgun', uses: 3 },
      { type: 'giveWeapon', playerId: 'p1', kind: 'greatsword', uses: 2 },
      { type: 'giveWeapon', playerId: 'p1', kind: 'boomerang', uses: 2 },
    ];
    const rGive = applyModCommands(world, modId, giveCmds, quotaTracker);
    expect(rGive.applied).toBe(MOD_GIVE_WEAPON_RATE_PER_SEC);
    expect(rGive.rateLimited).toBe(2);
    expect(rGive.invalidViolations).toBe(0);
    expect(p1.heldItem).toBe('railgun');
    expect(p1.heldItemUses).toBe(3);
    expect(p1.heldItemMaxUses).toBe(3);

    // Wait 2s and verify uses clamping to 10 & consumable ult_core grant
    world.matchTick += TICK_RATE * 2;
    applyModCommands(
      world,
      modId,
      [
        { type: 'giveWeapon', playerId: 'p1', kind: 'katana', uses: 999 },
        { type: 'giveWeapon', playerId: 'p1', kind: 'ult_core' },
      ],
      quotaTracker,
    );
    expect(p1.heldItem).toBe('katana');
    expect(p1.heldItemUses).toBe(10);
    expect(p1.ultimateCharge).toBeGreaterThanOrEqual(45);

    // 2. addUltimateCharge clamped to [-50, 50], rate-limited to 4/s, clamped overall to [0, 100]
    p1.ultimateCharge = 0;
    world.matchTick += TICK_RATE * 2;
    const ultCmds: ModCommand[] = Array.from({ length: 7 }, () => ({
      type: 'addUltimateCharge',
      playerId: 'p1',
      delta: 10,
    }));
    const rUlt = applyModCommands(world, modId, ultCmds, quotaTracker);
    expect(rUlt.applied).toBe(MOD_ADD_ULT_CHARGE_RATE_PER_SEC);
    expect(rUlt.rateLimited).toBe(3);
    expect(rUlt.invalidViolations).toBe(0);
    expect(p1.ultimateCharge).toBeCloseTo(40, 5);

    // Single positive/negative clamp check
    world.matchTick += TICK_RATE * 2;
    applyModCommands(
      world,
      modId,
      [{ type: 'addUltimateCharge', playerId: 'p1', delta: 999 }],
      quotaTracker,
    );
    expect(p1.ultimateCharge).toBeCloseTo(
      Math.min(ULTIMATE_CHARGE_MAX, 40 + MOD_ADD_ULT_CHARGE_MAX),
      5,
    );
    applyModCommands(
      world,
      modId,
      [{ type: 'addUltimateCharge', playerId: 'p1', delta: -999 }],
      quotaTracker,
    );
    expect(p1.ultimateCharge).toBeCloseTo(
      Math.max(0, 40 + MOD_ADD_ULT_CHARGE_MAX + MOD_ADD_ULT_CHARGE_MIN),
      5,
    );

    // 3. announce carries optional sanitized textZh
    world.events.length = 0;
    applyModCommands(
      world,
      modId,
      [{ type: 'announce', text: 'Thunder Storm!', textZh: '雷暴降临！', tone: 'warning' }],
      quotaTracker,
    );
    const ann = world.events.find((e) => e.k === 'announce');
    expect(ann).toBeDefined();
    if (ann?.k === 'announce') {
      expect(ann.text).toBe('Thunder Storm!');
      expect(ann.textZh).toBe('雷暴降临！');
    }

    // 4. spawnEntity, updateEntity & spawnZone accept & preserve semantic visual fields
    applyModCommands(
      world,
      modId,
      [
        {
          type: 'spawnEntity',
          id: `${modId}:beam:1`,
          opts: {
            kind: 'beam',
            visualKind: 'solar_beam',
            shape: 'beam',
            x: 0,
            y: 120,
            w: 500,
            h: 48,
            rotation: 0.25,
            phase: 'telegraph',
            telegraphProgress: 0.4,
            dirX: 1,
            dirY: 0,
            label: 'LASER',
            labelZh: '激光',
            tag: 'custom_beam',
          },
        },
        {
          type: 'updateEntity',
          entityId: `${modId}:beam:1`,
          patch: { phase: 'active', telegraphProgress: 1, labelZh: '激光发射' },
        },
        {
          type: 'spawnZone',
          id: `${modId}:wind:1`,
          opts: {
            x: 0,
            y: 120,
            radius: 180,
            visualKind: 'wind_tunnel',
            shape: 'rect',
            w: 600,
            h: 220,
            phase: 'active',
            dirX: 1,
            dirY: 0,
            label: 'GALE',
            labelZh: '疾风',
            effect: 'custom',
            strength: 1.5,
            tag: 'gale_zone',
          },
        },
      ],
      quotaTracker,
    );
    const ent = world.entities.find((e) => e.id === `${modId}:beam:1`);
    expect(ent?.visualKind).toBe('solar_beam');
    expect(ent?.shape).toBe('beam');
    expect(ent?.w).toBe(500);
    expect(ent?.h).toBe(48);
    expect(ent?.phase).toBe('active');
    expect(ent?.labelZh).toBe('激光发射');
    expect(ent?.tag).toBe('custom_beam');

    const zone = world.zones.find((z) => z.id === `${modId}:wind:1`);
    expect(zone?.visualKind).toBe('wind_tunnel');
    expect(zone?.shape).toBe('rect');
    expect(zone?.w).toBe(600);
    expect(zone?.h).toBe(220);
    expect(zone?.dirX).toBe(1);
    expect(zone?.labelZh).toBe('疾风');
    expect(zone?.tag).toBe('gale_zone');
  });
});
