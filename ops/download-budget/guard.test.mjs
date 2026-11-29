import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { runGuard } from './guard.mjs';
import { LIMITS } from './usage.mjs';

const START = Date.parse('2026-11-12T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MARKER = 'budget/paused.json';
const iso = (time) => new Date(time).toISOString();
const secret = 'test-only-api-value';

function usage(
  now,
  {
    classA = 120,
    classB = 350,
    storageBytes = 1_100_000_000,
    recentA = 2,
    recentB = 4,
    storageCheckedAt = now - 10 * MINUTE,
  } = {},
) {
  const billingPeriod = { start: '2026-11-03T00:00:00Z', end: '2026-12-03T00:00:00Z' };
  const projectedOperations = { classA: classA + recentA, classB: classB + recentB };
  const lastHealthy = {
    checkedAt: now,
    storageCheckedAt,
    storageBytes,
    classA,
    classB,
    projectedOperations,
    billingPeriod,
  };
  return {
    nextAlarmAt: now + MINUTE,
    lastResult: {
      event: 'within_limits',
      checkedAt: iso(now),
      usage: {
        classA,
        classB,
        projectedOperations,
        billingPeriod,
        storageBytes: null,
        recentOperations: { classA: recentA, classB: recentB },
        recentWindow: { start: iso(now - 10 * MINUTE), end: iso(now) },
        operationsWindow: { start: billingPeriod.start, end: iso(now) },
      },
    },
    monitorState: { lastHealthy },
  };
}

function fixture() {
  const keys = new Map();
  const writes = [];
  const markers = new Map();
  const logs = [];
  const patches = [];
  const rule = {
    id: 'rule-id',
    action: 'block',
    enabled: false,
    ref: 'ml_download_budget_pause',
    description: 'Budget protection',
    expression: '(http.host eq "downloads.monkeyslaw.cc")',
  };
  const sim = { source: null, broken: new Set(), now: START };
  const env = {
    CF_ACCOUNT_ID: 'account',
    CF_ZONE_ID: 'zone-id',
    WAF_RULESET_ID: 'set-id',
    WAF_RULE_ID: rule.id,
    WAF_TOKEN: secret,
    ACCOUNT_USAGE: {
      getByName(name) {
        assert.equal(name, 'account');
        return {
          async inspect() {
            if (sim.broken.has('source')) throw new Error('private upstream detail');
            return sim.source;
          },
        };
      },
    },
    GUARD_STATE: {
      async get(key, type) {
        assert.equal(type, 'json');
        if (sim.broken.delete('transient-' + key)) throw new Error('temporary read failure');
        if (sim.broken.has('get-' + key)) throw new Error('kv read');
        return keys.has(key) ? JSON.parse(keys.get(key)) : null;
      },
      async put(key, value) {
        if (sim.broken.has('put-' + key)) throw new Error('kv write');
        keys.set(key, value);
        writes.push(key);
      },
    },
    DOWNLOADS: {
      async head(key) {
        assert.equal(key, MARKER);
        return markers.has(key) ? { size: markers.get(key).length } : null;
      },
      async put(key, body, { httpMetadata }) {
        assert.equal(key, MARKER);
        assert.equal(httpMetadata.cacheControl, 'no-store');
        if (sim.broken.has('mark')) throw new Error('storage write');
        markers.set(key, body);
      },
    },
  };
  const fetcher = async (url, init) => {
    if (url === 'https://downloads.monkeyslaw.cc/latest.json') {
      assert.equal(init.headers?.Authorization, undefined);
      assert.equal(init.redirect, 'manual');
      return new Response(null, {
        status: rule.enabled && !sim.broken.has('propagation') ? 403 : 200,
      });
    }
    const base = 'https://api.cloudflare.com/client/v4/zones/zone-id/rulesets/set-id';
    assert.equal(init.headers.Authorization, 'Bearer ' + secret);
    assert.equal(init.redirect, 'manual');
    if (init.method === 'PATCH') {
      assert.equal(url, base + '/rules/rule-id');
      const patch = JSON.parse(init.body);
      assert.equal(patch.enabled, true);
      patches.push(patch);
      if (sim.broken.has('patch')) return new Response('private details', { status: 503 });
      Object.assign(rule, patch);
    } else {
      assert.equal(url, base);
      assert.equal(init.method, 'GET');
    }
    return Response.json({
      success: true,
      result: { id: 'set-id', phase: 'http_request_firewall_custom', rules: [rule] },
    });
  };
  const memory = {};
  const tick = async (minutes, source = usage(START + minutes * MINUTE)) => {
    sim.now = START + minutes * MINUTE;
    sim.source = source;
    return runGuard(env, { now: sim.now, fetcher, memory, log: (record) => logs.push(record) });
  };
  return { sim, env, tick, keys, writes, markers, logs, patches, rule };
}

test('healthy operation validates the actual billing period and 10-minute projection with hourly writes', async () => {
  const f = fixture();
  for (let minute = 0; minute <= 61; minute++)
    assert.equal((await f.tick(minute)).state, 'healthy');
  assert.deepEqual(f.writes, ['status', 'status']);
  assert.equal(f.rule.enabled, false);
  assert.equal(f.markers.size, 0);
  assert.deepEqual(f.logs[0].limits, LIMITS);
  assert.equal(f.logs[0].sample.projectedB, 354);
  assert.deepEqual(Object.keys(worker), ['scheduled']);
});

test('a partial raw threshold reading precedes a previous healthy snapshot and latches', async () => {
  const f = fixture();
  await f.tick(0);
  const source = usage(START);
  source.lastResult = { event: 'paused', usage: { classB: LIMITS.classB } };
  const pause = await f.tick(1, source);
  assert.equal(pause.reason, 'class_b_limit');
  assert.equal(f.rule.enabled, true);
  assert.deepEqual(JSON.parse(f.markers.get(MARKER)), { paused: true });
  assert.equal(JSON.parse(f.keys.get('pause')).reason, 'class_b_limit');
  const recovery = await f.tick(2);
  assert.equal(recovery.state, 'paused');
  assert.equal(recovery.recoveryReady, true);
  assert.equal(f.patches.length, 1);
  assert.equal(f.rule.enabled, true);
});

for (const [reason, values] of [
  ['class_a_limit', { classA: LIMITS.classA }],
  ['class_a_projection', { classA: LIMITS.classA - 5, recentA: 5 }],
  ['class_b_projection', { classB: LIMITS.classB - 6, recentB: 6 }],
  ['storage_limit', { storageBytes: LIMITS.storageBytes }],
]) {
  test(reason + ' stops game traffic and release writes', async () => {
    const f = fixture();
    assert.equal((await f.tick(0, usage(START, values))).reason, reason);
    assert.equal(f.patches.length, 1);
    assert.equal(f.markers.size, 1);
  });
}

test('a brief blind interval is bounded, persists across ticks, and never reopens on recovery', async () => {
  const f = fixture();
  await f.tick(0);
  f.sim.broken.add('source');
  assert.equal((await f.tick(1)).state, 'grace');
  assert.equal((await f.tick(3)).since, START + MINUTE);
  assert.equal((await f.tick(4)).state, 'paused');
  f.sim.broken.clear();
  assert.equal((await f.tick(5)).recoveryReady, true);
  assert.equal(f.patches.length, 1);
  assert.equal(JSON.stringify(f.logs).includes(secret), false);
});

test('stale, incomplete, expired or near-threshold evidence cannot grant blind grace', async () => {
  const near = usage(START, { classB: Math.ceil(LIMITS.classB * 0.8) });
  const f = fixture();
  await f.tick(0, near);
  f.sim.broken.add('source');
  assert.equal((await f.tick(1)).state, 'paused');
  for (const modify of [
    (s) => {
      delete s.monitorState.lastHealthy.projectedOperations;
    },
    (s) => {
      s.monitorState.lastHealthy.storageCheckedAt = START - 66 * MINUTE;
    },
    (s) => {
      s.monitorState.lastHealthy.billingPeriod.end = iso(START);
    },
    (s) => {
      s.monitorState.lastHealthy.checkedAt = START + HOUR;
    },
  ]) {
    const other = fixture();
    const sample = usage(START);
    modify(sample);
    assert.equal((await other.tick(0, sample)).state, 'paused');
  }
  assert.equal((await fixture().tick(7, usage(START))).state, 'paused');
  assert.equal((await fixture().tick(0, null)).state, 'paused');
});

test('a failed WAF update retries from the stored decision even if the account is healthy again', async () => {
  const f = fixture();
  f.sim.broken.add('patch');
  await assert.rejects(
    f.tick(0, usage(START, { storageBytes: LIMITS.storageBytes })),
    /waf_http_503/,
  );
  assert.equal(JSON.parse(f.keys.get('status')).state, 'pause_incomplete');
  assert.equal(f.markers.size, 1);
  f.sim.broken.clear();
  const confirmed = await f.tick(1);
  assert.equal(confirmed.state, 'paused');
  assert.equal(confirmed.reason, 'storage_limit');
  assert.equal(f.patches.length, 2);
});

test('missing projection and contradictory storage or billing data cannot establish first health', async () => {
  for (const mutate of [
    (s) => {
      delete s.lastResult.usage.recentOperations.classA;
    },
    (s) => {
      s.lastResult.usage.storageBytes = -1;
    },
    (s) => {
      s.lastResult.usage.operationsWindow.start = iso(START - HOUR);
    },
    (s) => {
      s.lastResult.usage.recentWindow.start = iso(START - MINUTE);
    },
  ]) {
    const f = fixture();
    const reading = usage(START);
    mutate(reading);
    assert.equal((await f.tick(0, reading)).state, 'paused');
  }
});

test('partial telemetry with little runway prevents grace on a previously low reading', async () => {
  const f = fixture();
  await f.tick(0);
  const snapshot = usage(START);
  snapshot.lastResult = {
    event: 'monitor_degraded',
    checkedAt: iso(START + MINUTE),
    usage: { observed: { classB: LIMITS.classB * 0.85 } },
  };
  assert.equal((await f.tick(1, snapshot)).state, 'paused');
});

test('one transient read is retried before treating a healthy control as unavailable', async () => {
  const f = fixture();
  f.sim.broken.add('transient-status');
  assert.equal((await f.tick(0)).state, 'healthy');
  assert.equal(f.patches.length, 0);
});

test('an active WAF rule preserves the latch even when both initial storage writes failed', async () => {
  const f = fixture();
  f.sim.broken.add('put-pause');
  f.sim.broken.add('mark');
  await assert.rejects(f.tick(0, null), /pause_write_failed, marker_write_failed/);
  assert.equal(f.rule.enabled, true);
  f.keys.clear();
  f.sim.broken.clear();
  assert.equal((await f.tick(1)).state, 'paused');
  assert.equal(f.markers.size, 1);
  assert.equal(f.keys.has('pause'), true);
});

test('a broader expression is never patched and an unconfirmed public block is retried', async () => {
  const f = fixture();
  f.rule.expression = 'true';
  await assert.rejects(f.tick(0), /waf_target_mismatch/);
  assert.equal(f.patches.length, 0);
  assert.equal(f.markers.size, 1);
  f.rule.expression = '(http.host eq "downloads.monkeyslaw.cc")';
  f.sim.broken.add('propagation');
  await assert.rejects(f.tick(1), /public_block_unconfirmed/);
  f.sim.broken.clear();
  assert.equal((await f.tick(2)).state, 'paused');
  assert.equal(f.patches.length, 1);
});
