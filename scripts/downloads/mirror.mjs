import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicVerifier } from './delivery.mjs';
import { githubSource, r2Bucket } from './storage.mjs';
import { syncRelease } from './sync.mjs';

const directory = await mkdtemp(join(tmpdir(), 'monkeys-law-downloads-'));
try {
  const release = await syncRelease({
    github: githubSource(directory),
    bucket: r2Bucket(directory),
    verify: publicVerifier(),
    page: await readFile(new URL('./index.html', import.meta.url)),
  });
  console.log(`Verified all three public installers for ${release.tag}.`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
