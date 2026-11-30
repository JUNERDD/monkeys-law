import { spawn, spawnSync } from 'node:child_process';
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  sign,
  verify,
} from 'node:crypto';
import { once } from 'node:events';
import { link, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const helper = fileURLToPath(new URL('./desktop-signing/keychain.swift', import.meta.url));
const publicKeyFile = new URL('../apps/desktop/update-public-key.pem', import.meta.url);
const cloud = join(homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
const encryptedPem =
  /^-----BEGIN ENCRYPTED PRIVATE KEY-----\r?\n(?:[A-Za-z0-9+/=]+\r?\n)+-----END ENCRYPTED PRIVATE KEY-----\r?\n?$/;

function keychain(action, item, input) {
  const result = spawnSync('/usr/bin/swift', [helper, action, item], {
    input,
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 65536,
  });
  if (action === 'get' && result.status === 44) return null;
  if (result.error || result.status !== 0) {
    throw new Error(
      `Keychain ${action} ${item} failed. Check Keychain access and Xcode Command Line Tools.`,
    );
  }
  return result.stdout;
}

function proveIdentity(privateKey, trustedKey) {
  if (
    privateKey.asymmetricKeyType !== 'ed25519' ||
    !createPublicKey(privateKey).equals(trustedKey)
  ) {
    throw new Error('The signing identity does not match the desktop public key in this checkout.');
  }
  const challenge = Buffer.concat([
    Buffer.from('monkeys-law/desktop-key-recovery/v1\0'),
    randomBytes(32),
  ]);
  if (!verify(null, challenge, trustedKey, sign(null, challenge, privateKey))) {
    throw new Error('Desktop signing challenge failed.');
  }
}

function unlock(archive, password, trustedKey) {
  if (!encryptedPem.test(archive.toString('ascii'))) {
    throw new Error('Expected an encrypted PKCS#8 PEM backup.');
  }
  let privateKey;
  try {
    privateKey = createPrivateKey({ key: archive, format: 'pem', passphrase: password });
  } catch {
    throw new Error(
      'Cannot decrypt the backup. Check the recovery password and the downloaded file.',
    );
  }
  proveIdentity(privateKey, trustedKey);
  return privateKey;
}

async function encrypt(privatePem, password) {
  const version = spawnSync('openssl', ['version'], { encoding: 'utf8' });
  if (!/^OpenSSL 3\./.test(version.stdout ?? '')) {
    throw new Error('Backup creation requires OpenSSL 3 on PATH.');
  }
  const child = spawn(
    'openssl',
    [
      'pkcs8',
      '-topk8',
      '-v2',
      'aes-256-cbc',
      '-v2prf',
      'hmacWithSHA256',
      '-iter',
      '600000',
      '-passout',
      'fd:3',
    ],
    { stdio: ['pipe', 'pipe', 'inherit', 'pipe'] },
  );
  const [[code], ciphertext] = await Promise.all([
    once(child, 'close'),
    buffer(child.stdout),
    pipeline(Readable.from([privatePem]), child.stdin),
    pipeline(Readable.from([password, Buffer.from('\n')]), child.stdio[3]),
  ]);
  if (code !== 0) throw new Error('OpenSSL could not encrypt the signing key.');
  return ciphertext;
}

async function readIfPresent(path) {
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function publishBackup(path, ciphertext) {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const staging = await mkdtemp(join(directory, '.backup-'));
  try {
    const stagedFile = join(staging, 'key.pk8.pem');
    await writeFile(stagedFile, ciphertext, { flag: 'wx', mode: 0o600, flush: true });
    // Publish complete bytes exclusively. A concurrent backup may already own the final name.
    try {
      await link(stagedFile, path);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function backup(path, trustedKey) {
  if (!(await stat(cloud)).isDirectory())
    throw new Error('Enable iCloud Drive before creating the backup.');
  const existing = await readIfPresent(path);
  const privatePem = keychain('get', 'signing');
  if (!privatePem) throw new Error('The desktop release signing key is missing from Keychain.');
  let password;
  try {
    proveIdentity(createPrivateKey(privatePem), trustedKey);
    const saved = keychain('get', 'password');
    password =
      saved ??
      (existing
        ? keychain('prompt', 'password')
        : Buffer.from(randomBytes(32).toString('base64url')));
    const archive = existing ?? (await encrypt(privatePem, password));
    unlock(archive, password, trustedKey);
    if (!saved) keychain('put', 'password', password);
    if (!existing) await publishBackup(path, archive);
    unlock(await readFile(path), password, trustedKey);
  } finally {
    privatePem.fill(0);
    password?.fill(0);
  }
}

async function recover(action, path, trustedKey) {
  const archive = await readFile(path);
  const saved = keychain('get', 'password');
  const password = saved ?? keychain('prompt', 'password');
  try {
    const recovered = unlock(archive, password, trustedKey);
    if (action === 'verify') return;
    const existing = keychain('get', 'signing');
    if (existing) {
      try {
        proveIdentity(createPrivateKey(existing), trustedKey);
      } finally {
        existing.fill(0);
      }
    }
    if (!saved) keychain('put', 'password', password);
    if (!existing) {
      const pem = Buffer.from(recovered.export({ format: 'pem', type: 'pkcs8' }));
      try {
        keychain('put', 'signing', pem);
      } finally {
        pem.fill(0);
      }
    }
    const installed = keychain('get', 'signing');
    if (!installed) throw new Error('The restored signing key was not found in Keychain.');
    try {
      proveIdentity(createPrivateKey(installed), trustedKey);
    } finally {
      installed.fill(0);
    }
  } finally {
    password.fill(0);
  }
}

async function main() {
  const [action, file, ...rest] = process.argv.slice(2);
  if (
    !['backup', 'verify', 'restore'].includes(action) ||
    (action === 'backup' && file) ||
    rest.length
  ) {
    throw new Error(
      'Usage: node scripts/desktop-signing-key.mjs backup | verify [file] | restore [file]',
    );
  }
  if (process.platform !== 'darwin') throw new Error('Run this Keychain tool on macOS.');
  const trustedKey = createPublicKey(await readFile(publicKeyFile));
  const fingerprint = createHash('sha256')
    .update(trustedKey.export({ type: 'spki', format: 'der' }))
    .digest('hex');
  const path = file
    ? resolve(file)
    : join(cloud, "Monkey's Law", 'Signing', `desktop-update-${fingerprint.slice(0, 12)}.pk8.pem`);
  if (action === 'backup') await backup(path, trustedKey);
  else await recover(action, path, trustedKey);
  console.log(
    `Verified ${action === 'restore' ? 'Keychain signing identity' : 'encrypted backup'}: ${path}\nEd25519 SPKI SHA-256: ${fingerprint}`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
