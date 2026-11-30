import { generateKeyPairSync } from 'node:crypto';
import { cp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import builder from 'electron-builder';
import base from '../electron-builder.config.cjs';

// Build the old client in an isolated directory with a fresh test-only trust anchor.
const directory = path.resolve(process.argv[2]);
const desktop = fileURLToPath(new URL('../', import.meta.url));
const appDir = path.join(directory, 'app');
await mkdir(appDir, { recursive: true, mode: 0o700 });
for (const file of [
  'package.json',
  ...base.files.filter((name) => name !== 'update-public-key.pem'),
]) {
  await cp(path.join(desktop, file), path.join(appDir, file));
}
await cp(
  await realpath(path.join(desktop, 'node_modules/semver')),
  path.join(appDir, 'node_modules/semver'),
  { recursive: true },
);
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publicFile = path.join(appDir, 'update-public-key.pem');
const testEntry = path.join(appDir, 'fixtureMain.mjs');
await writeFile(publicFile, publicKey.export({ format: 'pem', type: 'spki' }), { flag: 'wx' });
await writeFile(
  path.join(directory, 'fixture-key.pem'),
  privateKey.export({ format: 'pem', type: 'pkcs8' }),
  { flag: 'wx', mode: 0o600 },
);
// Only this disposable build supplies scripted answers to the OS confirmation sheet.
await writeFile(
  testEntry,
  `import assert from 'node:assert/strict';
import { dialog } from 'electron';
dialog.showMessageBox = async (_win, options) => {
  assert.equal(options.defaultId, 0);
  assert.equal(options.cancelId, 0);
  assert.match(options.message, /Restart|重启/);
  return { response: process.argv.includes('--confirm-smoke-update') ? 1 : 0 };
};
await import('./main.mjs');
`,
);
await builder.build({
  projectDir: desktop,
  publish: 'never',
  config: {
    ...base,
    linux: {
      ...base.linux,
      extraResources: base.linux.extraResources.map((resource) =>
        resource.to === 'update-public-key.pem' ? { ...resource, from: publicFile } : resource,
      ),
    },
    directories: { output: path.join(directory, 'build'), app: appDir },
    electronVersion: JSON.parse(
      await readFile(path.join(desktop, 'node_modules/electron/package.json'), 'utf8'),
    ).version,
    extraMetadata: { version: '0.0.1', main: 'fixtureMain.mjs' },
    files: [...base.files, 'fixtureMain.mjs'],
  },
});
