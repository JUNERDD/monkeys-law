export interface CachedCanvasRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Caches a canvas element's `getBoundingClientRect()` to eliminate per-rAF and per-mousemove
 * synchronous layout reflows. Invalidates cleanly via explicit `invalidate()`, `ResizeObserver`,
 * passive `window` resize/scroll listeners, and `window.visualViewport` resize/scroll listeners
 * (safely degraded in headless Node/Vitest mocks).
 */
export class CanvasRectCache {
  private readonly canvas: HTMLCanvasElement;
  private cached: CachedCanvasRect | null = null;
  private dirty = true;
  private resizeObserver: ResizeObserver | null = null;
  private visualViewport: VisualViewport | null = null;
  private readonly onInvalidate = (): void => {
    this.dirty = true;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    if (
      typeof ResizeObserver !== 'undefined' &&
      typeof Element !== 'undefined' &&
      canvas instanceof Element
    ) {
      try {
        this.resizeObserver = new ResizeObserver(this.onInvalidate);
        this.resizeObserver.observe(canvas);
      } catch {
        this.resizeObserver = null;
      }
    }
    if (typeof window !== 'undefined') {
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('resize', this.onInvalidate, { passive: true });
        window.addEventListener('scroll', this.onInvalidate, { passive: true, capture: true });
      }
      const vv = window.visualViewport ?? null;
      if (vv && typeof vv.addEventListener === 'function') {
        this.visualViewport = vv;
        vv.addEventListener('resize', this.onInvalidate, { passive: true });
        vv.addEventListener('scroll', this.onInvalidate, { passive: true });
      }
    }
  }

  invalidate(): void {
    this.dirty = true;
  }

  get(fallbackWidth: number, fallbackHeight: number): CachedCanvasRect {
    if (!this.dirty && this.cached !== null) {
      return this.cached;
    }
    const raw =
      typeof this.canvas.getBoundingClientRect === 'function'
        ? this.canvas.getBoundingClientRect()
        : null;
    this.cached = raw
      ? { left: raw.left, top: raw.top, width: raw.width, height: raw.height }
      : { left: 0, top: 0, width: fallbackWidth, height: fallbackHeight };
    this.dirty = false;
    return this.cached;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', this.onInvalidate);
      window.removeEventListener('scroll', this.onInvalidate, { capture: true });
    }
    if (this.visualViewport && typeof this.visualViewport.removeEventListener === 'function') {
      this.visualViewport.removeEventListener('resize', this.onInvalidate);
      this.visualViewport.removeEventListener('scroll', this.onInvalidate);
    }
    this.visualViewport = null;
    this.cached = null;
    this.dirty = true;
  }
}
