import childProcess from 'node:child_process';
import { once } from 'node:events';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import { posix, win32 } from 'node:path';

const debHelper = "/opt/Monkey's Law/resources/install-deb";

async function installDeb({ file, version, bytes, sha256, signature }) {
  const source = await fs.open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await source.stat();
    if (!stat.isFile() || stat.size !== bytes) throw new Error('The staged package has changed.');
    // pkexec retains stdin across authorization. Only the player process opens the cache path.
    const installer = childProcess.spawn(
      '/usr/bin/pkexec',
      ['--disable-internal-agent', debHelper, version, String(bytes), sha256, signature],
      { stdio: [source.fd, 'ignore', 'ignore'] },
    );
    const [code] = await once(installer, 'exit');
    if (code === 126) {
      throw Object.assign(new Error('System authorization was cancelled.'), {
        code: 'UPDATE_CANCELLED',
      });
    }
    if (code !== 0) throw new Error('The system package manager did not finish the update.');
  } finally {
    await source.close();
  }
}

// Only the explicit install-and-restart action hands a verified local package to this function.
export async function installPackage(options) {
  const { platform, file, executable, relaunch, quit } = options;
  if (
    platform === 'win32' &&
    win32.isAbsolute(file) &&
    win32.extname(file) === '.exe' &&
    win32.isAbsolute(executable)
  ) {
    // NSIS consumes the entire unquoted remainder after /D=, including spaces in the install path.
    const installer = childProcess.spawn(
      file,
      ['--updated', '/S', '--force-run', '/D=' + win32.dirname(executable)],
      { argv0: '"' + file + '"', windowsVerbatimArguments: true, detached: true, stdio: 'ignore' },
    );
    await once(installer, 'spawn');
    installer.unref();
    quit();
    return;
  }
  if (platform === 'linux' && posix.isAbsolute(file) && posix.extname(file) === '.deb') {
    await installDeb(options);
    if (relaunch() === false) throw new Error('The updated game could not be restarted.');
    quit();
    return;
  }
  throw new Error('No native installer is available for this package.');
}
