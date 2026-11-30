import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicVerifier } from './delivery.mjs';
import { githubSource, r2Bucket } from './storage.mjs';
import { syncRelease } from './sync.mjs';

const directory = await mkdtemp(join(tmpdir(), 'monkeys-law-downloads-'));
try {
  const result = await syncRelease({
    github: githubSource(directory),
    bucket: r2Bucket(directory),
    verify: publicVerifier(),
    page: await readFile(new URL('./index.html', import.meta.url)),
    publicKey: await readFile(new URL('../../apps/desktop/update-public-key.pem', import.meta.url)),
  });
  const message =
    result.status === 'paused'
      ? 'R2 synchronization paused by the download budget guard. Rerun the mirror after resuming downloads.'
      : `Verified all three public installers for ${result.release.tag}.`;
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${message}\n`);
  if (process.env.GITHUB_OUTPUT)
    await appendFile(process.env.GITHUB_OUTPUT, `status=${result.status}\n`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
