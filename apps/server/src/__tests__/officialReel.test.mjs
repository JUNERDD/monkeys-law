import { describe, expect, it } from 'vitest';
import { reelGeometry, reelSegments } from '../../public/site/reel-geometry.js';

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
        let previousX = -Infinity;
        for (const { top, bottom } of pose.columns) {
          expect(top.x).toBeGreaterThanOrEqual(previousX);
          expect(bottom.x).toBe(top.x);
          expect(top.y + bottom.y).toBeCloseTo(height, 8);
          expect(top.w).toBeCloseTo(model.cameraZ - top.worldZ, 8);
          expect(top.u).toBe(bottom.u);
          expect(top.v).toBe(0);
          expect(bottom.v).toBe(1);
          previousX = top.x;
        }
      }
      expect(front).toBeGreaterThanOrEqual(width >= 1000 ? 3 : 1);
      expect(front).toBeLessThan(8);
    }
  });

  it('projects a rigid rotating source through the panoramic lens', () => {
    const model = reelGeometry(1365, 680, count);
    const pose = model.project(0, 0.37);
    const [left, right] = pose.corners;
    const mid = pose.columns[reelSegments / 2].top;
    expect(Math.abs(left.w - right.w)).toBeGreaterThan(30);
    expect(distance(left, mid)).toBeCloseTo(160, 8);
    expect(Math.abs(mid.x - (left.x + right.x) / 2)).toBeGreaterThan(3);
    const again = model.project(0, count + 0.37);
    expect(again.corners[0].x).toBeCloseTo(left.x, 8);
    const columns = pose.corners;
    expect(model.project(0, 0.38, pose)).toBe(pose);
    expect(pose.corners).toBe(columns);
    expect(Math.abs(pose.corners[0].x - again.corners[0].x)).toBeLessThan(10);
  });

  it('opens the right edge of the panorama while the left shoulder stays nearly level', () => {
    const desk = reelGeometry(1644, 744, count);
    const stations = [
      [0.02, 0.163],
      [0.25, 0.164],
      [0.5, 0.171],
      [0.75, 0.203],
      [0.875, 0.245],
      [0.99, 0.319],
    ];
    for (const phase of [0, 0.2, 0.5, 0.8]) {
      const poses = Array.from({ length: count }, (_, i) => desk.project(i, phase)).filter(
        (p) => p.visible,
      );
      const samples = poses.flatMap((p) => p.columns).sort((a, b) => a.top.x - b.top.x);
      for (const [fraction, heightRatio] of stations) {
        const x = fraction * desk.width;
        const i = samples.findIndex((col) => col.top.x >= x);
        const a = samples[i - 1];
        const b = samples[i];
        const t = (x - a.top.x) / (b.top.x - a.top.x);
        const h = desk.height - 2 * (a.top.y + (b.top.y - a.top.y) * t);
        expect(Math.abs(h / desk.width - heightRatio)).toBeLessThan(0.003);
      }
      if (phase === 0) {
        expect(poses).toHaveLength(3);
        expect(poses[1].left / desk.width).toBeCloseTo(0.295, 2);
        expect(poses[2].left / desk.width).toBeCloseTo(0.603, 2);
        const right = poses[2];
        const topCenter = right.columns[reelSegments / 2].top;
        const [tl, tr] = right.corners;
        const chord = tl.y + ((tr.y - tl.y) * (topCenter.x - tl.x)) / (tr.x - tl.x);
        expect(topCenter.y - chord).toBeGreaterThan(15);
      }
    }
    const phone = reelGeometry(390, 731, count);
    expect(phone.project(0, 0).width).toBeGreaterThan(phone.width * 0.9);
  });

  it('fills a short landscape display with two full recordings and their turning neighbours', () => {
    const model = reelGeometry(568, 210, count);
    const visibles = Array.from({ length: count }, (_, i) => model.project(i, 0))
      .filter((pose) => pose.visible)
      .sort((a, b) => a.left - b.left);
    expect(visibles).toHaveLength(4);
    expect(visibles[0].left).toBeLessThan(2);
    expect(visibles[3].left + visibles[3].width).toBeGreaterThan(566);
    expect(visibles[1].width).toBeGreaterThan(220);
    expect(visibles[2].width).toBeGreaterThan(220);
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
