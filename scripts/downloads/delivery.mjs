import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { disposition, ORIGIN } from './releases.mjs';
import { hashStream } from './sync.mjs';

// A new publication can coexist with the previous alias in edge caches for 60 seconds.
// Probe a fresh cache key for mutable objects. The immutable URL itself is safe to reuse.
export function publicVerifier(origin = ORIGIN) {
  const nonce = randomUUID();
  return async (object, mode, fresh = false, beforeRetry) => {
    const url = new URL(object.key, `${origin}/`);
    if (fresh) url.searchParams.set('verify', nonce);
    for (let attempt = 1; ; attempt++) {
      if (attempt > 1) await beforeRetry?.();
      let res;
      try {
        res = await fetch(url, {
          method: mode === 'head' ? 'HEAD' : 'GET',
          headers: {
            'Accept-Encoding': 'identity',
            ...(mode === 'range' ? { Range: 'bytes=0-0' } : {}),
          },
          redirect: 'error',
          signal: AbortSignal.timeout(mode === 'full' ? 300_000 : 30_000),
        });
        if ([408, 429, 500, 502, 503, 504].includes(res.status))
          throw new Error(`HTTP ${res.status}`);
        assert.equal(res.status, mode === 'range' ? 206 : 200, `HTTP ${res.status}`);
        const type = res.headers.get('content-type')?.split(';')[0];
        assert.equal(type, object.type.split(';')[0], 'Unexpected public MIME type.');
        const cache = res.headers
          .get('cache-control')
          ?.toLowerCase()
          .split(',')
          .map((s) => s.trim());
        for (const rule of object.cache.split(', '))
          assert(cache?.includes(rule), `Missing cache policy ${rule}.`);
        if (object.name)
          assert.equal(
            res.headers.get('content-disposition'),
            disposition(object),
            'Wrong public download name.',
          );
        if (mode === 'range') {
          assert.equal(res.headers.get('content-range'), `bytes 0-0/${object.bytes}`);
          assert.equal((await res.arrayBuffer()).byteLength, 1);
        } else if (mode === 'text') {
          assert.deepEqual(
            Buffer.from(await res.arrayBuffer()),
            object.body,
            'Public document differs.',
          );
        } else {
          assert.equal(
            Number(res.headers.get('content-length')),
            object.bytes,
            'Wrong public size.',
          );
          if (mode === 'full') {
            const { bytes, sha256 } = await hashStream(res.body);
            assert(
              bytes === object.bytes && sha256 === object.sha256,
              'Public installer failed SHA-256 verification.',
            );
          }
        }
        return;
      } catch (error) {
        // A quick rerun can see the previous alias in the normal URL's short-lived cache.
        if (
          attempt < 3 &&
          error.code === 'ERR_ASSERTION' &&
          !url.search &&
          object.key.startsWith('latest/')
        ) {
          url.searchParams.set('verify', nonce);
        } else if (attempt === 3 || error.code === 'ERR_ASSERTION') {
          throw new Error(`Public ${mode} check failed for ${object.key}: ${error.message}`, {
            cause: error,
          });
        }
      } finally {
        await res?.body?.cancel().catch(() => {});
      }
      await sleep(attempt * 1000);
    }
  };
}
