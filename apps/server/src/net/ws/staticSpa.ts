import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { sendApiError } from './httpUtils.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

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

function isPathStrictlyInside(targetPath: string, rootDir: string): boolean {
  return targetPath === rootDir || targetPath.startsWith(`${rootDir}${path.sep}`);
}

function isExplicitAssetPath(relativePath: string): boolean {
  return (
    relativePath === 'assets' ||
    relativePath.startsWith('assets/') ||
    path.extname(relativePath).length > 0
  );
}

async function resolveFileForRoot(
  root: ResolvedStaticRoot,
  relativePath: string,
): Promise<CandidateResolution> {
  const candidate = path.resolve(root.realRootDir, relativePath);
  if (!isPathStrictlyInside(candidate, root.realRootDir)) {
    return { kind: 'forbidden' };
  }

  try {
    const realCandidate = await fs.promises.realpath(candidate);
    if (!isPathStrictlyInside(realCandidate, root.realRootDir)) {
      // Symlink escapes STATIC_WEB_DIR -> reject cleanly without disclosure
      return { kind: 'forbidden' };
    }
    const candidateStat = await fs.promises.stat(realCandidate);
    if (candidateStat.isFile()) {
      return { kind: 'file', filePath: realCandidate, stat: candidateStat };
    }
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      return { kind: 'forbidden' };
    }
  }

  // Explicit asset paths (file extensions or `/assets/*`) must NEVER fall back to
  // `index.html`; signal a miss so a cached root can refresh once on release swaps.
  if (isExplicitAssetPath(relativePath)) {
    return { kind: 'asset_missing' };
  }

  // SPA fallback for `/` and `/room/:code` (and any non-file client route)
  try {
    const indexStat = await fs.promises.stat(root.realIndexFile);
    if (indexStat.isFile()) {
      return { kind: 'file', filePath: root.realIndexFile, stat: indexStat };
    }
    return { kind: 'stale_root' };
  } catch {
    return { kind: 'stale_root' };
  }
}

function pipeStreamWithDeferredHead(
  res: ServerResponse,
  stream: fs.ReadStream,
  headers: Record<string, string | number>,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (!settled) {
        settled = true;
        resolve(true);
      }
    };

    const destroyStreamOnAbort = (): void => {
      if (!stream.destroyed) {
        stream.destroy();
      }
      finish();
    };

    const detachResListeners = (): void => {
      res.off('close', destroyStreamOnAbort);
      res.off('error', destroyStreamOnAbort);
    };

    res.once('close', destroyStreamOnAbort);
    res.once('error', destroyStreamOnAbort);
    stream.once('end', detachResListeners);
    stream.once('close', () => {
      detachResListeners();
      finish();
    });

    stream.once('open', () => {
      if (res.destroyed || res.writableEnded) {
        if (!stream.destroyed) {
          stream.destroy();
        }
        detachResListeners();
        finish();
        return;
      }
      res.writeHead(200, headers);
      stream.pipe(res);
      finish();
    });

    stream.once('error', (err: NodeJS.ErrnoException) => {
      detachResListeners();
      if (!res.headersSent && !res.writableEnded && !res.destroyed) {
        if (err.code === 'ENOENT') {
          sendApiError(res, 404, 'NOT_FOUND', 'Resource not found.');
        } else {
          sendApiError(res, 500, 'INTERNAL_ERROR', 'Failed to read static asset.');
        }
      } else if (!res.writableEnded && !res.destroyed) {
        res.destroy();
      }
      finish();
    });
  });
}

/**
 * Creates a per-server async static SPA handler owning a single cached `realpath` slot for
 * `staticWebDir` with short TTL + one-shot stale-root refresh on atomic symlink/directory swaps.
 *
 * Returns `true` when the request was handled (200/400/403/500), or `false` when `staticWebDir`
 * is unavailable or an explicit asset path does not exist (allowing `httpRoutes.ts` to emit 404).
 */
export function createStaticSpaHandler(
  staticWebDir: string,
  options?: StaticSpaHandlerOptions,
): StaticSpaHandler {
  const rootDir = path.resolve(staticWebDir);
  const ttlMs = Math.max(0, options?.rootCacheTtlMs ?? DEFAULT_STATIC_ROOT_CACHE_TTL_MS);
  const nowMs = options?.nowMs ?? (() => Date.now());
  const createStream = options?.createReadStream ?? fs.createReadStream;
  let cachedRoot: ResolvedStaticRoot | null = null;

  async function resolveStaticRoot(forceRefresh: boolean): Promise<ResolveRootResult | null> {
    const now = nowMs();
    if (!forceRefresh && cachedRoot && now - cachedRoot.cachedAtMs < ttlMs) {
      return { root: cachedRoot, fromCache: true };
    }

    let realRootDir: string;
    let realIndexFile: string;
    try {
      realRootDir = await fs.promises.realpath(rootDir);
      realIndexFile = await fs.promises.realpath(path.join(realRootDir, 'index.html'));
    } catch {
      cachedRoot = null;
      return null;
    }

    if (!isPathStrictlyInside(realIndexFile, realRootDir)) {
      cachedRoot = null;
      return null;
    }

    cachedRoot = { realRootDir, realIndexFile, cachedAtMs: now };
    return { root: cachedRoot, fromCache: false };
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

    const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    let target = await resolveFileForRoot(resolved.root, relativePath);

    // On a cached root, re-resolve once when either index.html disappeared OR an explicit
    // asset missed (e.g. blue/green symlink swap where rel1 stays on disk alongside rel2).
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

    const ext = path.extname(target.filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const headers: Record<string, string | number> = {
      'content-type': contentType,
      'content-length': target.stat.size,
      'x-content-type-options': 'nosniff',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    };

    if (req.method === 'HEAD') {
      res.writeHead(200, headers);
      res.end();
      return true;
    }

    const stream = createStream(target.filePath);
    return await pipeStreamWithDeferredHead(res, stream, headers);
  };
}
