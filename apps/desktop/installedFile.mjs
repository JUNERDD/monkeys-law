import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function requestedRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end && start < size ? { start, end } : null;
}

export async function readInstalledFile(path, request) {
  const file = await open(path, 'r');
  let streaming = false;
  try {
    const stat = await file.stat();
    if (!stat.isFile()) return new Response(null, { status: 404 });
    const headers = new Headers({
      'Content-Type': mimeTypes[extname(path)] ?? 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(stat.size),
    });
    const range = request.headers.get('range');
    const segment = range && requestedRange(range, stat.size);
    if (range && !segment)
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': 'bytes */' + stat.size },
      });
    if (segment) {
      headers.set('Content-Range', `bytes ${segment.start}-${segment.end}/${stat.size}`);
      headers.set('Content-Length', String(segment.end - segment.start + 1));
    }
    const init = { status: segment ? 206 : 200, headers };
    if (request.method === 'HEAD' || stat.size === 0) return new Response(null, init);
    const stream = file.createReadStream({ ...segment, signal: request.signal });
    streaming = true;
    return new Response(Readable.toWeb(stream), init);
  } finally {
    if (!streaming) await file.close();
  }
}
