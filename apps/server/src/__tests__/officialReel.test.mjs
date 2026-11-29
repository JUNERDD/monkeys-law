import { describe, expect, it } from 'vitest';
import { reelGeometry } from '../../public/site/reel-mesh.js';

describe('full-frame recording projection', () => {
  it.each([
    [393, 660, 1],
    [568, 178, 1],
    [681, 400, 2],
    [999, 530, 2],
    [1001, 530, 3],
    [1365, 710, 3],
    [1920, 210, 3],
  ])(
    'keeps each complete image inside a %d × %d screen throughout a transition',
    (width, height, slots) => {
      const model = reelGeometry(width, height, 16);
      expect(model.slots).toBe(slots);
      for (const progress of [0, 0.1, 0.5, 0.85, 1]) {
        for (let i = -1; i <= slots + 1; i++) {
          const left = model.restOffset + (i - progress) * model.pitch;
          const box = model.footprint(left);
          if (!box.width) continue;
          const first = model.column(box, 0);
          const last = model.column(box, 1);
          expect(first.x).toBeCloseTo(box.left, 8);
          expect(last.x).toBeCloseTo(box.left + box.width, 8);
          expect(first.x).toBeGreaterThanOrEqual(0);
          expect(last.x).toBeLessThanOrEqual(width + 1e-8);
          expect(last.top).toBeCloseTo(box.top, 8);
          expect(last.bottom).toBeCloseTo(box.top + box.height, 8);
          expect(last.top).toBeGreaterThanOrEqual(0);
          expect(last.bottom).toBeLessThanOrEqual(height);
          expect(first.top).toBeGreaterThanOrEqual(last.top);
          let previous = first;
          for (let j = 1; j <= model.segments; j++) {
            const column = model.column(box, j / model.segments);
            expect(column.x).toBeGreaterThan(previous.x);
            expect(column.top).toBeLessThanOrEqual(previous.top);
            expect(column.bottom).toBeGreaterThanOrEqual(previous.bottom);
            expect(column.top + column.bottom).toBeCloseTo(height, 8);
            previous = column;
          }
          // A full film retains its native pixel aspect. An edge film turns on its vertical axis.
          for (const u of [0.05, 0.5, 0.95]) {
            const delta = 1e-4;
            const dx = model.column(box, u + delta).x - model.column(box, u - delta).x;
            const h = model.column(box, u).height;
            expect(dx / (2 * delta * h)).toBeCloseTo((16 * box.span) / (9 * model.plate), 6);
            const film = model.column(box, u);
            const screen = model.column(
              { start: 0, span: width },
              (box.start + u * box.span) / width,
            );
            expect(film.x).toBeCloseTo(screen.x, 8);
            expect(film.top).toBeCloseTo(screen.top, 8);
            expect(film.bottom).toBeCloseTo(screen.bottom, 8);
          }
        }
      }
      expect(model.footprint(-model.plate / 2).span).toBeCloseTo(model.plate / 2);
      expect(model.footprint(width - model.plate / 2).span).toBeCloseTo(model.plate / 2);
      expect(model.footprint(model.restOffset).span).toBeCloseTo(model.plate);
      expect(model.footprint(-model.plate + 1).width).toBe(0);
      expect(model.footprint(width + 1).width).toBe(0);
    },
  );

  it.each([
    [1536, 700, 2],
    [390, 650, 1.57],
  ])('opens the projected band toward the right at %d × %d', (width, height, ratio) => {
    const model = reelGeometry(width, height, 16);
    const first = model.footprint(0);
    const last = model.footprint(width - model.plate);
    const leftHeight = model.column(first, 0).height;
    const rightHeight = model.column(last, 1).height;
    expect(rightHeight / leftHeight).toBeCloseTo(ratio, 8);
    const rightTop = model.column(last, 1);
    const leftTop = model.column(last, 0);
    const middle = model.column(last, 0.5);
    const t = (middle.x - leftTop.x) / (rightTop.x - leftTop.x);
    const straightTop = leftTop.top + (rightTop.top - leftTop.top) * t;
    expect(middle.top - straightTop).toBeGreaterThan(1.5);

    // The sampled silhouette accurately follows the optical curve between adjacent mesh columns.
    for (let i = 0; i < model.segments; i++) {
      const a = model.column(last, i / model.segments);
      const b = model.column(last, (i + 1) / model.segments);
      const mid = model.column(last, (i + 0.5) / model.segments);
      const fraction = (mid.x - a.x) / (b.x - a.x);
      expect(Math.abs(mid.top - (a.top + (b.top - a.top) * fraction))).toBeLessThan(0.25);
    }
  });

  it('keeps the left half nearly level and concentrates the bend at the far right', () => {
    const model = reelGeometry(1644, 700, 16);
    const span = { start: 0, span: model.width };
    const samples = Array.from({ length: 1001 }, (_, i) => model.column(span, i / 1000));
    const heights = [0.25, 0.5, 0.75, 0.925, 0.99].map(
      (x) => samples.find((point) => point.x >= x * model.width).height / samples[0].height,
    );
    const targets = [1.01, 1.06, 1.25, 1.67, 1.96];
    for (let i = 0; i < targets.length; i++) {
      expect(Math.abs(heights[i] - targets[i])).toBeLessThan(0.03);
    }
  });
});
