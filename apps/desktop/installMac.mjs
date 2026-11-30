import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const copy = promisify(execFile);

function waitUntilPrepared(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('The macOS update preparation timed out.'));
    }, 180_000);
    timeout.unref();
    let result = '';
    function finish(error) {
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    }
    child.once('error', finish);
    child.once('close', () =>
      finish(new Error('The macOS installer exited before preparing the update.')),
    );
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      result += chunk;
      if (!result.includes('\n') && result.length < 2048) return;
      if (result.trim() === 'READY') return finish();
      const error = new Error(
        result
          .trim()
          .replace(/^(?:ERROR|LOCATION) /, '')
          .slice(0, 2048),
      );
      if (result.startsWith('LOCATION ')) error.code = 'ERR_UPDATE_LOCATION';
      finish(error);
    });
  });
}

export async function installMac({
  file,
  version,
  executable,
  quit,
  helperPath = path.join(process.resourcesPath, 'monkeys-law-updater'),
}) {
  const work = await mkdtemp(path.join(tmpdir(), 'monkeys-law-mac-install-'));
  const helper = path.join(work, 'monkeys-law-updater');
  let child;
  try {
    // Keep the small, independently signed helper alive outside the app being replaced.
    await copy('/usr/bin/ditto', ['--qtn', helperPath, helper]);
    const profile = process.argv.find((arg) => arg.startsWith('--user-data-dir=/'));
    child = spawn(helper, [file, version, executable, ...(profile ? [profile] : [])], {
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    // A helper which fails preflight may close its pipe before the parent finishes reading.
    child.stdin.on('error', () => {});
    await waitUntilPrepared(child);
    await new Promise((resolve, reject) => {
      child.stdin.end('INSTALL\n', (error) => (error ? reject(error) : resolve()));
    });
    child.stdout.destroy();
    child.unref();
    quit();
  } catch (error) {
    child?.stdin.destroy();
    child?.kill('SIGTERM');
    // Do not recurse into a mount that the system could not detach.
    await unlink(helper).catch(() => {});
    await rmdir(work).catch(() => {});
    throw error;
  }
}
