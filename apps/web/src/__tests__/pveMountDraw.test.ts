import {
  PackedEntitySchema,
  PVE_MOUNT_CATALOG,
  type PackedEntity,
  type PveMountKind,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { drawHeroMount, isGroundMount } from '../render/mascot/pveMountDraw.js';
import { drawPlayersLayer } from '../render/mascot/mascotLayer.js';
import { MascotSpringStore } from '../render/mascot/mascotSprings.js';
import { drawPropOrEntity } from '../render/props/stagePickupDraw.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';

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
      const player = makePlayer({ mountKind: id, x: 17 - 7 * 1.27, y: 113, facing: 1 });
      drawHeroMount(rider.ctx, player, 24, 1.5);
      const local = ground.calls.slice(ground.calls.findIndex((c) => c.method === 'scale') + 1, -1);
      const afterScale = rider.calls.findIndex((c) => c.method === 'scale') + 1;
      expect(local).toEqual(rider.calls.slice(afterScale, afterScale + local.length));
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
    const scale = rider.calls.find((c) => c.method === 'scale')!.args as number[];
    expect(scale[0]).toBe(-scale[1]!);
  });

  it('seats the moving fighter on each spine above the shared projected footing in both directions', () => {
    const arena = {
      ...makeSnapshot().arena,
      beltPlane: { minZ: -120, maxZ: 120, groundY: 220, biomeTheme: 'keep' as const },
    };
    for (const { id } of PVE_MOUNT_CATALOG) {
      for (const facing of [-1, 1] as const) {
        const z = facing * 50;
        const p = makePlayer({
          x: 107,
          y: 198,
          z,
          facing,
          vx: 200 * facing,
          mountKind: id,
          team: 'heroes',
        });
        const groundY = arena.beltPlane.groundY + z;
        const { ctx, calls } = recordCanvas();
        drawPlayersLayer(
          ctx,
          [p],
          arena,
          new MascotSpringStore(),
          920,
          null,
          undefined,
          undefined,
          1,
          false,
          true,
        );
        const foot = calls.find((c) => c.method === 'translate' && c.args[1] === groundY);
        expect(Math.sign(Number(foot?.args[0]) - p.x)).toBe(facing);
        expect(
          calls.some((c) => c.method === 'ellipse' && c.args[0] === p.x && c.args[1] === groundY),
        ).toBe(true);
        const body = calls.find((c) => c.method === 'translate' && c.args[0] === p.x);
        const legScale = p.radius * (1 + z * 0.00045);
        const torso = Number(body?.args[1]);
        const hip = torso + legScale * 0.71;
        const boot = torso + legScale * 1.21;
        expect(groundY - hip).toBeGreaterThan(legScale * 0.96);
        expect(groundY - hip).toBeLessThan(legScale * 1.45);
        expect(boot).toBeGreaterThan(hip);
        expect(boot).toBeLessThan(groundY - legScale * 0.45);
      }
    }
  });
});
