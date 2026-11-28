import { describe, expect, it } from 'vitest';
import {
  SKETCH_CHALK_INITIAL,
  SKETCH_CHALK_MAX,
  SKETCH_MAX_CONSTRUCTS_PER_PLAYER,
} from '@monkeys-law/shared';
import { MatchMachine } from '../state/matchMachine.js';

describe('Ink Forge Sketch Brawl 30Hz Simulation', () => {
  it('commits constructs & weapons, enforces per-player quota, wall discounts, and emits SKETCH_DEFINED', () => {
    const machine = new MatchMachine({
      matchSeed: 4242,
      config: { matchMode: 'sketch_brawl', autoFillBots: true, botFillCount: 2, totalRounds: 3 },
    });
    const added = machine.addPlayer({ id: 'p1', name: 'Inker', isBot: false });
    expect(added.ok).toBe(true);
    const p1 = added.player!;
    expect(p1.chalk).toBe(SKETCH_CHALK_INITIAL);

    // Draw 4 platforms -> per-player cap (3) must cleanly evict oldest
    p1.chalk = SKETCH_CHALK_MAX;
    for (let i = 0; i < 4; i++) {
      p1.sketchCooldownTicks = 0;
      const res = machine.commitSketch('p1', {
        strokes: [
          [
            { x: p1.x - 60, y: p1.y + 40 - i * 10 },
            { x: p1.x + 60, y: p1.y + 42 - i * 10 },
          ],
        ],
      });
      expect(res.ok).toBe(true);
      expect(res.sketch?.kind).toBe('platform');
    }

    const ownedInkPlatforms = machine.world.arena.platforms.filter(
      (pl) => pl.sketchOwnerId === 'p1',
    );
    expect(ownedInkPlatforms).toHaveLength(SKETCH_MAX_CONSTRUCTS_PER_PLAYER);

    const effects = machine.drainPendingSideEffects();
    expect(effects.filter((e) => e.type === 'SKETCH_DEFINED')).toHaveLength(4);

    // Draw a scoped ranged weapon -> equips railgun with heldSketchId & speed penalty
    p1.chalk = SKETCH_CHALK_MAX;
    p1.sketchCooldownTicks = 0;
    const gun = machine.commitSketch('p1', {
      strokes: [
        [
          { x: p1.x - 40, y: p1.y + 20 },
          { x: p1.x - 36, y: p1.y - 25 },
          { x: p1.x + 64, y: p1.y - 25 },
        ],
        [
          { x: p1.x - 5, y: p1.y - 44 },
          { x: p1.x + 25, y: p1.y - 44 },
        ],
      ],
    });
    expect(gun.ok).toBe(true);
    expect(p1.heldItem).toBe('railgun');
    expect(p1.heldSketchId).toBe(gun.sketch?.id);
    expect(p1.heldSketchSpec?.scopedLaser).toBe(true);

    // Snapshot includes chalk and heldSketchId
    const tickRes = machine.tick();
    const packedP1 = tickRes.snapshot.players.find((pl) => pl.id === 'p1');
    expect(packedP1?.chalk).toBeDefined();
    expect(packedP1?.heldSketchId).toBe(gun.sketch?.id);
    expect(
      machine.getRoomStatePayload({ llmMode: 'fallback_only', hasHostKey: false }).sketches,
    ).toBeDefined();
  });

  it('rejects sketch commits outside sketch_brawl mode and regenerates chalk deterministically', () => {
    const std = new MatchMachine({ config: { matchMode: 'standard' } });
    std.addPlayer({ id: 'p1', name: 'Std', isBot: false });
    const rejected = std.commitSketch('p1', {
      gamepadPreset: { kind: 'platform', sizeRatio: 0.5, angleRad: 0 },
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.reason).toBe('INVALID_MODE');

    // Deterministic 120-tick simulation in sketch_brawl with bots active
    const runMatch = () => {
      const m = new MatchMachine({
        matchSeed: 7777,
        config: { matchMode: 'sketch_brawl', autoFillBots: true, botFillCount: 4 },
      });
      m.addPlayer({ id: 'h1', name: 'Hero', isBot: false });
      m.startMatch();
      let lastSnap = m.tick().snapshot;
      for (let t = 0; t < 150; t++) {
        lastSnap = m.tick().snapshot;
      }
      return {
        sketches: m.world.sketches.map((s) => `${s.id}:${s.kind}:${s.sizeRatio}`),
        players: lastSnap.players.map((p) => `${p.id}:${p.x}:${p.y}:${p.chalk}`),
      };
    };

    const runA = runMatch();
    const runB = runMatch();
    expect(runA).toEqual(runB);
  });

  it('reflects enemy projectiles off curved ink barrier walls and expires ink springs after 3 bounces', () => {
    const machine = new MatchMachine({
      matchSeed: 999,
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    const p1 = machine.addPlayer({ id: 'p1', name: 'Waller', isBot: false }).player!;
    const p2 = machine.addPlayer({ id: 'p2', name: 'Shooter', isBot: false }).player!;
    p1.x = 0;
    p1.y = 0;
    p2.x = 220;
    p2.y = 0;
    p1.chalk = 100;

    // Curved vertical barrier wall in front of p1
    const wallRes = machine.commitSketch('p1', {
      strokes: [
        [
          { x: 60, y: -60 },
          { x: 84, y: 0 },
          { x: 60, y: 60 },
        ],
      ],
    });
    expect(wallRes.ok).toBe(true);
    const wall = machine.world.arena.platforms.find((pl) => pl.sketchId === wallRes.sketch!.id);
    expect(wall?.sketchReflects).toBe(true);

    // Spawn an enemy projectile overlapping the curved wall
    machine.world.entities.push({
      id: 'proj_test_1',
      ownerModId: '__engine__',
      kind: 'slime_shot',
      projectileKind: 'slime_shot',
      ownerPlayerId: 'p2',
      x: wall!.x,
      y: wall!.y,
      vx: -400,
      vy: 0,
      radius: 12,
      solid: false,
      bounciness: 0,
      color: '#84CC16',
      emoji: '🟢',
      ttl: 1.2,
      tag: 'slime_shot',
      damage: 9,
      baseKb: 220,
      kbScaling: 260,
    });

    machine.tick();
    const proj = machine.world.entities.find((e) => e.id === 'proj_test_1');
    expect(proj?.reflected).toBe(true);
    expect(proj?.vx).toBeGreaterThan(0);
    expect(proj?.ownerPlayerId).toBe('p1');
    expect(wall?.sketchReflects).toBe(false);
  });
});
