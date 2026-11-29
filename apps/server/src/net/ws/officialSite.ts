import { createHash } from 'node:crypto';
import { open, readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { renderRecordings } from './officialRecordings.js';

const siteDirectory = new URL('../../../public/site/', import.meta.url);
const homeLayout = new URL('index.html', siteDirectory);
// The home page is the recording reel with the viewer that plays each recording in full.
const homeSections = ['reel', 'frame'].map((name) => ({
  slot: `<!-- site:${name} -->`,
  file: new URL(`${name}.html`, siteDirectory),
}));
const homeFiles = [homeLayout, ...homeSections.map((section) => section.file)];
const assetPath = /^\/site\/((?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+)$/i;
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.mp4', 'video/mp4'],
  ['.woff2', 'font/woff2'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

let cachedHome: { version: string; body: Buffer; etag: string } | undefined;

async function readHomepage() {
  const stamps = await Promise.all(
    homeFiles.map(async (file) => {
      const { size, mtimeNs, ctimeNs } = await stat(file, { bigint: true });
      return `${size}-${mtimeNs}-${ctimeNs}`;
    }),
  );
  const version = stamps.join('/');
  if (cachedHome?.version === version) return cachedHome;
  const [index, sections] = await Promise.all([
    readFile(homeLayout, 'utf8'),
    Promise.all(
      homeSections.map(async ({ slot, file }) => [slot, await readFile(file, 'utf8')] as const),
    ),
  ]);
  const body = Buffer.from(
    renderRecordings(
      sections.reduce((html, [slot, section]) => html.replace(slot, () => section), index),
    ),
  );
  const etag = `W/"${createHash('sha256').update(body).digest('base64url')}"`;
  cachedHome = { version, body, etag };
  return cachedHome;
}

function missingFile(error: NodeJS.ErrnoException): null {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR' || error.code === 'EISDIR') return null;
  throw error;
}

function singleByteRange(header: string | undefined, size: number) {
  // Unsupported units and multipart requests can use the complete representation.
  if (!header || !/^bytes=/i.test(header) || header.includes(',')) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2])) return 'unsatisfiable';
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end && start < size ? { start, end } : 'unsatisfiable';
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
    const video = contentType === 'video/mp4';
    if (video) res.setHeader('accept-ranges', 'bytes');
    if (sendIfCached(req, res, etag, 'public, max-age=300')) return true;
    // These static assets publish a weak ETag, so If-Range requires a full response.
    const range =
      video && req.method === 'GET' && req.headers['if-range'] === undefined
        ? singleByteRange(req.headers.range, stat.size)
        : undefined;
    if (range === 'unsatisfiable') {
      res.writeHead(416, { 'content-range': `bytes */${stat.size}`, 'content-length': 0 }).end();
      return true;
    }
    if (range) res.setHeader('content-range', `bytes ${range.start}-${range.end}/${stat.size}`);
    res.writeHead(range ? 206 : 200, {
      'content-type': contentType,
      'content-length': range ? range.end - range.start + 1 : stat.size,
    });
    if (req.method === 'HEAD' || stat.size === 0) {
      res.end();
    } else {
      await pipeline(handle.createReadStream(range), res).catch((error: NodeJS.ErrnoException) => {
        // Players cancel the previous response when seeking to a new position.
        const disconnected =
          error.code === 'ERR_STREAM_PREMATURE_CLOSE' || error.code === 'ECONNRESET';
        if (!res.destroyed || !disconnected) throw error;
      });
    }
    return true;
  } finally {
    await handle.close();
  }
}
