import type { PackedPlayer } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArenaCamera } from '../render/arena/arenaCamera.js';
import { clearMagnifierPortraitCache } from '../render/arena/magnifierPortraitCache.js';
import { drawOffScreenMagnifiers } from '../render/arena/offscreenMagnifiers.js';
import { arenaAssets } from '../render/arenaAssets.js';
import { makePlayer } from './helpers/snapshotFixtures.js';

class PortraitCanvas {
  readonly paint = { beginPath: vi.fn(), arc: vi.fn(), clip: vi.fn(), drawImage: vi.fn() };
  readonly getContext = vi.fn(() => this.paint);

  constructor(
    public width: number,
    public height: number,
  ) {}
}

function installSoftwareCanvas() {
  const surfaces: PortraitCanvas[] = [];
  vi.stubGlobal(
    'OffscreenCanvas',
    class extends PortraitCanvas {
      constructor(width: number, height: number) {
        super(width, height);
        surfaces.push(this);
      }
    },
  );
  return surfaces;
}

function createArena() {
  const camera = new ArenaCamera();
  const fills: Array<{ radius: number; color: string }> = [];
  let pathRadius = 0;
  const scene = {
    canvas: { width: camera.width * 2 },
    fillStyle: '',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'low',
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    roundRect: vi.fn(),
    fillText: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    beginPath() {
      pathRadius = 0;
    },
    arc(_x: number, _y: number, radius: number) {
      pathRadius = radius;
    },
    fill() {
      if (pathRadius) fills.push({ radius: pathRadius, color: scene.fillStyle });
    },
  };
  const ctx = scene as unknown as CanvasRenderingContext2D;
  const draw = (players: PackedPlayer[], simplify = false) =>
    drawOffScreenMagnifiers(ctx, camera, players, 0, true, simplify);
  return { camera, ctx, scene, draw, fills };
}

const fighter = makePlayer({ x: 4000 });
const boss = makePlayer({ x: -4000, team: 'enemies', role: 'boss', enemyKind: 'warden_crag' });
const sourceImage = () => ({ width: 512, height: 512 }) as ImageBitmap;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('off-screen magnifier portraits', () => {
  it('clips the fighter and boss portraits in software once at the scene DPR', () => {
    const surfaces = installSoftwareCanvas();
    const { scene, draw } = createArena();
    const heroImage = sourceImage();
    const bossImage = sourceImage();
    vi.spyOn(arenaAssets, 'getFighterPortrait').mockReturnValue(heroImage);
    vi.spyOn(arenaAssets, 'getBossPortrait').mockReturnValue(bossImage);
    draw([fighter, boss]);
    draw([fighter, boss]);

    expect(surfaces).toHaveLength(2);
    for (const [index, radius, source] of [
      [0, 21, heroImage],
      [1, 24, bossImage],
    ] as const) {
      const surface = surfaces[index]!;
      const pixels = radius * 4;
      expect([surface.width, surface.height]).toEqual([pixels, pixels]);
      expect(surface.getContext).toHaveBeenCalledExactlyOnceWith('2d', {
        willReadFrequently: true,
      });
      expect(surface.paint.arc).toHaveBeenCalledExactlyOnceWith(
        pixels / 2,
        pixels / 2,
        pixels / 2,
        0,
        Math.PI * 2,
      );
      expect(surface.paint.clip).toHaveBeenCalledTimes(1);
      expect(surface.paint.drawImage).toHaveBeenCalledExactlyOnceWith(source, 0, 0, pixels, pixels);
      expect(scene.drawImage).toHaveBeenNthCalledWith(
        index + 1,
        surface,
        -radius,
        -radius,
        radius * 2,
        radius * 2,
      );
      expect(scene.drawImage).toHaveBeenNthCalledWith(
        index + 3,
        surface,
        -radius,
        -radius,
        radius * 2,
        radius * 2,
      );
    }
    expect(scene.clip).not.toHaveBeenCalled();
  });

  it('draws a face until its own portrait is ready and uses one unmasked draw on low quality', () => {
    const surfaces = installSoftwareCanvas();
    const { scene, draw } = createArena();
    const heroImage = sourceImage();
    const fighterLookup = vi.spyOn(arenaAssets, 'getFighterPortrait').mockReturnValue(null);
    const bossLookup = vi.spyOn(arenaAssets, 'getBossPortrait').mockReturnValue(null);
    const cached = vi.spyOn(arenaAssets, 'getReadyPortrait').mockReturnValue(null);
    draw([fighter, boss], true);
    expect(cached).toHaveBeenCalledTimes(2);
    expect(fighterLookup).not.toHaveBeenCalled();
    expect(bossLookup).not.toHaveBeenCalled();
    draw([fighter, boss]);
    expect(scene.quadraticCurveTo).toHaveBeenCalled();
    expect(scene.drawImage).not.toHaveBeenCalled();
    expect(surfaces).toHaveLength(0);

    fighterLookup.mockReturnValue(heroImage);
    draw([boss, fighter]);
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]!.paint.drawImage).toHaveBeenCalledExactlyOnceWith(heroImage, 0, 0, 84, 84);
    cached.mockReturnValue(heroImage);
    draw([fighter], true);
    const halfSize = 23 * Math.SQRT1_2;
    expect(scene.drawImage).toHaveBeenLastCalledWith(
      heroImage,
      -halfSize,
      -halfSize,
      halfSize * 2,
      halfSize * 2,
    );
    expect(surfaces).toHaveLength(1);
    expect(scene.clip).not.toHaveBeenCalled();
  });

  it('releases evicted and cleared surfaces independently for each scene, including resized versions', () => {
    const surfaces = installSoftwareCanvas();
    const a = createArena();
    const b = createArena();
    const lookup = vi.spyOn(arenaAssets, 'getFighterPortrait').mockReturnValue(sourceImage());
    a.draw([fighter]);
    b.draw([fighter]);
    a.scene.canvas.width = a.camera.width * 1.125;
    a.draw([fighter]);
    expect(surfaces.map((surface) => surface.width)).toEqual([84, 84, 47]);
    for (let i = 0; i < 15; i++) {
      lookup.mockReturnValue(sourceImage());
      a.draw([fighter]);
    }
    expect(surfaces[0]).toMatchObject({ width: 0, height: 0 });
    expect(surfaces[2]).toMatchObject({ width: 47, height: 47 });
    clearMagnifierPortraitCache(a.ctx);
    clearMagnifierPortraitCache(a.ctx);
    expect(surfaces.slice(2).every((surface) => !surface.width && !surface.height)).toBe(true);
    expect(surfaces[1]).toMatchObject({ width: 84, height: 84 });
    a.draw([fighter]);
    expect(surfaces.at(-1)).toMatchObject({ width: 47, height: 47 });
  });

  it('keeps the clipped live portrait if no offscreen context is available', () => {
    vi.stubGlobal('OffscreenCanvas', undefined);
    vi.stubGlobal('document', undefined);
    const { scene, draw } = createArena();
    const image = sourceImage();
    vi.spyOn(arenaAssets, 'getFighterPortrait').mockReturnValue(image);
    draw([fighter]);
    expect(scene.clip).toHaveBeenCalledTimes(1);
    expect(scene.drawImage).toHaveBeenCalledExactlyOnceWith(image, -21, -21, 42, 42);
  });
});
