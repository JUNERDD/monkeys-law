import {
  PackedEntitySchema,
  PVE_MOUNT_CATALOG,
  type PackedEntity,
  type PveMountKind,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { drawHeroMount, isGroundMount } from '../render/mascot/pveMountDraw.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

function recordCanvas() {
  const calls: { method: string; args: unknown[] }[] = [];
  const target: Record<string, unknown> = { globalAlpha: 0.7 };
  const ctx = new Proxy(target, {
    get(record, key: string) {
      if (key in record) return record[key];
      return (...args: unknown[]) => calls.push({ method: key, args });
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

function mapMount(tag: PveMountKind): PackedEntity {
  return PackedEntitySchema.parse({
    id: 'pve_mount_' + tag + '_1',
    ownerModId: '__map__',
    kind: 'pve_mount',
    tag,
    radius: 24,
    x: 17,
    y: 90,
    z: 23,
    vx: 0,
    vy: 0,
    solid: false,
    color: '#887766',
    emoji: '🔥',
    ttl: 999,
  });
}

describe('grounded and ridden PvE mounts', () => {
  it('dispatches the four packed map tags to their rider artwork in the projected lane', () => {
    const speciesPaths = new Set<string>();
    for (const { id } of PVE_MOUNT_CATALOG) {
      const ground = recordCanvas();
      const ent = mapMount(id);
      drawPropOrEntity(ground.ctx, ent, 1500, 'en', undefined, true);
      expect(ground.calls).toContainEqual({ method: 'translate', args: [17, 137] });
      expect(ground.calls.some(({ method }) => method === 'fillText')).toBe(false);
      const rider = recordCanvas();
      drawHeroMount(rider.ctx, makePlayer({ mountKind: id, x: 17, y: 113, facing: 1 }), 24, 1.5);
      const local = ground.calls.slice(ground.calls.findIndex((c) => c.method === 'scale'));
      expect(local).toEqual(rider.calls.slice(rider.calls.findIndex((c) => c.method === 'scale')));
      speciesPaths.add(JSON.stringify(local));
    }
    expect(speciesPaths.size).toBe(PVE_MOUNT_CATALOG.length);
  });

  it('respects custom entity ownership, viewport culling and rider facing', () => {
    const ent = mapMount('frost_yak');
    expect(isGroundMount({ ...ent, ownerModId: 'custom_rule' })).toBe(false);
    expect(isGroundMount({ ...ent, kind: 'frost_lance' })).toBe(false);
    expect(isGroundMount({ ...ent, tag: 'unknown_mount' })).toBe(false);
    const ground = recordCanvas();
    drawPropOrEntity(ground.ctx, ent, 1000, 'en', { left: 300, right: 560, top: 0, bottom: 180 });
    expect(ground.calls).toHaveLength(0);
    const rider = recordCanvas();
    drawHeroMount(rider.ctx, makePlayer({ mountKind: 'frost_yak', facing: -1, vx: -120 }), 24, 1);
    expect(rider.calls).toContainEqual({ method: 'scale', args: [-1, 1] });
  });
});
