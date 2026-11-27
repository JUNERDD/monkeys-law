import type { RenderImageSource, SpriteFlashCache } from './spriteFlashCache.js';

export interface LoadedImageRecord {
  readonly img: HTMLImageElement;
  readonly src: string;
  readonly flashKey?: string;
  bitmap: ImageBitmap | null;
  ready: boolean;
  failed: boolean;
  disposed: boolean;
}

export function releaseImageRecord(rec: LoadedImageRecord, flashCache: SpriteFlashCache): void {
  rec.disposed = true;
  if (rec.flashKey) flashCache.delete(rec.flashKey);
  if (rec.bitmap) {
    try {
      rec.bitmap.close?.();
    } catch {
      // Ignore bitmap close errors in test stubs
    }
    rec.bitmap = null;
  }
  try {
    rec.img.onload = null;
    rec.img.onerror = null;
    rec.img.src = '';
  } catch {
    // Ignore headless mock image teardown errors
  }
}

export function resolveReadyImage(rec: LoadedImageRecord): RenderImageSource | null {
  if (rec.disposed || !rec.ready || rec.failed) return null;
  if (rec.bitmap) return rec.bitmap;
  return rec.img.naturalWidth > 0 ? rec.img : null;
}

export function createLoadedImageRecord(
  src: string,
  flashCache: SpriteFlashCache,
  flashKey?: string,
  onReady?: () => void,
): LoadedImageRecord | null {
  try {
    const img = new Image();
    const rec: LoadedImageRecord = {
      img,
      src,
      ...(flashKey ? { flashKey } : {}),
      bitmap: null,
      ready: false,
      failed: false,
      disposed: false,
    };
    img.onload = () => {
      if (rec.disposed) return;
      rec.ready = true;
      onReady?.();
      if (typeof createImageBitmap === 'function') {
        const decoded = typeof img.decode === 'function' ? img.decode().catch(() => {}) : null;
        const finish = (): void => {
          if (rec.disposed || rec.failed) return;
          void createImageBitmap(img)
            .then((bmp) => {
              if (rec.disposed) {
                bmp.close?.();
                return;
              }
              rec.bitmap = bmp;
              if (flashKey) flashCache.getWhiteFlashSprite(flashKey, bmp);
              onReady?.();
            })
            .catch(() => {
              if (!rec.disposed && flashKey && img.naturalWidth > 0) {
                flashCache.getWhiteFlashSprite(flashKey, img);
              }
            });
        };
        if (decoded) void decoded.then(finish);
        else finish();
      } else if (flashKey && img.naturalWidth > 0) {
        flashCache.getWhiteFlashSprite(flashKey, img);
      }
    };
    img.onerror = () => {
      rec.failed = true;
    };
    img.decoding = 'async';
    img.src = src;
    return rec;
  } catch {
    return null;
  }
}

export function getOrLoadStaticRecord<K>(
  cache: Map<K, LoadedImageRecord>,
  key: K,
  src: string | undefined,
  flashCache: SpriteFlashCache,
  flashKey?: string,
  onReady?: () => void,
): RenderImageSource | null {
  let rec = cache.get(key);
  if (!rec) {
    if (!src || typeof Image === 'undefined') return null;
    rec = createLoadedImageRecord(src, flashCache, flashKey, onReady) ?? undefined;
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
  flashCache: SpriteFlashCache,
  flashKey?: string,
  onReady?: () => void,
): RenderImageSource | null {
  let rec = cache.get(key);
  if (rec) {
    cache.delete(key);
    cache.set(key, rec);
    return resolveReadyImage(rec);
  }
  if (!src || typeof Image === 'undefined') return null;
  rec = createLoadedImageRecord(src, flashCache, flashKey, onReady) ?? undefined;
  if (!rec) return null;
  cache.set(key, rec);
  while (cache.size > maxEntries) {
    const oldest = cache.entries().next().value as [K, LoadedImageRecord] | undefined;
    if (!oldest) break;
    cache.delete(oldest[0]);
    releaseImageRecord(oldest[1], flashCache);
  }
  return resolveReadyImage(rec);
}
