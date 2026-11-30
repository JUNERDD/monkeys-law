import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const executable = process.argv[2];
assert.ok(executable, 'Pass the installed game executable.');
const installedVersion =
  process.argv[3] ??
  JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
// A local comparison build can exercise the available-update path against a known release.
const expectedUpdate = process.argv[4];
const profile = await mkdtemp(path.join(tmpdir(), 'monkeys-law-smoke-'));
const child = spawn(executable, ['--remote-debugging-port=0', '--user-data-dir=' + profile], {
  env: { ...process.env, MONKEYS_LAW_SERVER_URL: 'https://offline-test.invalid' },
  stdio: ['ignore', 'ignore', 'pipe'],
});
const exited = once(child, 'exit');
let diagnostics = '';
child.stderr.setEncoding('utf8').on('data', (data) => {
  diagnostics = (diagnostics + data).slice(-2000);
});

async function waitFor(probe, description) {
  const end = Date.now() + 40_000;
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
          `document.querySelector('[data-testid="desktop-update-download-home"]')?.textContent.includes(${JSON.stringify(expectedUpdate)})`,
        ),
      'the background update offer for ' + expectedUpdate,
    );
  }
  await evaluate(`document.querySelector('[data-testid="start-display-settings-btn"]').click()`);
  await waitFor(
    () =>
      evaluate(
        `document.querySelector('[data-testid="desktop-installed-version"]')?.textContent.includes(${JSON.stringify(installedVersion)}) && !!document.querySelector('[data-testid="desktop-update-check"]')`,
      ),
    'the installed version and manual update control',
  );
  if (expectedUpdate) {
    const checked = await evaluate(`new Promise((resolve) => {
      let checking = false;
      const stop = window.desktopUpdates.onStatus((status) => {
        if (status.state === 'checking') checking = true;
        else if (checking) { stop(); resolve(status.availableVersion); }
      });
      document.querySelector('[data-testid="desktop-update-check"]').click();
    })`);
    assert.equal(checked, expectedUpdate);
    await waitFor(
      () =>
        evaluate(
          `document.querySelector('[data-testid="desktop-update-status"]')?.textContent.includes(${JSON.stringify(expectedUpdate)})`,
        ),
      'the manual check result for ' + expectedUpdate,
    );
  }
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
    await evaluate(`!!document.querySelector('[data-testid="desktop-update-download-home"]')`),
    false,
  );
  console.log('Installed game opened an offline room on ' + process.platform + '.');
} finally {
  socket?.close();
  child.kill();
  await Promise.race([exited.catch(() => {}), sleep(2500, undefined, { ref: false })]);
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 160 });
}
