import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { disposition } from './releases.mjs';
import { syncRelease } from './sync.mjs';

export const sha = (data) => createHash('sha256').update(data).digest('hex');
export const suffixes = ['mac-arm64.dmg', 'win-x64.exe', 'linux-amd64.deb'];

export function release(version) {
  return {
    id: version,
    tag_name: `v${version}`,
    draft: false,
    prerelease: false,
    assets: suffixes.map((suffix) => {
      const name = `Monkeys-Law-${version}-${suffix}`;
      return {
        name,
        size: Buffer.byteLength(name),
        state: 'uploaded',
        digest: `sha256:${sha(name)}`,
      };
    }),
  };
}

export async function fixture(t, publicKey) {
  const files = new Map();
  const writes = [];
  const reads = [];
  const directory = await mkdtemp(join(tmpdir(), 'mirror-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = (object, bytes) => {
    writes.push(object.key);
    files.set(object.key, {
      bytes,
      head: {
        ContentLength: bytes.length,
        ContentType: object.type,
        ContentDisposition: disposition(object),
        CacheControl: object.cache,
        Metadata: { sha256: sha(bytes) },
      },
    });
  };
  const github = {
    latest: () => release('0.7.0'),
    async download(_tag, name) {
      const path = join(directory, name);
      await writeFile(path, name);
      return path;
    },
  };
  const bucket = {
    head: (key) => files.get(key)?.head,
    async upload(object, path) {
      assert(!files.has(object.key));
      store(object, await readFile(path));
    },
    copy: (key, object) => store(object, files.get(key).bytes),
    writeText: (object) => store(object, object.body),
    keys: () => [...files.keys()],
    remove: (key) => files.delete(key),
  };
  async function verify(object, mode) {
    reads.push([mode, object.key]);
    assert.equal(sha(files.get(object.key).bytes), object.sha256);
  }
  const run = () =>
    syncRelease({ bucket, github, verify, publicKey, page: '<html lang="en">Downloads</html>' });
  return { run, github, bucket, files, writes, reads, directory };
}
