import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  matches,
  obsoleteKeys,
  readSignatureFile,
  releasePlan,
  SHORT_CACHE,
  signatureAsset,
  stableReleaseVersion,
  textObject,
} from './releases.mjs';

export const BUDGET_PAUSE_KEY = 'budget/paused.json';
class BudgetPaused extends Error {}

export async function hashStream(stream) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest('hex') };
}

// Workflow runs share one non-cancelling concurrency group. A GitHub release can still
// change while the immutable objects upload, so recheck before moving the public pointers.
export async function syncRelease(options) {
  async function checkBudget() {
    if (await options.bucket.head(BUDGET_PAUSE_KEY)) throw new BudgetPaused();
  }
  try {
    await checkBudget();
    const release = await publish(options, checkBudget);
    await checkBudget();
    return { status: 'verified', release };
  } catch (error) {
    if (error instanceof BudgetPaused) return { status: 'paused' };
    throw error;
  }
}

async function publish({ github, bucket, verify, page, publicKey }, checkBudget) {
  async function whenBudgetOpen(operation, ...args) {
    await checkBudget();
    try {
      return await operation(...args);
    } catch (error) {
      // The guard may have blocked the public host during an in-flight read.
      if (!(error instanceof BudgetPaused)) await checkBudget();
      throw error;
    }
  }
  const source = await github.latest();
  stableReleaseVersion(source);
  const sidecar = signatureAsset(source);
  const signatureFile = sidecar
    ? await readSignatureFile(await whenBudgetOpen(github.download, source.tag_name, sidecar.name))
    : undefined;
  const release = releasePlan(source, signatureFile, publicKey);
  const manifest = textObject('latest.json', release.manifest, 'application/json');
  const alreadyPublished = matches(await bucket.head(manifest.key), manifest);
  async function stillLatest() {
    const current = await github.latest();
    assert(
      current.id === release.id &&
        current.tag_name === release.tag &&
        releasePlan(current, signatureFile, publicKey).manifest === release.manifest,
      'The latest GitHub release changed. Run the mirror again.',
    );
  }
  for (const object of release.assets) {
    const head = await bucket.head(object.key);
    if (head) {
      assert(matches(head, object), `Immutable object ${object.key} differs from GitHub.`);
    } else {
      const file = await whenBudgetOpen(github.download, release.tag, object.name);
      const { bytes, sha256 } = await hashStream(createReadStream(file));
      assert(
        bytes === object.bytes && sha256 === object.sha256,
        `Digest or size mismatch for ${object.name}.`,
      );
      await whenBudgetOpen(bucket.upload, object, file);
    }
    // latest.json is only committed after all the versioned objects were read back in full.
    await whenBudgetOpen(
      verify,
      object,
      alreadyPublished && head ? 'head' : 'full',
      !head,
      checkBudget,
    );
  }

  for (const object of release.assets) {
    const alias = { ...object, key: object.alias, cache: SHORT_CACHE };
    const needsCopy = !matches(await bucket.head(alias.key), alias);
    if (needsCopy) {
      await stillLatest();
      await whenBudgetOpen(bucket.copy, object.key, alias);
    }
    await whenBudgetOpen(
      verify,
      alias,
      alreadyPublished && !needsCopy ? 'head' : 'range',
      !alreadyPublished || needsCopy,
      checkBudget,
    );
  }

  for (const object of [manifest, textObject('index.html', page, 'text/html; charset=utf-8')]) {
    if (!matches(await bucket.head(object.key), object)) {
      await stillLatest();
      await whenBudgetOpen(bucket.writeText, object, checkBudget);
    }
    await whenBudgetOpen(verify, object, 'text', true, checkBudget);
  }
  await stillLatest();
  const keys = await whenBudgetOpen(bucket.keys);
  for (const key of obsoleteKeys(keys, release.version)) await whenBudgetOpen(bucket.remove, key);
  return release;
}
