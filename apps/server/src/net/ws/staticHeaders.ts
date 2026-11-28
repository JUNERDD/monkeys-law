import type fs from 'node:fs';
import path from 'node:path';

export type ContentEncodingVariant = 'identity' | 'br' | 'gz';

export interface StaticCorsPolicy {
  readonly mode: 'disabled' | 'wildcard' | 'allowlist';
  readonly origins: readonly string[];
}

export interface ResolvedStaticCors {
  readonly headers: Record<string, string>;
  readonly varyOrigin: boolean;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

const CACHE_IMMUTABLE = 'public, max-age=31536000, immutable';
const CACHE_ASSET_REVALIDATE = 'public, max-age=86400, stale-while-revalidate=604800';
const CACHE_NO_CACHE = 'no-cache';

const STATIC_CORS_ALLOW_METHODS = 'GET, HEAD, OPTIONS';
const STATIC_CORS_ALLOW_HEADERS = 'Range, If-None-Match, If-Range, Accept-Encoding';
const STATIC_CORS_EXPOSE_HEADERS =
  'Accept-Ranges, Content-Encoding, Content-Length, Content-Range, ETag';

export function resolveMimeType(ext: string): string {
  return MIME_TYPES[ext.toLowerCase()] ?? 'application/octet-stream';
}

export function normalizeCanonicalRelativePath(realRootDir: string, targetPath: string): string {
  const rel = path.relative(realRootDir, targetPath);
  return path.sep === '/' ? rel : rel.split(path.sep).join('/');
}

function isNoCacheDocument(canonicalRelPath: string, ext: string): boolean {
  const lowerExt = ext.toLowerCase();
  return (
    lowerExt === '.html' ||
    lowerExt === '.webmanifest' ||
    canonicalRelPath === 'manifest.webmanifest'
  );
}

export function isCorsEligibleStaticPath(canonicalRelPath: string, ext: string): boolean {
  if (isNoCacheDocument(canonicalRelPath, ext)) {
    return false;
  }
  return (
    canonicalRelPath.startsWith('assets/') ||
    canonicalRelPath.startsWith('art/') ||
    canonicalRelPath.startsWith('audio/')
  );
}

export function resolveCacheControl(canonicalRelPath: string, ext: string): string {
  if (isNoCacheDocument(canonicalRelPath, ext)) {
    return CACHE_NO_CACHE;
  }
  if (canonicalRelPath.startsWith('assets/')) {
    return CACHE_IMMUTABLE;
  }
  return CACHE_ASSET_REVALIDATE;
}

function normalizeOriginEntry(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || /[\r\n\s]/.test(trimmed)) {
    return null;
  }
  if (trimmed === '*') {
    return '*';
  }
  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

export function parseStaticCorsPolicy(rawConfig: string | undefined): StaticCorsPolicy {
  if (!rawConfig) {
    return { mode: 'disabled', origins: [] };
  }
  const seen = new Set<string>();
  const origins: string[] = [];
  for (const part of rawConfig.split(',')) {
    const normalized = normalizeOriginEntry(part);
    if (!normalized) {
      continue;
    }
    if (normalized === '*') {
      return { mode: 'wildcard', origins: ['*'] };
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      origins.push(normalized);
    }
  }
  return origins.length > 0 ? { mode: 'allowlist', origins } : { mode: 'disabled', origins: [] };
}

function normalizeRequestOrigin(header: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length === 0 || /[\r\n\s]/.test(trimmed) ? undefined : trimmed;
}

export function resolveStaticCorsHeaders(
  policy: StaticCorsPolicy,
  requestOriginHeader: string | string[] | undefined,
  forPreflight: boolean,
): ResolvedStaticCors {
  if (policy.mode === 'disabled') {
    return { headers: {}, varyOrigin: false };
  }

  const reqOrigin = normalizeRequestOrigin(requestOriginHeader);
  let allowOrigin: string | undefined;
  if (policy.mode === 'wildcard') {
    allowOrigin = '*';
  } else if (reqOrigin !== undefined) {
    allowOrigin = policy.origins.includes(reqOrigin) ? reqOrigin : undefined;
  } else if (policy.origins.length === 1) {
    allowOrigin = policy.origins[0];
  }

  const headers: Record<string, string> = {};
  if (allowOrigin !== undefined) {
    headers['access-control-allow-origin'] = allowOrigin;
    if (forPreflight) {
      headers['access-control-allow-methods'] = STATIC_CORS_ALLOW_METHODS;
      headers['access-control-allow-headers'] = STATIC_CORS_ALLOW_HEADERS;
      headers['access-control-max-age'] = '86400';
    } else {
      headers['access-control-expose-headers'] = STATIC_CORS_EXPOSE_HEADERS;
    }
  }

  return { headers, varyOrigin: true };
}

export function mergeVaryHeader(tokens: readonly string[]): string | undefined {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const token of tokens) {
    const trimmed = token.trim();
    const lower = trimmed.toLowerCase();
    if (trimmed.length > 0 && !seen.has(lower)) {
      seen.add(lower);
      merged.push(trimmed);
    }
  }
  return merged.length > 0 ? merged.join(', ') : undefined;
}

export function formatStrongEtag(
  origStat: Pick<fs.Stats, 'mtimeMs' | 'size'>,
  encoding: ContentEncodingVariant,
): string {
  const mtimeHex = Math.max(0, Math.trunc(origStat.mtimeMs)).toString(16);
  const sizeHex = Math.max(0, origStat.size).toString(16);
  const suffix = encoding === 'identity' ? '' : `-${encoding}`;
  return `"${mtimeHex}-${sizeHex}${suffix}"`;
}

function splitIfNoneMatchTags(raw: string): string[] {
  const tags: string[] = [];
  let inQuotes = false;
  let escaped = false;
  let start = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
    } else if (inQuotes && ch === '\\') {
      escaped = true;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && ch === ',') {
      const token = raw.slice(start, i).trim();
      if (token.length > 0) {
        tags.push(token);
      }
      start = i + 1;
    }
  }

  const tail = raw.slice(start).trim();
  if (tail.length > 0) {
    tags.push(tail);
  }
  return tags;
}

export function isIfNoneMatchMatched(
  ifNoneMatchHeader: string | string[] | undefined,
  currentEtag: string,
): boolean {
  if (ifNoneMatchHeader === undefined) {
    return false;
  }
  const raw = (
    Array.isArray(ifNoneMatchHeader) ? ifNoneMatchHeader.join(',') : ifNoneMatchHeader
  ).trim();
  if (raw.length === 0) {
    return false;
  }
  if (raw === '*') {
    return true;
  }
  for (const tag of splitIfNoneMatchTags(raw)) {
    if (tag === '*') {
      return true;
    }
    const opaqueTag = tag.startsWith('W/') ? tag.slice(2) : tag;
    if (opaqueTag === currentEtag) {
      return true;
    }
  }
  return false;
}

export function buildStaticOptionsHeaders(
  policy: StaticCorsPolicy,
  requestOriginHeader: string | string[] | undefined,
): Record<string, string | number> {
  const cors = resolveStaticCorsHeaders(policy, requestOriginHeader, true);
  return {
    'x-content-type-options': 'nosniff',
    ...cors.headers,
    ...(cors.varyOrigin ? { vary: 'Origin' } : {}),
  };
}

export function buildNotModifiedHeaders(params: {
  readonly etag: string;
  readonly cacheControl: string;
  readonly lastModified: string;
  readonly vary: string | undefined;
  readonly corsHeaders: Record<string, string>;
}): Record<string, string | number> {
  return {
    etag: params.etag,
    'cache-control': params.cacheControl,
    'last-modified': params.lastModified,
    'x-content-type-options': 'nosniff',
    ...params.corsHeaders,
    ...(params.vary ? { vary: params.vary } : {}),
  };
}

export function buildFullResponseHeaders(params: {
  readonly contentType: string;
  readonly contentLength: number;
  readonly encoding: ContentEncodingVariant;
  readonly cacheControl: string;
  readonly etag: string;
  readonly lastModified: string;
  readonly vary: string | undefined;
  readonly corsHeaders: Record<string, string>;
}): Record<string, string | number> {
  const encodingHeaders: Record<string, string> =
    params.encoding === 'br'
      ? { 'content-encoding': 'br' }
      : params.encoding === 'gz'
        ? { 'content-encoding': 'gzip' }
        : { 'accept-ranges': 'bytes' };
  return {
    'content-type': params.contentType,
    'content-length': params.contentLength,
    'x-content-type-options': 'nosniff',
    'cache-control': params.cacheControl,
    etag: params.etag,
    'last-modified': params.lastModified,
    ...encodingHeaders,
    ...params.corsHeaders,
    ...(params.vary ? { vary: params.vary } : {}),
  };
}
