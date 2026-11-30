import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export async function smokeInstalled(
  executable,
  installedVersion,
  { expectedUpdate, profile, extraArgs = [], confirmUpdate = false, exerciseConsent = false } = {},
) {
  assert.ok(executable, 'Pass the installed game executable.');
  const ownProfile = !profile;
  profile ??= await mkdtemp(path.join(tmpdir(), 'monkeys-law-smoke-'));
  // The same profile is reopened to test a deferred update. Each launch has a new port.
  await rm(path.join(profile, 'DevToolsActivePort'), { force: true });
  const child = spawn(
    executable,
    ['--remote-debugging-port=0', '--user-data-dir=' + profile, ...extraArgs],
    {
      env: { ...process.env, MONKEYS_LAW_SERVER_URL: 'https://offline-test.invalid' },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  const exited = once(child, 'exit');
  let diagnostics = '';
  child.stderr.setEncoding('utf8').on('data', (data) => {
    diagnostics = (diagnostics + data).slice(-2000);
  });

  async function waitFor(probe, description) {
    const end = Date.now() + (expectedUpdate ? 90_000 : 40_000);
    while (Date.now() < end && child.exitCode === null && child.signalCode === null) {
      const value = await probe();
      if (value) return value;
      await sleep(120);
    }
    throw new Error('Could not reach ' + description + '\n' + diagnostics);
  }

  let socket;
  let seq = 0;
  async function evaluate(expression) {
    const id = ++seq;
    const result = new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(15_000);
      const listener = ({ data }) => {
        const reply = JSON.parse(data);
        if (reply.id !== id) return;
        signal.removeEventListener('abort', timeout);
        socket.removeEventListener('message', listener);
        if (reply.error || reply.result?.exceptionDetails) reject(new Error(JSON.stringify(reply)));
        else resolve(reply.result?.result?.value);
      };
      const timeout = () => {
        socket.removeEventListener('message', listener);
        reject(new Error('Installed renderer did not respond.'));
      };
      socket.addEventListener('message', listener);
      signal.addEventListener('abort', timeout, { once: true });
    });
    socket.send(
      JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true },
      }),
    );
    return result;
  }

  try {
    const port = await waitFor(async () => {
      const contents = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(
        () => '',
      );
      return (
        contents.split('\n')[0] ||
        /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(diagnostics)?.[1]
      );
    }, 'the installed executable');
    const target = await waitFor(async () => {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list').catch(() => null);
      if (!response?.ok) return null;
      const pages = await response.json();
      return pages.find(
        (page) => page.type === 'page' && page.url.startsWith('https://offline-test.invalid/'),
      );
    }, 'the local game window');

    socket = new WebSocket(target.webSocketDebuggerUrl);
    await once(socket, 'open', { signal: AbortSignal.timeout(8000) });
    await waitFor(
      () =>
        evaluate(
          `document.querySelector('[data-testid="network-mode-local-solo"]')?.getAttribute('aria-pressed') === 'true'`,
        ),
      'the offline main menu',
    );
    if (expectedUpdate) {
      await waitFor(
        () =>
          evaluate(
            `!!document.querySelector('[data-testid="desktop-update-install-home"]') && document.querySelector('[data-testid="desktop-update-status"]')?.textContent.includes(${JSON.stringify(expectedUpdate)})`,
          ),
        'the verified in-app download for ' + expectedUpdate,
      );
      if (exerciseConsent) {
        if (confirmUpdate) {
          await evaluate(
            `document.querySelector('[data-testid="desktop-update-install-home"]').click()`,
          );
          await Promise.race([
            exited,
            sleep(90_000, undefined, { ref: false }).then(() => {
              throw new Error('The confirmed update did not quit.\n' + diagnostics);
            }),
          ]);
          return;
        }
        assert.equal(
          await evaluate(`window.desktopUpdates.install(${JSON.stringify(expectedUpdate)}, 'en')`),
          false,
        );
        assert.equal(
          await evaluate(`!!document.querySelector('[data-testid="desktop-update-install-home"]')`),
          true,
        );
      }
    }
    await evaluate(`document.querySelector('[data-testid="start-display-settings-btn"]').click()`);
    await waitFor(
      () =>
        evaluate(
          `document.querySelector('[data-testid="desktop-installed-version"]')?.textContent.includes(${JSON.stringify(installedVersion)}) && !!document.querySelector('[data-testid="desktop-update-check"]')`,
        ),
      'the installed version and manual update control',
    );
    await evaluate(
      `document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}))`,
    );
    await waitFor(
      () => evaluate(`!document.querySelector('[data-testid="desktop-update-settings"]')`),
      'the main menu after closing settings',
    );
    await evaluate(`document.querySelector('[data-game-initial]').click()`);
    await waitFor(
      () => evaluate(`!!document.querySelector('[data-testid="lobby-staging-banner"]')`),
      'a playable offline room',
    );
    assert.equal(
      await evaluate(`!!document.querySelector('[data-testid="desktop-update-install-home"]')`),
      false,
    );
    console.log('Installed game opened an offline room on ' + process.platform + '.');
    if (exerciseConsent) {
      await evaluate(`setTimeout(() => window.close(), 20)`);
      await Promise.race([
        exited,
        sleep(8000, undefined, { ref: false }).then(() => {
          throw new Error('The game did not close normally.');
        }),
      ]);
    }
  } finally {
    socket?.close();
    child.kill();
    await Promise.race([exited.catch(() => {}), sleep(2500, undefined, { ref: false })]);
    if (ownProfile)
      await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 160 });
  }
}

if (import.meta.main) {
  if (!process.argv[4]) {
    const binary = await realpath(process.argv[2]);
    const resources =
      process.platform === 'darwin'
        ? path.resolve(binary, '../../Resources')
        : path.join(path.dirname(binary), 'resources');
    assert.deepEqual(
      await readFile(path.join(resources, 'update-public-key.pem')),
      await readFile(new URL('../update-public-key.pem', import.meta.url)),
      'The installed release must contain the pinned update public key.',
    );
  }
  const version =
    process.argv[3] ??
    JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
  await smokeInstalled(process.argv[2], version, { expectedUpdate: process.argv[4] });
}
