import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { sendApiError } from './httpUtils.js';
import {
  isPathStrictlyInside,
  resolveContainedPath,
  resolvePrecompressedCandidate,
} from './staticCompression.js';
import {
  buildFullResponseHeaders,
  buildNotModifiedHeaders,
  buildStaticOptionsHeaders,
  formatStrongEtag,
  isCorsEligibleStaticPath,
  isIfNoneMatchMatched,
  mergeVaryHeader,
  normalizeCanonicalRelativePath,
  parseStaticCorsPolicy,
  resolveCacheControl,
  resolveMimeType,
  resolveStaticCorsHeaders,
  type StaticCorsPolicy,
} from './staticHeaders.js';
import { evaluateSingleRangeRequest, pipeStaticStreamWithDeferredHead } from './staticRange.js';

export const DEFAULT_STATIC_ROOT_CACHE_TTL_MS = 5_000;

interface ResolvedStaticRoot {
  readonly realRootDir: string;
  readonly realIndexFile: string;
  readonly cachedAtMs: number;
}

interface ResolveRootResult {
  readonly root: ResolvedStaticRoot;
  readonly fromCache: boolean;
}

export interface StaticSpaHandlerOptions {
  readonly createReadStream?: typeof fs.createReadStream;
  readonly rootCacheTtlMs?: number;
  readonly nowMs?: () => number;
  readonly staticCorsOrigin?: string | undefined;
}

export type StaticSpaHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
) => Promise<boolean>;

type CandidateResolution =
  | { readonly kind: 'file'; readonly filePath: string; readonly stat: fs.Stats }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'asset_missing' }
  | { readonly kind: 'stale_root' };

function isExplicitAssetPath(relativePath: string): boolean {
  return (
    relativePath === 'assets' ||
    relativePath.startsWith('assets/') ||
    relativePath === 'art' ||
    relativePath.startsWith('art/') ||
    relativePath === 'audio' ||
    relativePath.startsWith('audio/') ||
    path.extname(relativePath).length > 0
  );
}

async function resolveFileForRoot(
  root: ResolvedStaticRoot,
  relativePath: string,
): Promise<CandidateResolution> {
  const contained = await resolveContainedPath(root.realRootDir, relativePath);
  if (contained.kind === 'forbidden') {
    return { kind: 'forbidden' };
  }
  if (contained.kind === 'resolved') {
    try {
      const candidateStat = await fs.promises.stat(contained.filePath);
      if (candidateStat.isFile()) {
        return { kind: 'file', filePath: contained.filePath, stat: candidateStat };
      }
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') {
        return { kind: 'forbidden' };
      }
    }
  }

  // Explicit asset paths never fall back to index.html; signal miss for blue/green refresh.
  if (isExplicitAssetPath(relativePath)) {
    return { kind: 'asset_missing' };
  }

  try {
    const indexStat = await fs.promises.stat(root.realIndexFile);
    return indexStat.isFile()
      ? { kind: 'file', filePath: root.realIndexFile, stat: indexStat }
      : { kind: 'stale_root' };
  } catch {
    return { kind: 'stale_root' };
  }
}

async function handleStaticOptionsPreflight(
  req: IncomingMessage,
  res: ServerResponse,
  root: ResolvedStaticRoot,
  relativePath: string,
  corsPolicy: StaticCorsPolicy,
): Promise<boolean> {
  if (corsPolicy.mode === 'disabled') {
    return false;
  }
  const contained = await resolveContainedPath(root.realRootDir, relativePath);
  if (contained.kind === 'forbidden') {
    sendApiError(res, 403, 'FORBIDDEN', 'Access denied.');
    return true;
  }
  const canonicalTarget =
    contained.kind === 'resolved' ? contained.filePath : contained.candidatePath;
  const canonicalRelPath = normalizeCanonicalRelativePath(root.realRootDir, canonicalTarget);
  if (!isCorsEligibleStaticPath(canonicalRelPath, path.extname(canonicalRelPath))) {
    return false;
  }

  res.writeHead(204, buildStaticOptionsHeaders(corsPolicy, req.headers?.['origin']));
  res.end();
  return true;
}

/**
 * Creates a per-server async static SPA handler owning a single cached `realpath` slot for
 * `staticWebDir` with short TTL + one-shot stale-root refresh on atomic symlink/directory swaps.
 */
export function createStaticSpaHandler(
  staticWebDir: string,
  options?: StaticSpaHandlerOptions,
): StaticSpaHandler {
  const rootDir = path.resolve(staticWebDir);
  const ttlMs = Math.max(0, options?.rootCacheTtlMs ?? DEFAULT_STATIC_ROOT_CACHE_TTL_MS);
  const nowMs = options?.nowMs ?? (() => Date.now());
  const createStream = options?.createReadStream ?? fs.createReadStream;
  const corsPolicy = parseStaticCorsPolicy(options?.staticCorsOrigin);
  let cachedRoot: ResolvedStaticRoot | null = null;

  async function resolveStaticRoot(forceRefresh: boolean): Promise<ResolveRootResult | null> {
    const now = nowMs();
    if (!forceRefresh && cachedRoot && now - cachedRoot.cachedAtMs < ttlMs) {
      return { root: cachedRoot, fromCache: true };
    }

    try {
      const realRootDir = await fs.promises.realpath(rootDir);
      const realIndexFile = await fs.promises.realpath(path.join(realRootDir, 'index.html'));
      if (!isPathStrictlyInside(realIndexFile, realRootDir)) {
        cachedRoot = null;
        return null;
      }
      cachedRoot = { realRootDir, realIndexFile, cachedAtMs: now };
      return { root: cachedRoot, fromCache: false };
    } catch {
      cachedRoot = null;
      return null;
    }
  }

  return async (req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> => {
    let resolved = await resolveStaticRoot(false);
    if (!resolved || res.destroyed || res.writableEnded) {
      return resolved !== null;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      sendApiError(res, 400, 'BAD_REQUEST', 'Malformed URL path.');
      return true;
    }
    if (decodedPath.includes('\0')) {
      sendApiError(res, 400, 'BAD_REQUEST', 'Malformed URL path.');
      return true;
    }

    const method = (req.method ?? 'GET').toUpperCase();
    const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    if (method === 'OPTIONS') {
      return await handleStaticOptionsPreflight(req, res, resolved.root, relativePath, corsPolicy);
    }

    let target = await resolveFileForRoot(resolved.root, relativePath);
    if (target.kind === 'stale_root' || target.kind === 'asset_missing') {
      if (resolved.fromCache) {
        resolved = await resolveStaticRoot(true);
        if (!resolved) {
          return false;
        }
        target = await resolveFileForRoot(resolved.root, relativePath);
      }
      if (target.kind === 'stale_root') {
        cachedRoot = null;
        return false;
      }
      if (target.kind === 'asset_missing') {
        return false;
      }
    }

    if (res.destroyed || res.writableEnded) {
      return true;
    }
    if (target.kind === 'forbidden') {
      sendApiError(res, 403, 'FORBIDDEN', 'Access denied.');
      return true;
    }

    const reqHeaders = req.headers ?? {};
    const canonicalRelPath = normalizeCanonicalRelativePath(
      resolved.root.realRootDir,
      target.filePath,
    );
    const ext = path.extname(target.filePath).toLowerCase();
    const contentType = resolveMimeType(ext);
    const cacheControl = resolveCacheControl(canonicalRelPath, ext);
    const cors = isCorsEligibleStaticPath(canonicalRelPath, ext)
      ? resolveStaticCorsHeaders(corsPolicy, reqHeaders['origin'], false)
      : { headers: {}, varyOrigin: false };
    const hasRangeHeader = reqHeaders['range'] !== undefined;

    const precompressed = await resolvePrecompressedCandidate({
      origFilePath: target.filePath,
      origStat: target.stat,
      ext,
      realRootDir: resolved.root.realRootDir,
      acceptEncodingHeader: reqHeaders['accept-encoding'],
      hasRangeHeader,
    });
    if (res.destroyed || res.writableEnded) {
      return true;
    }

    const identityEtag = formatStrongEtag(target.stat, 'identity');
    const etag =
      precompressed.encoding === 'identity'
        ? identityEtag
        : formatStrongEtag(target.stat, precompressed.encoding);
    const lastModified = target.stat.mtime.toUTCString();
    const vary = mergeVaryHeader([
      ...(precompressed.compressible ? ['Accept-Encoding'] : []),
      ...(cors.varyOrigin ? ['Origin'] : []),
    ]);

    if (isIfNoneMatchMatched(reqHeaders['if-none-match'], etag)) {
      res.writeHead(
        304,
        buildNotModifiedHeaders({
          etag,
          cacheControl,
          lastModified,
          vary,
          corsHeaders: cors.headers,
        }),
      );
      res.end();
      return true;
    }

    const rangeOutcome = evaluateSingleRangeRequest({
      rangeHeader: reqHeaders['range'],
      ifRangeHeader: reqHeaders['if-range'],
      totalSize: target.stat.size,
      identityEtag,
      lastModifiedMs: target.stat.mtimeMs,
      lastModified,
      contentType,
      cacheControl,
      vary,
      corsHeaders: cors.headers,
    });
    if (rangeOutcome.kind === 'unsatisfiable') {
      res.writeHead(416, rangeOutcome.headers);
      res.end();
      return true;
    }
    if (rangeOutcome.kind === 'partial') {
      if (method === 'HEAD') {
        res.writeHead(206, rangeOutcome.headers);
        res.end();
        return true;
      }
      const rangeStream = createStream(precompressed.filePath, {
        start: rangeOutcome.range.start,
        end: rangeOutcome.range.end,
      });
      return await pipeStaticStreamWithDeferredHead(res, rangeStream, 206, rangeOutcome.headers);
    }

    const fullHeaders = buildFullResponseHeaders({
      contentType,
      contentLength: precompressed.stat.size,
      encoding: precompressed.encoding,
      cacheControl,
      etag,
      lastModified,
      vary,
      corsHeaders: cors.headers,
    });
    if (method === 'HEAD') {
      res.writeHead(200, fullHeaders);
      res.end();
      return true;
    }

    return await pipeStaticStreamWithDeferredHead(
      res,
      createStream(precompressed.filePath),
      200,
      fullHeaders,
    );
  };
}
