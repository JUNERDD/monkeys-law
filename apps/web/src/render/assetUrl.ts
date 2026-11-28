const ABSOLUTE_OR_SPECIAL_URL_RE = /^(?:https?:\/\/|\/\/|data:|blob:)/i;

function readEnvAssetBaseUrl(): string {
  const raw: unknown = import.meta.env?.VITE_ASSET_BASE_URL;
  return typeof raw === 'string' ? raw : '';
}

/**
 * Resolves a static asset path (e.g. `/art/...`, `/audio/...`) against an optional CDN base URL
 * (`VITE_ASSET_BASE_URL`). When no base URL is configured, preserves the original root-relative
 * literal untouched for zero-overhead same-origin delivery.
 */
export function resolveAssetUrl(path: string, baseUrl?: string): string {
  if (!path || ABSOLUTE_OR_SPECIAL_URL_RE.test(path)) {
    return path;
  }
  const rawBase = baseUrl !== undefined ? baseUrl : readEnvAssetBaseUrl();
  const trimmedBase = rawBase.trim().replace(/\/+$/, '');
  if (!trimmedBase) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${trimmedBase}${normalizedPath}`;
}

/**
 * Returns `true` when `resolvedUrl` targets a different origin than the active document (or is an
 * external absolute URL in non-DOM/SSR environments), signalling that `<img crossOrigin="anonymous">`
 * / `Image.crossOrigin = 'anonymous'` / `Audio.crossOrigin = 'anonymous'` should be set.
 */
export function isCrossOriginAssetUrl(resolvedUrl: string, currentOrigin?: string): boolean {
  if (!resolvedUrl || /^(?:data:|blob:)/i.test(resolvedUrl)) {
    return false;
  }
  if (!/^(?:https?:\/\/|\/\/)/i.test(resolvedUrl)) {
    return false;
  }
  const activeOrigin =
    currentOrigin !== undefined
      ? currentOrigin
      : typeof window !== 'undefined' &&
          typeof window.location?.origin === 'string' &&
          window.location.origin !== 'null'
        ? window.location.origin
        : '';

  try {
    const baseForParse = activeOrigin || 'https://same-origin.invalid';
    const parsed = new URL(resolvedUrl, baseForParse);
    if (!activeOrigin) {
      return true;
    }
    return parsed.origin !== activeOrigin;
  } catch {
    return false;
  }
}

/**
 * Convenience helper returning `{ src, crossOrigin? }` props for native `<img>` elements so every
 * asset consumer applies `resolveAssetUrl()` and conditional `crossOrigin="anonymous"` uniformly.
 */
export function resolveAssetImgProps(
  path: string,
  baseUrl?: string,
): { readonly src: string; readonly crossOrigin?: 'anonymous' } {
  const src = resolveAssetUrl(path, baseUrl);
  return isCrossOriginAssetUrl(src) ? { src, crossOrigin: 'anonymous' } : { src };
}
