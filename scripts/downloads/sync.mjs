import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { matches, obsoleteKeys, releasePlan, SHORT_CACHE, textObject } from './releases.mjs';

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
export async function syncRelease({ github, bucket, verify, page }) {
  const release = releasePlan(await github.latest());
  const manifest = textObject('latest.json', release.manifest, 'application/json');
  const alreadyPublished = matches(await bucket.head(manifest.key), manifest);
  async function stillLatest() {
    const current = releasePlan(await github.latest());
    assert(
      current.id === release.id && current.manifest === release.manifest,
      'The latest GitHub release changed. Run the mirror again.',
    );
  }
  for (const object of release.assets) {
    const head = await bucket.head(object.key);
    if (head) {
      assert(matches(head, object), `Immutable object ${object.key} differs from GitHub.`);
    } else {
      const file = await github.download(release.tag, object.name);
      const { bytes, sha256 } = await hashStream(createReadStream(file));
      assert(
        bytes === object.bytes && sha256 === object.sha256,
        `Digest or size mismatch for ${object.name}.`,
      );
      await bucket.upload(object, file);
    }
    // latest.json is only committed after all the versioned objects were read back in full.
    await verify(object, alreadyPublished && head ? 'head' : 'full', !head);
  }

  for (const object of release.assets) {
    const alias = { ...object, key: object.alias, cache: SHORT_CACHE };
    const needsCopy = !matches(await bucket.head(alias.key), alias);
    if (needsCopy) {
      await stillLatest();
      await bucket.copy(object.key, alias);
    }
    await verify(
      alias,
      alreadyPublished && !needsCopy ? 'head' : 'range',
      !alreadyPublished || needsCopy,
    );
  }

  for (const object of [manifest, textObject('index.html', page, 'text/html; charset=utf-8')]) {
    if (!matches(await bucket.head(object.key), object)) {
      await stillLatest();
      await bucket.writeText(object);
    }
    await verify(object, 'text', true);
  }
  await stillLatest();
  for (const key of obsoleteKeys(await bucket.keys(), release.version)) await bucket.remove(key);
  return release;
}
