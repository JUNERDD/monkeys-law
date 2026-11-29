import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearGradientFloatTextCache } from '../render/arena/gradientFloatText.js';
import { drawParticlesAndFloats } from '../render/arena/particleDraw.js';
import { getVramLedgerStats, purgeVramLedger } from '../render/vramBudget.js';

class TextCanvas {
  readonly stops = vi.fn();
  readonly ctx = {
    canvas: this,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineJoin: '',
    lineWidth: 0,
    strokeStyle: '',
    measureText: vi.fn((text: string) => ({
      actualBoundingBoxLeft: text.length * 6,
      actualBoundingBoxRight: text.length * 6,
      actualBoundingBoxAscent: 13,
      actualBoundingBoxDescent: 11,
    })),
    setTransform: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: this.stops })),
  };
  readonly getContext = vi.fn(() => this.ctx);
  constructor(
    public width: number,
    public height: number,
  ) {}
}

function installSoftwareCanvas() {
  const surfaces: TextCanvas[] = [];
  vi.stubGlobal(
    'OffscreenCanvas',
    class extends TextCanvas {
      constructor(width: number, height: number) {
        super(width, height);
        surfaces.push(this);
      }
    },
  );
  return surfaces;
}

function createStage() {
  const alphas: number[] = [];
  const stage = {
    canvas: { width: 640, height: 480 },
    drawImage: vi.fn((..._args: unknown[]) => {
      alphas.push(stage.globalAlpha);
    }),
    strokeText: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    fillStyle: '',
    globalAlpha: 1,
  };
  const ctx = stage as unknown as CanvasRenderingContext2D;
  const draw = (text: string, age = 0) =>
    drawParticlesAndFloats(ctx, [], [{ text, color: '#57C8E7', x: 137, y: 245, age, life: 1 }]);
  return { stage, ctx, draw, alphas };
}

afterEach(() => vi.unstubAllGlobals());

describe('gradient combat text', () => {
  it('rasterizes ink and gradient once in software and retains separate shadow, stroke, pop, and fade', () => {
    const surfaces = installSoftwareCanvas();
    const { stage, draw, alphas } = createStage();
    draw('32');
    draw('32', 0.86);
    expect(surfaces).toHaveLength(1);
    const surface = surfaces[0]!;
    expect(surface.getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true });
    expect(surface.ctx.measureText).toHaveBeenCalledExactlyOnceWith('32');
    expect(surface.ctx.strokeText).toHaveBeenCalledExactlyOnceWith('32', 0, 0);
    expect(surface.ctx.fillText).toHaveBeenCalledExactlyOnceWith('32', 0, 0);
    expect(surface.ctx).toMatchObject({
      textAlign: 'center',
      textBaseline: 'middle',
      lineJoin: 'round',
      lineWidth: 4.2,
      strokeStyle: '#141110',
    });
    expect(surface.ctx.font).toContain('900 25px');
    expect(surface.ctx.createLinearGradient).toHaveBeenCalledExactlyOnceWith(0, -13, 0, 12);
    expect(surface.stops.mock.calls).toEqual([
      [0, '#FFE14D'],
      [0.42, '#FF8C1A'],
      [1, '#E52222'],
    ]);
    const first = stage.drawImage.mock.calls.slice(0, 3);
    expect(first).toEqual([
      [surface, 0, 0, 64, 64, -14.5, -15, 32, 32],
      [surface, 0, 0, 64, 64, -16, -17, 32, 32],
      [surface, 0, 64, 64, 64, -16, -17, 32, 32],
    ]);
    expect(stage.drawImage.mock.calls.slice(3)).toEqual(first);
    expect(alphas.slice(0, 3)).toEqual([1, 1, 1]);
    for (const alpha of alphas.slice(3)) expect(alpha).toBeCloseTo(0.5);
    expect(stage.translate).toHaveBeenCalledWith(137, 245);
    expect(stage.scale.mock.calls).toEqual([
      [0.84 * 1.24, 1.08 * 1.24],
      [0.84, 1.08],
    ]);
    expect(stage.strokeText).not.toHaveBeenCalled();
    expect(stage.fillText).not.toHaveBeenCalled();
    expect(stage.createLinearGradient).not.toHaveBeenCalled();
  });

  it('keeps reward and healing palettes, complete localized glyph runs, and each callout color', () => {
    const surfaces = installSoftwareCanvas();
    const { draw, stage } = createStage();
    for (const text of ['+5G', '+15 金币', '+20 HP', '-15% 水晶', '反击！']) draw(text);
    expect(surfaces.map((s) => s.ctx.fillText.mock.calls[0]?.[0])).toEqual([
      '+5G',
      '+15 金币',
      '+20 HP',
      '-15% 水晶',
    ]);
    const gold = [
      [0, '#FFF8B8'],
      [0.5, '#FFE14D'],
      [1, '#D97706'],
    ];
    const heal = [
      [0, '#BBF7D0'],
      [1, '#16A34A'],
    ];
    expect(surfaces.map((s) => s.stops.mock.calls)).toEqual([gold, gold, heal, heal]);
    expect(stage.fillText).toHaveBeenCalledExactlyOnceWith('反击！', 0, 0);
    expect(stage.fillStyle).toBe('#57C8E7');
  });

  it('keeps recent glyphs across churn, caps entries and bytes, and releases surfaces on renderer purge', () => {
    const surfaces = installSoftwareCanvas();
    const { draw, ctx, stage } = createStage();
    for (let n = 0; n < 64; n += 1) draw(String(n));
    draw('0');
    draw('64');
    expect(surfaces[0]!.width).toBeGreaterThan(0);
    expect(surfaces[1]!.width).toBe(0);
    expect(getVramLedgerStats(ctx).entryCount).toBe(64);
    stage.canvas.width = 2400;
    stage.canvas.height = 1500;
    for (let n = 0; n < 10; n += 1) draw(String(n).padStart(22, '0'));
    expect(getVramLedgerStats(ctx).totalBytes).toBeLessThanOrEqual(4 * 1024 * 1024);
    expect(getVramLedgerStats(ctx).entryCount).toBeLessThan(10);
    purgeVramLedger(ctx);
    expect(surfaces.every((s) => s.width === 0 && s.height === 0)).toBe(true);
    draw('0');
    expect(surfaces.at(-1)!.width).toBeGreaterThan(0);
    clearGradientFloatTextCache(ctx);
    clearGradientFloatTextCache(ctx);
    expect(surfaces.at(-1)!.width).toBe(0);
    expect(getVramLedgerStats(ctx).totalBytes).toBe(0);
  });

  it('rebakes at higher backing resolution and falls back to the original gradient when no baking surface exists', () => {
    const surfaces = installSoftwareCanvas();
    const { draw, stage } = createStage();
    draw('8');
    const oldWidth = surfaces[0]!.width;
    stage.canvas.width *= 2;
    stage.canvas.height *= 2;
    draw('8');
    expect(surfaces).toHaveLength(2);
    expect(surfaces[0]!.width).toBe(0);
    expect(surfaces[1]!.width).toBeGreaterThanOrEqual(oldWidth * 2);

    vi.stubGlobal('OffscreenCanvas', undefined);
    vi.stubGlobal('document', undefined);
    const noSurface = createStage();
    noSurface.draw('8');
    noSurface.draw('9');
    expect(noSurface.stage.drawImage).not.toHaveBeenCalled();
    expect(noSurface.stage.createLinearGradient).toHaveBeenCalledTimes(1);
    expect(noSurface.stage.strokeText.mock.calls).toEqual([
      ['8', 1.5, 2],
      ['8', 0, 0],
      ['9', 1.5, 2],
      ['9', 0, 0],
    ]);
    expect(noSurface.stage.fillText.mock.calls).toEqual([
      ['8', 0, 0],
      ['9', 0, 0],
    ]);
  });

  it('uses a detached document canvas when needed and refreshes glyphs after web fonts load', async () => {
    const fonts = new EventTarget();
    const surfaces: TextCanvas[] = [];
    vi.stubGlobal('OffscreenCanvas', undefined);
    vi.stubGlobal('document', {
      fonts,
      createElement() {
        const canvas = new TextCanvas(1, 1);
        surfaces.push(canvas);
        return canvas;
      },
    });
    vi.resetModules();
    const { drawGradientFloatText } = await import('../render/arena/gradientFloatText.js');
    const { ctx } = createStage();
    drawGradientFloatText(ctx, '+10 金币', 'gold');
    drawGradientFloatText(ctx, '+10 金币', 'gold');
    expect(surfaces).toHaveLength(1);
    fonts.dispatchEvent(new Event('loadingdone'));
    drawGradientFloatText(ctx, '+10 金币', 'gold');
    expect(surfaces).toHaveLength(2);
    expect(surfaces[0]!.width).toBe(0);
    expect(surfaces[1]!.getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true });
  });
});
