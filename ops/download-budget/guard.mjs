import { assessUsage, canWaitForUsage, hasRecoveryHeadroom, HOUR, LIMITS } from './usage.mjs';
import { confirmBlock, readBlockRule } from './waf.mjs';

const MARKER = 'budget/paused.json';
const isolate = {};

async function retryRead(read) {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Error && error.message === 'waf_target_mismatch') throw error;
    await new Promise((resolve) => setTimeout(resolve, 200));
    return read();
  }
}

async function inspectAccount(env) {
  let timer;
  try {
    return await Promise.race([
      env.ACCOUNT_USAGE.getByName(env.CF_ACCOUNT_ID).inspect(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('usage_timeout')), 8_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function newestSample(...samples) {
  return samples.filter(Boolean).sort((a, b) => b.checkedAt - a.checkedAt)[0] ?? null;
}

function shouldSave(previous, next) {
  return (
    !previous ||
    previous.state !== next.state ||
    previous.reason !== next.reason ||
    previous.recoveryReady !== next.recoveryReady ||
    JSON.stringify(previous.failures) !== JSON.stringify(next.failures) ||
    next.checkedAt - previous.checkedAt >= HOUR
  );
}

async function record(env, previous, next, log) {
  if (shouldSave(previous, next)) {
    await env.GUARD_STATE.put('status', JSON.stringify(next));
    log({ ...next, limits: LIMITS });
  }
  return next;
}

function pauseReason(reason) {
  const allowed = [
    'class_a_limit',
    'class_b_limit',
    'storage_limit',
    'class_a_projection',
    'class_b_projection',
    'account_guard_pause',
    'usage_unverified',
    'control_unverified',
    'existing_pause',
  ];
  return allowed.includes(reason) ? reason : 'existing_pause';
}

async function markMirror(env) {
  await env.DOWNLOADS.put(MARKER, '{"paused":true}\n', {
    httpMetadata: { contentType: 'application/json', cacheControl: 'no-store' },
  });
  if (!(await env.DOWNLOADS.head(MARKER))) throw new Error('marker_unconfirmed');
}

async function pause(
  env,
  { reason, now, previous, latch, marker, waf, observation, fetcher, log },
) {
  const since = Number.isFinite(latch?.since) ? latch.since : now;
  const storedReason = pauseReason(latch?.reason ?? reason);
  const receipts = await Promise.allSettled([
    latch?.since === since && latch.reason === storedReason
      ? undefined
      : env.GUARD_STATE.put('pause', JSON.stringify({ since, reason: storedReason })),
    marker ? undefined : markMirror(env),
  ]);
  const failures = [];
  if (receipts[0].status === 'rejected') failures.push('pause_write_failed');
  if (receipts[1].status === 'rejected') failures.push('marker_write_failed');
  try {
    await confirmBlock(env, fetcher, waf);
  } catch (error) {
    const diagnostic = error instanceof Error ? error.message : '';
    failures.push(
      /^(?:waf_(?:unreachable|api_failure|target_mismatch|not_enabled|http_\d{3})|public_(?:probe_failed|block_unconfirmed))$/.test(
        diagnostic,
      )
        ? diagnostic
        : 'block_confirmation_failed',
    );
  }

  const next = {
    state: failures.length ? 'pause_incomplete' : 'paused',
    since,
    checkedAt: now,
    reason: storedReason,
    failures,
    recoveryReady:
      !failures.length && observation.kind === 'healthy' && hasRecoveryHeadroom(observation.sample),
    sample: observation.sample,
  };
  await record(env, previous, next, log);
  if (failures.length) throw new Error(`Download budget pause incomplete: ${failures.join(', ')}`);
  return next;
}

export async function runGuard(
  env,
  { now, fetcher = fetch, memory = {}, log = (record) => console.log(JSON.stringify(record)) } = {},
) {
  // KV can return stale reads across locations. A strong-consistency R2 marker and
  // the live WAF rule also serve as independent pause receipts after a partial write.
  const reads = await Promise.allSettled([
    retryRead(() => env.GUARD_STATE.get('pause', 'json')),
    retryRead(() => env.GUARD_STATE.get('status', 'json')),
    retryRead(() => env.DOWNLOADS.head(MARKER)),
    retryRead(() => readBlockRule(env, fetcher)),
    retryRead(() => inspectAccount(env)),
  ]);
  const [latch, previous, marker, waf, account] = reads.map((result) =>
    result.status === 'fulfilled' ? result.value : null,
  );
  now ??= Date.now();
  const observation = assessUsage(account, now);
  const hasLatch = !!(
    latch !== null ||
    marker ||
    waf?.enabled ||
    ['paused', 'pause_incomplete'].includes(previous?.state)
  );
  const controlsKnown = reads.slice(0, 4).every((result) => result.status === 'fulfilled');
  const pauseWith = (reason) =>
    pause(env, {
      reason,
      now,
      previous,
      latch,
      marker,
      waf,
      observation,
      fetcher,
      log,
    });
  if (hasLatch) return pauseWith(previous?.reason ?? 'existing_pause');
  if (observation.kind === 'pause') return pauseWith(observation.reason);
  if (!controlsKnown) return pauseWith('control_unverified');
  if (observation.kind === 'healthy') {
    memory.lastHealthy = observation.sample;
    return record(
      env,
      previous,
      { state: 'healthy', checkedAt: now, sample: observation.sample },
      log,
    );
  }

  const since = previous?.state === 'grace' ? previous.since : now;
  const sample = newestSample(observation.sample, memory.lastHealthy, previous?.sample);
  if (canWaitForUsage(sample, since, now)) {
    const next = { state: 'grace', reason: 'usage_unverified', checkedAt: now, since, sample };
    try {
      return await record(env, previous, next, log);
    } catch {
      // The fixed deadline must survive a restart, including a failed grace-state write.
      return pauseWith('control_unverified');
    }
  }
  return pauseWith('usage_unverified');
}

export default {
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(runGuard(env, { memory: isolate }));
  },
};
