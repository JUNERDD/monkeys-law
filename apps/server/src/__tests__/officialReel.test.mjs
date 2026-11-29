import { describe, expect, it } from 'vitest';
import { reelGeometry } from '../../public/site/reel-geometry.js';

const count = 16;
const distance = (a, b) =>
  Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY, a.worldZ - b.worldZ);

describe('3D recording carousel', () => {
  it.each([
    [390, 731],
    [568, 220],
    [825, 420],
    [1280, 660],
    [1644, 744],
    [1920, 185],
  ])('keeps the complete featured rectangle in view at %d × %d', (width, height) => {
    const model = reelGeometry(width, height, count);
    const selectedSlot = Math.floor((model.slots - 1) / 2);
    for (const phase of [0, 0.13, 0.5, 0.89, 4.75, -32.625]) {
      const main = (((Math.round(phase) + selectedSlot) % count) + count) % count;
      let front = 0;
      for (let i = 0; i < count; i++) {
        const pose = model.project(i, phase);
        const [tl, tr, br, bl] = pose.corners;
        expect(pose.corners.map((p) => [p.u, p.v])).toEqual([
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]);
        expect(distance(tl, tr)).toBeCloseTo(320, 8);
        expect(distance(tr, br)).toBeCloseTo(180, 8);
        expect(distance(bl, br)).toBeCloseTo(320, 8);
        expect(distance(tl, br)).toBeCloseTo(Math.hypot(320, 180), 8);
        const centerX = (tl.worldX + tr.worldX) / 2;
        const centerZ = (tl.worldZ + tr.worldZ) / 2;
        expect(Math.hypot(centerX, centerZ)).toBeCloseTo(model.radius, 8);
        // The horizontal frame edge is perpendicular to the radius (a tangent plane).
        expect(centerX * (tr.worldX - tl.worldX) + centerZ * (tr.worldZ - tl.worldZ)).toBeCloseTo(
          0,
          6,
        );
        expect(pose.frontFacing).toBe(model.cameraZ * Math.cos(pose.angle) > model.radius);
        expect(pose.visible).toBe(pose.frontFacing);
        if (i === main) expect(pose.visible).toBe(true);
        if (!pose.visible) continue;
        front++;
        for (const p of pose.corners) {
          expect(p.w).toBeGreaterThan(0);
          expect(Math.abs(p.clipZ / p.w)).toBeLessThan(1);
          expect((width / 2) * (1 + p.clipX / p.w)).toBeCloseTo(p.x, 8);
          expect((height / 2) * (1 - p.clipY / p.w)).toBeCloseTo(p.y, 8);
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(width);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(height);
        }
        expect((bl.y - tl.y) * tl.w).toBeCloseTo(model.focal * 180, 6);
        expect((br.y - tr.y) * tr.w).toBeCloseTo(model.focal * 180, 6);
      }
      expect(front).toBeGreaterThanOrEqual(width >= 1000 ? 3 : 1);
      expect(front).toBeLessThan(8);
    }
  });

  it('projects straight card edges with real perspective and continuous rotation', () => {
    const model = reelGeometry(1365, 680, count);
    const pose = model.project(0, 0.37);
    const [left, right] = pose.corners;
    expect(Math.abs(left.w - right.w)).toBeGreaterThan(30);
    // The projected midpoint of a world-space line differs from its screen-space average.
    const mid = model.width * 0.5 * (1 + (left.clipX + right.clipX) / (left.w + right.w));
    expect(Math.abs(mid - (left.x + right.x) / 2)).toBeGreaterThan(3);
    const again = model.project(0, count + 0.37);
    expect(again.corners[0].x).toBeCloseTo(left.x, 8);
    const columns = pose.corners;
    expect(model.project(0, 0.38, pose)).toBe(pose);
    expect(pose.corners).toBe(columns);
    expect(Math.abs(pose.corners[0].x - again.corners[0].x)).toBeLessThan(10);
  });

  it('frames one large mobile recording and several visible desktop planes', () => {
    const phone = reelGeometry(390, 731, count);
    expect(phone.project(0, 0).width).toBeGreaterThan(phone.width * 0.7);
    const desk = reelGeometry(1644, 744, count);
    const poses = Array.from({ length: count }, (_, i) => desk.project(i, 0)).filter(
      (p) => p.visible,
    );
    expect(poses.length).toBeGreaterThanOrEqual(4);
    const nearest = poses.reduce((a, b) => (a.depth < b.depth ? a : b));
    expect(nearest.left + nearest.width / 2).toBeGreaterThan(desk.width / 2);
    const far = poses.reduce((a, b) => (a.depth > b.depth ? a : b));
    expect(nearest.height / far.height).toBeGreaterThan(1.4);
    expect(far.facing).toBeLessThan(nearest.facing);
  });

  it('turns a panel edge-on at the tangent before culling its back', () => {
    const model = reelGeometry(1365, 680, count);
    const tangent = Math.acos(model.radius / model.cameraZ);
    const start = model.project(1, 0).angle;
    const facing = (angle) => model.project(1, ((start - angle) * count) / (2 * Math.PI));
    const approaching = facing(tangent - 0.01);
    const edge = facing(tangent - 0.0001);
    expect(approaching.frontFacing).toBe(true);
    expect(edge.width).toBeLessThan(approaching.width * 0.02);
    expect(edge.height).toBeGreaterThan(100);
    expect(facing(tangent + 0.0001).visible).toBe(false);
  });
});
