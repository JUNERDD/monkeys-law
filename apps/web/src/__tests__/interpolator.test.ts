import {
  BLAST_ZONE_DEFAULT,
  CLIENT_INTERP_DELAY_MS,
  CLIENT_SNAPSHOT_BUFFER_SIZE,
  GRAVITY_Y,
} from '@monkeys-law/shared';
import type { GamePhase, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { SnapshotInterpolator, TELEPORT_SNAP_THRESHOLD } from '../render/interpolator.js';
import {
  JitterEstimator,
  isFullRateSnapshotPhase,
} from '../render/interpolator/jitterEstimator.js';
import {
  makePlayer as makeBasePlayer,
  makeTickSnapshot as makeBaseTickSnapshot,
} from './helpers/snapshotFixtures.js';

function makePlayer(overrides: Partial<PackedPlayer> = {}): PackedPlayer {
  return makeBasePlayer({ name: 'Alice', ...overrides });
}

function makeSnapshot(
  tick: number,
  players: PackedPlayer[],
  overrides: Partial<ServerSnapshot> = {},
): ServerSnapshot {
  return makeBaseTickSnapshot(tick, players, {
    ...overrides,
    arena: {
      ...makeBaseTickSnapshot(tick, players).arena,
      platforms: [
        {
          id: 'plat:move',
          x: 0,
          y: 0,
          w: 160,
          h: 20,
          kind: 'moving',
          passThrough: true,
          vx: 100,
          vy: 0,
          state: 'intact',
          tilt: 0,
        },
      ],
      props: [],
      ...overrides.arena,
    },
  });
}

describe('SnapshotInterpolator (Arena Side-View)', () => {
  it('enforces 20-frame ring buffer capacity and retains newest snapshots', () => {
    const interp = new SnapshotInterpolator();
    expect(interp.capacity).toBe(CLIENT_SNAPSHOT_BUFFER_SIZE);
    expect(interp.delayMs).toBe(CLIENT_INTERP_DELAY_MS);

    for (let i = 0; i < 30; i++) {
      interp.push(makeSnapshot(i, [makePlayer({ x: i * 10, y: 0 })]), 1000 + i * 33);
    }

    expect(interp.size).toBe(20);
    expect(interp.getLatest()?.snapshot.tick).toBe(29);
  });

  it('smoothly interpolates players, moving platforms, lavaY, entities, and zones while preserving discrete combat state', () => {
    const interp = new SnapshotInterpolator(20, 75);

    const s1 = makeSnapshot(
      1,
      [
        makePlayer({
          x: 0,
          y: 0,
          facing: 1,
          damagePct: 40,
          stocks: 3,
          shieldHp: 100,
          actionState: 'smash_charge',
          chargeRatio: 0.2,
        }),
      ],
      {
        arena: {
          mapId: 'magma_foundry',
          blastZone: { ...BLAST_ZONE_DEFAULT },
          platforms: [
            {
              id: 'plat:move',
              x: -40,
              y: 20,
              w: 160,
              h: 20,
              kind: 'moving',
              passThrough: true,
              vx: 100,
              vy: 0,
              state: 'intact',
              tilt: -0.1,
            },
          ],
          props: [
            {
              id: 'prop:barrel:1',
              kind: 'barrel',
              x: -20,
              y: 40,
              vx: 80,
              vy: -40,
              w: 40,
              h: 48,
              hp: 18,
              maxHp: 18,
              state: 'intact',
            },
            {
              id: 'prop:crate:gone',
              kind: 'crate',
              x: 200,
              y: 80,
              vx: 0,
              vy: 0,
              w: 44,
              h: 44,
              hp: 4,
              maxHp: 24,
              state: 'cracked',
            },
          ],
          lavaY: 380,
          suddenDeath: false,
          radius: 400,
          baseRadius: 420,
          minRadius: 160,
          shrinkWarning: true,
          bumpBorder: false,
          gravityX: 0,
          gravityY: GRAVITY_Y,
          frictionMult: 1,
          themeTint: null,
        },
        entities: [
          {
            id: 'm1:e:1',
            ownerModId: 'm1',
            kind: 'orb',
            x: 10,
            y: 20,
            vx: 0,
            vy: 0,
            radius: 16,
            solid: true,
            color: '#00BBF9',
            emoji: '🦆',
            ttl: 5,
          },
        ],
        zones: [
          {
            id: 'm1:z:1',
            ownerModId: 'm1',
            x: -20,
            y: -40,
            radius: 50,
            effect: 'ice',
            strength: 100,
            color: '#38BDF8',
            ttl: 5,
          },
        ],
      },
    );

    const s2 = makeSnapshot(
      2,
      [
        makePlayer({
          x: 100,
          y: 40,
          facing: -1,
          damagePct: 58,
          stocks: 3,
          shieldHp: 80,
          actionState: 'smash_charge',
          chargeRatio: 0.8,
        }),
      ],
      {
        arena: {
          ...s1.arena,
          radius: 360,
          lavaY: 340,
          platforms: [
            {
              ...s1.arena.platforms[0]!,
              x: 40,
              y: 60,
              tilt: 0.1,
            },
          ],
          props: [
            {
              ...s1.arena.props[0]!,
              x: 20,
              y: 60,
              vx: 120,
              vy: -20,
              hp: 10,
              state: 'ignited',
              fuseTicks: 18,
            },
            {
              id: 'prop:crystal:new',
              kind: 'crystal',
              x: -180,
              y: 20,
              vx: 0,
              vy: 0,
              w: 38,
              h: 52,
              hp: 20,
              maxHp: 20,
              state: 'intact',
            },
          ],
        },
        entities: [{ ...s1.entities[0]!, x: 50, y: 60 }],
        zones: [{ ...s1.zones[0]!, x: 20, y: 0, radius: 70 }],
      },
    );

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    // At nowMs = 1125, renderTimeMs = 1050 (alpha = 0.5)
    const frame = interp.sample(1125);
    expect(frame).not.toBeNull();
    expect(frame?.alpha).toBeCloseTo(0.5, 5);
    expect(frame?.snapshot.players[0]?.x).toBeCloseTo(50, 5);
    expect(frame?.snapshot.players[0]?.y).toBeCloseTo(20, 5);
    expect(frame?.snapshot.players[0]?.shieldHp).toBeCloseTo(90, 5);
    expect(frame?.snapshot.players[0]?.chargeRatio).toBeCloseTo(0.5, 5);
    // Discrete fields NEVER corrupted / interpolated
    expect(frame?.snapshot.players[0]?.facing).toBe(-1);
    expect(frame?.snapshot.players[0]?.damagePct).toBe(58);
    expect(frame?.snapshot.players[0]?.stocks).toBe(3);

    // Moving platform & lavaY smoothly interpolated
    expect(frame?.snapshot.arena.platforms[0]?.x).toBeCloseTo(0, 5);
    expect(frame?.snapshot.arena.platforms[0]?.y).toBeCloseTo(40, 5);
    expect(frame?.snapshot.arena.platforms[0]?.tilt).toBeCloseTo(0, 5);
    expect(frame?.snapshot.arena.lavaY).toBeCloseTo(360, 5);
    expect(frame?.snapshot.arena.radius).toBeCloseTo(380, 5);
    expect(frame?.snapshot.entities[0]?.x).toBeCloseTo(30, 5);
    expect(frame?.snapshot.zones[0]?.radius).toBeCloseTo(60, 5);

    // Destructible props interpolate x/y/vx/vy smoothly while preserving discrete hp/state/fuseTicks
    // and cleanly handling spawned/destroyed props!
    expect(frame?.snapshot.arena.props).toHaveLength(2);
    const barrel = frame?.snapshot.arena.props.find((p) => p.id === 'prop:barrel:1');
    const crystal = frame?.snapshot.arena.props.find((p) => p.id === 'prop:crystal:new');
    expect(barrel?.x).toBeCloseTo(0, 5);
    expect(barrel?.y).toBeCloseTo(50, 5);
    expect(barrel?.vx).toBeCloseTo(100, 5);
    expect(barrel?.vy).toBeCloseTo(-30, 5);
    expect(barrel?.state).toBe('ignited');
    expect(barrel?.hp).toBe(10);
    expect(barrel?.fuseTicks).toBe(18);
    expect(crystal?.x).toBe(-180);
    expect(frame?.snapshot.arena.props.some((p) => p.id === 'prop:crate:gone')).toBe(false);
  });

  it('snaps cleanly when teleport delta exceeds 140 units, on respawn, or on stock change', () => {
    const interp = new SnapshotInterpolator(20, 75);
    expect(TELEPORT_SNAP_THRESHOLD).toBe(140);

    const s1 = makeSnapshot(1, [
      makePlayer({ id: 'p1', x: -120, y: 0 }),
      makePlayer({ id: 'p2', x: 50, y: 50, stocks: 3 }),
    ]);
    const s2 = makeSnapshot(2, [
      makePlayer({ id: 'p1', x: 140, y: 0 }),
      makePlayer({ id: 'p2', x: 0, y: -120, stocks: 2 }),
    ]);

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    const frame = interp.sample(1125);
    expect(frame?.snapshot.players[0]?.x).toBe(140);
    expect(frame?.snapshot.players[1]?.y).toBe(-120);
    expect(frame?.snapshot.players[1]?.stocks).toBe(2);
  });

  it('preserves instant local aim direction for the local player', () => {
    const interp = new SnapshotInterpolator(20, 75);
    interp.push(
      makeSnapshot(1, [
        makePlayer({ id: 'local', aimX: 1, aimY: 0 }),
        makePlayer({ id: 'other', aimX: 1, aimY: 0 }),
      ]),
      1000,
    );

    const frame = interp.sample(1050, {
      playerId: 'local',
      aimX: 0,
      aimY: -1,
      hasAim: true,
      localDashing: true,
    });

    const local = frame?.snapshot.players.find((p) => p.id === 'local');
    const other = frame?.snapshot.players.find((p) => p.id === 'other');
    expect(local?.aimX).toBeCloseTo(0, 5);
    expect(local?.aimY).toBeCloseTo(-1, 5);
    expect(local?.dashing).toBe(true);
    expect(other?.aimX).toBe(1);
    expect(other?.dashing).toBe(false);
  });

  it('snaps platforms & lavaY on cross-map switches, lavaY null<->number transitions, and smash_charge->side_smash chargeRatio', () => {
    const interp = new SnapshotInterpolator(20, 75);

    const s1 = makeSnapshot(
      1,
      [makePlayer({ id: 'p1', actionState: 'smash_charge', chargeRatio: 0.9 })],
      {
        arena: {
          ...makeSnapshot(1, []).arena,
          mapId: 'crownhold_keep',
          lavaY: null,
          platforms: [
            {
              id: 'plat:move',
              x: -50,
              y: 10,
              w: 160,
              h: 20,
              kind: 'moving',
              passThrough: true,
              vx: 0,
              vy: 0,
              state: 'intact',
            },
          ],
        },
      },
    );

    const s2 = makeSnapshot(
      2,
      [makePlayer({ id: 'p1', actionState: 'side_smash', chargeRatio: 0 })],
      {
        arena: {
          ...s1.arena,
          mapId: 'magma_foundry',
          lavaY: 360,
          platforms: [
            {
              id: 'plat:move',
              x: 40,
              y: -30,
              w: 160,
              h: 20,
              kind: 'moving',
              passThrough: true,
              vx: 0,
              vy: 0,
              state: 'intact',
            },
          ],
        },
      },
    );

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    const frame = interp.sample(1125);
    expect(frame?.snapshot.arena.mapId).toBe('magma_foundry');
    // Cross-map switch snaps platform & lavaY directly to next snapshot without blending
    expect(frame?.snapshot.arena.platforms[0]?.x).toBe(40);
    expect(frame?.snapshot.arena.lavaY).toBe(360);
    // smash_charge -> side_smash snaps chargeRatio cleanly to 0
    expect(frame?.snapshot.players[0]?.chargeRatio).toBe(0);
  });

  it('interpolates upgraded player, entity, zone & arenaEvents continuous fields while preserving discrete metadata', () => {
    const interp = new SnapshotInterpolator(20, 75);

    const s1 = makeSnapshot(
      1,
      [
        makePlayer({
          id: 'p1',
          x: 0,
          y: 0,
          upSpecialCooldownRatio: 0.8,
          downSpecialCooldownRatio: 0.6,
          ultimateCharge: 40,
          ultimateActiveTicks: 0,
          comboCount: 2,
          comboDamage: 18,
          activeWeaponKind: 'katana',
          heldItem: 'katana',
          heldItemUses: 5,
          heldItemMaxUses: 6,
        }),
      ],
      {
        entities: [
          {
            id: 'e:beam',
            ownerModId: '__engine__',
            kind: 'rail_beam',
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            radius: 20,
            solid: false,
            color: '#22D3EE',
            emoji: null,
            ttl: 0.8,
            visualKind: 'rail_beam',
            shape: 'beam',
            w: 400,
            h: 24,
            rotation: 0,
            phase: 'telegraph',
            telegraphProgress: 0.2,
            dirX: 1,
            dirY: 0,
            label: 'RAIL',
            labelZh: '磁轨炮',
            tag: 'railgun',
          },
        ],
        zones: [
          {
            id: 'z:wind',
            ownerModId: '__engine__',
            x: 0,
            y: 0,
            radius: 100,
            effect: 'repel',
            strength: 340,
            color: '#06B6D4',
            ttl: 6,
            visualKind: 'wind_tunnel',
            shape: 'rect',
            w: 1200,
            h: 300,
            rotation: 0,
            phase: 'active',
            telegraphProgress: 1,
            dirX: 1,
            dirY: 0,
            label: 'GALE',
            labelZh: '飓风',
            tag: 'hurricane_gale',
          },
        ],
        arenaEvents: [
          {
            id: 'ae:1',
            kind: 'meteor_shower',
            phase: 'telegraph',
            progress: 0.2,
            timeLeftSec: 2.0,
            focusX: -100,
            focusY: 40,
          },
        ],
      },
    );

    const s2 = makeSnapshot(
      2,
      [
        makePlayer({
          id: 'p1',
          x: 40,
          y: 0,
          upSpecialCooldownRatio: 0.4,
          downSpecialCooldownRatio: 0.2,
          ultimateCharge: 80,
          ultimateActiveTicks: 12,
          comboCount: 4,
          comboDamage: 42,
          activeWeaponKind: 'greatsword',
          heldItem: 'greatsword',
          heldItemUses: 3,
          heldItemMaxUses: 3,
        }),
      ],
      {
        entities: [
          {
            ...s1.entities[0]!,
            w: 800,
            h: 40,
            rotation: 0.4,
            telegraphProgress: 0.8,
          },
        ],
        zones: [
          {
            ...s1.zones[0]!,
            w: 1600,
            h: 420,
            rotation: 0.2,
          },
        ],
        arenaEvents: [
          {
            id: 'ae:1',
            kind: 'meteor_shower',
            phase: 'telegraph',
            progress: 0.8,
            timeLeftSec: 1.0,
            focusX: 100,
            focusY: 80,
          },
        ],
      },
    );

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    const frame = interp.sample(1125);
    expect(frame).not.toBeNull();
    const p = frame!.snapshot.players[0]!;
    expect(p.upSpecialCooldownRatio).toBeCloseTo(0.6, 5);
    expect(p.downSpecialCooldownRatio).toBeCloseTo(0.4, 5);
    expect(p.ultimateCharge).toBeCloseTo(60, 5);
    expect(p.ultimateActiveTicks).toBe(12);
    expect(p.comboCount).toBe(4);
    expect(p.comboDamage).toBe(42);
    expect(p.activeWeaponKind).toBe('greatsword');
    expect(p.heldItemMaxUses).toBe(3);

    const e = frame!.snapshot.entities[0]!;
    expect(e.visualKind).toBe('rail_beam');
    expect(e.shape).toBe('beam');
    expect(e.w).toBeCloseTo(600, 5);
    expect(e.h).toBeCloseTo(32, 5);
    expect(e.rotation).toBeCloseTo(0.2, 5);
    expect(e.telegraphProgress).toBeCloseTo(0.5, 5);
    expect(e.labelZh).toBe('磁轨炮');
    expect(e.tag).toBe('railgun');

    const z = frame!.snapshot.zones[0]!;
    expect(z.visualKind).toBe('wind_tunnel');
    expect(z.w).toBeCloseTo(1400, 5);
    expect(z.h).toBeCloseTo(360, 5);
    expect(z.rotation).toBeCloseTo(0.1, 5);
    expect(z.labelZh).toBe('飓风');
    expect(z.tag).toBe('hurricane_gale');

    const ae = frame!.snapshot.arenaEvents?.[0];
    expect(ae?.kind).toBe('meteor_shower');
    expect(ae?.progress).toBeCloseTo(0.5, 5);
    expect(ae?.timeLeftSec).toBeCloseTo(1.5, 5);
    expect(ae?.focusX).toBeCloseTo(0, 5);
    expect(ae?.focusY).toBeCloseTo(60, 5);
  });

  it('smoothly interpolates 2.5D z-depth on players, props, and entities even when x and y are constant', () => {
    const interp = new SnapshotInterpolator(20, 75);

    const s1 = makeSnapshot(
      1,
      [makePlayer({ id: 'p1', x: 500, y: 198, vx: 0, vy: 0, z: -80, actionState: 'idle' })],
      {
        arena: {
          ...makeSnapshot(1, []).arena,
          beltPlane: { minZ: -140, maxZ: 140, groundY: 220, biomeTheme: 'keep' },
          props: [
            {
              id: 'prop:barrel:z',
              kind: 'barrel',
              x: 620,
              y: 196,
              vx: 0,
              vy: 0,
              w: 40,
              h: 48,
              hp: 18,
              maxHp: 18,
              state: 'intact',
              z: -60,
            },
          ],
        },
        entities: [
          {
            id: 'ent:loot:z',
            ownerModId: '__map__',
            kind: 'pve_loot',
            lootKind: 'gold_coin',
            x: 560,
            y: 204,
            vx: 0,
            vy: 0,
            radius: 16,
            solid: false,
            color: '#FACC15',
            emoji: '🪙',
            ttl: 12,
            z: 20,
          },
        ],
      },
    );

    const s2 = makeSnapshot(
      2,
      [makePlayer({ id: 'p1', x: 500, y: 198, vx: 0, vy: 0, z: 40, actionState: 'idle' })],
      {
        arena: {
          ...s1.arena,
          props: [{ ...s1.arena.props[0]!, z: 60 }],
        },
        entities: [{ ...s1.entities[0]!, z: 100 }],
      },
    );

    interp.push(s1, 1000);
    interp.push(s2, 1100);

    // At nowMs = 1125, renderTimeMs = 1050 (alpha = 0.5)
    const frame = interp.sample(1125);
    expect(frame).not.toBeNull();
    expect(frame?.snapshot.players[0]?.x).toBe(500);
    expect(frame?.snapshot.players[0]?.y).toBe(198);
    expect(frame?.snapshot.players[0]?.z).toBeCloseTo(-20, 5);
    expect(frame?.snapshot.arena.props[0]?.z).toBeCloseTo(0, 5);
    expect(frame?.snapshot.entities[0]?.z).toBeCloseTo(60, 5);

    // Local W/S z-movement feedback immediately promotes grounded idle belt actor to 'run'
    const localFrame = interp.sample(1125, {
      playerId: 'p1',
      aimX: 1,
      aimY: 0,
      hasAim: false,
      localMovingZ: true,
    });
    expect(localFrame?.snapshot.players[0]?.actionState).toBe('run');
  });

  describe('adaptive jitter buffer', () => {
    it('preserves fixed delayMs verbatim when adaptiveDelay is omitted or false', () => {
      const defaultInterp = new SnapshotInterpolator(20, 75);
      const explicitOff = new SnapshotInterpolator(20, 75, { adaptiveDelay: false });

      let t = 1000;
      for (let i = 1; i <= 40; i++) {
        t += i % 2 === 0 ? 15 : 85;
        const snap = makeSnapshot(i, [makePlayer({ x: i * 10 })]);
        defaultInterp.push(snap, t);
        explicitOff.push(snap, t);
      }

      expect(defaultInterp.getEffectiveDelayMs()).toBe(75);
      expect(defaultInterp.getJitterMs()).toBe(0);
      expect(explicitOff.getEffectiveDelayMs()).toBe(75);
      expect(explicitOff.getJitterMs()).toBe(0);
    });

    it('converges smoothly toward 45-55ms under steady 30Hz low-jitter arrivals and uses effective delay in sample()', () => {
      const interp = new SnapshotInterpolator(20, 75, { adaptiveDelay: true });
      expect(interp.getEffectiveDelayMs()).toBe(75);

      let t = 1000;
      let prevDelay = interp.getEffectiveDelayMs();
      for (let i = 1; i <= 60; i++) {
        const step = i % 2 === 0 ? 34.33 : 32.33;
        t += step;
        interp.push(makeSnapshot(i, [makePlayer({ x: i * 10 })]), t);
        const currDelay = interp.getEffectiveDelayMs();
        // Slow decay avoids playback warps (never drops abruptly in one sample)
        expect(prevDelay - currDelay).toBeLessThan(3.5);
        prevDelay = currDelay;
      }

      const settledDelay = interp.getEffectiveDelayMs();
      expect(settledDelay).toBeGreaterThanOrEqual(45);
      expect(settledDelay).toBeLessThanOrEqual(55);
      expect(interp.getJitterMs()).toBeLessThan(3);

      const frame = interp.sample(t);
      expect(frame).not.toBeNull();
      expect(frame!.renderTimeMs).toBeCloseTo(t - settledDelay, 5);
    });

    it('ramps up quickly into 90-115ms under 15Hz pacing and high network jitter', () => {
      const paced15Hz = new SnapshotInterpolator(20, 75, { adaptiveDelay: true });
      let t = 1000;
      for (let i = 1; i <= 45; i++) {
        t += 66.67 + (i % 2 === 0 ? 3 : -3);
        paced15Hz.push(makeSnapshot(i * 2, [makePlayer({ x: i * 10 })]), t);
      }
      expect(paced15Hz.getEffectiveDelayMs()).toBeGreaterThanOrEqual(90);
      expect(paced15Hz.getEffectiveDelayMs()).toBeLessThanOrEqual(115);

      const jittery = new SnapshotInterpolator(20, 75, {
        adaptiveDelay: true,
        minDelayMs: 45,
        maxDelayMs: 115,
      });
      // First settle at low delay
      let jt = 1000;
      let tick = 1;
      for (let i = 0; i < 40; i++) {
        jt += 33.33;
        jittery.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), jt);
      }
      const lowDelay = jittery.getEffectiveDelayMs();
      expect(lowDelay).toBeLessThan(55);

      // Sudden severe jitter spike -> fast ramp-up absorbs burst
      for (let i = 0; i < 20; i++) {
        jt += i % 2 === 0 ? 8 : 68;
        jittery.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), jt);
      }
      expect(jittery.getJitterMs()).toBeGreaterThan(15);
      expect(jittery.getEffectiveDelayMs()).toBeGreaterThanOrEqual(90);
      expect(jittery.getEffectiveDelayMs()).toBeLessThanOrEqual(115);
    });

    it('ignores duplicate-tick control snapshots, 0ms bursts, and 1s background-tab gaps without corrupting or freezing adaptation', () => {
      const interp = new SnapshotInterpolator(20, 75, { adaptiveDelay: true });
      let t = 1000;
      let tick = 1;
      for (let i = 0; i < 50; i++) {
        t += 33.33;
        interp.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), t);
      }
      const delayBefore = interp.getEffectiveDelayMs();
      const jitterBefore = interp.getJitterMs();

      // Duplicate-tick control snapshots (deltaTick === 0) must not disturb estimator
      const lastTick = tick - 1;
      interp.push(makeSnapshot(lastTick, [makePlayer({ x: 0 })]), t + 6);
      interp.push(makeSnapshot(lastTick, [makePlayer({ x: 0 })]), t + 14);
      expect(interp.getEffectiveDelayMs()).toBe(delayBefore);
      expect(interp.getJitterMs()).toBe(jitterBefore);

      // Next real tick computes dt from last real tick (t + 33.33 - t = 33.33ms, NOT 19.33ms)
      t += 33.33;
      interp.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), t);
      expect(interp.getJitterMs()).toBeLessThan(jitterBefore + 0.5);

      const delayBeforeGap = interp.getEffectiveDelayMs();
      const jitterBeforeGap = interp.getJitterMs();

      // 1-second background-tab pause (dtMs = 1000 > 400) must be ignored
      t += 1000;
      interp.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), t);
      expect(interp.getEffectiveDelayMs()).toBe(delayBeforeGap);
      expect(interp.getJitterMs()).toBe(jitterBeforeGap);

      // 0ms coalesced packet burst must also be ignored
      interp.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), t);
      expect(interp.getEffectiveDelayMs()).toBe(delayBeforeGap);
      expect(interp.getJitterMs()).toBe(jitterBeforeGap);

      // Subsequent 15Hz pacing after the background gap MUST still adapt (estimator not frozen)
      for (let i = 0; i < 30; i++) {
        t += 66.67;
        interp.push(makeSnapshot(tick++, [makePlayer({ x: tick * 5 })]), t);
      }
      expect(interp.getEffectiveDelayMs()).toBeGreaterThan(80);
    });

    it('resets adaptive jitter and delay state cleanly on reset()', () => {
      const interp = new SnapshotInterpolator(20, 75, { adaptiveDelay: true });
      let t = 1000;
      for (let i = 1; i <= 30; i++) {
        t += i % 2 === 0 ? 10 : 80;
        interp.push(makeSnapshot(i, [makePlayer({ x: i * 10 })]), t);
      }
      expect(interp.getEffectiveDelayMs()).toBeGreaterThan(95);
      expect(interp.getJitterMs()).toBeGreaterThan(15);

      interp.reset();
      expect(interp.size).toBe(0);
      expect(interp.getEffectiveDelayMs()).toBe(75);
      expect(interp.getJitterMs()).toBe(4);
    });

    it('ignores 5Hz modal/intermission snapshots (STORY_BRIEFING, PVE_TOWN, WISH_PHASE) so returning to 30Hz combat stays at 45-55ms with zero phantom jitter spike', () => {
      const interp = new SnapshotInterpolator(20, 75, { adaptiveDelay: true });

      // 1. Settle steady 30Hz Local Solo / clean server combat into 45-55ms
      let t = 1_000;
      let tick = 1;
      for (let i = 0; i < 60; i++) {
        t += 1000 / 30;
        interp.push(
          makeSnapshot(tick++, [makePlayer({ x: tick * 4 })], { phase: 'LOBBY_WARMUP' }),
          t,
        );
      }
      const settledDelay = interp.getEffectiveDelayMs();
      expect(settledDelay).toBeGreaterThanOrEqual(45);
      expect(settledDelay).toBeLessThanOrEqual(55);
      expect(interp.getJitterMs()).toBeLessThan(2);

      // 2. Spend 15 seconds across 5Hz (200ms) modal phases: STORY_BRIEFING, PVE_TOWN, WISH_PHASE
      const modalPhases: readonly GamePhase[] = ['STORY_BRIEFING', 'PVE_TOWN', 'WISH_PHASE'];
      for (const modalPhase of modalPhases) {
        for (let i = 0; i < 25; i++) {
          t += 200;
          tick += 6;
          interp.push(makeSnapshot(tick, [makePlayer({ x: 0 })], { phase: modalPhase }), t);
        }
        // Delay must NEVER creep up toward 115ms during 5Hz modal sync
        expect(interp.getEffectiveDelayMs()).toBeCloseTo(settledDelay, 5);
        expect(interp.getJitterMs()).toBeLessThan(2);
      }

      // 3. Return directly to 30Hz combat (LOBBY_WARMUP -> ROUND_INTRO -> ROUND_ACTIVE)
      const combatPhases: readonly GamePhase[] = [
        'LOBBY_WARMUP',
        'ROUND_INTRO',
        'ROUND_ACTIVE',
        'WAVE_CLEAR',
      ];
      for (const combatPhase of combatPhases) {
        for (let i = 0; i < 15; i++) {
          t += 1000 / 30;
          tick += 1;
          interp.push(makeSnapshot(tick, [makePlayer({ x: tick * 4 })], { phase: combatPhase }), t);
          expect(interp.getEffectiveDelayMs()).toBeGreaterThanOrEqual(45);
          expect(interp.getEffectiveDelayMs()).toBeLessThanOrEqual(55);
          expect(interp.getJitterMs()).toBeLessThan(3);
        }
      }

      // 4. Genuine 15Hz network pacing during ROUND_ACTIVE still ramps up cleanly
      for (let i = 0; i < 45; i++) {
        t += 66.67;
        tick += 2;
        interp.push(
          makeSnapshot(tick, [makePlayer({ x: tick * 4 })], { phase: 'ROUND_ACTIVE' }),
          t,
        );
      }
      expect(interp.getEffectiveDelayMs()).toBeGreaterThanOrEqual(90);
      expect(interp.getEffectiveDelayMs()).toBeLessThanOrEqual(115);
    });

    it('directly validates JitterEstimator and isFullRateSnapshotPhase across all phases, match tick resets, and clearAnchor()', () => {
      const fullRate: readonly GamePhase[] = [
        'LOBBY_WARMUP',
        'ROUND_INTRO',
        'ROUND_ACTIVE',
        'WAVE_CLEAR',
      ];
      const modal: readonly GamePhase[] = [
        'ROUND_END',
        'WISH_PHASE',
        'COMPILING',
        'CARD_REVEAL',
        'MATCH_AWARDS',
        'WORLD_MAP',
        'PVE_TOWN',
        'PVE_CROSSROADS',
        'STORY_BRIEFING',
        'CHAPTER_COMPLETE',
        'CAMPAIGN_VICTORY',
        'CAMPAIGN_DEFEAT',
      ];
      for (const p of fullRate) expect(isFullRateSnapshotPhase(p)).toBe(true);
      for (const p of modal) expect(isFullRateSnapshotPhase(p)).toBe(false);

      const est = new JitterEstimator(200, { minDelayMs: 45, maxDelayMs: 115 });
      // Initial delay clamped to maxDelayMs
      expect(est.getEffectiveDelayMs()).toBe(115);
      // Non-finite inputs safely ignored
      est.record(Number.NaN, 100, 'ROUND_ACTIVE');
      est.record(1, Number.POSITIVE_INFINITY, 'ROUND_ACTIVE');
      expect(est.getEffectiveDelayMs()).toBe(115);

      let t = 5_000;
      for (let i = 1; i <= 70; i++) {
        t += 1000 / 30;
        est.record(i, t, 'ROUND_ACTIVE');
      }
      expect(est.getEffectiveDelayMs()).toBeLessThan(55);

      // Backward tick jump (e.g., PLAY_AGAIN / ABORT_MATCH matchTick reset to 1) re-anchors cleanly without freezing
      t += 33.33;
      est.record(1, t, 'LOBBY_WARMUP');
      const delayOnReset = est.getEffectiveDelayMs();
      expect(delayOnReset).toBeLessThan(55);
      for (let i = 2; i <= 40; i++) {
        t += 66.67;
        est.record(i, t, 'ROUND_ACTIVE');
      }
      expect(est.getEffectiveDelayMs()).toBeGreaterThan(85);

      // clearAnchor() drops timing anchor without wiping converged delay/jitter
      const beforeClear = est.getEffectiveDelayMs();
      est.clearAnchor();
      t += 250;
      est.record(100, t, 'ROUND_ACTIVE');
      expect(est.getEffectiveDelayMs()).toBe(beforeClear);

      est.reset();
      expect(est.getEffectiveDelayMs()).toBe(115);
      expect(est.getJitterMs()).toBe(4);
    });
  });

  it('smoothly interpolates collapseBounds and collapseProgress on sameMap and snaps across mapId changes', () => {
    const interp = new SnapshotInterpolator(16, 75);
    const s1 = makeSnapshot(1, [makePlayer()], {
      arena: {
        ...makeSnapshot(1, [makePlayer()]).arena,
        mapId: 'crownhold_keep',
        collapseBounds: { left: -1200, right: 1200, top: -600, bottom: 600 },
        collapseProgress: 0.2,
      },
    });
    const s2 = makeSnapshot(2, [makePlayer()], {
      arena: {
        ...s1.arena,
        collapseBounds: { left: -800, right: 800, top: -400, bottom: 400 },
        collapseProgress: 0.6,
      },
    });
    interp.push(s1, 1000);
    interp.push(s2, 1100);

    const mid = interp.sample(1125);
    expect(mid?.alpha).toBeCloseTo(0.5, 5);
    expect(mid?.snapshot.arena.collapseBounds).toEqual({
      left: -1000,
      right: 1000,
      top: -500,
      bottom: 500,
    });
    expect(mid?.snapshot.arena.collapseProgress).toBeCloseTo(0.4, 5);

    const s3 = makeSnapshot(3, [makePlayer()], {
      arena: {
        ...s2.arena,
        mapId: 'magma_foundry',
        collapseBounds: { left: -500, right: 500, top: -250, bottom: 350 },
        collapseProgress: 0.9,
      },
    });
    interp.push(s3, 1200);
    const mapSwitch = interp.sample(1225);
    expect(mapSwitch?.snapshot.arena.collapseBounds).toEqual({
      left: -500,
      right: 500,
      top: -250,
      bottom: 350,
    });
    expect(mapSwitch?.snapshot.arena.collapseProgress).toBeCloseTo(0.9, 5);
  });
});
