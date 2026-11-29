import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { disposition } from './releases.mjs';

const BUCKET = 'monkeys-law-releases';

function command(program, args, allowMissing = false, mutation = false) {
  // A workflow rerun reconciles partial writes and rechecks the budget latch.
  // A client-internal retry could otherwise start a new mutation after a pause.
  const env = mutation ? { ...process.env, AWS_MAX_ATTEMPTS: '1' } : process.env;
  const run = spawnSync(program, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, env });
  if (run.error) throw run.error;
  if (run.status === 0) return run.stdout;
  if (allowMissing && /An error occurred \((?:404|NotFound|NoSuchKey)\)/i.test(run.stderr)) return;
  let message = run.stderr.trim();
  for (const key of [
    'GH_TOKEN',
    'R2_DOWNLOAD_ACCOUNT_ID',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_SESSION_TOKEN',
  ]) {
    if (process.env[key]) message = message.replaceAll(process.env[key], '[redacted]');
  }
  throw new Error(`${program} ${args[0]} failed (${run.status}): ${message}`);
}

export function githubSource(directory) {
  const repo = process.env.GITHUB_REPOSITORY;
  assert(
    repo && /^[\w.-]+\/[\w.-]+$/.test(repo),
    'Set GITHUB_REPOSITORY to the release repository.',
  );
  return {
    latest: () => JSON.parse(command('gh', ['api', `repos/${repo}/releases/latest`])),
    download(tag, name) {
      command('gh', [
        'release',
        'download',
        tag,
        '--repo',
        repo,
        '--pattern',
        name,
        '--dir',
        directory,
      ]);
      return join(directory, name);
    },
  };
}

export function r2Bucket(directory) {
  const account = process.env.R2_DOWNLOAD_ACCOUNT_ID;
  assert(/^[a-f0-9]{32}$/.test(account), 'Set R2_DOWNLOAD_ACCOUNT_ID.');
  assert(
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY,
    'Set the bucket-scoped S3 credentials.',
  );
  const s3 = (operation, args, missing) =>
    command(
      'aws',
      [
        's3api',
        operation,
        '--endpoint-url',
        `https://${account}.r2.cloudflarestorage.com`,
        '--region',
        'auto',
        '--no-cli-pager',
        '--output',
        'json',
        '--bucket',
        BUCKET,
        ...args,
      ],
      missing,
      ['put-object', 'copy-object', 'delete-object'].includes(operation),
    );
  const headers = (object) => [
    '--key',
    object.key,
    '--content-type',
    object.type,
    '--cache-control',
    object.cache,
    '--metadata',
    `sha256=${object.sha256}`,
    ...(object.name ? ['--content-disposition', disposition(object)] : []),
  ];
  return {
    head(key) {
      const output = s3('head-object', ['--key', key], true);
      return output === undefined ? undefined : JSON.parse(output);
    },
    upload(object, file) {
      // A cacheable installer fits in one PUT. The condition protects even racing writers.
      s3('put-object', [...headers(object), '--body', file, '--if-none-match', '*']);
    },
    copy(source, target) {
      s3('copy-object', [
        ...headers(target),
        '--copy-source',
        `${BUCKET}/${source}`,
        '--metadata-directive',
        'REPLACE',
      ]);
    },
    async writeText(object, checkBudget) {
      const file = join(directory, object.key);
      await writeFile(file, object.body);
      await checkBudget();
      s3('put-object', [...headers(object), '--body', file]);
    },
    keys() {
      return (
        JSON.parse(
          s3('list-objects-v2', ['--prefix', 'releases/v', '--query', 'Contents[].Key']),
        ) ?? []
      );
    },
    remove(key) {
      s3('delete-object', ['--key', key]);
    },
  };
}
