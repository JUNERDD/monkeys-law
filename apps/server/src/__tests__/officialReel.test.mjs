import { describe, expect, it } from 'vitest';
import { reelAspect, reelGeometry, wrapAngle } from '../../public/site/reel-geometry.js';

const count = 16;
const sizes = [
  [390, 731],
  [568, 220],
  [825, 420],
  [1280, 660],
  [1440, 813],
  [1644, 744],
  [1920, 185],
  [1, 1],
];

describe('3D recording drum', () => {
  it.each(sizes)('keeps rigid 16:9 frames that fit a %d × %d stage', (width, height) => {
    const model = reelGeometry(width, height, count);
    for (const value of [
      model.cardWidth,
      model.cardHeight,
      model.apothem,
      model.perspective,
      model.reach,
      model.cull,
      model.pixelsPerCard,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    expect(model.step).toBeCloseTo((2 * Math.PI) / count, 12);
    expect(model.cardHeight / model.cardWidth).toBeCloseTo(reelAspect, 12);
    expect(model.perspective / model.apothem).toBeCloseTo(model.viewerRatio, 12);
    expect(model.cardHeight).toBeLessThanOrEqual(model.height * 0.92 + 1e-9);
    expect(model.pixelsPerCard).toBeGreaterThan(model.cardWidth);
    expect(model.cull).toBeGreaterThan(model.reach);
    // The wall in front of the camera renders at its natural size.
    const front = model.project(0);
    expect(front.x).toBeCloseTo(0, 9);
    expect(front.scale).toBeCloseTo(1, 9);
  });

  it.each(sizes.slice(0, -1))(
    'curves symmetrically and reaches the edges at %d × %d',
    (width, height) => {
      const model = reelGeometry(width, height, count);
      let previous = -Infinity;
      for (let i = -40; i <= 40; i++) {
        const angle = (model.reach * i) / 40;
        const point = model.project(angle);
        const mirror = model.project(-angle);
        expect(point.x).toBeCloseTo(-mirror.x, 6);
        expect(point.scale).toBeCloseTo(mirror.scale, 9);
        expect(point.depth).toBeGreaterThan(0);
        expect(point.x).toBeGreaterThan(previous);
        previous = point.x;
      }
      // Frames continue to the viewport edge unless the drum would wrap behind the camera.
      expect(model.project(model.reach).x).toBeGreaterThan(width / 2 - 1.5);
      expect(model.visible(model.reach)).toBe(true);
      expect(model.visible(model.cull + 1e-6)).toBe(false);
    },
  );

  it('shows the centre frame with its neighbours on a desktop stage and one on a phone', () => {
    const desk = reelGeometry(1440, 813, count);
    expect(desk.reach / desk.step).toBeGreaterThan(1.4);
    expect(desk.cardWidth).toBeLessThan(desk.width / 2);
    const phone = reelGeometry(390, 731, count);
    expect(phone.reach / phone.step).toBeLessThan(1);
    expect(phone.cardWidth).toBeGreaterThan(phone.width * 0.55);
  });

  it('wraps every recording to its shortest angle around the drum', () => {
    const model = reelGeometry(1280, 660, count);
    for (const position of [0, 0.37, 7.5, -12.25, 40.9]) {
      for (let index = 0; index < count; index++) {
        const angle = model.angleOf(index, position);
        expect(Math.abs(angle)).toBeLessThanOrEqual(Math.PI + 1e-9);
        expect(angle).toBeCloseTo(wrapAngle((index - position) * model.step), 12);
      }
      const centred = ((Math.round(position) % count) + count) % count;
      expect(Math.abs(model.angleOf(centred, position))).toBeLessThanOrEqual(model.step / 2 + 1e-9);
    }
    expect(model.angleOf(3, 3 + count)).toBeCloseTo(0, 12);
  });

  it('resolves a click on the painted wall back to the angle under the pointer', () => {
    for (const [width, height] of sizes.slice(0, -1)) {
      const model = reelGeometry(width, height, count);
      for (const fraction of [-0.95, -0.5, -0.1, 0, 0.3, 0.8, 0.95]) {
        const angle = model.reach * fraction;
        const point = model.project(angle);
        expect(model.pick(point.x, 0)).toBeCloseTo(angle, 4);
        const half = (model.cardHeight * point.scale) / 2;
        expect(model.pick(point.x, half * 0.98)).toBeCloseTo(angle, 4);
        expect(model.pick(point.x, half * 1.05)).toBeNull();
      }
    }
  });
});
