import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { buildMacHelper, macHelperPath } from '../native/buildMacHelper.mjs';

assert.equal(process.platform, 'darwin', 'This smoke runs on a macOS build host.');
const run = promisify(execFile);
const root = await mkdtemp(path.join(tmpdir(), 'monkeys-law-mac-swap-test-'));
const imagePath = path.join(root, 'update.dmg');
const imageSource = path.join(root, 'release');
const installed = path.join(root, 'installed', 'Game under test.app');
const successor = path.join(imageSource, "Monkey's Law.app");
const receipt = path.join(root, 'installed', 'launch-receipt.json');
const installer = new URL('../installMac.mjs', import.meta.url).href;
const oldVersion = '1.9.0';
const newVersion = '1.10.0';
const exe = (bundle) => path.join(bundle, 'Contents', 'MacOS', 'UpdateSmoke');

async function bundle(at, version) {
  await mkdir(path.dirname(exe(at)), { recursive: true });
  await writeFile(
    path.join(at, 'Contents', 'Info.plist'),
    `<?xml version="1.0"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>cc.monkeyslaw.client</string>
<key>CFBundleName</key><string>Update Smoke</string>
<key>CFBundleExecutable</key><string>UpdateSmoke</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
<key>CFBundleVersion</key><string>${version}</string>
<key>LSBackgroundOnly</key><true/>
</dict></plist>\n`,
  );
}

const host = `
import { once } from 'node:events';
const [installer, helperPath, file, version, mode] = process.argv.slice(1);
const { installMac } = await import(installer);
let failure;
try {
  await installMac({ file, version, executable: process.execPath, helperPath, quit() {
    process.stdout.write('READY\\n');
  } });
} catch (error) { failure = error; }
if (mode === 'reject' && failure && !failure.code) console.log('REJECTED');
else if (mode === 'location' && failure?.code === 'ERR_UPDATE_LOCATION') console.log('LOCATION');
else if (failure) throw failure;
else if (mode === 'install') await once(process.stdin, 'data');
else throw Error('An invalid installation was permitted.');
`;

function launchArgs(file, version, mode) {
  return ['--input-type=module', '-e', host, installer, macHelperPath, file, version, mode];
}

async function makeImage(folder, file) {
  await run('/usr/bin/hdiutil', [
    'create',
    '-quiet',
    '-format',
    'UDZO',
    '-srcfolder',
    folder,
    file,
  ]);
}

async function versionOf(bundle) {
  const { stdout } = await run('/usr/bin/plutil', [
    '-extract',
    'CFBundleShortVersionString',
    'raw',
    path.join(bundle, 'Contents', 'Info.plist'),
  ]);
  return stdout.trim();
}

let running;
let mounted;
async function confirmAndExit(file) {
  running = spawn(exe(installed), launchArgs(file, newVersion, 'install'), {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let errors = '';
  running.stderr.setEncoding('utf8').on('data', (data) => (errors += data));
  const exited = once(running, 'exit');
  const ready = await Promise.race([
    once(running.stdout, 'data', { signal: AbortSignal.timeout(60_000) }).then(([data]) =>
      String(data).trim(),
    ),
    exited.then(() => {
      throw Error('The test host quit before preparation: ' + errors);
    }),
  ]);
  assert.equal(ready, 'READY');
  assert.equal(await versionOf(installed), oldVersion);
  const files = await readdir(path.dirname(installed));
  assert.ok(!files.includes(path.basename(receipt)));
  const staging = files.find((entry) => entry.startsWith('.monkeys-law-update-'));
  assert.ok(staging);
  running.stdin.end('Exit this private test process.\n');
  assert.equal((await exited)[0], 0, errors);
  for (let attempt = 0; (await readdir(path.dirname(installed))).includes(staging); attempt++) {
    assert.ok(attempt < 150, 'The installer did not complete the handoff.');
    await sleep(100);
  }
}

try {
  await buildMacHelper();
  await bundle(installed, oldVersion);
  // Node executes inside the installed test bundle so the real helper verifies the live PID
  // and the executable path exactly as it does for Electron.
  await run('/usr/bin/ditto', [process.execPath, exe(installed)]);
  await run('/usr/bin/codesign', ['--force', '--sign', '-', installed]);
  await bundle(successor, newVersion);
  const source = path.join(root, 'Receipt.m');
  await writeFile(
    source,
    `#import <Foundation/Foundation.h>
int main(void) { @autoreleasepool {
    NSBundle *bundle = NSBundle.mainBundle;
    NSDictionary *info = @{@"path": bundle.bundlePath,
        @"version": [bundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"]};
    NSData *data = [NSJSONSerialization dataWithJSONObject:info options:0 error:nil];
    NSURL *file = [bundle.bundleURL.URLByDeletingLastPathComponent
        URLByAppendingPathComponent:@"launch-receipt.json"];
    return [data writeToURL:file atomically:YES] ? 0 : 1;
} }
`,
  );
  await run('/usr/bin/xcrun', [
    'clang',
    '-fobjc-arc',
    '-framework',
    'Foundation',
    source,
    '-o',
    exe(successor),
  ]);
  await run('/usr/bin/codesign', ['--force', '--sign', '-', successor]);
  await makeImage(imageSource, imagePath);

  const badVersion = await run(exe(installed), launchArgs(imagePath, '1.10.1', 'reject'));
  assert.equal(badVersion.stdout.trim(), 'REJECTED');
  const tampered = path.join(root, 'tampered.dmg');
  await writeFile(path.join(successor, 'Contents', 'unsigned-resource'), 'modified after signing');
  await makeImage(imageSource, tampered);
  const badSignature = await run(exe(installed), launchArgs(tampered, newVersion, 'reject'));
  assert.equal(badSignature.stdout.trim(), 'REJECTED');
  assert.equal(await versionOf(installed), oldVersion);

  // Mount the old copy read-only, as when a player runs directly from its downloaded DMG.
  const oldImage = path.join(root, 'old.dmg');
  await makeImage(path.dirname(installed), oldImage);
  const mount = path.join(root, 'mounted');
  await mkdir(mount);
  await run('/usr/bin/hdiutil', [
    'attach',
    '-readonly',
    '-nobrowse',
    '-noautoopen',
    '-mountpoint',
    mount,
    oldImage,
  ]);
  mounted = mount;
  const diskLaunch = await run(
    exe(path.join(mount, path.basename(installed))),
    launchArgs(imagePath, newVersion, 'location'),
  );
  assert.equal(diskLaunch.stdout.trim(), 'LOCATION');
  await run('/usr/bin/hdiutil', ['detach', mount]);
  mounted = undefined;

  // A sealed app can pass verification and still be rejected by Launch Services.
  const incompatible = path.join(root, 'incompatible.dmg');
  await rm(path.join(successor, 'Contents', 'unsigned-resource'));
  await run('/usr/bin/plutil', [
    '-insert',
    'LSMinimumSystemVersion',
    '-string',
    '99.0',
    path.join(successor, 'Contents', 'Info.plist'),
  ]);
  await run('/usr/bin/codesign', ['--force', '--sign', '-', successor]);
  await makeImage(imageSource, incompatible);
  await confirmAndExit(incompatible);
  assert.equal(await versionOf(installed), oldVersion);
  assert.ok(!(await readdir(path.dirname(installed))).includes(path.basename(receipt)));

  await confirmAndExit(imagePath);
  for (let attempt = 0; ; attempt++) {
    try {
      const launched = JSON.parse(await readFile(receipt, 'utf8'));
      assert.equal(launched.version, newVersion);
      assert.equal(await versionOf(installed), newVersion);
      assert.equal(
        launched.path.replace(/^\/private\//, '/'),
        installed.replace(/^\/private\//, '/'),
      );
      break;
    } catch (error) {
      if (error.code !== 'ENOENT' || attempt >= 100) throw error;
      await sleep(120);
    }
  }
  console.log(
    'macOS rejected invalid updates and read-only installs, rolled back an unlaunchable app, and replaced and relaunched the private installed game.',
  );
} finally {
  if (running && running.exitCode === null) running.kill();
  if (mounted) await run('/usr/bin/hdiutil', ['detach', mounted]);
  await rm(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
}
