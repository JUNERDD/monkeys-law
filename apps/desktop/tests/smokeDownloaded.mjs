import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, sign, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DOWNLOAD_ORIGIN, RELEASE_TARGETS, versionedInstaller } from '../releaseTargets.mjs';
import { installerSignaturePayload } from '../updateSignature.mjs';
import { smokeInstalled } from './smokeInstalled.mjs';

const [installed, packagePath, directory] = process.argv.slice(2);
assert.ok(
  installed && packagePath && directory,
  'Pass the old executable, real installer and fixture directory.',
);
const profile = await mkdtemp(path.join(tmpdir(), 'monkeys-law-update-smoke-'));
const version = JSON.parse(
  await readFile(new URL('../package.json', import.meta.url), 'utf8'),
).version;
const target = RELEASE_TARGETS.find(
  (item) => item.platform === process.platform && item.arch === process.arch,
);
const hash = createHash('sha256');
for await (const chunk of createReadStream(packagePath)) hash.update(chunk);
const installer = {
  ...versionedInstaller(version, target),
  bytes: (await stat(packagePath)).size,
  sha256: hash.digest('hex'),
};
installer.signature = sign(
  null,
  installerSignaturePayload(version, target, installer),
  await readFile(path.join(directory, 'fixture-key.pem')),
).toString('base64');
const manifest = JSON.stringify({
  version,
  tag: 'v' + version,
  installers: { [target.key]: installer },
});
const host = new URL(DOWNLOAD_ORIGIN).hostname;
const keyFile = path.join(profile, 'tls.key');
const certFile = path.join(profile, 'tls.crt');
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '1',
    '-subj',
    '/CN=' + host,
    '-keyout',
    keyFile,
    '-out',
    certFile,
  ],
  { stdio: 'ignore' },
);
const cert = await readFile(certFile);
const spki = new X509Certificate(cert).publicKey.export({ format: 'der', type: 'spki' });
const pin = createHash('sha256').update(spki).digest('base64');
let transfers = 0;
let offline = false;
const server = createServer({ key: await readFile(keyFile), cert }, (req, res) => {
  if (offline) {
    res.writeHead(503).end();
    return;
  }
  if (req.url === '/latest.json') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(manifest);
  } else if (req.url === new URL(installer.url).pathname) {
    transfers++;
    res.writeHead(200, { 'content-type': target.type, 'content-length': installer.bytes });
    createReadStream(packagePath).pipe(res);
  } else res.writeHead(404).end();
});
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const extraArgs = [
    '--no-proxy-server',
    '--ignore-certificate-errors-spki-list=' + pin,
    '--host-resolver-rules=MAP ' + host + ' 127.0.0.1:' + server.address().port,
  ];
  const options = { expectedUpdate: version, profile, extraArgs, exerciseConsent: true };
  await smokeInstalled(installed, '0.0.1', options);
  assert.equal(transfers, 1);
  assert.equal(
    (await stat(path.join(profile, 'desktop-updates', installer.name))).size,
    installer.bytes,
  );
  offline = true;
  await smokeInstalled(installed, '0.0.1', {
    ...options,
    extraArgs: [...extraArgs, '--confirm-smoke-update'],
    confirmUpdate: true,
  });
  if (process.platform === 'win32') {
    const observer = fileURLToPath(new URL('./smokeInstallPackage.mjs', import.meta.url));
    execFileSync(process.execPath, [observer, installed, packagePath, version, '--observe'], {
      stdio: 'inherit',
    });
  } else {
    const canonical = await realpath(installed);
    const info = path.resolve(installed, '../../Info.plist');
    let updated = false;
    for (let i = 0; i < 180 && !updated; i++) {
      await sleep(500);
      const osVersion =
        process.platform === 'darwin'
          ? execFileSync(
              '/usr/bin/plutil',
              ['-extract', 'CFBundleShortVersionString', 'raw', info],
              { encoding: 'utf8' },
            ).trim()
          : execFileSync(
              '/usr/bin/dpkg-query',
              ['--showformat=${Version}', '--show', 'monkeys-law:amd64'],
              { encoding: 'utf8' },
            )
              .trim()
              .split('-')[0];
      if (osVersion !== version) continue;
      const list = execFileSync('/bin/ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8' });
      for (const line of list.split('\n')) {
        const match = /^\s*(\d+)\s+(.*)$/.exec(line);
        if (!match) continue;
        const command = match[2];
        if (
          (command.startsWith(installed + ' ') || command.startsWith(canonical + ' ')) &&
          command.includes(' --user-data-dir=' + profile) &&
          !command.includes(' --type=')
        ) {
          process.kill(Number(match[1]));
          updated = true;
          break;
        }
      }
    }
    assert.ok(updated, 'The updated game did not relaunch with the original profile.');
  }
  assert.equal(transfers, 1);
  console.log(
    'Packaged client downloaded and verified the real installer once, deferred, installed and relaunched on ' +
      process.platform +
      '.',
  );
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 180 });
}
