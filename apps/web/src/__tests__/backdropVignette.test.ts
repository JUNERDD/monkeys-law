import { afterEach, expect, it, vi } from 'vitest';
import {
  clearBackdropGradients,
  drawCachedVignette,
} from '../render/arena/backdropGradientCache.js';

function makeContext() {
  return {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  };
}

afterEach(() => vi.unstubAllGlobals());

it('reuses separate backdrop and damage masks until their size or color changes', () => {
  const paint = makeContext();
  const getContext = vi.fn(() => paint);
  class Surface {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = getContext;
  }
  vi.stubGlobal('OffscreenCanvas', Surface);
  const screen = makeContext();
  const ctx = screen as unknown as CanvasRenderingContext2D;

  drawCachedVignette(ctx, 1600, 900, '#251811');
  drawCachedVignette(ctx, 1600, 900);
  drawCachedVignette(ctx, 1600, 900, '#251811');
  drawCachedVignette(ctx, 1600, 900);
  const [ambient, danger, ambientAgain, dangerAgain] = screen.drawImage.mock.calls.map(
    (args) => args[0] as Surface,
  );
  expect(ambientAgain).toBe(ambient);
  expect(dangerAgain).toBe(danger);
  expect(ambient).toMatchObject({ width: 512, height: 288 });
  expect(getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true });
  expect(paint.createRadialGradient).toHaveBeenCalledTimes(2);
  expect(screen.createRadialGradient).not.toHaveBeenCalled();

  drawCachedVignette(ctx, 1600, 900, '#433327');
  expect(ambient?.width).toBe(0);
  expect(danger?.width).toBe(512);
  drawCachedVignette(ctx, 600, 600);
  expect(danger?.width).toBe(0);
  clearBackdropGradients(ctx);
  expect(screen.drawImage.mock.lastCall?.[0]).toMatchObject({ width: 0 });
});
