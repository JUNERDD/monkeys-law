import { describe, expect, it, vi } from 'vitest';
import {
  BinarySnapshotDecoder,
  BinarySnapshotEncoder,
  ClientMessageSchema,
  CommitSketchMessageSchema,
  DEFAULT_ROOM_CONFIG,
  SKETCH_ATTACHMENTS,
  SKETCH_KINDS,
  SKETCH_MAX_POINTS_PER_STROKE,
  SKETCH_MAX_TOTAL_POINTS,
  ServerMessageSchema,
  SketchCommitPayloadSchema,
  buildCanonicalSketchStrokes,
  computeSingleStrokeBounds,
  computeStrokesBounds,
  decodeBinarySnapshot,
  encodeBinarySnapshot,
  isFastValidSnapshotMessage,
  isSketchBrawlMode,
  normalizeStrokesForStorage,
  recognizeGamepadSketchPreset,
  recognizeSketchStrokes,
  simplifyStrokeRdp,
  synthesizeSketchStats,
  type SnapshotMessage,
} from '../index.js';
import { resampleStroke } from '../sketch/rdpSimplify.js';

describe('Ink Forge Sketchcraft recognizer, synthesizer & wire protocol', () => {
  it('recognizes horizontal ledges, vertical walls, curved reflective walls, springs, bombs, guns, and blades', () => {
    const plat = recognizeSketchStrokes([
      [
        { x: 0, y: 100 },
        { x: 60, y: 98 },
        { x: 140, y: 102 },
      ],
    ]);
    expect(plat?.kind).toBe('platform');

    const wall = recognizeSketchStrokes([
      [
        { x: 100, y: 0 },
        { x: 122, y: 60 },
        { x: 102, y: 130 },
      ],
    ]);
    expect(wall?.kind).toBe('wall');
    const wallStats = synthesizeSketchStats(wall!, false);
    expect(wallStats.construct?.canReflect).toBe(true);

    const spring = recognizeSketchStrokes([
      [
        { x: 0, y: 40 },
        { x: 35, y: 0 },
        { x: 70, y: 42 },
        { x: 105, y: 2 },
      ],
    ]);
    expect(spring?.kind).toBe('spring');

    const circle: { x: number; y: number }[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      circle.push({ x: Math.cos(a) * 44, y: Math.sin(a) * 44 });
    }
    const bomb = recognizeSketchStrokes([circle]);
    expect(bomb?.kind).toBe('explosive');
    expect(bomb?.weaponKind).toBe('bomb');

    const mine = recognizeSketchStrokes([
      circle,
      [
        { x: -18, y: -16 },
        { x: 18, y: 16 },
      ],
    ]);
    expect(mine?.kind).toBe('explosive');
    expect(mine?.attachment).toBe('fuse_mine');
    expect(mine?.weaponKind).toBe('spring_mine');

    const gun = recognizeSketchStrokes([
      [
        { x: 0, y: 60 },
        { x: 4, y: 10 },
        { x: 96, y: 10 },
      ],
    ]);
    expect(gun?.kind).toBe('ranged');

    const scopedGun = recognizeSketchStrokes([
      [
        { x: 0, y: 60 },
        { x: 4, y: 10 },
        { x: 96, y: 10 },
      ],
      [
        { x: 36, y: -12 },
        { x: 58, y: -12 },
      ],
    ]);
    expect(scopedGun?.kind).toBe('ranged');
    expect(scopedGun?.attachment).toBe('scope');
    expect(scopedGun?.weaponKind).toBe('railgun');

    const heavyHammer = recognizeSketchStrokes([
      [
        { x: 0, y: 40 },
        { x: 90, y: -25 },
      ],
      [
        { x: 75, y: -55 },
        { x: 112, y: -12 },
      ],
    ]);
    expect(heavyHammer?.kind).toBe('melee');
    expect(heavyHammer?.attachment).toBe('heavy_head');
    expect(heavyHammer?.weaponKind).toBe('hammer');
  });

  it('rejects micro-clicks and clamps extreme sizes with wall proximity discounts', () => {
    expect(
      recognizeSketchStrokes([
        [
          { x: 0, y: 0 },
          { x: 5, y: 4 },
        ],
      ]),
    ).toBeNull();

    const hugeLedge = recognizeSketchStrokes([
      [
        { x: -1500, y: 0 },
        { x: 1500, y: 2 },
      ],
    ]);
    expect(hugeLedge).not.toBeNull();
    const full = synthesizeSketchStats(hugeLedge!, false);
    const discounted = synthesizeSketchStats(hugeLedge!, true);
    expect(full.construct!.platformW).toBeLessThanOrEqual(260);
    expect(discounted.chalkCost).toBeLessThan(full.chalkCost);
    expect(discounted.peeledFromWall).toBe(true);
  });

  it('supports deterministic RDP simplification, canonical strokes, and gamepad presets', () => {
    const dense = Array.from({ length: 120 }, (_, i) => ({
      x: i * 3,
      y: Math.sin(i * 0.2) * 20,
    }));
    const simple = simplifyStrokeRdp(dense, 4, 24);
    expect(simple.length).toBeLessThanOrEqual(24);
    expect(simple.length).toBeGreaterThanOrEqual(2);

    const normalized = normalizeStrokesForStorage([dense]);
    expect(normalized[0]!.every((p) => p.x >= -1 && p.x <= 1 && p.y >= -1 && p.y <= 1)).toBe(true);

    const preset = recognizeGamepadSketchPreset(
      { kind: 'ranged', sizeRatio: 0.8, angleRad: 0, attachment: 'scope' },
      100,
      -40,
    );
    expect(preset.weaponKind).toBe('railgun');
    expect(buildCanonicalSketchStrokes('ranged', 'scope').length).toBe(2);
    expect(isSketchBrawlMode('sketch_brawl')).toBe(true);
    expect(isSketchBrawlMode(DEFAULT_ROOM_CONFIG.matchMode)).toBe(false);
  });

  it('round-trips COMMIT_SKETCH, SKETCH_DEFINED, and bin_v1 full+delta chalk/heldSketchId fields', () => {
    const commit = ClientMessageSchema.parse({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: 10, y: 20 },
          { x: 130, y: 22 },
        ],
      ],
      color: '#FDE047',
    });
    expect(commit.type).toBe('COMMIT_SKETCH');

    const defined = ServerMessageSchema.parse({
      type: 'SKETCH_DEFINED',
      sketch: {
        id: 'sk_1',
        ownerId: 'p1',
        kind: 'melee',
        attachment: 'heavy_head',
        weaponKind: 'hammer',
        color: '#FDE047',
        accentColor: '#F97316',
        sizeRatio: 0.65,
        aspectRatio: 1.8,
        peeledFromWall: true,
        strokes: buildCanonicalSketchStrokes('melee', 'heavy_head'),
      },
      peelX: 120,
      peelY: -40,
    });
    expect(defined.type).toBe('SKETCH_DEFINED');

    const snapMsg: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        tick: 42,
        roundTick: 42,
        phase: 'ROUND_ACTIVE',
        phaseTimeLeftSec: 28.5,
        round: 1,
        totalRounds: 5,
        arena: {
          mapId: 'crownhold_keep',
          blastZone: { left: -900, right: 900, top: -600, bottom: 600 },
          platforms: [
            {
              id: 'skp_sk_1',
              x: 0,
              y: 120,
              w: 150,
              h: 18,
              kind: 'crumbling',
              passThrough: true,
              vx: 0,
              vy: 0,
              state: 'intact',
              hp: 30,
              maxHp: 30,
              destructible: true,
              styleTag: 'ink_platform',
            },
          ],
          props: [],
          lavaY: null,
          suddenDeath: false,
          radius: 420,
          baseRadius: 420,
          minRadius: 160,
          shrinkWarning: false,
          bumpBorder: false,
          gravityX: 0,
          gravityY: 1180,
          frictionMult: 1,
          themeTint: null,
        },
        players: [
          {
            id: 'p1',
            name: 'Sketcher',
            color: '#EF4444',
            isBot: false,
            isHost: true,
            connected: true,
            lifecycle: 'ALIVE',
            x: 10,
            y: 20,
            vx: 0,
            vy: 0,
            aimX: 1,
            aimY: 0,
            radius: 20,
            scale: 1,
            dashing: false,
            dashCooldownRatio: 0,
            abilityCooldownRatio: 0,
            fallProgress: 0,
            score: 0,
            badgeEmoji: null,
            invertControls: false,
            slippery: false,
            impulseImmune: false,
            fighterId: 'bramble',
            damagePct: 0,
            stocks: 3,
            facing: 1,
            grounded: true,
            jumpsLeft: 2,
            actionState: 'idle',
            actionTick: 0,
            attackDir: null,
            shieldHp: 100,
            hitstunTicks: 0,
            invulnTicks: 0,
            chargeRatio: 0,
            heldItem: 'hammer',
            heldItemUses: 3,
            koType: null,
            chalk: 72.5,
            heldSketchId: 'sk_1',
          },
        ],
        entities: [],
        zones: [],
        events: [
          { k: 'sfx', id: 'chalk_peel', x: 10, y: 20 },
          { k: 'fx', preset: 'chalk_dust', x: 10, y: 20, color: '#FDE047', count: 8 },
        ],
      },
    };

    expect(isFastValidSnapshotMessage(snapMsg)).toBe(true);
    const fullBytes = encodeBinarySnapshot(snapMsg);
    const fullDecoded = decodeBinarySnapshot(fullBytes);
    expect(fullDecoded?.snapshot.players[0]?.chalk).toBe(72.5);
    expect(fullDecoded?.snapshot.players[0]?.heldSketchId).toBe('sk_1');
    expect(fullDecoded?.snapshot.arena.platforms[0]?.styleTag).toBe('ink_platform');

    const enc = new BinarySnapshotEncoder();
    const dec = new BinarySnapshotDecoder();
    const f1 = dec.decode(enc.encode(snapMsg));
    expect(f1?.message.type === 'SNAPSHOT' && f1.message.snapshot.players[0]?.chalk).toBe(72.5);
    expect(f1?.message.type === 'SNAPSHOT' && f1.message.snapshot.players[0]?.heldSketchId).toBe(
      'sk_1',
    );

    const nextSnap: SnapshotMessage = {
      type: 'SNAPSHOT',
      snapshot: {
        ...snapMsg.snapshot,
        tick: 43,
        roundTick: 43,
        players: [{ ...snapMsg.snapshot.players[0]!, chalk: 73 }],
      },
    };
    const f2 = dec.decode(enc.encode(nextSnap));
    expect(f2?.message.type === 'SNAPSHOT' && f2.message.snapshot.players[0]?.chalk).toBe(73);
    expect(f2?.message.type === 'SNAPSHOT' && f2.message.snapshot.players[0]?.heldSketchId).toBe(
      'sk_1',
    );
  });

  it('enforces SKETCH_MAX_TOTAL_POINTS (40) and rejects malformed COMMIT_SKETCH wire inputs', () => {
    const makeStroke = (count: number, offsetY = 0) =>
      Array.from({ length: count }, (_, i) => ({ x: i * 4, y: offsetY }));

    // Exactly 40 total points across 2 strokes is accepted
    const valid2x20 = [makeStroke(20, 0), makeStroke(20, 40)];
    expect(
      CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: valid2x20 }).success,
    ).toBe(true);
    expect(SketchCommitPayloadSchema.safeParse({ strokes: valid2x20 }).success).toBe(true);

    // Exactly 32 points in 1 stroke is accepted
    const valid1x32 = [makeStroke(SKETCH_MAX_POINTS_PER_STROKE, 0)];
    expect(
      CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: valid1x32 }).success,
    ).toBe(true);

    // 2 x 21 = 42 total points (> SKETCH_MAX_TOTAL_POINTS = 40) is rejected by both schemas
    const overCap2x21 = [makeStroke(21, 0), makeStroke(21, 40)];
    expect(overCap2x21[0]!.length + overCap2x21[1]!.length).toBeGreaterThan(
      SKETCH_MAX_TOTAL_POINTS,
    );
    expect(
      CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: overCap2x21 }).success,
    ).toBe(false);
    expect(SketchCommitPayloadSchema.safeParse({ strokes: overCap2x21 }).success).toBe(false);
    expect(
      ClientMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: overCap2x21 }).success,
    ).toBe(false);

    // 32 + 9 = 41 total points is also rejected
    const overCap32Plus9 = [makeStroke(32, 0), makeStroke(9, 40)];
    expect(
      CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: overCap32Plus9 })
        .success,
    ).toBe(false);
    expect(SketchCommitPayloadSchema.safeParse({ strokes: overCap32Plus9 }).success).toBe(false);

    // Malformed wire payloads are rejected
    expect(CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH' }).success).toBe(false);
    expect(SketchCommitPayloadSchema.safeParse({}).success).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({ type: 'COMMIT_SKETCH', strokes: [] }).success,
    ).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({
        type: 'COMMIT_SKETCH',
        strokes: [[{ x: 0, y: 0 }]],
      }).success,
    ).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({
        type: 'COMMIT_SKETCH',
        strokes: [
          [
            { x: -9999, y: 0 },
            { x: 100, y: 0 },
          ],
        ],
      }).success,
    ).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({
        type: 'COMMIT_SKETCH',
        strokes: [
          [
            { x: Number.NaN, y: 0 },
            { x: 100, y: 0 },
          ],
        ],
      }).success,
    ).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({
        type: 'COMMIT_SKETCH',
        strokes: [makeStroke(2, 0)],
        color: 'not-a-hex',
      }).success,
    ).toBe(false);
    expect(
      CommitSketchMessageSchema.safeParse({
        type: 'COMMIT_SKETCH',
        gamepadPreset: { kind: 'platform', sizeRatio: -0.2, angleRad: 0 },
      }).success,
    ).toBe(false);
  });

  it('returns precomputed deeply-frozen reference-identical canonical strokes with zero trig calls', () => {
    const cosSpy = vi.spyOn(Math, 'cos');
    const sinSpy = vi.spyOn(Math, 'sin');
    try {
      for (const kind of SKETCH_KINDS) {
        for (const attachment of SKETCH_ATTACHMENTS) {
          const first = buildCanonicalSketchStrokes(kind, attachment);
          const second = buildCanonicalSketchStrokes(kind, attachment);
          expect(first).toBe(second);
          expect(Object.isFrozen(first)).toBe(true);
          expect(first.length).toBeGreaterThanOrEqual(1);
          for (const stroke of first) {
            expect(Object.isFrozen(stroke)).toBe(true);
            expect(stroke.length).toBeGreaterThanOrEqual(2);
            for (const pt of stroke) {
              expect(Object.isFrozen(pt)).toBe(true);
            }
          }
        }
      }
      expect(cosSpy).not.toHaveBeenCalled();
      expect(sinSpy).not.toHaveBeenCalled();
    } finally {
      cosSpy.mockRestore();
      sinSpy.mockRestore();
    }
  });

  it('computes single-stroke bounds and recognizes 2-stroke ranged and all gamepad presets', () => {
    const stroke = [
      { x: -20, y: 10 },
      { x: 80, y: 50 },
    ];
    expect(computeSingleStrokeBounds(stroke)).toEqual(computeStrokesBounds([stroke]));
    expect(computeSingleStrokeBounds([])).toEqual({
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      width: 0,
      height: 0,
      centerX: 0,
      centerY: 0,
    });

    // Two-stroke horizontal barrel + vertical grip below => ranged
    const twoStrokeGun = recognizeSketchStrokes([
      [
        { x: 0, y: 10 },
        { x: 110, y: 10 },
      ],
      [
        { x: 18, y: 12 },
        { x: 18, y: 66 },
      ],
    ]);
    expect(twoStrokeGun?.kind).toBe('ranged');

    for (const kind of SKETCH_KINDS) {
      const rec = recognizeGamepadSketchPreset({ kind, sizeRatio: 0.5, angleRad: 0 }, 10, 20);
      expect(rec.kind).toBe(kind);
      expect(rec.bounds.centerX).toBe(10);
      expect(rec.bounds.centerY).toBe(20);
      expect(rec.bounds.width).toBeGreaterThan(0);
      expect(rec.bounds.height).toBeGreaterThan(0);
    }
  });

  it('resamples dense polylines, degenerate zero-length strokes, and clamped maxPoints < 2', () => {
    // (a) Dense high-amplitude zigzag where RDP retains more points than maxPoints -> resamples to exact maxPoints
    const denseZigzag = Array.from({ length: 40 }, (_, i) => ({
      x: i * 10,
      y: i % 2 === 0 ? 0 : 40,
    }));
    const rdpUnbounded = simplifyStrokeRdp(denseZigzag, 0.5, 100);
    expect(rdpUnbounded.length).toBeGreaterThan(10);

    const rdpDownsampled = simplifyStrokeRdp(denseZigzag, 0.5, 10);
    expect(rdpDownsampled).toHaveLength(10);
    expect(rdpDownsampled[0]).toEqual(denseZigzag[0]);
    expect(rdpDownsampled[rdpDownsampled.length - 1]).toEqual(denseZigzag[denseZigzag.length - 1]);

    // Direct resampleStroke downsampling on a straight multi-segment polyline preserves endpoints & uniform step
    const straight = [
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
      { x: 75, y: 0 },
      { x: 100, y: 0 },
    ];
    const resampled = resampleStroke(straight, 6);
    expect(resampled).toHaveLength(6);
    expect(resampled[0]).toEqual({ x: 0, y: 0 });
    expect(resampled[5]).toEqual({ x: 100, y: 0 });
    expect(resampled.map((p) => Math.round(p.x))).toEqual([0, 20, 40, 60, 80, 100]);

    // (b) Degenerate zero-length / identical-point / single-point / empty strokes (totalLen <= 1e-4)
    const identical = [
      { x: 12, y: -7 },
      { x: 12, y: -7 },
      { x: 12, y: -7 },
      { x: 12, y: -7 },
    ];
    expect(resampleStroke(identical, 8)).toEqual([
      { x: 12, y: -7 },
      { x: 12, y: -7 },
    ]);

    const subEpsilon = [
      { x: 5, y: 5 },
      { x: 5 + 1e-5, y: 5 },
      { x: 5 + 2e-5, y: 5 },
    ];
    expect(resampleStroke(subEpsilon, 6)).toEqual([
      { x: 5, y: 5 },
      { x: 5 + 2e-5, y: 5 },
    ]);

    expect(resampleStroke([{ x: 4, y: 9 }], 5)).toEqual([
      { x: 4, y: 9 },
      { x: 4, y: 9 },
    ]);
    expect(resampleStroke([], 5)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);

    // (c) maxPoints < 2 clamps to 2 points preserving endpoints
    for (const targetCount of [1, 0, -5]) {
      const clamped = resampleStroke(denseZigzag, targetCount);
      expect(clamped).toHaveLength(2);
      expect(clamped[0]).toEqual(denseZigzag[0]);
      expect(clamped[1]).toEqual(denseZigzag[denseZigzag.length - 1]);
    }
    const rdpClamped = simplifyStrokeRdp(denseZigzag, 0.5, 1);
    expect(rdpClamped).toHaveLength(2);
    expect(rdpClamped[0]).toEqual(denseZigzag[0]);
    expect(rdpClamped[1]).toEqual(denseZigzag[denseZigzag.length - 1]);
  });
});
