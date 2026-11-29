import { open } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';

const siteDirectory = new URL('../../../public/site/', import.meta.url);
const assetPath = /^\/site\/((?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+)$/i;
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.woff2', 'font/woff2'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

export async function serveOfficialSite(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  const home = url.pathname === '/' && !url.searchParams.has('deck');
  const file = home ? 'index.html' : assetPath.exec(url.pathname)?.[1];
  if (!file) return false;
  const contentType = home ? 'text/html; charset=utf-8' : contentTypes.get(extname(file));
  if (!contentType) return false;

  const handle = await open(new URL(file, siteDirectory), 'r').catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
      throw error;
    },
  );
  if (!handle) return false;
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return false;
    const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
    res.setHeader('etag', etag);
    res.setHeader('cache-control', home ? 'public, no-cache' : 'public, max-age=300');
    res.setHeader('x-content-type-options', 'nosniff');
    if (home) {
      res.setHeader(
        'content-security-policy',
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      );
    }
    if (
      req.headers['if-none-match']
        ?.split(',')
        .some((tag) => tag.trim() === etag || tag.trim() === '*')
    ) {
      res.writeHead(304).end();
      return true;
    }
    res.writeHead(200, { 'content-type': contentType, 'content-length': stat.size });
    if (req.method === 'HEAD') res.end();
    else await pipeline(handle.createReadStream(), res);
    return true;
  } finally {
    await handle.close();
  }
}
