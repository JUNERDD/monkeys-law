import semver from 'semver';
import { DOWNLOAD_ORIGIN, STABLE_VERSION, versionedInstaller } from './releaseTargets.mjs';
import { verifyInstallerSignature } from './updateSignature.mjs';

export const MAX_MANIFEST_BYTES = 16 * 1024;
const MAX_INSTALLER_BYTES = 512 * 1024 * 1024;

export function fetchOptions(signal) {
  return {
    bypassCustomProtocolHandlers: true,
    credentials: 'omit',
    redirect: 'error',
    signal,
  };
}

export async function readManifest(request, signal) {
  const response = await request(`${DOWNLOAD_ORIGIN}/latest.json`, {
    ...fetchOptions(signal),
    cache: 'no-cache',
    headers: { Accept: 'application/json' },
  });
  try {
    if (
      response.status !== 200 ||
      response.redirected ||
      response.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
      Number(response.headers.get('content-length')) > MAX_MANIFEST_BYTES ||
      !response.body
    )
      throw new Error('The update manifest is unavailable.');
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > MAX_MANIFEST_BYTES) throw new Error('The update manifest is too large.');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
  } finally {
    await response.body?.cancel().catch(() => {});
  }
}

export function selectUpdate(manifest, { currentVersion, target, publicKey }) {
  const version = manifest?.version;
  if (
    typeof version !== 'string' ||
    !STABLE_VERSION.test(version) ||
    semver.valid(version) !== version ||
    manifest.tag !== `v${version}`
  )
    throw new Error('Invalid stable release.');
  if (!semver.gt(version, currentVersion)) return null;
  const installer = manifest.installers?.[target.key];
  const expected = versionedInstaller(version, target);
  if (
    installer?.name !== expected.name ||
    installer.url !== expected.url ||
    !Number.isSafeInteger(installer.bytes) ||
    installer.bytes < 1 ||
    installer.bytes > MAX_INSTALLER_BYTES ||
    typeof installer.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(installer.sha256) ||
    !verifyInstallerSignature(version, target, installer, publicKey)
  )
    throw new Error('The update signature or installer details are invalid.');
  return {
    version,
    ...expected,
    bytes: installer.bytes,
    sha256: installer.sha256,
    signature: installer.signature,
  };
}
