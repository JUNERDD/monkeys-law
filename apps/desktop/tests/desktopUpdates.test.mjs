import assert from 'node:assert/strict';
import test from 'node:test';
import { releasePlan } from '../../../scripts/downloads/releases.mjs';
import { startUpdateChecks } from '../desktopUpdates.mjs';
import { RELEASE_TARGETS } from '../releaseTargets.mjs';

function releaseManifest(version) {
  const assets = ['mac-arm64.dmg', 'win-x64.exe', 'linux-amd64.deb'].map((suffix) => ({
    name: `Monkeys-Law-${version}-${suffix}`,
    digest: 'sha256:' + 'a'.repeat(64),
    size: 1024,
    state: 'uploaded',
  }));
  return JSON.parse(releasePlan({ tag_name: 'v' + version, assets }).manifest);
}

function fixture(t, overrides = {}) {
  const statuses = [];
  const opened = [];
  const calls = [];
  const updates = startUpdateChecks({
    currentVersion: '0.9.2',
    target: RELEASE_TARGETS[0],
    request: async (...args) => {
      calls.push(args);
      return Response.json(releaseManifest('0.10.0'));
    },
    onStatus: (s) => statuses.push(s.state),
    openExternal: async (url) => opened.push(url),
    ...overrides,
  });
  t.after(() => updates.stop());
  return { updates, statuses, opened, calls };
}

test('the installed client checks in the background and waits for the player to open a download', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { updates, statuses, opened, calls } = fixture(t);
  assert.equal(updates.status.state, 'idle');
  assert.equal(await updates.openDownload(), false);
  t.mock.timers.tick(4000);
  assert.equal(calls.length, 1);
  await updates.check();
  assert.equal(calls.length, 1, 'manual and scheduled checks share the same request');
  assert.deepEqual(statuses, ['checking', 'available']);
  assert.deepEqual(updates.status, {
    state: 'available',
    currentVersion: '0.9.2',
    availableVersion: '0.10.0',
  });
  const [url, options] = calls[0];
  assert.equal(url, 'https://downloads.monkeyslaw.cc/latest.json');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.equal(options.bypassCustomProtocolHandlers, true);
  assert.deepEqual(opened, []);
  assert.equal(await updates.openDownload(), true);
  assert.deepEqual(opened, [
    'https://downloads.monkeyslaw.cc/releases/v0.10.0/Monkeys-Law-0.10.0-mac-arm64.dmg',
  ]);
  t.mock.timers.tick(60 * 60 * 1000);
  assert.equal(calls.length, 2);
  await updates.check();
  updates.stop();
  t.mock.timers.tick(60 * 60 * 1000);
  assert.equal(calls.length, 2);
});

test('uses the matching verified Windows and Linux installer when a prerelease graduates', async (t) => {
  for (const [platform, suffix] of [
    ['win32', 'win-x64.exe'],
    ['linux', 'linux-amd64.deb'],
  ]) {
    const target = RELEASE_TARGETS.find(
      (item) => item.platform === platform && item.arch === 'x64',
    );
    const { updates, opened } = fixture(t, { currentVersion: '0.10.0-rc.1', target });
    await updates.check();
    assert.equal(await updates.openDownload(), true);
    assert.deepEqual(opened, [
      `https://downloads.monkeyslaw.cc/releases/v0.10.0/Monkeys-Law-0.10.0-${suffix}`,
    ]);
  }
});

test('equal, rebuilt and newer installed versions never offer a downgrade', async (t) => {
  for (const currentVersion of ['0.10.0', '0.10.0+local.2', '0.10.1-beta.1', '1.0.0']) {
    const { updates } = fixture(t, { currentVersion });
    await updates.check();
    assert.equal(updates.status.state, 'current');
    assert.equal(await updates.openDownload(), false);
  }
});

test('unreachable, oversized and invalid feeds leave the download disabled and can be retried', async (t) => {
  const manifest = releaseManifest('0.10.0');
  const responses = [
    () => {
      throw new Error('offline');
    },
    () => new Response('unavailable', { status: 503 }),
    () => new Response('{', { headers: { 'content-type': 'application/json' } }),
    () => Response.json('x'.repeat(20_000)),
    () => Response.json({ ...manifest, version: '1.0.0-beta.1', tag: 'v1.0.0-beta.1' }),
    () => Response.json({ ...manifest, tag: 'v0.9.0' }),
    () => Response.json({ ...manifest, installers: {} }),
    () =>
      Response.json({
        ...manifest,
        installers: {
          macos: { ...manifest.installers.macos, url: 'https://example.org/installer' },
        },
      }),
  ];
  const { updates, opened } = fixture(t, {
    request: () => responses.shift()?.() ?? Response.json(manifest),
  });
  while (responses.length) {
    await updates.check();
    assert.equal(updates.status.state, 'error');
    assert.equal(await updates.openDownload(), false);
  }
  await updates.check();
  assert.equal(updates.status.state, 'available');
  assert.deepEqual(opened, []);
});

test('quitting cancels a pending check without publishing a stale result', async (t) => {
  let signal;
  const { updates, statuses } = fixture(t, {
    request: (_url, options) =>
      new Promise((_resolve, reject) => {
        signal = options.signal;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }),
  });
  const pending = updates.check();
  updates.stop();
  await pending;
  assert.ok(signal.aborted);
  assert.deepEqual(statuses, ['checking']);
});
