import { isCrossOriginAssetUrl, resolveAssetUrl } from './assetUrl.js';

export type RenderImageSource = HTMLImageElement | ImageBitmap;

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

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

export interface LoadedImageRecord {
  img: HTMLImageElement | null;
  readonly src: string;
  bitmap: ImageBitmap | null;
  ready: boolean;
  failed: boolean;
  disposed: boolean;
}

/**
 * Safely releases the `HTMLImageElement` backing after `ImageBitmap` upload without assigning
 * `img.src = ''` (which resolves to the page URL and fires `onerror`).
 */
function detachDecodedImageElement(img: HTMLImageElement | null): void {
  if (!img) return;
  try {
    img.onload = null;
    img.onerror = null;
    if (typeof img.removeAttribute === 'function') {
      img.removeAttribute('src');
    }
  } catch {
    // Ignore headless mock image teardown errors
  }
}

export function releaseImageRecord(rec: LoadedImageRecord): void {
  rec.disposed = true;
  if (rec.bitmap) {
    try {
      rec.bitmap.close?.();
    } catch {
      // Ignore bitmap close errors in test stubs
    }
    rec.bitmap = null;
  }
  const img = rec.img;
  rec.img = null;
  if (!img) return;
  try {
    img.onload = null;
    img.onerror = null;
    if (typeof img.removeAttribute === 'function') {
      img.removeAttribute('src');
    } else {
      img.src = '';
    }
  } catch {
    // Ignore headless mock image teardown errors
  }
}

export function resolveReadyImage(rec: LoadedImageRecord): RenderImageSource | null {
  if (rec.disposed || !rec.ready || rec.failed) return null;
  if (rec.bitmap) return rec.bitmap;
  return rec.img !== null && rec.img.naturalWidth > 0 ? rec.img : null;
}

export function createLoadedImageRecord(src: string): LoadedImageRecord | null {
  try {
    const resolvedSrc = resolveAssetUrl(src);
    const img = new Image();
    const rec: LoadedImageRecord = {
      img,
      src: resolvedSrc,
      bitmap: null,
      ready: false,
      failed: false,
      disposed: false,
    };
    img.onload = () => {
      if (rec.disposed) return;
      rec.ready = true;
      if (typeof createImageBitmap === 'function') {
        const decoded = typeof img.decode === 'function' ? img.decode().catch(() => {}) : null;
        const finish = (): void => {
          if (rec.disposed || rec.failed || !rec.img) return;
          const sourceImg = rec.img;
          void createImageBitmap(sourceImg)
            .then((bmp) => {
              if (rec.disposed) {
                bmp.close?.();
                return;
              }
              rec.bitmap = bmp;
              detachDecodedImageElement(sourceImg);
              rec.img = null;
            })
            .catch(() => {
              // Fall back cleanly to HTMLImageElement when ImageBitmap decoding fails
            });
        };
        if (decoded) void decoded.then(finish);
        else finish();
      }
    };
    img.onerror = () => {
      if (rec.disposed || rec.bitmap !== null) return;
      rec.failed = true;
    };
    if (isCrossOriginAssetUrl(resolvedSrc)) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.src = resolvedSrc;
    return rec;
  } catch {
    return null;
  }
}

export function getOrLoadStaticRecord<K>(
  cache: Map<K, LoadedImageRecord>,
  key: K,
  src: string | undefined,
): RenderImageSource | null {
  let rec = cache.get(key);
  if (!rec) {
    if (!src || typeof Image === 'undefined') return null;
    rec = createLoadedImageRecord(src) ?? undefined;
    if (!rec) return null;
    cache.set(key, rec);
  }
  return resolveReadyImage(rec);
}

export function getOrLoadLruRecord<K>(
  cache: Map<K, LoadedImageRecord>,
  key: K,
  src: string | undefined,
  maxEntries: number,
): RenderImageSource | null {
  let rec = cache.get(key);
  if (rec) {
    cache.delete(key);
    cache.set(key, rec);
    return resolveReadyImage(rec);
  }
  if (!src || typeof Image === 'undefined') return null;
  rec = createLoadedImageRecord(src) ?? undefined;
  if (!rec) return null;
  cache.set(key, rec);
  while (cache.size > maxEntries) {
    const oldest = cache.entries().next().value as [K, LoadedImageRecord] | undefined;
    if (!oldest) break;
    cache.delete(oldest[0]);
    releaseImageRecord(oldest[1]);
  }
  return resolveReadyImage(rec);
}
