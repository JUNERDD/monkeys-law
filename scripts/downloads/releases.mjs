import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import {
  DOWNLOAD_ORIGIN,
  RELEASE_TARGETS,
  STABLE_VERSION,
  versionedInstaller,
} from '../../apps/desktop/releaseTargets.mjs';
import { verifyInstallerSignature } from '../../apps/desktop/updateSignature.mjs';

export { DOWNLOAD_ORIGIN as ORIGIN };
export const SHORT_CACHE = 'public, max-age=60, must-revalidate';
export const LONG_CACHE = 'public, max-age=31536000, immutable';
export const SIGNATURES_NAME = 'desktop-update-signatures.json';
const MAX_BYTES = 512 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 16 * 1024;

export function signatureAsset(release) {
  const assets = release.assets.filter(({ name }) => name === SIGNATURES_NAME);
  // Releases before 0.8.0 shipped before the signing key was introduced.
  if (!assets.length && /^v0\.[0-7]\./.test(release.tag_name)) return;
  assert(assets.length === 1 && assets[0].state === 'uploaded', 'Missing release signatures.');
  const asset = assets[0];
  assert(
    Number.isSafeInteger(asset.size) && asset.size > 0 && asset.size <= MAX_SIGNATURE_BYTES,
    'Unexpected release signature file size.',
  );
  assert(/^sha256:[0-9a-f]{64}$/.test(asset.digest), 'Missing release signature file digest.');
  return asset;
}

export async function readSignatureFile(path) {
  const file = await open(path, 'r');
  try {
    assert((await file.stat()).size <= MAX_SIGNATURE_BYTES, 'Release signature file is too large.');
    return await file.readFile();
  } finally {
    await file.close();
  }
}

function releaseSignatures(release, version, file) {
  const asset = signatureAsset(release);
  if (!asset) {
    assert(file === undefined, 'Unexpected release signature file.');
    return;
  }
  assert(
    Buffer.isBuffer(file) &&
      file.length === asset.size &&
      'sha256:' + createHash('sha256').update(file).digest('hex') === asset.digest,
    'Release signature file differs from GitHub.',
  );
  const data = JSON.parse(file.toString('utf8'));
  assert(data?.version === version && data.signatures, 'Invalid release signature file.');
  return data.signatures;
}

export function stableReleaseVersion(release) {
  const tag = release.tag_name;
  assert(!release.draft && !release.prerelease, 'Expected a published stable release.');
  assert(
    typeof tag === 'string' && tag.startsWith('v') && STABLE_VERSION.test(tag.slice(1)),
    'Invalid stable tag.',
  );
  return tag.slice(1);
}

export function releasePlan(release, signatureFile, publicKey) {
  const tag = release.tag_name;
  const version = stableReleaseVersion(release);
  const { assets, installers } = verifiedInstallers(release, signatureFile, publicKey);
  const manifest = `${JSON.stringify({ version, tag, installers }, null, 2)}\n`;
  return { id: release.id, version, tag, assets, manifest };
}

export function verifiedInstallers(release, signatureFile, publicKey) {
  const version = release.tag_name.slice(1);
  const signatures = releaseSignatures(release, version, signatureFile);
  const installers = {};
  const assets = RELEASE_TARGETS.map((target) => {
    const { name, key, url } = versionedInstaller(version, target);
    const matching = release.assets.filter((item) => item.name === name);
    assert(
      matching.length === 1 && matching[0].state === 'uploaded',
      `Missing release asset ${name}.`,
    );
    const { digest, size: bytes } = matching[0];
    assert(
      Number.isSafeInteger(bytes) && bytes > 0 && bytes <= MAX_BYTES,
      `Unexpected size for ${name}.`,
    );
    assert(/^sha256:[0-9a-f]{64}$/.test(digest), `Missing SHA-256 for ${name}.`);
    const sha256 = digest.slice(7);
    const alias = `latest/Monkeys-Law-${target.suffix}`;
    installers[target.key] = {
      name,
      bytes,
      sha256,
      url,
      latest: `${DOWNLOAD_ORIGIN}/${alias}`,
    };
    if (signatures) {
      const installer = installers[target.key];
      installer.signature = signatures[target.key];
      assert(
        verifyInstallerSignature(version, target, installer, publicKey),
        `Invalid signature for ${name}.`,
      );
    }
    return { name, key, alias, bytes, sha256, type: target.type, cache: LONG_CACHE };
  });
  return { assets, installers };
}

export function textObject(key, content, type) {
  const body = Buffer.from(content);
  return {
    key,
    body,
    bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex'),
    type,
    cache: SHORT_CACHE,
  };
}

export function disposition(object) {
  return object.name ? `attachment; filename="${object.name}"` : undefined;
}

export function matches(head, object) {
  return (
    head?.Metadata?.sha256 === object.sha256 &&
    head.ContentLength === object.bytes &&
    head.CacheControl === object.cache &&
    head.ContentType === object.type &&
    head.ContentDisposition === disposition(object)
  );
}

// Only keys that exactly match a release asset belong to this retention policy.
export function obsoleteKeys(keys, current) {
  const versions = new Map();
  for (const key of keys) {
    const [prefix, tag, name, ...rest] = key.split('/');
    if (prefix !== 'releases' || rest.length || !tag?.startsWith('v')) continue;
    const version = tag.slice(1);
    if (!STABLE_VERSION.test(version)) continue;
    if (!RELEASE_TARGETS.some((target) => name === versionedInstaller(version, target).name))
      continue;
    if (!versions.has(version)) versions.set(version, []);
    versions.get(version).push(key);
  }
  const compare = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const previous = [...versions.keys()]
    .filter((v) => compare(v, current) < 0 && versions.get(v).length === RELEASE_TARGETS.length)
    .sort(compare)
    .at(-1);
  return [...versions]
    .filter(([v]) => v !== current && v !== previous)
    .flatMap(([, items]) => items);
}
