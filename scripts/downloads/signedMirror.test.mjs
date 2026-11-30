import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { RELEASE_TARGETS } from '../../apps/desktop/releaseTargets.mjs';
import { verifyInstallerSignature } from '../../apps/desktop/updateSignature.mjs';
import { signDesktopRelease } from '../desktop-release-signatures.mjs';
import { fixture, release, sha } from './mirrorFixture.mjs';
import { SIGNATURES_NAME } from './releases.mjs';

async function signedFixture(t) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const ctx = await fixture(t, publicKey);
  const candidate = release('0.8.0');
  const paths = [];
  for (const { name } of candidate.assets) {
    const path = join(ctx.directory, name);
    await writeFile(path, name);
    paths.push(path);
  }
  const signed = await signDesktopRelease(
    '0.8.0',
    paths,
    privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicKey.export({ type: 'spki', format: 'pem' }),
  );
  const downloads = [];
  const serve = (source = candidate, sidecar = signed, bytes = sidecar) => {
    const assets = [...source.assets];
    if (sidecar) {
      assets.push({
        name: SIGNATURES_NAME,
        size: Buffer.byteLength(sidecar),
        state: 'uploaded',
        digest: `sha256:${sha(sidecar)}`,
      });
    }
    const snapshot = { ...source, assets };
    ctx.github.latest = () => snapshot;
    ctx.github.download = async (_tag, name) => {
      downloads.push(name);
      const path = join(ctx.directory, name);
      await writeFile(path, name === SIGNATURES_NAME ? bytes : name);
      return path;
    };
    return snapshot;
  };
  return { ...ctx, candidate, downloads, publicKey, serve, signed };
}

test('a signed release publishes independently verifiable entries and reuses its installer bytes', async (t) => {
  const ctx = await signedFixture(t);
  ctx.serve();
  await ctx.run();
  const manifest = JSON.parse(ctx.files.get('latest.json').bytes);
  for (const target of RELEASE_TARGETS) {
    const installer = manifest.installers[target.key];
    assert(verifyInstallerSignature(manifest.version, target, installer, ctx.publicKey));
    assert.equal(
      installer.sha256,
      sha(ctx.files.get(new URL(installer.url).pathname.slice(1)).bytes),
    );
  }
  assert.equal(ctx.writes.length, 8);
  ctx.downloads.length = 0;
  await ctx.run();
  assert.deepEqual(ctx.downloads, [SIGNATURES_NAME]);
  assert.equal(ctx.writes.length, 8);
});

test('a missing, corrupted or swapped signature preserves the previous public release', async (t) => {
  const ctx = await signedFixture(t);
  await ctx.run();
  const previous = ctx.files.get('latest.json').bytes;
  assert.equal(JSON.parse(previous).installers.macos.signature, undefined);
  ctx.writes.length = 0;
  ctx.serve(ctx.candidate, null);
  await assert.rejects(ctx.run(), /Missing release signatures/);
  ctx.serve(ctx.candidate, ctx.signed, 'damaged');
  await assert.rejects(ctx.run(), /differs from GitHub/);
  const other = JSON.parse(ctx.signed);
  [other.signatures.linux, other.signatures.macos] = [
    other.signatures.macos,
    other.signatures.linux,
  ];
  ctx.serve(ctx.candidate, JSON.stringify(other));
  await assert.rejects(ctx.run(), /Invalid signature/);
  ctx.serve(release('0.8.1'), ctx.signed);
  await assert.rejects(ctx.run(), /Invalid release signature file/);
  const changed = release('0.8.0');
  changed.assets[0].digest = `sha256:${sha('other bytes')}`;
  ctx.serve(changed);
  await assert.rejects(ctx.run(), /Invalid signature/);
  assert.deepEqual(ctx.writes, []);
  assert.deepEqual(ctx.files.get('latest.json').bytes, previous);
});

test('a signature asset changed during mirroring stops promotion and can be retried', async (t) => {
  const ctx = await signedFixture(t);
  const initial = ctx.serve();
  let lookups = 0;
  const renamed = initial.assets.map((asset) =>
    asset.name === SIGNATURES_NAME ? { ...asset, digest: `sha256:${sha('replaced')}` } : asset,
  );
  ctx.github.latest = () => (lookups++ ? { ...initial, assets: renamed } : initial);
  await assert.rejects(ctx.run(), /differs from GitHub/);
  assert(ctx.writes.every((key) => key.startsWith('releases/v0.8.0/')));
  assert(!ctx.files.has('latest.json'));
  ctx.serve();
  ctx.downloads.length = 0;
  assert.equal((await ctx.run()).status, 'verified');
  assert.deepEqual(ctx.downloads, [SIGNATURES_NAME]);
});
