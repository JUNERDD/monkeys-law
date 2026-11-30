import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { RELEASE_TARGETS, versionedInstaller } from '../../apps/desktop/releaseTargets.mjs';
import { verifyInstallerSignature } from '../../apps/desktop/updateSignature.mjs';
import { signDesktopRelease } from '../desktop-release-signatures.mjs';

test('the exact installer tuple authenticates by PEM or KeyObject and rejects alternate inputs', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const version = '0.8.10';
  const target = RELEASE_TARGETS[0];
  const sha256 = createHash('sha256').update('test').digest('hex');
  const installer = { bytes: 4, sha256 };
  const tuple = Buffer.from(
    `["desktop-update-v1","cc.monkeyslaw.client","0.8.10","macos",4,"${sha256}"]`,
  );
  installer.signature = sign(null, tuple, privateKey).toString('base64');
  const check = (v = version, os = target, asset = installer, key = publicKey) =>
    verifyInstallerSignature(v, os, asset, key);
  assert(check());
  assert(check(version, target, installer, publicKey.export({ format: 'pem', type: 'spki' })));
  assert.equal(check('0.8.11'), false);
  assert.equal(check(version, RELEASE_TARGETS[1]), false);
  assert.equal(check(version, target, { ...installer, bytes: 5 }), false);
  assert.equal(check(version, target, { ...installer, sha256: 'a'.repeat(64) }), false);
  assert.equal(check(version, target, installer, generateKeyPairSync('ed25519').publicKey), false);
  assert.equal(check(version, target, installer, 'invalid key'), false);
  for (const signature of [null, 'A'.repeat(88), installer.signature.replace(/=$/, ' '), '']) {
    assert.equal(check(version, target, { ...installer, signature }), false);
  }
  const otherDomain = Buffer.from(tuple.toString().replace('cc.monkeyslaw.client', 'other.app'));
  assert.equal(
    check(version, target, {
      ...installer,
      signature: sign(null, otherDomain, privateKey).toString('base64'),
    }),
    false,
  );
});

test('release signing requires the bundled key and the full set of correctly named tested bytes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'desktop-signatures-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const spki = publicKey.export({ type: 'spki', format: 'pem' });
  const version = '1.0.0-rc.1';
  const paths = await Promise.all(
    RELEASE_TARGETS.map(async (target) => {
      const path = join(dir, versionedInstaller(version, target).name);
      await writeFile(path, Buffer.from(target.key));
      return path;
    }),
  );
  const issue = (files = paths, privatePem = pem, publicPem = spki) =>
    signDesktopRelease(version, files, privatePem, publicPem);
  const signed = await issue();
  assert.equal(await issue([...paths].reverse()), signed, 'retry produces identical sidecar bytes');
  const { signatures } = JSON.parse(signed);
  for (const target of RELEASE_TARGETS) {
    assert(
      verifyInstallerSignature(
        version,
        target,
        {
          bytes: Buffer.byteLength(target.key),
          sha256: createHash('sha256').update(target.key).digest('hex'),
          signature: signatures[target.key],
        },
        publicKey,
      ),
    );
  }
  await assert.rejects(issue(paths, ''), /DESKTOP_UPDATE_PRIVATE_KEY/);
  await assert.rejects(issue(paths, pem, pem), /SPKI public key/);
  const other = generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  await assert.rejects(issue(paths, pem, other), /does not match/);
  await assert.rejects(issue(paths.slice(1)), /three tested installers/);
  await assert.rejects(issue([paths[1], paths[1], paths[2]]), /Expected one tested/);
  await writeFile(paths[0], '');
  await assert.rejects(issue(), /Invalid desktop update identity/);
});
