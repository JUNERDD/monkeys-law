import { createHash } from 'node:crypto';
import { open, readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';

const siteDirectory = new URL('../../../public/site/', import.meta.url);
const homeSources = {
  index: new URL('index.html', siteDirectory),
  wishes: new URL('wishes.html', siteDirectory),
  fighters: new URL('fighters.html', siteDirectory),
};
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

let cachedHome: { version: string; body: Buffer; etag: string } | undefined;

async function readHomepage() {
  const stamps = await Promise.all(
    Object.values(homeSources).map(async (file) => {
      const { size, mtimeNs, ctimeNs } = await stat(file, { bigint: true });
      return `${size}-${mtimeNs}-${ctimeNs}`;
    }),
  );
  const version = stamps.join('/');
  if (cachedHome?.version === version) return cachedHome;
  const [index, wishes, fighters] = await Promise.all([
    readFile(homeSources.index, 'utf8'),
    readFile(homeSources.wishes, 'utf8'),
    readFile(homeSources.fighters, 'utf8'),
  ]);
  const body = Buffer.from(
    index
      .replace('<!-- site:wishes -->', () => wishes)
      .replace('<!-- site:fighters -->', () => fighters),
  );
  const etag = `W/"${createHash('sha256').update(body).digest('base64url')}"`;
  cachedHome = { version, body, etag };
  return cachedHome;
}

function missingFile(error: NodeJS.ErrnoException): null {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR') return null;
  throw error;
}

function sendIfCached(
  req: IncomingMessage,
  res: ServerResponse,
  etag: string,
  cacheControl: string,
): boolean {
  res.setHeader('etag', etag);
  res.setHeader('cache-control', cacheControl);
  res.setHeader('x-content-type-options', 'nosniff');
  const matches = req.headers['if-none-match']
    ?.split(',')
    .some((tag) => tag.trim() === etag || tag.trim() === '*');
  if (!matches) return false;
  res.writeHead(304).end();
  return true;
}

export async function serveOfficialSite(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<boolean> {
  if (url.pathname === '/' && !url.searchParams.has('deck')) {
    const page = await readHomepage().catch(missingFile);
    if (!page) return false;
    res.setHeader(
      'content-security-policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    if (!sendIfCached(req, res, page.etag, 'public, no-cache')) {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': page.body.length,
      });
      res.end(req.method === 'HEAD' ? undefined : page.body);
    }
    return true;
  }
  const file = assetPath.exec(url.pathname)?.[1];
  if (!file) return false;
  const contentType = contentTypes.get(extname(file));
  if (!contentType) return false;

  const handle = await open(new URL(file, siteDirectory), 'r').catch(missingFile);
  if (!handle) return false;
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return false;
    const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
    if (sendIfCached(req, res, etag, 'public, max-age=300')) return true;
    res.writeHead(200, { 'content-type': contentType, 'content-length': stat.size });
    if (req.method === 'HEAD') res.end();
    else await pipeline(handle.createReadStream(), res);
    return true;
  } finally {
    await handle.close();
  }
}
