import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { isCompressibleExtension, parseAcceptEncoding } from '../net/ws/staticCompression.js';
import {
  formatStrongEtag,
  isCorsEligibleStaticPath,
  isIfNoneMatchMatched,
  mergeVaryHeader,
  parseStaticCorsPolicy,
  resolveCacheControl,
  resolveMimeType,
  resolveStaticCorsHeaders,
} from '../net/ws/staticHeaders.js';
import { isIfRangeSatisfied, parseSingleByteRange } from '../net/ws/staticRange.js';
import { removeTempDir } from './testHelpers.js';

interface RawHttpResult {
  readonly status: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: Buffer;
}

function rawHttpRequest(
  baseUrl: string,
  reqPath: string,
  options: {
    readonly method?: string;
    readonly headers?: Record<string, string>;
  } = {},
): Promise<RawHttpResult> {
  return new Promise<RawHttpResult>((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const req = http.request(
      url,
      {
        method: options.method ?? 'GET',
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.once('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
        res.once('error', reject);
      },
    );
    req.once('error', reject);
    req.end();
  });
}

describe('staticRange helpers', () => {
  it('parses closed, open-ended, and suffix single byte ranges and rejects multi-part/malformed/OOB', () => {
    expect(parseSingleByteRange(undefined, 100)).toEqual({ kind: 'none' });
    expect(parseSingleByteRange('bytes=0-9', 100)).toEqual({
      kind: 'range',
      range: { start: 0, end: 9, length: 10 },
    });
    expect(parseSingleByteRange('bytes=90-', 100)).toEqual({
      kind: 'range',
      range: { start: 90, end: 99, length: 10 },
    });
    expect(parseSingleByteRange('bytes=-10', 100)).toEqual({
      kind: 'range',
      range: { start: 90, end: 99, length: 10 },
    });
    expect(parseSingleByteRange('bytes=-500', 100)).toEqual({
      kind: 'range',
      range: { start: 0, end: 99, length: 100 },
    });
    expect(parseSingleByteRange('bytes=50-500', 100)).toEqual({
      kind: 'range',
      range: { start: 50, end: 99, length: 50 },
    });

    // Multi-part, malformed, OOB, and zero-byte file -> unsatisfiable (416)
    for (const bad of [
      'bytes=0-1,2-3',
      'bytes=0-1, 2-3',
      'bytes=-',
      'bytes=-0',
      'bytes=abc-def',
      'items=0-5',
      'bytes=100-',
      'bytes=100-120',
      'bytes=20-10',
      '',
    ]) {
      expect(parseSingleByteRange(bad, 100)).toEqual({ kind: 'unsatisfiable' });
    }
    expect(parseSingleByteRange(['bytes=0-1', 'bytes=2-3'], 100)).toEqual({
      kind: 'unsatisfiable',
    });
    expect(parseSingleByteRange('bytes=0-0', 0)).toEqual({ kind: 'unsatisfiable' });
    expect(parseSingleByteRange('bytes=-1', 0)).toEqual({ kind: 'unsatisfiable' });
  });

  it('evaluates If-Range strictly against strong identity ETag or 1-second HTTP-date', () => {
    const mtimeMs = Date.parse('2026-11-28T12:34:56.789Z');
    const httpDate = new Date(mtimeMs).toUTCString();
    const identityEtag = '"19ace-400"';

    expect(isIfRangeSatisfied(undefined, identityEtag, mtimeMs)).toBe(true);
    expect(isIfRangeSatisfied(identityEtag, identityEtag, mtimeMs)).toBe(true);
    expect(isIfRangeSatisfied(httpDate, identityEtag, mtimeMs)).toBe(true);

    // Weak tag, compressed tag, wrong tag, wrong date, numeric string, duplicate header -> false
    expect(isIfRangeSatisfied(`W/${identityEtag}`, identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied('"19ace-400-br"', identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied('"other"', identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied('Sat, 28 Nov 2026 12:34:55 GMT', identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied('not-a-date', identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied('2026', identityEtag, mtimeMs)).toBe(false);
    expect(isIfRangeSatisfied([identityEtag, identityEtag], identityEtag, mtimeMs)).toBe(false);
  });
});

describe('staticCompression & staticHeaders helpers', () => {
  it('parses Accept-Encoding q-values and skips already-compressed extensions', () => {
    expect(parseAcceptEncoding(undefined)).toEqual({ br: false, gzip: false });
    expect(parseAcceptEncoding('gzip, deflate, br')).toEqual({ br: true, gzip: true });
    expect(parseAcceptEncoding('br;q=0, gzip;q=1')).toEqual({ br: false, gzip: true });
    expect(parseAcceptEncoding('br;q=0.0, gzip;q=0.0')).toEqual({ br: false, gzip: false });
    expect(parseAcceptEncoding('br;q=0, *')).toEqual({ br: false, gzip: true });
    expect(parseAcceptEncoding('x-gzip')).toEqual({ br: false, gzip: true });
    expect(parseAcceptEncoding('br;q=2.0, gzip;q=abc')).toEqual({ br: false, gzip: false });

    for (const skipped of [
      '.webp',
      '.png',
      '.jpg',
      '.jpeg',
      '.gif',
      '.avif',
      '.mp3',
      '.m4a',
      '.aac',
      '.ogg',
      '.woff2',
      '.woff',
    ]) {
      expect(isCompressibleExtension(skipped)).toBe(false);
    }
    for (const compressible of ['.js', '.css', '.html', '.svg', '.json', '.webmanifest']) {
      expect(isCompressibleExtension(compressible)).toBe(true);
    }
  });

  it('formats strong encoding-isolated ETags, matches If-None-Match, tiered Cache-Control, MIMEs, and CORS', () => {
    const stat = { mtimeMs: 1_700_000_000_123, size: 4096 };
    const idTag = formatStrongEtag(stat, 'identity');
    const brTag = formatStrongEtag(stat, 'br');
    const gzTag = formatStrongEtag(stat, 'gz');

    expect(idTag.startsWith('W/')).toBe(false);
    expect(brTag.startsWith('W/')).toBe(false);
    expect(gzTag.startsWith('W/')).toBe(false);
    expect(brTag).toBe(`${idTag.slice(0, -1)}-br"`);
    expect(gzTag).toBe(`${idTag.slice(0, -1)}-gz"`);

    expect(isIfNoneMatchMatched(brTag, brTag)).toBe(true);
    expect(isIfNoneMatchMatched(`"other", ${brTag}`, brTag)).toBe(true);
    expect(isIfNoneMatchMatched('*', brTag)).toBe(true);
    expect(isIfNoneMatchMatched(idTag, brTag)).toBe(false);
    expect(isIfNoneMatchMatched(gzTag, brTag)).toBe(false);

    expect(resolveCacheControl('assets/app-123.js', '.js')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(resolveCacheControl('art/hero.webp', '.webp')).toBe(
      'public, max-age=86400, stale-while-revalidate=604800',
    );
    expect(resolveCacheControl('audio/bgm/theme.mp3', '.mp3')).toBe(
      'public, max-age=86400, stale-while-revalidate=604800',
    );
    expect(resolveCacheControl('index.html', '.html')).toBe('no-cache');
    expect(resolveCacheControl('manifest.webmanifest', '.webmanifest')).toBe('no-cache');

    expect(resolveMimeType('.m4a')).toBe('audio/mp4');
    expect(resolveMimeType('.aac')).toBe('audio/aac');
    expect(resolveMimeType('.avif')).toBe('image/avif');
    expect(resolveMimeType('.webmanifest')).toBe('application/manifest+json; charset=utf-8');
    expect(resolveMimeType('.woff')).toBe('font/woff');

    expect(isCorsEligibleStaticPath('assets/main.js', '.js')).toBe(true);
    expect(isCorsEligibleStaticPath('art/hero.webp', '.webp')).toBe(true);
    expect(isCorsEligibleStaticPath('audio/bgm/battle.mp3', '.mp3')).toBe(true);
    expect(isCorsEligibleStaticPath('index.html', '.html')).toBe(false);
    expect(isCorsEligibleStaticPath('manifest.webmanifest', '.webmanifest')).toBe(false);
    expect(isCorsEligibleStaticPath('assets/injected.html', '.html')).toBe(false);

    const policy = parseStaticCorsPolicy('https://a.example.com, https://b.example.com/');
    expect(resolveStaticCorsHeaders(policy, 'https://b.example.com', false)).toEqual({
      headers: {
        'access-control-allow-origin': 'https://b.example.com',
        'access-control-expose-headers':
          'Accept-Ranges, Content-Encoding, Content-Length, Content-Range, ETag',
      },
      varyOrigin: true,
    });
    expect(resolveStaticCorsHeaders(policy, 'https://evil.example.com', false)).toEqual({
      headers: {},
      varyOrigin: true,
    });
    expect(mergeVaryHeader(['Accept-Encoding', 'Origin', 'origin'])).toBe(
      'Accept-Encoding, Origin',
    );
  });
});

describe('staticSpa end-to-end HTTP delivery (Range, precompression, ETag/304, Cache-Control, CORS)', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  function createFixtureDir(): {
    readonly staticDir: string;
    readonly outsideDir: string;
    readonly jsContent: string;
    readonly jsBrBytes: Buffer;
    readonly jsGzBytes: Buffer;
    readonly audioBytes: Buffer;
  } {
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-static-spa-'));
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-static-out-'));
    tempDirs.push(staticDir, outsideDir);

    fs.mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(staticDir, 'art'), { recursive: true });
    fs.mkdirSync(path.join(staticDir, 'audio', 'bgm'), { recursive: true });

    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>ML</title>');
    fs.writeFileSync(
      path.join(staticDir, 'manifest.webmanifest'),
      JSON.stringify({ name: "Monkey's Law", display: 'fullscreen' }),
    );

    const jsContent = 'export const payload = "' + 'monkeys-law-'.repeat(120) + '";\n';
    const jsBuf = Buffer.from(jsContent, 'utf8');
    const jsBrBytes = zlib.brotliCompressSync(jsBuf);
    const jsGzBytes = zlib.gzipSync(jsBuf);
    fs.writeFileSync(path.join(staticDir, 'assets', 'app-a1b2c3.js'), jsBuf);
    fs.writeFileSync(path.join(staticDir, 'assets', 'app-a1b2c3.js.br'), jsBrBytes);
    fs.writeFileSync(path.join(staticDir, 'assets', 'app-a1b2c3.js.gz'), jsGzBytes);

    // Already-compressed files with decoy .br/.gz companions that MUST be skipped!
    const audioBytes = Buffer.from(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
    );
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'battle.mp3'), audioBytes);
    fs.writeFileSync(
      path.join(staticDir, 'audio', 'bgm', 'battle.mp3.br'),
      Buffer.from('DECOY_BR'),
    );
    fs.writeFileSync(
      path.join(staticDir, 'audio', 'bgm', 'battle.mp3.gz'),
      Buffer.from('DECOY_GZ'),
    );
    fs.writeFileSync(path.join(staticDir, 'art', 'hero.webp'), Buffer.from('RIFFWEBP_ORIGINAL'));
    fs.writeFileSync(path.join(staticDir, 'art', 'hero.webp.br'), Buffer.from('DECOY_WEBP_BR'));
    fs.writeFileSync(path.join(staticDir, 'art', 'crest.svg'), '<svg viewBox="0 0 10 10"></svg>');
    fs.writeFileSync(path.join(staticDir, 'art', 'banner.avif'), Buffer.from('AVIF_DATA'));
    fs.writeFileSync(path.join(staticDir, 'art', 'font.woff'), Buffer.from('WOFF_DATA'));
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'clip.m4a'), Buffer.from('M4A_DATA'));
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'sfx.aac'), Buffer.from('AAC_DATA'));
    fs.writeFileSync(path.join(staticDir, 'audio', 'bgm', 'empty.mp3'), Buffer.alloc(0));

    // Escaping companion symlink test fixture
    const secretFile = path.join(outsideDir, 'outside-secret.txt');
    fs.writeFileSync(secretFile, 'SECRET_SHOULD_NEVER_ESCAPE');
    fs.writeFileSync(path.join(staticDir, 'assets', 'escape-comp.js'), 'export const safe = true;');
    fs.symlinkSync(secretFile, path.join(staticDir, 'assets', 'escape-comp.js.br'));

    return { staticDir, outsideDir, jsContent, jsBrBytes, jsGzBytes, audioBytes };
  }

  async function startServer(
    staticDir: string,
    staticCorsOrigin?: string,
  ): Promise<{ readonly baseUrl: string }> {
    const prevCors = process.env['STATIC_CORS_ORIGIN'];
    if (staticCorsOrigin !== undefined) {
      process.env['STATIC_CORS_ORIGIN'] = staticCorsOrigin;
    } else {
      delete process.env['STATIC_CORS_ORIGIN'];
    }
    let server: MonkeysLawServerInstance;
    try {
      server = createMonkeysLawServer({
        config: {
          port: 0,
          decksDbPath: ':memory:',
          staticWebDir: staticDir,
        },
      });
    } finally {
      if (prevCors === undefined) {
        delete process.env['STATIC_CORS_ORIGIN'];
      } else {
        process.env['STATIC_CORS_ORIGIN'] = prevCors;
      }
    }
    activeServers.push(server);
    return await server.listen(0);
  }

  it('serves single-range 206, rejects multi-part/invalid/OOB with 416, and honors If-Range', async () => {
    const fx = createFixtureDir();
    const { baseUrl } = await startServer(fx.staticDir);

    // 1. Uncompressed audio advertises Accept-Ranges: bytes and serves exact byte slice
    const fullAudio = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3');
    expect(fullAudio.status).toBe(200);
    expect(fullAudio.headers['accept-ranges']).toBe('bytes');
    const identityEtag = fullAudio.headers['etag'] as string;
    const lastModified = fullAudio.headers['last-modified'] as string;
    expect(identityEtag).toBeTruthy();
    expect(identityEtag.startsWith('W/')).toBe(false);

    const partialClosed = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { range: 'bytes=0-9' },
    });
    expect(partialClosed.status).toBe(206);
    expect(partialClosed.headers['content-range']).toBe(`bytes 0-9/${fx.audioBytes.length}`);
    expect(partialClosed.headers['content-length']).toBe('10');
    expect(partialClosed.headers['accept-ranges']).toBe('bytes');
    expect(partialClosed.body.toString('utf8')).toBe('0123456789');

    const partialOpen = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { range: 'bytes=52-' },
    });
    expect(partialOpen.status).toBe(206);
    expect(partialOpen.body.toString('utf8')).toBe('qrstuvwxyz');

    const partialSuffix = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { range: 'bytes=-6' },
    });
    expect(partialSuffix.status).toBe(206);
    expect(partialSuffix.headers['content-range']).toBe(
      `bytes ${fx.audioBytes.length - 6}-${fx.audioBytes.length - 1}/${fx.audioBytes.length}`,
    );
    expect(partialSuffix.body.toString('utf8')).toBe('uvwxyz');

    // HEAD with Range returns 206 headers with empty body
    const headRange = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      method: 'HEAD',
      headers: { range: 'bytes=0-9' },
    });
    expect(headRange.status).toBe(206);
    expect(headRange.headers['content-length']).toBe('10');
    expect(headRange.body.length).toBe(0);

    // 2. Multi-part, malformed, OOB, and empty-file ranges return 416 with Content-Range: bytes */<size>
    for (const badRange of ['bytes=0-1,2-3', 'bytes=invalid', 'bytes=999-1000', 'bytes=5-2']) {
      const res416 = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
        headers: { range: badRange },
      });
      expect(res416.status).toBe(416);
      expect(res416.headers['content-range']).toBe(`bytes */${fx.audioBytes.length}`);
    }
    const empty416 = await rawHttpRequest(baseUrl, '/audio/bgm/empty.mp3', {
      headers: { range: 'bytes=0-0' },
    });
    expect(empty416.status).toBe(416);
    expect(empty416.headers['content-range']).toBe('bytes */0');

    // 3. If-Range matching strong identity ETag or HTTP-date serves 206
    const ifRangeEtagOk = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { range: 'bytes=0-3', 'if-range': identityEtag },
    });
    expect(ifRangeEtagOk.status).toBe(206);
    expect(ifRangeEtagOk.body.toString('utf8')).toBe('0123');

    const ifRangeDateOk = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { range: 'bytes=0-3', 'if-range': lastModified },
    });
    expect(ifRangeDateOk.status).toBe(206);
    expect(ifRangeDateOk.body.toString('utf8')).toBe('0123');

    // 4. If-Range mismatch (stale ETag, weak ETag, wrong HTTP-date) ignores Range and serves full 200
    for (const mismatchedIfRange of [
      '"stale-etag"',
      `W/${identityEtag}`,
      'Thu, 01 Jan 1970 00:00:00 GMT',
    ]) {
      const res200 = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
        headers: { range: 'bytes=0-3', 'if-range': mismatchedIfRange },
      });
      expect(res200.status).toBe(200);
      expect(res200.headers['content-range']).toBeUndefined();
      expect(res200.body.equals(fx.audioBytes)).toBe(true);
    }
  });

  it('serves .br/.gz companions with companionStat.size, blocks symlink escape, skips Range & compressed media, and isolates strong ETags + 304', async () => {
    const fx = createFixtureDir();
    const { baseUrl } = await startServer(fx.staticDir);

    // 1. Prefers .br when both br and gzip permitted; omits Accept-Ranges; Content-Length === brStat.size
    const brRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'gzip, deflate, br' },
    });
    expect(brRes.status).toBe(200);
    expect(brRes.headers['content-encoding']).toBe('br');
    expect(brRes.headers['content-length']).toBe(String(fx.jsBrBytes.length));
    expect(brRes.headers['accept-ranges']).toBeUndefined();
    expect(brRes.headers['vary']).toBe('Accept-Encoding');
    expect(brRes.body.equals(fx.jsBrBytes)).toBe(true);
    expect(zlib.brotliDecompressSync(brRes.body).toString('utf8')).toBe(fx.jsContent);
    const brEtag = brRes.headers['etag'] as string;
    expect(brEtag).toMatch(/^"[0-9a-f]+-[0-9a-f]+-br"$/);

    // 2. Falls back to .gz when br has q=0; Content-Length === gzStat.size; strong -gz ETag
    const gzRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'br;q=0, gzip;q=1' },
    });
    expect(gzRes.status).toBe(200);
    expect(gzRes.headers['content-encoding']).toBe('gzip');
    expect(gzRes.headers['content-length']).toBe(String(fx.jsGzBytes.length));
    expect(gzRes.headers['accept-ranges']).toBeUndefined();
    expect(gzRes.headers['vary']).toBe('Accept-Encoding');
    expect(gzRes.body.equals(fx.jsGzBytes)).toBe(true);
    expect(zlib.gunzipSync(gzRes.body).toString('utf8')).toBe(fx.jsContent);
    const gzEtag = gzRes.headers['etag'] as string;
    expect(gzEtag).toMatch(/^"[0-9a-f]+-[0-9a-f]+-gz"$/);

    // 3. Identity fallback emits Vary: Accept-Encoding AND Accept-Ranges: bytes AND strong identity ETag
    const idRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'identity' },
    });
    expect(idRes.status).toBe(200);
    expect(idRes.headers['content-encoding']).toBeUndefined();
    expect(idRes.headers['accept-ranges']).toBe('bytes');
    expect(idRes.headers['vary']).toBe('Accept-Encoding');
    expect(idRes.body.toString('utf8')).toBe(fx.jsContent);
    const idEtag = idRes.headers['etag'] as string;
    expect(idEtag).toMatch(/^"[0-9a-f]+-[0-9a-f]+"$/);
    expect(new Set([idEtag, brEtag, gzEtag]).size).toBe(3);

    // 4. Encoding-isolated 304: matching ETag returns 304 (no body), cross-encoding ETag returns 200
    const br304 = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'br', 'if-none-match': `"other", ${brEtag}` },
    });
    expect(br304.status).toBe(304);
    expect(br304.headers['etag']).toBe(brEtag);
    expect(br304.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(br304.headers['vary']).toBe('Accept-Encoding');
    expect(br304.body.length).toBe(0);

    const wildcard304 = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'gzip', 'if-none-match': '*' },
    });
    expect(wildcard304.status).toBe(304);
    expect(wildcard304.headers['etag']).toBe(gzEtag);

    const crossEncodingMiss = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'gzip', 'if-none-match': brEtag },
    });
    expect(crossEncodingMiss.status).toBe(200);
    expect(crossEncodingMiss.headers['etag']).toBe(gzEtag);

    // 5. Range header skips .br/.gz companion lookup and serves uncompressed 206
    const rangeOverBr = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'br, gzip', range: 'bytes=0-15' },
    });
    expect(rangeOverBr.status).toBe(206);
    expect(rangeOverBr.headers['content-encoding']).toBeUndefined();
    expect(rangeOverBr.headers['accept-ranges']).toBe('bytes');
    expect(rangeOverBr.headers['etag']).toBe(idEtag);
    expect(rangeOverBr.body.toString('utf8')).toBe(fx.jsContent.slice(0, 16));

    // 6. Already-compressed extensions (.webp, .mp3) skip companion lookup even if decoy .br exists
    const webpRes = await rawHttpRequest(baseUrl, '/art/hero.webp', {
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(webpRes.status).toBe(200);
    expect(webpRes.headers['content-encoding']).toBeUndefined();
    expect(webpRes.headers['accept-ranges']).toBe('bytes');
    expect(webpRes.headers['vary']).toBeUndefined();
    expect(webpRes.body.toString('utf8')).toBe('RIFFWEBP_ORIGINAL');

    const mp3Res = await rawHttpRequest(baseUrl, '/audio/bgm/battle.mp3', {
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(mp3Res.status).toBe(200);
    expect(mp3Res.headers['content-encoding']).toBeUndefined();
    expect(mp3Res.headers['vary']).toBeUndefined();
    expect(mp3Res.body.equals(fx.audioBytes)).toBe(true);

    // 7. Escaping .br companion symlink is refused cleanly (never leaks outside bytes)
    const escapeCompRes = await rawHttpRequest(baseUrl, '/assets/escape-comp.js', {
      headers: { 'accept-encoding': 'br' },
    });
    expect(escapeCompRes.status).toBe(200);
    expect(escapeCompRes.headers['content-encoding']).toBeUndefined();
    expect(escapeCompRes.body.toString('utf8')).toBe('export const safe = true;');
    expect(escapeCompRes.body.toString('utf8')).not.toContain('SECRET_SHOULD_NEVER_ESCAPE');
  });

  it('enforces tiered Cache-Control, new MIMEs, static OPTIONS + Vary: Origin, and zero CORS leak on HTML/manifest/API/WS', async () => {
    const fx = createFixtureDir();
    const { baseUrl } = await startServer(
      fx.staticDir,
      'https://game.example.com, https://mirror.example.com',
    );

    // 1. Tiered Cache-Control + new MIME types
    const checks: ReadonlyArray<readonly [string, string, string]> = [
      [
        '/assets/app-a1b2c3.js',
        'application/javascript; charset=utf-8',
        'public, max-age=31536000, immutable',
      ],
      ['/art/banner.avif', 'image/avif', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/art/font.woff', 'font/woff', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/audio/bgm/clip.m4a', 'audio/mp4', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/audio/bgm/sfx.aac', 'audio/aac', 'public, max-age=86400, stale-while-revalidate=604800'],
      ['/manifest.webmanifest', 'application/manifest+json; charset=utf-8', 'no-cache'],
      ['/', 'text/html; charset=utf-8', 'no-cache'],
      ['/room/H5ROOM', 'text/html; charset=utf-8', 'no-cache'],
    ];
    for (const [reqPath, expectedMime, expectedCache] of checks) {
      const res = await rawHttpRequest(baseUrl, reqPath);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe(expectedMime);
      expect(res.headers['cache-control']).toBe(expectedCache);
    }

    // 2. Static OPTIONS preflight (204) on /assets/*, /art/*, /audio/* with Vary: Origin
    for (const assetPath of ['/assets/app-a1b2c3.js', '/art/hero.webp', '/audio/bgm/battle.mp3']) {
      const optRes = await rawHttpRequest(baseUrl, assetPath, {
        method: 'OPTIONS',
        headers: { origin: 'https://mirror.example.com' },
      });
      expect(optRes.status).toBe(204);
      expect(optRes.headers['access-control-allow-origin']).toBe('https://mirror.example.com');
      expect(optRes.headers['access-control-allow-methods']).toBe('GET, HEAD, OPTIONS');
      expect(optRes.headers['vary']).toBe('Origin');
      expect(optRes.body.length).toBe(0);
    }

    // 3. Vary merging: compressible static asset -> `Accept-Encoding, Origin`; non-compressible -> `Origin`
    const jsCorsRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { 'accept-encoding': 'br', origin: 'https://game.example.com' },
    });
    expect(jsCorsRes.status).toBe(200);
    expect(jsCorsRes.headers['access-control-allow-origin']).toBe('https://game.example.com');
    expect(jsCorsRes.headers['vary']).toBe('Accept-Encoding, Origin');

    // 304 on static asset preserves ETag, Cache-Control, Vary, and CORS headers
    const jsCors304 = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: {
        'accept-encoding': 'br',
        origin: 'https://game.example.com',
        'if-none-match': jsCorsRes.headers['etag'] as string,
      },
    });
    expect(jsCors304.status).toBe(304);
    expect(jsCors304.headers['access-control-allow-origin']).toBe('https://game.example.com');
    expect(jsCors304.headers['vary']).toBe('Accept-Encoding, Origin');

    const webpCorsRes = await rawHttpRequest(baseUrl, '/art/hero.webp', {
      headers: { origin: 'https://game.example.com' },
    });
    expect(webpCorsRes.status).toBe(200);
    expect(webpCorsRes.headers['access-control-allow-origin']).toBe('https://game.example.com');
    expect(webpCorsRes.headers['vary']).toBe('Origin');

    // Disallowed origin omits Access-Control-Allow-Origin while ALWAYS preserving Vary: Origin
    const evilOriginRes = await rawHttpRequest(baseUrl, '/art/hero.webp', {
      headers: { origin: 'https://evil.example.com' },
    });
    expect(evilOriginRes.status).toBe(200);
    expect(evilOriginRes.headers['access-control-allow-origin']).toBeUndefined();
    expect(evilOriginRes.headers['vary']).toBe('Origin');

    // 4. ZERO CORS leak on SPA HTML, /manifest.webmanifest, /api/*, /ws, or path-traversal spoofing
    for (const sensitivePath of [
      '/',
      '/index.html',
      '/room/ABCD',
      '/manifest.webmanifest',
      '/api/health',
      '/assets/../manifest.webmanifest',
    ]) {
      const res = await rawHttpRequest(baseUrl, sensitivePath, {
        headers: { origin: 'https://game.example.com' },
      });
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(String(res.headers['vary'] ?? '')).not.toContain('Origin');
    }

    for (const blockedOptionsPath of [
      '/',
      '/room/ABCD',
      '/manifest.webmanifest',
      '/api/health',
      '/ws',
      '/assets/../manifest.webmanifest',
    ]) {
      const optRes = await rawHttpRequest(baseUrl, blockedOptionsPath, {
        method: 'OPTIONS',
        headers: { origin: 'https://game.example.com' },
      });
      expect(optRes.status).toBe(404);
      expect(optRes.headers['access-control-allow-origin']).toBeUndefined();
    }
  });

  it('does not enable static OPTIONS preflight or Vary: Origin when STATIC_CORS_ORIGIN is unset', async () => {
    const fx = createFixtureDir();
    const { baseUrl } = await startServer(fx.staticDir);

    const optRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      method: 'OPTIONS',
      headers: { origin: 'https://game.example.com' },
    });
    expect(optRes.status).toBe(404);
    expect(optRes.headers['access-control-allow-origin']).toBeUndefined();

    const getRes = await rawHttpRequest(baseUrl, '/assets/app-a1b2c3.js', {
      headers: { origin: 'https://game.example.com' },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.headers['access-control-allow-origin']).toBeUndefined();
    expect(getRes.headers['vary']).toBe('Accept-Encoding');
  });
});
