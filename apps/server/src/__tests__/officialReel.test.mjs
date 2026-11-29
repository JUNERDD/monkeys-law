import { describe, expect, it } from 'vitest';
import { reelGeometry } from '../../public/site/reel-mesh.js';

describe('full-frame recording carousel', () => {
  it.each([
    [393, 660, 1],
    [568, 178, 1],
    [681, 400, 2],
    [999, 530, 2],
    [1001, 530, 3],
    [1365, 710, 3],
  ])('keeps entire 16:9 frames inside a %d × %d screen', (width, height, slots) => {
    const model = reelGeometry(width, height, 16);
    expect(model.slots).toBe(slots);
    for (const progress of [0, 0.1, 0.5, 0.85, 1]) {
      for (let index = -1; index <= slots + 1; index++) {
        const left = model.restOffset + (index - progress) * model.pitch;
        const box = model.footprint(left);
        if (box.width === 0) continue;
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.left + box.width).toBeLessThanOrEqual(width);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.top + box.height).toBeLessThanOrEqual(height);
        expect(box.width / box.height).toBeCloseTo(16 / 9, 10);
        expect(box.top + box.height / 2).toBeCloseTo(height / 2, 8);
      }
    }
    const entering = model.footprint(width - model.plate / 2);
    const leaving = model.footprint(-model.plate / 2);
    expect(entering.width).toBeCloseTo(model.plate / 2);
    expect(leaving.width).toBeCloseTo(entering.width);
    expect(model.footprint(model.restOffset).width).toBeCloseTo(model.plate);
  });
});
