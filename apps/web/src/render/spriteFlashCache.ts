export type RenderImageSource = HTMLImageElement | ImageBitmap;
export type FlashSurface = OffscreenCanvas | HTMLCanvasElement;

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

const DEFAULT_MAX_FLASH_CACHE = 32;
const FLASH_FILL_COLOR = '#FFFDF5';

/**
 * Extracts pixel dimensions safely from either an `HTMLImageElement` or an `ImageBitmap` / canvas.
 */
export function getImageDimensions(source: CanvasImageSource): ImageDimensions {
  const rec = source as {
    readonly naturalWidth?: number;
    readonly naturalHeight?: number;
    readonly width?: number;
    readonly height?: number;
  };
  const width =
    typeof rec.naturalWidth === 'number' && rec.naturalWidth > 0
      ? rec.naturalWidth
      : typeof rec.width === 'number' && rec.width > 0
        ? rec.width
        : 0;
  const height =
    typeof rec.naturalHeight === 'number' && rec.naturalHeight > 0
      ? rec.naturalHeight
      : typeof rec.height === 'number' && rec.height > 0
        ? rec.height
        : 0;
  return { width, height };
}

function createFlashOffscreenSurface(
  width: number,
  height: number,
): { surface: FlashSurface; ctx: CanvasRenderingContext2D } | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(width, height);
      const ctx = surface.getContext('2d') as unknown as CanvasRenderingContext2D | null;
      if (ctx) {
        return { surface, ctx };
      }
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const ctx = surface.getContext('2d');
      if (ctx) {
        return { surface, ctx };
      }
    }
  } catch {
    // Graceful headless/Vitest fallback when OffscreenCanvas/DOM canvas is unavailable
  }
  return null;
}

function releaseFlashSurface(surface: FlashSurface): void {
  try {
    surface.width = 0;
    surface.height = 0;
  } catch {
    // Ignore read-only surface stubs in tests
  }
}

/**
 * Pre-bakes `#FFFDF5` white silhouette hit-flash sprites onto bounded LRU `OffscreenCanvas`
 * surfaces ONCE on sprite load so struck victims/bosses render in a single `ctx.drawImage`
 * with zero runtime `globalCompositeOperation` switching.
 */
export class SpriteFlashCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, FlashSurface>();

  constructor(maxEntries = DEFAULT_MAX_FLASH_CACHE) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  getWhiteFlashSprite(key: string, source?: RenderImageSource | null): FlashSurface | null {
    const existing = this.entries.get(key);
    if (existing) {
      this.entries.delete(key);
      this.entries.set(key, existing);
      return existing;
    }
    if (!source) {
      return null;
    }

    const { width, height } = getImageDimensions(source);
    if (width <= 0 || height <= 0) {
      return null;
    }

    const baked = createFlashOffscreenSurface(width, height);
    if (!baked) {
      return null;
    }

    const { surface, ctx } = baked;
    try {
      ctx.clearRect?.(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(source, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = FLASH_FILL_COLOR;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
    } catch {
      releaseFlashSurface(surface);
      return null;
    }

    this.entries.set(key, surface);
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.entries().next().value as [string, FlashSurface] | undefined;
      if (!oldest) {
        break;
      }
      this.entries.delete(oldest[0]);
      releaseFlashSurface(oldest[1]);
    }
    return surface;
  }

  delete(key: string): void {
    const existing = this.entries.get(key);
    if (!existing) {
      return;
    }
    this.entries.delete(key);
    releaseFlashSurface(existing);
  }

  clear(): void {
    for (const surface of this.entries.values()) {
      releaseFlashSurface(surface);
    }
    this.entries.clear();
  }

  getSize(): number {
    return this.entries.size;
  }
}
