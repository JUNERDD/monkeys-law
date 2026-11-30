import semver from 'semver';
import { DOWNLOAD_ORIGIN, STABLE_VERSION, versionedInstaller } from './releaseTargets.mjs';

const CHECK_INTERVAL = 60 * 60 * 1000;
const MAX_MANIFEST_BYTES = 16 * 1024;

async function readManifest(request, signal) {
  const response = await request(`${DOWNLOAD_ORIGIN}/latest.json`, {
    bypassCustomProtocolHandlers: true,
    credentials: 'omit',
    redirect: 'error',
    headers: { Accept: 'application/json' },
    signal,
  });
  try {
    if (
      response.status !== 200 ||
      response.redirected ||
      response.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
      !response.body
    ) {
      throw new Error('The update manifest is unavailable.');
    }
    if (Number(response.headers.get('content-length')) > MAX_MANIFEST_BYTES) {
      throw new Error('The update manifest is too large.');
    }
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

function availableVersion(manifest, currentVersion, target) {
  const version = manifest?.version;
  if (
    typeof version !== 'string' ||
    !STABLE_VERSION.test(version) ||
    semver.valid(version) !== version ||
    manifest.tag !== `v${version}`
  ) {
    throw new Error('Invalid stable release.');
  }
  const installer = manifest.installers?.[target.key];
  const expected = versionedInstaller(version, target);
  if (
    installer?.name !== expected.name ||
    installer.url !== expected.url ||
    !Number.isSafeInteger(installer.bytes) ||
    installer.bytes < 1 ||
    !/^[a-f0-9]{64}$/.test(installer.sha256)
  ) {
    throw new Error('The release has no matching installer.');
  }
  return semver.gt(version, currentVersion) ? version : null;
}

export function startUpdateChecks({ currentVersion, target, request, openExternal, onStatus }) {
  let status = { state: 'idle', currentVersion, availableVersion: null };
  let stopped = false;
  let active;
  let pending;
  // Let the first game window load independently of the update service.
  let timer = setTimeout(check, 4000);
  timer.unref();

  function publish(state, version = null) {
    status = { state, currentVersion, availableVersion: version };
    onStatus(status);
  }

  function check() {
    if (stopped || pending) return pending;
    clearTimeout(timer);
    active = new AbortController();
    const signal = AbortSignal.any([active.signal, AbortSignal.timeout(10_000)]);
    publish('checking');
    pending = readManifest(request, signal)
      .then((manifest) => {
        const version = availableVersion(manifest, currentVersion, target);
        if (!stopped) publish(version ? 'available' : 'current', version);
      })
      .catch(() => {
        if (!stopped) publish('error');
      })
      .finally(() => {
        active = undefined;
        pending = undefined;
        if (!stopped) {
          timer = setTimeout(check, CHECK_INTERVAL);
          timer.unref();
        }
      });
    return pending;
  }

  return {
    check,
    get status() {
      return status;
    },
    async openDownload() {
      if (stopped || !status.availableVersion) return false;
      // Only the main process selects the immutable installer opened by the user's browser.
      const { url } = versionedInstaller(status.availableVersion, target);
      try {
        await openExternal(url);
        return true;
      } catch {
        return false;
      }
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      active?.abort();
    },
  };
}
