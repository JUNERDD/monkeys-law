import { METEOR_IMPACT_GEOMETRY, type PackedEntity } from '@monkeys-law/shared';
import { describe, expect, it, vi } from 'vitest';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { extractSnapshotLights } from '../render/webgl/glSceneExtract.js';
import { makeSnapshot } from './helpers/snapshotFixtures.js';

const rock: PackedEntity = {
  id: 'eng_ev_meteor_27',
  ownerModId: '__engine__',
  kind: 'arena_meteor',
  tag: 'arena_meteor',
  shape: 'circle',
  visualKind: 'meteor',
  phase: 'active',
  x: 37,
  y: 113,
  z: 19,
  vx: -240,
  vy: 920,
  rotation: Math.atan2(560, -240),
  radius: 26,
  color: '#EF4444',
  emoji: '☄️',
  solid: false,
  ttl: 2,
};

const marker: PackedEntity = {
  ...rock,
  kind: 'meteor_reticle',
  tag: 'meteor_telegraph',
  phase: 'telegraph',
  radius: 36,
  vx: 0,
  vy: 0,
  rotation: 0,
  telegraphProgress: 0.8,
};

function canvas() {
  const calls: { op: string; args: number[] }[] = [];
  const fills: string[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(target, op: string) {
      if (op in target) return target[op];
      return (...args: number[]) => {
        calls.push({ op, args });
        if (op === 'fill') fills.push(String(target.fillStyle));
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, fills };
}

describe('meteor shower rendering through the production entity path', () => {
  it('aligns the wake with the current velocity and retains a lit basalt shell at low scale', () => {
    const high = canvas();
    const low = canvas();
    drawPropOrEntity(high.ctx, rock, 3000, 'en', undefined, true, 2);
    drawPropOrEntity(low.ctx, rock, 3000, 'en', undefined, true, 1);
    for (const view of [high, low]) {
      const angles = view.calls.filter((c) => c.op === 'rotate').map((c) => c.args[0]);
      expect(angles[0]).toBeCloseTo(Math.atan2(rock.vy, rock.vx));
      expect(angles).not.toContain(rock.rotation);
      expect(view.calls).toContainEqual({ op: 'translate', args: [37, 132] });
      expect(view.fills).toEqual(
        expect.arrayContaining(['#393039', '#76616A', '#FF924A', '#FFDEA0']),
      );
      expect(view.calls.some((c) => /Gradient|drawImage|fillText/.test(c.op))).toBe(false);
      expect(view.fills.length).toBeLessThanOrEqual(20);
    }
    expect(low.fills.length).toBeLessThan(high.fills.length);
    const small = canvas();
    drawPropOrEntity(small.ctx, { ...rock, radius: 10, vx: 240 }, 3000);
    expect(small.fills.length).toBe(low.fills.length);
    expect(small.calls.find((c) => c.op === 'rotate')?.args[0]).toBeCloseTo(Math.atan2(920, 240));
  });

  it('keeps the true blast span visible at the viewport edge, then retires the ground marker', () => {
    const view = canvas();
    const left = marker.x + METEOR_IMPACT_GEOMETRY.blastRadius - 2;
    drawPropOrEntity(
      view.ctx,
      marker,
      1000,
      'en',
      { left, right: left + 220, top: 0, bottom: 250 },
      true,
    );
    expect(view.calls).toContainEqual({
      op: 'translate',
      args: [0, -METEOR_IMPACT_GEOMETRY.markerOffsetY],
    });
    expect(view.calls).toContainEqual({
      op: 'moveTo',
      args: [-METEOR_IMPACT_GEOMETRY.blastRadius, 1],
    });
    expect(view.calls).toContainEqual({
      op: 'lineTo',
      args: [METEOR_IMPACT_GEOMETRY.blastRadius, 2],
    });
    expect(view.calls.some((c) => ['rotate', 'ellipse', 'arc'].includes(c.op))).toBe(false);
    const expired = canvas();
    drawPropOrEntity(expired.ctx, { ...marker, phase: 'active' }, 1000);
    expect(expired.fills).toHaveLength(0);
  });

  it('projects the warning light onto the same contact plane and emits no spent-marker light', () => {
    const addLight = vi.fn();
    const transform = { originX: 0, originY: 0, scale: 1, cssWidth: 1000, cssHeight: 800 };
    const sample = makeSnapshot({
      players: [],
      entities: [marker],
      arena: {
        ...makeSnapshot().arena,
        beltPlane: { groundY: 240, minZ: -140, maxZ: 140 },
        props: [],
      },
      zones: [],
    });
    extractSnapshotLights(sample, transform, 1000, new Float32Array(3), {
      addLight,
      hasLightCapacity: () => true,
    });
    expect(addLight.mock.calls.filter((c) => c[0] === marker.x).map((c) => c[1])).toEqual([
      132 - METEOR_IMPACT_GEOMETRY.markerOffsetY,
    ]);
    addLight.mockClear();
    extractSnapshotLights(
      { ...sample, entities: [{ ...marker, phase: 'active' }] },
      transform,
      1000,
      new Float32Array(3),
      { addLight, hasLightCapacity: () => true },
    );
    expect(addLight.mock.calls.some((c) => c[0] === marker.x)).toBe(false);
  });
});
