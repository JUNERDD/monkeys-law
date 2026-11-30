import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import test from 'node:test';
import { installPackage } from '../installPackage.mjs';

const identity = {
  bytes: 72,
  sha256: 'a'.repeat(64),
  signature: Buffer.alloc(64, 3).toString('base64'),
};
const deb = "/home/player/Update Cache/Monkey's Law 1.2.3.deb";

function nativeProcesses(t, stat = { isFile: () => true, size: identity.bytes }) {
  const commands = [];
  const lifecycle = [];
  const source = { fd: 17, stat: async () => stat, close: t.mock.fn() };
  const open = t.mock.method(fs, 'open', async () => source);
  const started = Promise.withResolvers();
  t.mock.method(childProcess, 'spawn', (command, args, options) => {
    commands.push({ command, args, options });
    const child = new EventEmitter();
    child.unref = () => lifecycle.push('unref');
    started.resolve(child);
    return child;
  });
  const run = (options) =>
    installPackage({
      platform: 'linux',
      ...identity,
      version: '1.2.3',
      file: deb,
      executable: "/opt/Monkey's Law/monkeys-law",
      relaunch: () => lifecycle.push('relaunch'),
      quit: () => lifecycle.push('quit'),
      ...options,
    });
  return { commands, lifecycle, started: started.promise, run, open, source };
}

test('NSIS receives the current directory verbatim and owns the relaunch only after spawn', async (t) => {
  const { run, commands, started, lifecycle } = nativeProcesses(t);
  const file = String.raw`C:\Users\Game Player\Update Cache\new build.exe`;
  const directory = String.raw`D:\Games & Fun\Monkey's Law`;
  const pending = run({ platform: 'win32', file, executable: directory + "\\Monkey's Law.exe" });
  const child = await started;
  assert.deepEqual(lifecycle, []);
  assert.deepEqual(commands, [
    {
      command: file,
      args: ['--updated', '/S', '--force-run', '/D=' + directory],
      options: {
        argv0: '"' + file + '"',
        windowsVerbatimArguments: true,
        detached: true,
        stdio: 'ignore',
      },
    },
  ]);
  child.emit('spawn');
  await pending;
  assert.deepEqual(lifecycle, ['unref', 'quit']);
});

test('failure to spawn the Windows installer keeps the running game open', async (t) => {
  const { run, started, lifecycle } = nativeProcesses(t);
  const pending = run({
    platform: 'win32',
    file: String.raw`C:\cache\game.exe`,
    executable: String.raw`C:\game\game.exe`,
  });
  (await started).emit('error', new Error('spawn EACCES'));
  await assert.rejects(pending, /EACCES/);
  assert.deepEqual(lifecycle, []);
});

test('Linux sends signed metadata and the open user file to the installed helper', async (t) => {
  const { run, commands, started, lifecycle, open, source } = nativeProcesses(t);
  const pending = run();
  const child = await started;
  assert.deepEqual(open.mock.calls[0].arguments, [
    deb,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ]);
  assert.deepEqual(commands, [
    {
      command: '/usr/bin/pkexec',
      args: [
        '--disable-internal-agent',
        "/opt/Monkey's Law/resources/install-deb",
        '1.2.3',
        String(identity.bytes),
        identity.sha256,
        identity.signature,
      ],
      options: { stdio: [source.fd, 'ignore', 'ignore'] },
    },
  ]);
  assert.deepEqual(lifecycle, []);
  child.emit('exit', 0);
  await pending;
  assert.equal(source.close.mock.callCount(), 1);
  assert.deepEqual(lifecycle, ['relaunch', 'quit']);
});

test('Linux rejects a changed source before authorization and releases the descriptor', async (t) => {
  const { run, commands, lifecycle, source } = nativeProcesses(t, { isFile: () => true, size: 1 });
  await assert.rejects(run(), /staged package has changed/);
  assert.deepEqual(commands, []);
  assert.equal(source.close.mock.callCount(), 1);
  assert.deepEqual(lifecycle, []);
});

for (const [name, exitCode] of [
  ['cancelled authorization', 126],
  ['missing authorization', 127],
  ['apt failure', 100],
  ['interrupted installation', null],
]) {
  test('Linux keeps the game open after ' + name, async (t) => {
    const { run, started, commands, lifecycle, source } = nativeProcesses(t);
    const pending = run();
    (await started).emit('exit', exitCode);
    await assert.rejects(
      pending,
      exitCode === 126 ? { code: 'UPDATE_CANCELLED' } : /did not finish/,
    );
    assert.equal(commands.length, 1);
    assert.equal(source.close.mock.callCount(), 1);
    assert.deepEqual(lifecycle, []);
  });
}

test('Linux keeps the current process if Electron cannot schedule the new one', async (t) => {
  const { run, started, lifecycle } = nativeProcesses(t);
  const pending = run({ relaunch: () => false });
  (await started).emit('exit', 0);
  await assert.rejects(pending, /could not be restarted/);
  assert.deepEqual(lifecycle, []);
});

test('relative paths and unsupported packages do not start any native process', async (t) => {
  const { run, commands, lifecycle } = nativeProcesses(t);
  for (const options of [
    { platform: 'darwin', file: '/tmp/game.dmg' },
    { platform: 'win32', file: String.raw`C:\cache\game.exe`, executable: 'app.exe' },
    { platform: 'linux', file: 'cache/game.deb' },
    { platform: 'linux', file: '/tmp/game.rpm' },
  ]) {
    await assert.rejects(run(options), /No native installer/);
  }
  assert.deepEqual(commands, []);
  assert.deepEqual(lifecycle, []);
});
