import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash, sign } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { access, appendFile, copyFile, mkdtemp, open, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { installPackage } from '../installPackage.mjs';
import { installerSignaturePayload } from '../updateSignature.mjs';

// Run on a disposable native runner with an older copy of the game installed.
const [installedFile, installer, version, fixture, operation] = process.argv.slice(2);
assert.ok(
  installedFile && installer && version,
  'Pass the installed executable, update package and target version.',
);
assert.ok(
  ['win32', 'linux'].includes(process.platform),
  'Run this smoke on Windows or Debian Linux.',
);
const executable = resolve(installedFile);
const file = resolve(installer);
const observe = process.platform === 'win32' && fixture === '--observe';
await access(file);
if (!observe) await access(executable);
const run = promisify(execFile);

async function installedState() {
  if (process.platform === 'linux') {
    const { stdout } = await run('/usr/bin/dpkg-query', [
      '--showformat=${db:Status-Status}\t${Version}',
      '--show',
      'monkeys-law:amd64',
    ]);
    const [status, packageVersion] = stdout.trim().split('\t');
    return { version: packageVersion.split('-')[0], installed: status === 'installed' };
  }
  // Read the actual executable and the NSIS-launched process. It receives --updated on restart.
  const script = String.raw`
    $ErrorActionPreference = 'Stop'
    $path = $env:MONKEYS_LAW_SMOKE_EXE
    try {
      if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { exit 0 }
      try { $v = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($path) }
      catch [System.IO.FileNotFoundException] { exit 0 }
      catch [System.IO.DirectoryNotFoundException] { exit 0 }
      $procs = Get-CimInstance -ClassName Win32_Process -Filter "Name LIKE 'Monkey%Law.exe'"
      $started = @($procs | Where-Object { $_.ExecutablePath -eq $path -and $_.CommandLine -match '(?:^|\s)--updated(?:$|\s)' }).Count -gt 0
      '{0}.{1}.{2}|{3}' -f $v.ProductMajorPart, $v.ProductMinorPart, $v.ProductBuildPart, $started
      exit 0
    } catch {
      [Console]::Error.WriteLine($_.Exception.Message)
      exit 1
    }
  `;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await run(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { env: { ...process.env, MONKEYS_LAW_SMOKE_EXE: executable }, timeout: 15_000 },
  ).catch((error) => {
    const detail = error.stderr?.trim() || error.signal || error.code;
    throw new Error(`Windows could not inspect the installed game at ${executable} (${detail}).`);
  });
  const [packageVersion, running] = stdout.trim().split('|');
  return { version: packageVersion, installed: running === 'True' };
}

async function signedLinuxFixture(options, initial) {
  assert.ok(fixture, 'Pass the disposable buildUpdateFixture directory as the fourth argument.');
  const key = await readFile(join(fixture, 'fixture-key.pem'));
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const sha256 = hash.digest('hex');
  const bytes = (await stat(file)).size;
  function signed(targetVersion, digest) {
    const payload = installerSignaturePayload(
      targetVersion,
      { key: 'linux' },
      { bytes, sha256: digest },
    );
    return {
      version: targetVersion,
      bytes,
      sha256: digest,
      signature: sign(null, payload, key).toString('base64'),
    };
  }
  const valid = signed(version, sha256);
  for (const rejected of [
    { ...valid, signature: Buffer.alloc(64).toString('base64') },
    signed(version, '0'.repeat(64)),
    signed('0.0.0', sha256),
  ]) {
    await assert.rejects(installPackage({ ...options, ...rejected }), /did not finish/);
    assert.deepEqual(await installedState(), initial);
  }
  // Exercise the privileged size limit independently of the in-game size check.
  const directory = await mkdtemp(join(tmpdir(), 'monkeys-law-extra-byte-'));
  try {
    const longer = join(directory, 'copy.deb');
    await copyFile(file, longer);
    await appendFile(longer, Buffer.from([0]));
    const source = await open(longer);
    try {
      const probe = spawn(
        '/usr/bin/pkexec',
        [
          '--disable-internal-agent',
          "/opt/Monkey's Law/resources/install-deb",
          version,
          String(bytes),
          sha256,
          valid.signature,
        ],
        { stdio: [source.fd, 'ignore', 'ignore'] },
      );
      assert.equal((await once(probe, 'exit'))[0], 1);
    } finally {
      await source.close();
    }
    assert.deepEqual(await installedState(), initial);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  return valid;
}

if (!observe) {
  const initial = await installedState();
  assert.ok(
    initial.version && initial.version !== version,
    'Install a distinct starting version first.',
  );
  const lifecycle = [];
  const options = {
    platform: process.platform,
    executable,
    file,
    version,
    relaunch: () => lifecycle.push('relaunch'),
    quit: () => lifecycle.push('quit'),
  };
  const identity = process.platform === 'linux' ? await signedLinuxFixture(options, initial) : {};
  assert.deepEqual(lifecycle, []);
  if (process.platform === 'linux' && operation === '--reject-only') {
    assert.deepEqual(await installedState(), initial);
    console.log(
      `Verified four rejected Linux update packages. Version ${initial.version} is still installed.`,
    );
    process.exit(0);
  }
  await installPackage({ ...options, ...identity });
  assert.deepEqual(lifecycle, process.platform === 'win32' ? ['quit'] : ['relaunch', 'quit']);
}
const deadline = Date.now() + 90_000;
let current = await installedState();
while ((!current.installed || current.version !== version) && Date.now() < deadline) {
  await sleep(500);
  current = await installedState();
}
assert.deepEqual(
  current,
  { installed: true, version },
  `Timed out waiting for v${version} at ${executable}. Last observed ${JSON.stringify(current)}.`,
);
console.log(`Verified native update to ${version} on ${process.platform}.`);
