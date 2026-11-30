import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { startUpdateChecks } from '../desktopUpdates.mjs';
import { RELEASE_TARGETS, versionedInstaller } from '../releaseTargets.mjs';
import { installerSignaturePayload } from '../updateSignature.mjs';

const keys = generateKeyPairSync('ed25519');
const bytes = Buffer.from('verified installer bytes');
const version = '0.10.0';

function release(target, releaseVersion = version) {
  const entry = {
    ...versionedInstaller(releaseVersion, target),
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  entry.signature = sign(
    null,
    installerSignaturePayload(releaseVersion, target, entry),
    keys.privateKey,
  ).toString('base64');
  return {
    version: releaseVersion,
    tag: 'v' + releaseVersion,
    installers: { [target.key]: entry },
  };
}

async function fixture(t, overrides = {}) {
  const target = overrides.target ?? RELEASE_TARGETS[0];
  const directory = overrides.directory ?? (await mkdtemp(path.join(tmpdir(), 'game-updates-')));
  if (!overrides.directory) t.after(() => rm(directory, { recursive: true, force: true }));
  const manifest = release(target);
  const calls = [];
  const statuses = [];
  const installs = [];
  const updates = startUpdateChecks({
    directory,
    currentVersion: '0.9.9',
    target,
    publicKey: keys.publicKey,
    onStatus: (status) => statuses.push(status),
    request: async (url, options) => {
      calls.push({ url, options });
      return url.endsWith('/latest.json') ? Response.json(manifest) : new Response(bytes);
    },
    install: async (input) => installs.push(input),
    ...overrides,
  });
  t.after(() => updates.stop());
  return { updates, calls, statuses, installs, manifest, directory };
}

test('a missing release key disables update operations independently of the game', async (t) => {
  const { updates, calls, installs } = await fixture(t, { publicKey: null });
  await updates.check();
  assert.equal(updates.status.state, 'error');
  assert.equal(await updates.install(version, () => true), false);
  assert.deepEqual(calls, []);
  assert.deepEqual(installs, []);
});

test('background and manual checks share the signed download and never arm install on exit', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { updates, calls, statuses, installs, directory } = await fixture(t);
  t.mock.timers.tick(4000);
  const check = updates.check();
  assert.equal(updates.check(), check);
  await check;
  assert.deepEqual(
    statuses.map((s) => s.state),
    ['checking', 'downloading', 'downloading', 'ready'],
  );
  assert.equal(statuses.at(-2).percent, 99);
  const expected = versionedInstaller(version, RELEASE_TARGETS[0]);
  assert.deepEqual(
    calls.map((c) => c.url),
    ['https://downloads.monkeyslaw.cc/latest.json', expected.url],
  );
  for (const { options } of calls) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.bypassCustomProtocolHandlers, true);
  }
  assert.deepEqual(await readFile(path.join(directory, expected.name)), bytes);
  assert.equal(await updates.install(version, () => false), false);
  assert.deepEqual(updates.status, {
    state: 'ready',
    currentVersion: '0.9.9',
    availableVersion: version,
    percent: 0,
  });
  t.mock.timers.tick(60 * 60 * 1000);
  await updates.check();
  assert.equal(calls.length, 3, 'only the manifest is checked again');
  updates.stop();
  assert.equal(await updates.install(version, () => true), false);
  assert.deepEqual(installs, []);
});

test('confirmation names the staged version and concurrently requested installs run only once', async (t) => {
  for (const target of RELEASE_TARGETS) {
    const { updates, installs, directory, manifest } = await fixture(t, { target });
    await updates.check();
    assert.equal(await updates.install('0.11.0', () => true), false);
    const consent = Promise.withResolvers();
    const install = updates.install(version, (shownVersion) => {
      assert.equal(shownVersion, version);
      return consent.promise;
    });
    assert.equal(await updates.install(version, () => true), false);
    assert.deepEqual(installs, []);
    consent.resolve(true);
    assert.equal(await install, true);
    const { name, bytes, sha256, signature } = manifest.installers[target.key];
    assert.deepEqual(installs, [
      { version, file: path.join(directory, name), bytes, sha256, signature },
    ]);
  }
});

test('a normal quit preserves a verified staged installer for offline use after relaunch', async (t) => {
  const first = await fixture(t);
  await first.updates.check();
  first.updates.stop();
  const second = await fixture(t, {
    directory: first.directory,
    request: async () => {
      throw new Error('offline');
    },
  });
  await second.updates.check();
  assert.equal(second.updates.status.state, 'ready');
  assert.equal(second.installs.length, 0);
  assert.equal(await second.updates.install(version, () => true), true);
  assert.equal(second.installs.length, 1);
  second.updates.stop();
  const upgraded = await fixture(t, { directory: first.directory, currentVersion: version });
  await upgraded.updates.check();
  assert.equal(upgraded.updates.status.state, 'current');
  assert.deepEqual(await readdir(first.directory), []);
});

test('wrong signatures, changed version, foreign URLs and oversized or malformed manifests fail before download', async (t) => {
  const target = RELEASE_TARGETS[0];
  const base = release(target);
  const entry = base.installers.macos;
  const installers = (patch) => ({ ...base, installers: { macos: { ...entry, ...patch } } });
  const invalid = [
    installers({ signature: undefined }),
    installers({ signature: 'x'.repeat(88) }),
    installers({ sha256: 'a'.repeat(64) }),
    installers({ bytes: 2 ** 30 }),
    installers({ url: 'https://unrelated.invalid/file' }),
    { ...base, tag: 'v0.9.0' },
    { ...base, version: '0.10.0-beta', tag: 'v0.10.0-beta' },
    {
      ...release(target, '0.11.0'),
      installers: {
        macos: {
          ...entry,
          ...versionedInstaller('0.11.0', target),
        },
      },
    },
  ].map((m) => () => Response.json(m));
  invalid.push(
    () => Response.json('x'.repeat(17_000)),
    () => new Response('offline', { status: 503 }),
  );
  for (const response of invalid) {
    let requests = 0;
    const { updates, directory } = await fixture(t, {
      request: () => {
        requests++;
        return response();
      },
    });
    await updates.check();
    assert.equal(requests, 1);
    assert.equal(updates.status.state, 'error');
    assert.deepEqual(await readdir(directory), []);
  }
});

test('stream size and digest errors clean partial data, and a later retry can stage the update', async (t) => {
  const manifest = release(RELEASE_TARGETS[0]);
  const blobs = [
    () => new Response(bytes, { headers: { 'Content-Length': '999' } }),
    () => new Response(Buffer.alloc(bytes.length + 1)),
    () => new Response(bytes.subarray(0, 2)),
    () => new Response(Buffer.alloc(bytes.length)),
    () => new Response(null, { status: 302, headers: { location: 'https://example.org' } }),
  ];
  const { updates, directory } = await fixture(t, {
    request: (url) =>
      url.endsWith('.json')
        ? Response.json(manifest)
        : (blobs.shift() ?? (() => new Response(bytes)))(),
  });
  while (blobs.length) {
    await updates.check();
    assert.equal(updates.status.state, 'downloadError');
    assert.deepEqual(await readdir(directory), []);
  }
  await updates.check();
  assert.equal(updates.status.state, 'ready');
});

test('changing a staged file blocks installation, even when the replacement is the same length', async (t) => {
  const { updates, directory, installs } = await fixture(t);
  await updates.check();
  await writeFile(
    path.join(directory, versionedInstaller(version, RELEASE_TARGETS[0]).name),
    Buffer.alloc(bytes.length),
  );
  assert.equal(await updates.install(version, () => true), false);
  assert.equal(updates.status.state, 'downloadError');
  assert.deepEqual(installs, []);
  assert.deepEqual(await readdir(directory), []);
});

test('the player can retry or keep playing when native installation is cancelled or cannot start', async (t) => {
  for (const [code, state] of [
    ['UPDATE_CANCELLED', 'ready'],
    ['ERR_UPDATE_LOCATION', 'locationError'],
    ['OTHER', 'installError'],
  ]) {
    const { updates } = await fixture(t, {
      install: async () => {
        throw Object.assign(new Error(), { code });
      },
    });
    await updates.check();
    assert.equal(await updates.install(version, () => true), false);
    assert.equal(updates.status.state, state);
    assert.equal(updates.status.availableVersion, version);
  }
});

test('quitting cancels active network work and ignores a late restart confirmation', async (t) => {
  const started = Promise.withResolvers();
  const { updates, statuses } = await fixture(t, {
    request: (_url, { signal }) => {
      started.resolve(signal);
      return new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      );
    },
  });
  const pending = updates.check();
  const signal = await started.promise;
  updates.stop();
  await pending;
  assert.ok(signal.aborted);
  assert.deepEqual(
    statuses.map((s) => s.state),
    ['checking'],
  );

  const cached = await fixture(t);
  await cached.updates.check();
  const consent = Promise.withResolvers();
  const decision = cached.updates.install(version, () => consent.promise);
  cached.updates.stop();
  consent.resolve(true);
  assert.equal(await decision, false);
  assert.deepEqual(cached.installs, []);
});

test('a signed stable feed can withdraw a previously staged version; an unsigned response cannot', async (t) => {
  const target = RELEASE_TARGETS[0];
  let feed = release(target);
  const { updates, directory } = await fixture(t, {
    currentVersion: '0.8.0',
    request: (url) => (url.endsWith('.json') ? Response.json(feed) : new Response(bytes)),
  });
  await updates.check();
  feed = { version: '0.8.0', tag: 'v0.8.0' };
  await updates.check();
  assert.equal(updates.status.availableVersion, version);
  feed = release(target, '0.9.0');
  await updates.check();
  assert.equal(updates.status.availableVersion, '0.9.0');
  assert.equal(await updates.install(version, () => true), false);
  feed = release(target, '0.8.0');
  await updates.check();
  assert.equal(updates.status.state, 'current');
  assert.deepEqual(await readdir(directory), []);
});

test('a background fetch does not delay or change the release in an open restart confirmation', async (t) => {
  const target = RELEASE_TARGETS[0];
  const network = Promise.withResolvers();
  let refresh = false;
  const { updates, installs } = await fixture(t, {
    request: (url) => {
      if (!url.endsWith('.json')) return new Response(bytes);
      return refresh ? network.promise : Response.json(release(target));
    },
  });
  await updates.check();
  refresh = true;
  const checking = updates.check();
  const consent = Promise.withResolvers();
  let shown;
  const pending = updates.install(version, (value) => {
    shown = value;
    return consent.promise;
  });
  assert.equal(shown, version);
  network.resolve(Response.json(release(target, '0.11.0')));
  await checking;
  consent.resolve(true);
  assert.equal(await pending, true);
  assert.equal(installs[0].version, version);
});
