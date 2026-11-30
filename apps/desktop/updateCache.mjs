import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchOptions, MAX_MANIFEST_BYTES, selectUpdate } from './updateFeed.mjs';

const metadata = 'pending.json';
const cacheFile =
  /^(?:pending\.json|Monkeys-Law-\d+\.\d+\.\d+-(?:mac-arm64\.dmg|linux-amd64\.deb|win-x64\.exe)|partial-[\da-f-]{36})$/;
const readFlags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

async function prune(directory, keep = []) {
  const names = await readdir(directory).catch(() => []);
  await Promise.all(
    names
      .filter((name) => cacheFile.test(name) && !keep.includes(name))
      .map((name) => rm(path.join(directory, name), { force: true }).catch(() => {})),
  );
}

export async function verifyFile(directory, update, signal) {
  signal.throwIfAborted();
  const file = path.join(directory, update.name);
  const handle = await open(file, readFlags);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size !== update.bytes) throw new Error('Invalid installer size.');
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false, signal })) {
      bytes += chunk.length;
      if (bytes > update.bytes) throw new Error('Invalid installer size.');
      hash.update(chunk);
    }
    if (bytes !== update.bytes || hash.digest('hex') !== update.sha256) {
      throw new Error('Invalid installer digest.');
    }
    return file;
  } finally {
    await handle.close();
  }
}

export async function restoreUpdate(directory, options, signal) {
  let handle;
  try {
    handle = await open(path.join(directory, metadata), readFlags);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) throw new Error('Invalid cache record.');
    const record = JSON.parse(await handle.readFile('utf8'));
    const update = selectUpdate(record, options);
    if (update) {
      await verifyFile(directory, update, signal);
      await prune(directory, [metadata, update.name]);
      return update;
    }
  } catch (error) {
    if (signal.aborted) throw error;
    // An interrupted download or a stale record can be rebuilt from the release feed.
  } finally {
    await handle?.close();
  }
  await prune(directory);
  return null;
}

export async function stageUpdate({ directory, update, manifest, request, signal, onProgress }) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, update.name);
  const temp = path.join(directory, 'partial-' + randomUUID());
  const record = path.join(directory, 'partial-' + randomUUID());
  const response = await request(update.url, { ...fetchOptions(signal), cache: 'no-store' });
  try {
    const length = response.headers.get('content-length');
    if (
      response.status !== 200 ||
      response.redirected ||
      !response.body ||
      (length !== null && Number(length) !== update.bytes)
    ) {
      throw new Error('Incomplete update response.');
    }
    const handle = await open(temp, 'wx', 0o600);
    try {
      const hash = createHash('sha256');
      let received = 0;
      let lastPercent = 0;
      for await (const chunk of response.body) {
        signal.throwIfAborted();
        received += chunk.length;
        if (received > update.bytes) throw new Error('Oversized installer.');
        hash.update(chunk);
        await handle.writeFile(chunk);
        const percent = Math.min(99, Math.floor((received / update.bytes) * 100));
        if (percent !== lastPercent) onProgress(percent);
        lastPercent = percent;
      }
      if (received !== update.bytes || hash.digest('hex') !== update.sha256) {
        throw new Error('Invalid installer digest.');
      }
      signal.throwIfAborted();
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, file);
    await writeFile(record, JSON.stringify(manifest), { flag: 'wx', mode: 0o600 });
    await rename(record, path.join(directory, metadata));
    await prune(directory, [metadata, update.name]);
  } finally {
    await response.body?.cancel().catch(() => {});
    await Promise.all([temp, record].map((part) => rm(part, { force: true }).catch(() => {})));
  }
}

export { prune as discardUpdate };
