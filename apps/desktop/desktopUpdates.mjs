import { discardUpdate, restoreUpdate, stageUpdate, verifyFile } from './updateCache.mjs';
import { readManifest, selectUpdate } from './updateFeed.mjs';
import { verifyInstallerSignature } from './updateSignature.mjs';

const CHECK_INTERVAL = 60 * 60 * 1000;

export function startUpdateChecks({
  currentVersion,
  target,
  publicKey,
  directory,
  request,
  install,
  onStatus,
}) {
  const selection = { currentVersion, target, publicKey };
  const lifetime = new AbortController();
  let status = { state: 'idle', currentVersion, availableVersion: null, percent: 0 };
  let staged;
  let checking;
  let installing;
  let restored = false;
  let timer = schedule(4000);

  function schedule(delay) {
    const timeout = setTimeout(check, delay);
    timeout.unref();
    return timeout;
  }

  function publish(state, version = null, percent = 0) {
    if (lifetime.signal.aborted) return;
    status = { state, currentVersion, availableVersion: version, percent };
    onStatus(status);
  }

  async function refresh() {
    if (!publicKey) {
      publish('error');
      return;
    }
    if (!restored) {
      restored = true;
      staged = await restoreUpdate(directory, selection, lifetime.signal);
      if (staged) publish('ready', staged.version);
    }
    if (!staged) publish('checking');
    let update;
    try {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(10_000)]);
      const manifest = await readManifest(request, signal);
      // A visible confirmation owns the exact staged release until the player answers.
      if (installing || status.state === 'installing' || lifetime.signal.aborted) return;
      update = selectUpdate(manifest, selection);
      if (staged && update?.sha256 === staged.sha256 && update.version === staged.version) return;
      if (!update) {
        if (staged) {
          // An authenticated current release can withdraw an offer. Legacy unsigned feeds cannot.
          if (
            !verifyInstallerSignature(
              manifest.version,
              target,
              manifest.installers?.[target.key],
              publicKey,
            )
          )
            return;
          staged = undefined;
          await discardUpdate(directory);
        }
        publish('current');
        return;
      }
      publish('downloading', update.version);
      if (staged) {
        staged = undefined;
        await discardUpdate(directory);
      }
      await stageUpdate({
        directory,
        update,
        manifest,
        request,
        signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(30 * 60 * 1000)]),
        onProgress: (percent) => publish('downloading', update.version, percent),
      });
      staged = update;
      publish('ready', update.version);
    } catch {
      if (installing || status.state === 'installing') return;
      if (staged) publish('ready', staged.version);
      else if (update) publish('downloadError', update.version);
      else publish('error');
    }
  }

  function check() {
    if (lifetime.signal.aborted || installing || status.state === 'installing') return;
    if (checking) return checking;
    clearTimeout(timer);
    checking = refresh()
      .catch(() => publish('error'))
      .finally(() => {
        checking = undefined;
        if (!lifetime.signal.aborted) timer = schedule(CHECK_INTERVAL);
      });
    return checking;
  }

  async function confirmAndInstall(version, confirm) {
    if (lifetime.signal.aborted || staged?.version !== version) return false;
    try {
      if (!(await confirm(version)) || lifetime.signal.aborted) return false;
      publish('installing', version);
      let file;
      try {
        // The player may have left this file staged between sessions.
        file = await verifyFile(directory, staged, lifetime.signal);
      } catch {
        if (!lifetime.signal.aborted) {
          staged = undefined;
          await discardUpdate(directory);
          publish('downloadError', version);
        }
        return false;
      }
      lifetime.signal.throwIfAborted();
      const { bytes, sha256, signature } = staged;
      await install({ file, version, bytes, sha256, signature });
      return true;
    } catch (error) {
      const state =
        error?.code === 'ERR_UPDATE_LOCATION'
          ? 'locationError'
          : error?.code === 'UPDATE_CANCELLED'
            ? 'ready'
            : 'installError';
      publish(state, version);
      return false;
    }
  }

  return {
    check,
    get status() {
      return status;
    },
    install(version, confirm) {
      if (
        installing ||
        lifetime.signal.aborted ||
        staged?.version !== version ||
        !['ready', 'installError', 'locationError'].includes(status.state)
      )
        return Promise.resolve(false);
      installing = confirmAndInstall(version, confirm).finally(() => {
        installing = undefined;
        if (!lifetime.signal.aborted && status.state !== 'installing') {
          clearTimeout(timer);
          timer = schedule(CHECK_INTERVAL);
        }
      });
      return installing;
    },
    stop() {
      clearTimeout(timer);
      lifetime.abort();
    },
  };
}
