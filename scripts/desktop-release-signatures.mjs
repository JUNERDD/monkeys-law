import assert from 'node:assert/strict';
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RELEASE_TARGETS, versionedInstaller } from '../apps/desktop/releaseTargets.mjs';
import { installerSignaturePayload } from '../apps/desktop/updateSignature.mjs';
import { readSignatureFile, signatureAsset, verifiedInstallers } from './downloads/releases.mjs';
import { githubSource } from './downloads/storage.mjs';
import { hashStream } from './downloads/sync.mjs';

export async function signDesktopRelease(version, paths, privatePem, publicPem) {
  assert(
    typeof privatePem === 'string' && /^-----BEGIN PRIVATE KEY-----\r?\n/.test(privatePem),
    'Set DESKTOP_UPDATE_PRIVATE_KEY to the multiline Ed25519 PKCS#8 PEM.',
  );
  const privateKey = createPrivateKey({ key: privatePem, type: 'pkcs8', format: 'pem' });
  assert(
    /^-----BEGIN PUBLIC KEY-----\r?\n/.test(publicPem),
    'Expected the bundled SPKI public key.',
  );
  assert(
    privateKey.asymmetricKeyType === 'ed25519' &&
      createPublicKey(privateKey).equals(createPublicKey(publicPem)),
    'The desktop signing key does not match the bundled Ed25519 public key.',
  );
  assert.equal(paths.length, RELEASE_TARGETS.length, 'Expected the three tested installers.');
  const signatures = {};
  for (const target of RELEASE_TARGETS) {
    const { name } = versionedInstaller(version, target);
    const matches = paths.filter((path) => basename(path) === name);
    assert(matches.length === 1, `Expected one tested ${name}.`);
    const installer = await hashStream(createReadStream(matches[0]));
    signatures[target.key] = sign(
      null,
      installerSignaturePayload(version, target, installer),
      privateKey,
    ).toString('base64');
  }
  return `${JSON.stringify({ version, signatures }, null, 2)}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [operation, ...args] = process.argv.slice(2);
  const publicKey = await readFile(
    new URL('../apps/desktop/update-public-key.pem', import.meta.url),
  );
  if (operation === 'sign') {
    const [version, output, ...paths] = args;
    const sidecar = await signDesktopRelease(
      version,
      paths,
      process.env.DESKTOP_UPDATE_PRIVATE_KEY,
      publicKey,
    );
    await writeFile(output, sidecar);
  } else if (operation === 'verify') {
    const [releasePath] = args;
    const release = JSON.parse(await readFile(releasePath, 'utf8'));
    const version = release.tag_name.slice(1);
    const asset = signatureAsset(release);
    const sidecar = asset
      ? await readSignatureFile(
          githubSource(dirname(releasePath)).download(release.tag_name, asset.name),
        )
      : undefined;
    const { installers } = verifiedInstallers(release, sidecar, publicKey);
    console.log(JSON.stringify({ version, tag: release.tag_name, installers }));
  } else {
    throw new Error('Expected sign or verify.');
  }
}
