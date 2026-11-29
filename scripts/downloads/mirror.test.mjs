import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { publicVerifier } from './delivery.mjs';
import { disposition, obsoleteKeys, releasePlan } from './releases.mjs';
import { BUDGET_PAUSE_KEY, syncRelease } from './sync.mjs';

const sha = (data) => createHash('sha256').update(data).digest('hex');
const suffixes = ['mac-arm64.dmg', 'win-x64.exe', 'linux-amd64.deb'];

function release(version) {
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

async function fixture(t) {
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
    syncRelease({ bucket, github, verify, page: '<html lang="en">Downloads</html>' });
  return { run, github, bucket, files, writes, reads, directory };
}

test('second publication keeps original objects and skips downloading installer bytes', async (t) => {
  const ctx = await fixture(t);
  await ctx.run();
  assert.equal(ctx.writes.length, 8);
  assert.equal(ctx.reads.filter(([mode]) => mode === 'full').length, 3);
  const manifest = JSON.parse(ctx.files.get('latest.json').bytes);
  assert.equal(manifest.tag, 'v0.7.0');
  assert.equal(
    manifest.installers.macos.latest,
    'https://downloads.monkeyslaw.cc/latest/Monkeys-Law-mac-arm64.dmg',
  );
  ctx.github.download = () => assert.fail('Unexpected download on an unchanged release');
  ctx.reads.length = 0;
  await ctx.run();
  assert.equal(ctx.writes.length, 8);
  assert.deepEqual(new Set(ctx.reads.map(([mode]) => mode)), new Set(['head', 'text']));
});

test('a pre-existing budget pause skips GitHub, public downloads, and all mirror writes', async (t) => {
  const ctx = await fixture(t);
  ctx.files.set(BUDGET_PAUSE_KEY, { head: {} });
  ctx.github.latest = () => assert.fail('Read GitHub during pause');
  ctx.github.download = () => assert.fail('Downloaded an installer during pause');
  assert.deepEqual(await ctx.run(), { status: 'paused' });
  assert.deepEqual(ctx.writes, []);
  assert.deepEqual(ctx.reads, []);
});

test('a latch read failure stops the mirror', async (t) => {
  const ctx = await fixture(t);
  ctx.bucket.head = (key) => {
    assert.equal(key, BUDGET_PAUSE_KEY);
    throw new Error('AccessDenied');
  };
  ctx.github.latest = () => assert.fail('Read GitHub after a failed budget check');
  await assert.rejects(ctx.run(), /AccessDenied/);
  assert.deepEqual(ctx.writes, []);
});

test('a pause while fetching an installer stops its pending upload', async (t) => {
  const ctx = await fixture(t);
  const download = ctx.github.download;
  ctx.github.download = async (...args) => {
    const file = await download(...args);
    ctx.files.set(BUDGET_PAUSE_KEY, { head: {} });
    return file;
  };
  assert.deepEqual(await ctx.run(), { status: 'paused' });
  assert.deepEqual(ctx.writes, []);
  assert.deepEqual(ctx.reads, []);
});

test('a pause during promotion preserves the old manifest and stops pending copies until resumed', async (t) => {
  const ctx = await fixture(t);
  await ctx.run();
  ctx.github.latest = () => release('0.7.1');
  const copy = ctx.bucket.copy;
  ctx.bucket.copy = (source, object) => {
    copy(source, object);
    ctx.files.set(BUDGET_PAUSE_KEY, { head: {} });
  };
  ctx.writes.length = 0;
  ctx.reads.length = 0;
  assert.deepEqual(await ctx.run(), { status: 'paused' });
  assert.deepEqual(
    ctx.writes.filter((key) => key.startsWith('latest/')),
    ['latest/Monkeys-Law-mac-arm64.dmg'],
  );
  assert(ctx.reads.every(([, key]) => key.startsWith('releases/')));
  assert.equal(JSON.parse(ctx.files.get('latest.json').bytes).version, '0.7.0');
  ctx.writes.length = 0;
  assert.deepEqual(await ctx.run(), { status: 'paused' });
  assert.deepEqual(ctx.writes, []);

  ctx.bucket.copy = copy;
  ctx.files.delete(BUDGET_PAUSE_KEY);
  ctx.github.download = () => assert.fail('Downloaded a staged installer after resuming');
  assert.equal((await ctx.run()).status, 'verified');
  assert.equal(JSON.parse(ctx.files.get('latest.json').bytes).version, '0.7.1');
});

test('a pause during cleanup stops the remaining deletions', async (t) => {
  const ctx = await fixture(t);
  await ctx.run();
  for (const v of ['0.1.0', '0.2.0']) {
    for (const suffix of suffixes) ctx.files.set(`releases/v${v}/Monkeys-Law-${v}-${suffix}`, {});
  }
  const removed = [];
  ctx.bucket.remove = (key) => {
    ctx.files.delete(key);
    removed.push(key);
    ctx.files.set(BUDGET_PAUSE_KEY, { head: {} });
  };
  assert.deepEqual(await ctx.run(), { status: 'paused' });
  assert.equal(removed.length, 1);
  assert(removed[0].startsWith('releases/v0.1.0/'));
});

test('retries an interrupted promotion before committing the new manifest or pruning', async (t) => {
  const ctx = await fixture(t);
  await ctx.run();
  ctx.github.latest = () => release('0.7.1');
  const copy = ctx.bucket.copy;
  ctx.bucket.copy = (key, object) => {
    if (key.endsWith('.exe')) throw new Error('interrupted');
    return copy(key, object);
  };
  await assert.rejects(ctx.run(), /interrupted/);
  assert.equal(JSON.parse(ctx.files.get('latest.json').bytes).version, '0.7.0');
  ctx.github.download = () => assert.fail('Immutable installers should be reused');
  ctx.bucket.copy = copy;
  await ctx.run();
  assert.equal(JSON.parse(ctx.files.get('latest.json').bytes).version, '0.7.1');
  assert(ctx.files.has('releases/v0.7.0/Monkeys-Law-0.7.0-win-x64.exe'));
});

test('refuses corrupted release bytes and immutable conflicts', async (t) => {
  const ctx = await fixture(t);
  const download = ctx.github.download;
  ctx.github.download = async (_tag, name) => {
    const file = join(ctx.directory, name);
    await writeFile(file, 'x'.repeat(name.length));
    return file;
  };
  await assert.rejects(ctx.run(), /Digest or size mismatch/);
  assert.deepEqual(ctx.writes, []);
  ctx.github.download = download;
  await ctx.run();
  const key = 'releases/v0.7.0/Monkeys-Law-0.7.0-mac-arm64.dmg';
  ctx.files.get(key).head.Metadata.sha256 = '0'.repeat(64);
  await assert.rejects(ctx.run(), /Immutable object/);
  assert.equal(ctx.writes.length, 8);
});

test('a superseded release may stage immutable files but cannot promote them', async (t) => {
  const ctx = await fixture(t);
  let lookups = 0;
  ctx.github.latest = () => release(lookups++ ? '0.8.0' : '0.7.0');
  await assert.rejects(ctx.run(), /latest GitHub release changed/);
  assert(ctx.writes.every((key) => key.startsWith('releases/v0.7.0/')));
  assert(!ctx.files.has('latest.json'));
});

test('retention targets only recognized installer keys and keeps the previous complete version', () => {
  const keys = (tag) => suffixes.map((suffix) => `releases/v${tag}/Monkeys-Law-${tag}-${suffix}`);
  const unrelated = [
    'latest.json',
    'releases/v0.7.0/other.exe',
    'releases/v0.5.0/Monkeys-Law-0.1.0-win-x64.exe',
    'releases/v0.1.0/archive/anything',
    'releases/v0.7.0/changelog',
  ];
  const managed = [...keys('0.1.0'), ...keys('0.9.0'), keys('0.10.0')[0], ...keys('0.11.0')];
  const removed = obsoleteKeys([...unrelated, ...managed], '0.11.0');
  assert.deepEqual(new Set(removed), new Set([...keys('0.1.0'), keys('0.10.0')[0]]));
});

test('rejects pre-releases, ambiguous assets, invalid digests, and oversized installers', () => {
  const candidate = release('0.7.0');
  assert.throws(() => releasePlan({ ...candidate, prerelease: true }), /stable/);
  assert.throws(() => releasePlan({ ...candidate, tag_name: 'v0.7.0-rc.1' }), /stable/);
  assert.throws(
    () => releasePlan({ ...candidate, assets: [...candidate.assets, candidate.assets[0]] }),
    /asset/,
  );
  candidate.assets[0].digest = null;
  assert.throws(() => releasePlan(candidate), /SHA-256/);
  candidate.assets[0].size = 512 * 1024 * 1024 + 1;
  assert.throws(() => releasePlan(candidate), /size/);
});

test('public verification checks bytes, cache headers, and usable download ranges', async (t) => {
  const object = releasePlan(release('0.7.0')).assets[0];
  let bytes = Buffer.from(object.name);
  let supportRange = true;
  let transientFailures;
  const server = createServer((req, res) => {
    if (transientFailures !== undefined) {
      transientFailures++;
      res.writeHead(503).end();
      return;
    }
    const range = !!req.headers.range && supportRange;
    res.writeHead(range ? 206 : 200, {
      'Content-Length': range ? 1 : bytes.length,
      'Content-Type': object.type,
      'Content-Disposition': disposition(object),
      'Cache-Control': object.cache,
      ...(range ? { 'Content-Range': `bytes 0-0/${bytes.length}` } : {}),
    });
    res.end(range ? bytes.subarray(0, 1) : bytes);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const verify = publicVerifier(`http://127.0.0.1:${server.address().port}`);
  await verify(object, 'full');
  await verify(object, 'range');
  supportRange = false;
  await assert.rejects(verify(object, 'range'), /HTTP 200/);
  bytes = Buffer.alloc(bytes.length);
  await assert.rejects(verify(object, 'full'), /SHA-256/);
  transientFailures = 0;
  await assert.rejects(
    verify(object, 'full', false, () => {
      throw new Error('budget paused');
    }),
    /budget paused/,
  );
  assert.equal(transientFailures, 1);
});
